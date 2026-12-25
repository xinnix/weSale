import type { SettingsService } from '../settings/settings.service';

// ============================================
// 通知模板注册表（2026-12-22 通知中心 P0，反哺自 meiliclub PR #99）
//
// bizType → 开关 setting key / 渠道 / 接收人类型 / 卡片模板与落地页生成。
// 本期注册两条 wesale 自有员工通知：
//   - STAFF.CONTENT_TASK_ASSIGNED：公域物料派发 → 负责发布人收到卡片（跳侧边栏物料页）
//   - STAFF.KF_ESCALATION：客服升级转人工/知会 → 目标顾问收到卡片或文本
// 代码内注册表（非 DB 模板）：文案/落地页客户端与服务端同源，二期可编辑模板另议。
// ============================================

export type NotifyChannel = 'WECOM_APP';
export type NotifyRecipientType = 'STAFF' | 'USER' | 'ADMIN';
export type NotifyBizType =
  | 'STAFF.CONTENT_TASK_ASSIGNED'
  | 'STAFF.KF_ESCALATION'
  | 'ACQUISITION.QUOTA_ALERT'
  | 'ACQUISITION.LINK_ALERT';

/**
 * 卡片跳转动作（通用化，对齐企微 template_card card_action）：
 *   - MINIAPP → card_action.type=2（appid + pagepath）
 *   - URL     → card_action.type=1（跳 H5 URL，wesale 员工落地为侧边栏 H5）
 */
export type NotifyCardLink =
  | { type: 'MINIAPP'; appid: string; page: string }
  | { type: 'URL'; url: string };

export interface NotifyCard {
  title: string;
  body: string;
  link?: NotifyCardLink;
  /** URL 卡片按钮文案（企微 textcard btntxt，≤4 汉字） */
  btnText?: string;
}

export interface NotifyCardContext {
  vars: Record<string, unknown>;
  settings: SettingsService;
}

export interface NotifyRuleDef {
  bizType: NotifyBizType;
  channel: NotifyChannel;
  recipientType: NotifyRecipientType;
  /** 开关 setting key（未设置/空值视为开启，仅显式 'false' 关闭） */
  enabledSettingKey: string;
  buildCard(ctx: NotifyCardContext): NotifyCard;
}

/** 开关读取：缺省 true，仅显式 'false' 关闭 */
export function resolveNotifyEnabled(settings: SettingsService, key: string): boolean {
  const raw = settings.get(key);
  if (raw === undefined || raw === '') return true;
  return raw !== 'false';
}

/** UTF-8 安全字节截断（企微 textcard title≤128B / description≤512B，超限整条拒绝） */
export function truncateUtf8Bytes(s: string, maxBytes: number): string {
  if (Buffer.byteLength(s, 'utf8') <= maxBytes) return s;
  let out = s;
  while (out.length > 1 && Buffer.byteLength(`${out}…`, 'utf8') > maxBytes) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function asString(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

export const NOTIFY_RULES: Record<NotifyBizType, NotifyRuleDef> = {
  'STAFF.CONTENT_TASK_ASSIGNED': {
    bizType: 'STAFF.CONTENT_TASK_ASSIGNED',
    channel: 'WECOM_APP',
    recipientType: 'STAFF',
    enabledSettingKey: 'NOTIFY_CONTENT_TASK_ASSIGNED_ENABLED',
    buildCard({ vars }) {
      const mainTitle = asString(vars.mainTitle).trim();
      const taskId = asString(vars.taskId);
      const serverUrl = asString(vars.serverUrl).replace(/\/+$/, '');
      const tail = '图片按序保存、文案一键复制';
      // textcard description 上限 512B：超长时砍主推标题行，保留链接与操作说明
      let body = mainTitle ? `《${mainTitle}》\n${tail}` : tail;
      if (Buffer.byteLength(body, 'utf8') > 512) body = tail;
      return {
        title: '小红书物料已派给你',
        body,
        link: taskId
          ? { type: 'URL', url: `${serverUrl}/sidebar/#/materials/${taskId}` }
          : undefined,
        btnText: '查看物料',
      };
    },
  },

  'STAFF.KF_ESCALATION': {
    bizType: 'STAFF.KF_ESCALATION',
    channel: 'WECOM_APP',
    recipientType: 'STAFF',
    // 沿用既有设置 key（KF_ESCALATION_NOTIFY_ENABLED，位于「微信客服 → 接待策略」组）
    enabledSettingKey: 'KF_ESCALATION_NOTIFY_ENABLED',
    buildCard({ vars, settings }) {
      const nickname = asString(vars.nickname).trim() || '微信客户';
      const reason = asString(vars.reason);
      const summary = asString(vars.summary).trim();
      const category = asString(vars.category).trim() || '客服';
      const externalUserId = asString(vars.externalUserId);
      const isNotify = vars.mode === 'NOTIFY';

      const sidebarUrl = settings.get('SIDEBAR_EXTERNAL_URL')?.trim();
      const template = settings.get('KF_ESCALATION_NOTIFY_TEMPLATE')?.trim();
      // 占位符统一填充（{{nickname}}/{{reason}}/{{summary}} 保留 + {{category}} 新增），卡片/文本两路径共用
      const fill = (s: string) =>
        s
          .replaceAll('{{nickname}}', nickname)
          .replaceAll('{{reason}}', reason)
          .replaceAll('{{summary}}', summary || '（未生成）')
          .replaceAll('{{category}}', category);

      // 知会模式（未转接待）与转接模式的通知文案区分：知会=跟进语义，转接=接管语义
      const titlePrefix = isNotify ? 'AI知会' : 'AI转人工';
      const titleVerb = isNotify ? '需您跟进' : '转接给您';

      if (sidebarUrl) {
        return {
          title: truncateUtf8Bytes(`【${titlePrefix}·${category}】${nickname}${titleVerb}`, 128),
          body: truncateUtf8Bytes(
            fill(template ?? '升级原因：{{reason}}\n诉求：{{summary}}\n请在「查看交接」中接手处理'),
            512,
          ),
          // auto=1：交接页鉴权完成后自动调 openEnterpriseChat（点卡片一步到聊天；失败由页内手动按钮兜底）
          link: {
            type: 'URL',
            url: `${sidebarUrl}#/handoff?externalUserId=${encodeURIComponent(externalUserId)}&auto=1`,
          },
          btnText: '查看交接',
        };
      }

      // 未配置侧边栏 H5 地址 → 纯文本降级（title/body 由 sender 拼成 '\n' 连接的单条文本）
      if (template) {
        return { title: fill(template), body: '' };
      }
      const lines = [
        isNotify
          ? `【顾问知会】客户 ${nickname} 需要您跟进（AI 继续接待中，请主动联系客户）`
          : `【AI 转人工】客户 ${nickname} 已转接给您`,
        `升级原因：${reason}`,
      ];
      if (summary) lines.push(`诉求摘要：${summary}`);
      lines.push('请在企微侧边栏「跟进」查看完整交接上下文');
      return { title: lines[0], body: lines.slice(1).join('\n') };
    },
  },

  // 获客助手告警（反哺自 meiliclub #127）：无侧边栏/小程序落地页，无 link → sender 发纯文本
  'ACQUISITION.QUOTA_ALERT': {
    bizType: 'ACQUISITION.QUOTA_ALERT',
    channel: 'WECOM_APP',
    recipientType: 'ADMIN',
    enabledSettingKey: 'NOTIFY_ACQUISITION_QUOTA_ENABLED',
    buildCard({ vars }) {
      return {
        title: asString(vars.title) || '获客助手额度告警',
        body: asString(vars.body),
      };
    },
  },

  'ACQUISITION.LINK_ALERT': {
    bizType: 'ACQUISITION.LINK_ALERT',
    channel: 'WECOM_APP',
    recipientType: 'ADMIN',
    enabledSettingKey: 'NOTIFY_ACQUISITION_LINK_ENABLED',
    buildCard({ vars }) {
      return {
        title: asString(vars.title) || '获客链接告警',
        body: asString(vars.body),
      };
    },
  },
};

export function getNotifyRule(bizType: string): NotifyRuleDef | undefined {
  return NOTIFY_RULES[bizType as NotifyBizType];
}
