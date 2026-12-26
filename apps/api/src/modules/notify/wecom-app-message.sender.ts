import { Injectable, Logger } from '@nestjs/common';
import { SettingsService } from '../settings/settings.service';
import { WecomApiService } from '../wecom/services/wecom-api.service';
import { truncateUtf8Bytes } from './notify-template';

/** 单条应用消息投递结果（与 Notification.status 对齐：SENT / SKIPPED / FAILED） */
export type WecomSendStatus = 'SENT' | 'SKIPPED' | 'FAILED';

export interface WecomSendResult {
  status: WecomSendStatus;
  error?: string;
}

export interface WecomCardInput {
  title: string;
  body: string;
  /** type=2 小程序 appid（非空且 linkPage 非空 → 小程序卡片） */
  linkAppid?: string | null;
  /** type=2 pagepath 或 type=1 URL（linkAppid 为空时按 URL 处理） */
  linkPage?: string | null;
  /** textcard 按钮文案（缺省「详情」，≤4 汉字） */
  btnText?: string | null;
}

/**
 * template_card card_action.pagepath 后缀常量。
 * 企微官方示例为 pages/xxx/index.html，小程序 pagepath 通常无 .html 后缀；
 * 真实写法需真机实测一次定死——如实测需带后缀，只改此常量即可生效。
 */
export const WECOM_CARD_PAGEPATH_SUFFIX = '';

/** 拼装 pagepath（后缀只加在 path 段，query 保持在末尾） */
export function buildCardPagePath(page: string): string {
  if (!WECOM_CARD_PAGEPATH_SUFFIX) return page;
  const qi = page.indexOf('?');
  const path = qi === -1 ? page : page.slice(0, qi);
  const query = qi === -1 ? '' : page.slice(qi);
  const withSuffix = path.endsWith(WECOM_CARD_PAGEPATH_SUFFIX)
    ? path
    : `${path}${WECOM_CARD_PAGEPATH_SUFFIX}`;
  return `${withSuffix}${query}`;
}

/** 企微 message/send 模板卡片（text_notice，card_action type=2 跳小程序） */
export function buildMiniAppCardPayload(params: {
  wecomUserid: string;
  agentid: number;
  title: string;
  body: string;
  appid: string;
  page: string;
}): Record<string, unknown> {
  return {
    touser: params.wecomUserid,
    msgtype: 'template_card',
    agentid: params.agentid,
    template_card: {
      card_type: 'text_notice',
      main_title: { title: params.title },
      sub_title_text: params.body,
      card_action: {
        type: 2,
        appid: params.appid,
        pagepath: buildCardPagePath(params.page),
      },
    },
    enable_duplicate_check: 1,
  };
}

/** 企微 message/send 模板卡片（text_notice，card_action type=1 跳 URL） */
export function buildUrlTemplateCardPayload(params: {
  wecomUserid: string;
  agentid: number;
  title: string;
  body: string;
  url: string;
}): Record<string, unknown> {
  return {
    touser: params.wecomUserid,
    msgtype: 'template_card',
    agentid: params.agentid,
    template_card: {
      card_type: 'text_notice',
      main_title: { title: params.title },
      sub_title_text: params.body,
      card_action: { type: 1, url: params.url },
    },
    enable_duplicate_check: 1,
  };
}

/** 企微 message/send textcard（wesale 现行 KF 升级通知同款，带按钮文案，真机已验证可跳转） */
export function buildTextCardPayload(params: {
  wecomUserid: string;
  agentid: number;
  title: string;
  body: string;
  url: string;
  btnText?: string | null;
}): Record<string, unknown> {
  return {
    touser: params.wecomUserid,
    msgtype: 'textcard',
    agentid: params.agentid,
    textcard: {
      title: truncateUtf8Bytes(params.title, 128),
      description: truncateUtf8Bytes(params.body, 512),
      url: params.url,
      btntxt: params.btnText?.trim() || '详情',
    },
  };
}

/** 企微纯文本应用消息 content 字节上限（UTF-8） */
export const WECOM_TEXT_MAX_BYTES = 2048;

/** 企微「模板卡片/小程序不可用」类错误码：降级纯文本重发（不重试卡片） */
export const CARD_FALLBACK_ERRCODES = new Set([90207, 90206, 40058]);

/** 降级纯文本成功时写入 Notification.error 的标记前缀（管理端据此识别并可重试回卡片） */
export const CARD_FALLBACK_ERROR_PREFIX = 'FALLBACK_TEXT';

/** 该错误是否来自「卡片被拒 → 降级纯文本已发送」的记录 */
export function isCardFallbackTextError(error: string | null | undefined): boolean {
  return typeof error === 'string' && error.startsWith(CARD_FALLBACK_ERROR_PREFIX);
}

/**
 * 降级纯文本的错误说明（写入 Notification.error 供管理端排查）：
 * 保留原始 errcode/errmsg + appid/pagepath 快照与修复提示，避免降级后错误被清空。
 */
export function buildCardFallbackError(opts: {
  errcode: number | null;
  errmsg: string;
  appid: string;
  page: string;
}): string {
  const message =
    `${CARD_FALLBACK_ERROR_PREFIX}: 卡片被拒(errcode=${opts.errcode ?? 'unknown'}) ${opts.errmsg}，` +
    `已降级纯文本发送；请确认企微后台小程序关联/卡片配置（appid=${opts.appid || '未配置'}，pagepath=${opts.page || '无'}），` +
    `修复后点重试可重发卡片`;
  return message.slice(0, 500);
}

/** 从错误信息中提取企微 errcode（无则 null） */
export function extractWecomErrcode(error: unknown): number | null {
  const message = error instanceof Error ? error.message : String(error);
  const errcodeMatch = message.match(/errcode:\s*(-?\d+)/i);
  return errcodeMatch ? Number(errcodeMatch[1]) : null;
}

/** 该错误是否应降级为纯文本应用消息（如 90207 invalid miniprogram appid） */
export function shouldFallbackToText(error: unknown): boolean {
  const errcode = extractWecomErrcode(error);
  return errcode !== null && CARD_FALLBACK_ERRCODES.has(errcode);
}

/** 按 UTF-8 字节截断文本，超长末尾补省略号 */
export function truncateWecomText(text: string, maxBytes = WECOM_TEXT_MAX_BYTES): string {
  return truncateUtf8Bytes(text, maxBytes);
}

/** 企微 message/send 纯文本（无链接路径 / template_card 被拒时的降级通道） */
export function buildTextPayload(params: {
  wecomUserid: string;
  agentid: number;
  title: string;
  body: string;
  /** 降级时附带跳转目标（URL 或小程序 pagepath），拼成「查看详情：page」行 */
  page?: string | null;
}): Record<string, unknown> {
  const lines = [params.title, params.body, params.page ? `查看详情：${params.page}` : ''].filter(
    (line): line is string => Boolean(line && line.trim()),
  );
  return {
    touser: params.wecomUserid,
    msgtype: 'text',
    agentid: params.agentid,
    text: { content: truncateWecomText(lines.join('\n')) },
  };
}

/** 企微「成员不可达」类错误码：81013 等按 SKIPPED 记，不重试 */
const SKIPPED_ERRCODES = new Set([81013]);

/**
 * 企微发送错误分类：
 * - invaliduser / unlicenseduser / errcode 81013 → SKIPPED（成员不可达，重试无意义）
 * - 其余（网络错误、token 失败、5xx 等）→ FAILED（可重试）
 */
export function classifyWecomSendFailure(error: unknown): WecomSendResult {
  const message = error instanceof Error ? error.message : String(error);
  const errcode = extractWecomErrcode(error);
  const lower = message.toLowerCase();
  if (
    lower.includes('invaliduser') ||
    lower.includes('unlicenseduser') ||
    (errcode !== null && SKIPPED_ERRCODES.has(errcode))
  ) {
    return { status: 'SKIPPED', error: message.slice(0, 500) };
  }
  return { status: 'FAILED', error: message.slice(0, 500) };
}

/**
 * 企微应用消息发送器（通知中心 P0）。
 * 把 WecomApiService.sendMessage 包成「给员工发通知」：读取主应用三键凭据 →
 * 取 access_token（Redis 缓存）→ message/send → 按 errcode 归类 SENT/SKIPPED/FAILED。
 * 不抛异常：一切失败收敛为 WecomSendResult，由 NotifyService 落库。
 *
 * 卡片形态（wesale 无 staffapp，员工落地为 H5 侧边栏 URL）：
 *   - linkAppid + linkPage → template_card card_action type=2（跳小程序）
 *   - 仅 linkPage(URL) → 默认 textcard（同现行 KF 升级通知，带「查看交接」按钮）；
 *     平台参数 NOTIFY_WECOM_URL_CARD_MODE=template_card 时改发 card_action type=1
 *   - 无链接 → 纯文本
 * 真机写法说明：textcard 已被现行 KF 升级通知真机验证；template_card type=1 / type=2
 * 的真实跳转需上线前真机实测一次（若 type=2 pagepath 需 .html 后缀，改 WECOM_CARD_PAGEPATH_SUFFIX）。
 */
@Injectable()
export class WecomAppMessageSender {
  private readonly logger = new Logger(WecomAppMessageSender.name);

  constructor(
    private readonly settings: SettingsService,
    private readonly wecomApi: WecomApiService,
  ) {}

  async sendCard(wecomUserid: string, card: WecomCardInput): Promise<WecomSendResult> {
    if (!wecomUserid) {
      return { status: 'SKIPPED', error: 'SKIPPED_NO_WECOM_USERID' };
    }

    const corpId = this.settings.get('WX_WORK_CORP_ID') ?? '';
    const secret = this.settings.get('WX_WORK_SECRET') ?? '';
    const agentid = Number(this.settings.get('WX_WORK_AGENT_ID') ?? '0');
    if (!corpId || !secret || !agentid) {
      return { status: 'SKIPPED', error: 'SKIPPED_WECOM_NOT_CONFIGURED' };
    }

    try {
      const accessToken = await this.wecomApi.getAccessToken(corpId, secret);
      const appid = card.linkAppid?.trim() || '';
      const linkTarget = card.linkPage?.trim() || '';
      let payload: Record<string, unknown>;
      if (appid && linkTarget) {
        payload = buildMiniAppCardPayload({
          wecomUserid,
          agentid,
          title: card.title,
          body: card.body,
          appid,
          page: linkTarget,
        });
      } else if (linkTarget) {
        const mode =
          this.settings.get('NOTIFY_WECOM_URL_CARD_MODE') === 'template_card'
            ? 'template_card'
            : 'textcard';
        payload =
          mode === 'template_card'
            ? buildUrlTemplateCardPayload({
                wecomUserid,
                agentid,
                title: card.title,
                body: card.body,
                url: linkTarget,
              })
            : buildTextCardPayload({
                wecomUserid,
                agentid,
                title: card.title,
                body: card.body,
                url: linkTarget,
                btnText: card.btnText,
              });
      } else {
        payload = buildTextPayload({
          wecomUserid,
          agentid,
          title: card.title,
          body: card.body,
        });
      }

      try {
        const result = await this.wecomApi.sendMessage(accessToken, payload);
        // sendMessage 正常路径对 errcode≠0 已抛错；此处兜底 mock/兼容返回体
        if (result && typeof result.errcode === 'number' && result.errcode !== 0) {
          throw new Error(`企业微信 API 错误: ${result.errmsg ?? ''} (errcode: ${result.errcode})`);
        }
        return { status: 'SENT' };
      } catch (sendErr) {
        // 仅 template_card（小程序卡 / type=1 URL 卡）被拒时降级纯文本；textcard、纯文本路径保持现状
        if (payload.msgtype !== 'template_card' || !shouldFallbackToText(sendErr)) throw sendErr;
        return await this.sendTextFallback(
          wecomUserid,
          agentid,
          accessToken,
          { title: card.title, body: card.body, appid, page: linkTarget },
          sendErr,
        );
      }
    } catch (err) {
      const result = classifyWecomSendFailure(err);
      this.logger.warn(
        `企微应用消息发送未成功 touser=${wecomUserid} status=${result.status}: ${result.error ?? ''}`,
      );
      return result;
    }
  }

  /** template_card 被企微拒绝（如 90207 小程序 appid 未关联）时降级纯文本重发 */
  private async sendTextFallback(
    wecomUserid: string,
    agentid: number,
    accessToken: string,
    card: { title: string; body: string; appid: string; page: string },
    cardErr: unknown,
  ): Promise<WecomSendResult> {
    const errcode = extractWecomErrcode(cardErr);
    const cardMessage = cardErr instanceof Error ? cardErr.message : String(cardErr);
    this.logger.warn(
      `template_card 被拒（errcode=${errcode ?? 'unknown'}）appid=${card.appid || '无'} pagepath=${card.page || '无'}，已降级纯文本，请检查企微后台小程序关联/卡片配置 touser=${wecomUserid}: ${cardMessage}`,
    );
    const fallbackError = buildCardFallbackError({
      errcode,
      errmsg: cardMessage,
      appid: card.appid,
      page: card.page,
    });
    try {
      const payload = buildTextPayload({
        wecomUserid,
        agentid,
        title: card.title,
        body: card.body,
        page: card.page,
      });
      const result = await this.wecomApi.sendMessage(accessToken, payload);
      if (result && typeof result.errcode === 'number' && result.errcode !== 0) {
        throw new Error(`企业微信 API 错误: ${result.errmsg ?? ''} (errcode: ${result.errcode})`);
      }
      this.logger.warn(`企微应用消息已降级纯文本发送成功 touser=${wecomUserid}`);
      // 保留降级标记：status 仍 SENT（不自动重试），但 error 记录降级原因，管理端可识别并重试回卡片
      return { status: 'SENT', error: fallbackError };
    } catch (textErr) {
      const result = classifyWecomSendFailure(textErr);
      this.logger.warn(
        `企微应用消息纯文本降级也失败 touser=${wecomUserid} status=${result.status}: ${result.error ?? ''}`,
      );
      return result;
    }
  }
}
