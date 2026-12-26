import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma } from '@wesale/database';
import type { Event, Notification } from '@wesale/database';
import { PrismaService } from '../../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { getNotifyRule, resolveNotifyEnabled, type NotifyRecipientType } from './notify-template';
import {
  WecomAppMessageSender,
  isCardFallbackTextError,
  type WecomSendResult,
} from './wecom-app-message.sender';

/** 失败重试上限（达到后不再自动重试，留给人工点重试） */
export const NOTIFY_MAX_RETRY = 3;
/** 单轮定时重试扫描上限 */
const RETRY_BATCH_SIZE = 50;

export interface DispatchInput {
  bizType: string;
  recipientType: NotifyRecipientType;
  recipientId: string;
  wecomUserid?: string | null;
  title: string;
  body: string;
  linkAppid?: string | null;
  linkPage?: string | null;
  payload?: Record<string, unknown> | null;
  dedupeKey: string;
  /** 非空 = 直接落 SKIPPED（如接收人缺 wecomUserid），不发起发送 */
  skipReason?: string | null;
}

export interface TestSendInput {
  wecomUserid: string;
  title?: string;
  body?: string;
  /** 跳转 URL；留空回落 SIDEBAR_EXTERNAL_URL（无则发纯文本） */
  url?: string;
}

/**
 * 通知中心派发服务（2026-12-22 通知中心 P0，反哺自 meiliclub PR #99）：
 * 查开关 → 幂等插入 Notification（dedupeKey 唯一，P2002 静默跳过）→ 按 channel 交 sender →
 * 更新 status/error/sentAt。发送失败绝不抛给业务方。
 * 定时 retryFailed 每 5 分钟重扫 FAILED && retryCount < 3 的行重发。
 */
@Injectable()
export class NotifyService {
  private readonly logger = new Logger(NotifyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly sender: WecomAppMessageSender,
  ) {}

  /** 统一派发入口（幂等；异常收敛为 warn + null） */
  async dispatch(input: DispatchInput): Promise<Notification | null> {
    try {
      const rule = getNotifyRule(input.bizType);
      if (!rule) {
        this.logger.warn(`未注册的通知类型: ${input.bizType}`);
        return null;
      }
      if (!resolveNotifyEnabled(this.settings, rule.enabledSettingKey)) {
        return null; // 运营开关关闭：不推送也不落记录
      }

      const preSkipped = Boolean(input.skipReason);
      let row: Notification;
      try {
        row = await this.prisma.notification.create({
          data: {
            bizType: input.bizType,
            channel: rule.channel,
            recipientType: input.recipientType,
            recipientId: input.recipientId,
            wecomUserid: input.wecomUserid ?? null,
            title: input.title,
            body: input.body,
            linkAppid: input.linkAppid ?? null,
            linkPage: input.linkPage ?? null,
            payload: (input.payload ?? undefined) as Prisma.InputJsonValue | undefined,
            status: preSkipped ? 'SKIPPED' : 'PENDING',
            error: preSkipped ? (input.skipReason ?? null) : null,
            dedupeKey: input.dedupeKey,
          },
        });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          return null; // dedupeKey 冲突：事件重放/重试，已投递过
        }
        throw err;
      }

      if (preSkipped) {
        this.logger.warn(`通知已跳过 id=${row.id} bizType=${row.bizType}: ${input.skipReason}`);
        return row;
      }
      return await this.deliver(row);
    } catch (err) {
      this.logger.warn(
        `通知派发失败 bizType=${input.bizType} dedupeKey=${input.dedupeKey}: ${(err as Error).message}`,
      );
      return null;
    }
  }

  /**
   * 事件监听统一入口（EVENT_RECEIVED）。
   * P0 两条规则均由业务派发点直接调用 dispatch（无稳定业务事件可监听，且幂等键直接来自
   * taskId / sessionId）；保留此方法供后续事件驱动型通知类型接入。整体不抛。
   */
  async handleEvent(_event: Event): Promise<Notification | null> {
    return null;
  }

  /**
   * 手动重试单条（管理端）：正常 SENT/READ 为终态不重发；
   * 降级纯文本的 SENT（error 带 FALLBACK_TEXT 标记）允许重试，配置修复后重发可点击卡片。
   */
  async retryOne(id: string): Promise<Notification> {
    const row = await this.prisma.notification.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('通知记录不存在');
    if (row.status === 'READ') return row;
    if (row.status === 'SENT' && !isCardFallbackTextError(row.error)) return row;
    return this.deliver(row, { countRetry: true });
  }

  /** 定时重试：每 5 分钟扫 FAILED 且 retryCount < 3 的通知重发（发送失败不抛） */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async retryFailed(): Promise<{ retried: number; sent: number }> {
    try {
      const rows = await this.prisma.notification.findMany({
        where: {
          status: 'FAILED',
          retryCount: { lt: NOTIFY_MAX_RETRY },
          channel: 'WECOM_APP',
        },
        orderBy: { createdAt: 'asc' },
        take: RETRY_BATCH_SIZE,
      });
      let sent = 0;
      for (const row of rows) {
        try {
          const updated = await this.deliver(row, { countRetry: true });
          if (updated.status === 'SENT') sent++;
        } catch (err) {
          this.logger.warn(`通知重试失败 id=${row.id}: ${(err as Error).message}`);
        }
      }
      if (rows.length > 0) {
        this.logger.log(`通知重试: 扫描 ${rows.length} 条，成功 ${sent} 条`);
      }
      return { retried: rows.length, sent };
    } catch (err) {
      this.logger.warn(`通知重试扫描失败: ${(err as Error).message}`);
      return { retried: 0, sent: 0 };
    }
  }

  /** 发送测试卡片（真机验证卡片当前形态用；不落库，正式派发链路才记录） */
  async testSend(input: TestSendInput): Promise<WecomSendResult> {
    const url = input.url?.trim() || this.settings.get('SIDEBAR_EXTERNAL_URL')?.trim() || null;
    return this.sender.sendCard(input.wecomUserid, {
      title: input.title?.trim() || '通知测试',
      body: input.body?.trim() || '这是一条通知测试消息，点击查看',
      linkPage: url,
      btnText: '查看详情',
    });
  }

  /** 按 channel 发送并回写状态（WECOM_APP 首期唯一通道） */
  private async deliver(
    row: Notification,
    opts: { countRetry?: boolean } = {},
  ): Promise<Notification> {
    if (!row.wecomUserid) {
      this.logger.warn(`通知缺 wecomUserid，跳过 id=${row.id} recipientId=${row.recipientId}`);
      return this.prisma.notification.update({
        where: { id: row.id },
        data: {
          status: 'SKIPPED',
          error: row.error || 'SKIPPED_NO_WECOM_USERID',
          ...(opts.countRetry ? { retryCount: { increment: 1 } } : {}),
        },
      });
    }

    const payload = (row.payload ?? null) as Record<string, unknown> | null;
    const result = await this.sender.sendCard(row.wecomUserid, {
      title: row.title,
      body: row.body,
      linkAppid: row.linkAppid,
      linkPage: row.linkPage,
      btnText: typeof payload?.btnText === 'string' ? payload.btnText : null,
    });

    const updated = await this.prisma.notification.update({
      where: { id: row.id },
      data: {
        status: result.status,
        error: result.error ?? null,
        ...(result.status === 'SENT' ? { sentAt: new Date() } : {}),
        ...(opts.countRetry ? { retryCount: { increment: 1 } } : {}),
      },
    });
    if (result.status !== 'SENT') {
      this.logger.warn(
        `通知发送未成功 id=${row.id} status=${result.status}: ${result.error ?? ''}`,
      );
    }
    return updated;
  }
}
