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

/** 企微 message/send 纯文本（降级路径：无链接/无 URL 卡片时） */
export function buildTextPayload(params: {
  wecomUserid: string;
  agentid: number;
  title: string;
  body: string;
}): Record<string, unknown> {
  const content = params.body ? `${params.title}\n${params.body}` : params.title;
  return {
    touser: params.wecomUserid,
    msgtype: 'text',
    agentid: params.agentid,
    text: { content: truncateUtf8Bytes(content, 2048) },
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
  const errcodeMatch = message.match(/errcode:\s*(-?\d+)/i);
  const errcode = errcodeMatch ? Number(errcodeMatch[1]) : null;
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

      const accessToken = await this.wecomApi.getAccessToken(corpId, secret);
      const result = await this.wecomApi.sendMessage(accessToken, payload);
      // sendMessage 正常路径对 errcode≠0 已抛错；此处兜底 mock/兼容返回体
      if (result && typeof result.errcode === 'number' && result.errcode !== 0) {
        return classifyWecomSendFailure(
          new Error(`企业微信 API 错误: ${result.errmsg ?? ''} (errcode: ${result.errcode})`),
        );
      }
      return { status: 'SENT' };
    } catch (err) {
      const result = classifyWecomSendFailure(err);
      this.logger.warn(
        `企微应用消息发送未成功 touser=${wecomUserid} status=${result.status}: ${result.error ?? ''}`,
      );
      return result;
    }
  }
}
