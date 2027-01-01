import {
  AppstoreOutlined,
  ClearOutlined,
  CustomerServiceOutlined,
  RobotOutlined,
  SettingOutlined,
  ToolOutlined,
  WechatOutlined,
} from '@ant-design/icons';
import { type SettingDomain } from '@wesale/shared';

/**
 * 平台参数子页 Tab，按「生态/用途」分五域 + 配置总览与系统体检（默认落地页）：
 * - 配置总览与系统体检：系统体检（DB / Redis / 约束检查）+ 全部分组完成度与跳转入口
 * - 业务规则：运营口径（积分/画像/群发/自动化开关…）
 * - AI 参数与模型接入：LLM 接入管理 + 模型选择与 AI 行为
 * - 微信生态：小程序/支付/企微主应用/侧边栏的接入与凭据
 * - 客服接待：微信客服的接入凭据与接待策略/话术/合规/媒体回执
 * - 基础与存储：公网地址、文件存储
 * - 数据重置：清空业务数据（仅超管 + 服务端 DATA_RESET_ENABLED=true 时可用）
 *
 * Tab ↔ 配置域映射是唯一手工维护点；Tab 内分组清单从 SETTING_GROUPS 按 domain
 * 单源推导（catalog 加组时按其 domain 自动落 Tab，禁止在此硬编码组 key）。
 */
export const SETTINGS_TAB_ITEMS = [
  {
    key: 'overview',
    label: '配置总览与系统体检',
    icon: AppstoreOutlined,
    domains: null,
    extraPermissions: ['system:read'],
  },
  {
    key: 'rules',
    label: '业务规则',
    icon: ToolOutlined,
    domains: ['rules'],
    extraPermissions: [],
  },
  {
    key: 'ai',
    label: 'AI 参数与模型接入',
    icon: RobotOutlined,
    domains: ['ai'],
    extraPermissions: ['llmconfig:read'],
  },
  {
    key: 'wechat',
    label: '微信生态',
    icon: WechatOutlined,
    domains: ['channel'],
    extraPermissions: [],
  },
  // 客服接待 = kf 域：kf_access（接入凭据）+ kf_strategy/kf_reply/kf_compliance/kf_media（策略与话术）
  {
    key: 'kf',
    label: '客服接待',
    icon: CustomerServiceOutlined,
    domains: ['kf'],
    extraPermissions: [],
  },
  {
    key: 'base',
    label: '基础与存储',
    icon: SettingOutlined,
    domains: ['base'],
    extraPermissions: [],
  },
  {
    key: 'reset-data',
    label: '数据重置',
    icon: ClearOutlined,
    domains: null,
    extraPermissions: ['system:reset'],
    superAdminOnly: true,
  },
] as const satisfies ReadonlyArray<{
  key: string;
  label: string;
  icon: typeof AppstoreOutlined;
  domains: readonly SettingDomain[] | null;
  extraPermissions: readonly string[];
  superAdminOnly?: boolean;
}>;

/** Tab 内配置域集合，供 Tab 内分组推导与 Tab 级权限裁剪（总览页无域） */
export const TAB_DOMAINS: Record<string, SettingDomain[]> = Object.fromEntries(
  SETTINGS_TAB_ITEMS.filter(({ domains }) => domains !== null).map(({ key, domains }) => [
    key,
    [...domains],
  ]),
);

/** 旧 Tab key → 新 key（历史书签兼容：/settings/business → /settings/rules；/settings/system → /settings/overview） */
export const LEGACY_TAB_REDIRECT: Record<string, string> = {
  business: 'rules',
  system: 'overview',
};
