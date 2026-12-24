import { z } from 'zod';
import type { NavPermissionUser } from './admin-nav.js';

/**
 * 系统初始化设置引导（Setup Wizard）通用契约单一来源。
 *
 * 设计原则：
 * - 业务完成态 100% 由 API 按 SystemSetting / 关键表行数 / 就绪态实时派生，不落库；
 * - 仅 UX 确认/跳过态存 SystemSetting 单条 JSON key（SETUP_WIZARD_STATE），零新表零迁移；
 * - 内置 4 个通用核心阶段：底座与公网入口 / 微信生态与员工基础 / 支付与收款 / AI 接入与开业冷启动；
 * - 行业扩展通过 `composeSetupSteps` / `composeSetupStages` / `composeSetupWizard` 声明式注入，
 *   底座不包含任何行业定制内容；
 * - 主动外呼探针只在显式点击 runSetupProbe 时执行，被动 setupStatus 不触达外部。
 */

/** UX 状态 JSON 的 SystemSetting key（不入 settings 目录，由 setup 模块直接读写） */
export const SETUP_WIZARD_STATE_KEY = 'SETUP_WIZARD_STATE';

// ============================================
// 状态与阶段/步骤定义
// ============================================

export const SetupStepStatusSchema = z.enum([
  'ready',
  'pending',
  'blocked',
  'probe_failed',
  'manual_pending',
  'skipped',
]);
export type SetupStepStatus = z.infer<typeof SetupStepStatusSchema>;

export const SetupStageStatusSchema = z.enum([
  'locked',
  'complete',
  'blocked',
  'probe_failed',
  'manual_pending',
  'in_progress',
  'pending',
  'skipped',
]);
export type SetupStageStatus = z.infer<typeof SetupStageStatusSchema>;

/** 底座内置的 4 个核心阶段 key（扩展阶段可使用任意字符串 key） */
export const SETUP_STAGE_KEYS = ['foundation', 'wecom_miniapp', 'payment', 'ai_launch'] as const;
export type BuiltinSetupStageKey = (typeof SETUP_STAGE_KEYS)[number];
/** 阶段 key：内置字面量 + 扩展阶段自定义字符串（保留字面量自动补全） */
export type SetupStageKey = BuiltinSetupStageKey | (string & {});

/**
 * 步骤内直填字段的分支标记：
 *   common  = 任意支付模式下都显示/校验
 *   direct  = 直连模式（WX_PAY_MODE=direct）专用
 *   partner = 服务商模式（WX_PAY_MODE=partner）专用
 * 消费方可扩展任意自定义分支字符串。
 */
export type SetupFieldBranch = 'common' | 'direct' | 'partner' | (string & {});

export interface SetupStepFieldDef {
  key: string;
  /** 所属平台参数分组 key（见 SETTING_GROUPS） */
  group: string;
  /** 支付等互斥分支字段：仅对应分支显示/校验；common 恒显；缺省恒显 */
  branch?: SetupFieldBranch;
}

/** 一个初始化步骤的静态定义（被动派生逻辑在 API 按 readiness 注册表执行） */
export interface SetupStepDef {
  key: string;
  stage: SetupStageKey;
  title: string;
  /** 阶段进度树一行摘要 */
  summary: string;
  /** 解锁什么 */
  unlocks: string;
  /** 不配会怎样 */
  risk: string;
  /** 是否核心必填步骤（false = 可选/指示灯，不阻断阶段完成） */
  required: boolean;
  /** 人工外部后台确认步骤（走 confirmSetupStep） */
  manual?: boolean;
  /** 可跳过（仅 required=false 步骤允许 skip） */
  skippable?: boolean;
  /** 前置步骤 key（同阶段/跨阶段；阶段依赖之外再细化的线性 DAG） */
  dependsOn: string[];
  /**
   * 被动派生就绪逻辑的注册 key（API setup-status 的 evaluator 名）。
   * 缺省 = step.key；扩展覆写步骤时可指向自定义 evaluator 以替换内置就绪逻辑。
   */
  readiness?: string;
  /** 页内直填的设置字段 */
  fields?: SetupStepFieldDef[];
  /** 跳转现有业务页（Admin 会在带 from=setup 时显示返回引导条） */
  actionPath?: string;
  /** 主动探针 key 列表（仅在 runSetupProbe 显式执行） */
  probes?: string[];
  /** 人工核对清单 */
  manualItems?: string[];
  /** 人工核对红字警示 */
  manualWarning?: string;
  /** 额外提示（如需重启 API） */
  note?: string;
  /** 步骤可见性权限裁剪（缺省不限制；null = 登录即可见；string[] = 任一命中） */
  permission?: string | string[] | null;
  /** 依赖实例级模块开关（未开启时该步骤在引导页隐藏） */
  module?: string;
}

export interface SetupStageDef {
  key: SetupStageKey;
  /** 展示序号（组合器会按最终顺序重排为 0..n） */
  index?: number;
  title: string;
  description: string;
  /** 核心阶段（false = 按需扩展，默认折叠且不计入 x/4） */
  core: boolean;
  dependsOn: SetupStageKey[];
  /** 新增阶段时的插入锚点：插入到指定阶段 key 之后（成员） */
  after?: string;
  /** 阶段可见性权限裁剪（缺省不限制） */
  permission?: string | string[] | null;
  /** 依赖实例级模块开关（未开启时该阶段在引导页隐藏） */
  module?: string;
}

// ============================================
// 底座内置 4 个核心阶段
// ============================================

export const SETUP_STAGES: readonly SetupStageDef[] = [
  {
    key: 'foundation',
    index: 0,
    title: '底座与公网入口',
    description: '数据库 / Redis 连通、超管账号、公网 API 地址与小程序基础配置',
    core: true,
    dependsOn: [],
  },
  {
    key: 'wecom_miniapp',
    index: 1,
    title: '微信生态与员工基础',
    description: '小程序凭据探测、企微自建应用凭据与根部门探测、员工同步及企微后台人工核对项',
    core: true,
    dependsOn: ['foundation'],
  },
  {
    key: 'payment',
    index: 2,
    title: '支付与收款',
    description: '按 WX_PAY_MODE 配置支付凭据（直连 / 服务商），校验 AppID 一致性与私钥可解析',
    core: true,
    dependsOn: ['foundation'],
  },
  {
    key: 'ai_launch',
    index: 3,
    title: 'AI 接入与开业冷启动',
    description: 'LLM 默认接入与最小对话冒烟、开业基础数据与加好友欢迎语配置',
    core: true,
    dependsOn: ['foundation'],
  },
];

// ============================================
// 底座内置步骤（全部通用，零行业定制）
// ============================================

export const SETUP_STEPS: readonly SetupStepDef[] = [
  // ─── 0 底座与公网入口 ───
  {
    key: 'foundation.infra',
    stage: 'foundation',
    title: '数据库与 Redis 连通',
    summary: 'DB / Redis 连通性',
    unlocks: '系统可持久化数据，分布式锁、Redis 缓存与限流可用',
    risk: '数据库不可达时 API 无法启动；Redis 不可用会导致支付锁、客服会话与限流异常',
    required: true,
    dependsOn: [],
  },
  {
    key: 'foundation.super_admin',
    stage: 'foundation',
    title: '超级管理员账号',
    summary: '至少 1 个启用中的超管',
    unlocks: '可进入管理后台并授权其他角色',
    risk: '没有启用中的超管将无人能配置后续步骤',
    required: true,
    dependsOn: [],
  },
  {
    key: 'foundation.public_url',
    stage: 'foundation',
    title: '公网 API 地址',
    summary: 'PUBLIC_API_URL（https，非 localhost）',
    unlocks: '微信回调、JS-SDK 签名、支付回调与派生回调地址可用',
    risk: '未配置或非 https 时，小程序登录、支付回调与企微回调全部失败',
    required: true,
    dependsOn: [],
    fields: [{ key: 'PUBLIC_API_URL', group: 'base' }],
  },
  {
    key: 'foundation.miniapp_basic',
    stage: 'foundation',
    title: '小程序基础配置',
    summary: 'WX_APP_ID / WX_APP_SECRET',
    unlocks: '小程序登录、支付调起与订阅消息可用',
    risk: '未配置时小程序无法登录、无法调起支付',
    required: true,
    dependsOn: [],
    fields: [
      { key: 'WX_APP_ID', group: 'miniapp' },
      { key: 'WX_APP_SECRET', group: 'miniapp' },
    ],
  },

  // ─── 1 微信生态与员工基础 ───
  {
    key: 'miniapp.access',
    stage: 'wecom_miniapp',
    title: '小程序凭据探测（access_token）',
    summary: 'WX_APP_ID / WX_APP_SECRET 探测可用',
    unlocks: '确认小程序凭据可换取 access_token，后续登录/支付/订阅消息链路可用',
    risk: '凭据错误或 IP 白名单未放行时，小程序登录与支付全部失败',
    required: true,
    dependsOn: ['foundation.miniapp_basic'],
    probes: ['miniapp.token'],
  },
  {
    key: 'wecom.access',
    stage: 'wecom_miniapp',
    title: '企微自建应用凭据与组织探测',
    summary: 'gettoken + 根部门部门数 > 0',
    unlocks: '企微通讯录同步、员工管理、活码与消息推送可用',
    risk: '凭据错误 / 可信 IP 未配置 / 可见范围为空时，员工同步与消息推送全部失败',
    required: true,
    dependsOn: ['foundation.miniapp_basic'],
    probes: ['wecom.org'],
    fields: [
      { key: 'WX_WORK_CORP_ID', group: 'wecom' },
      { key: 'WX_WORK_SECRET', group: 'wecom' },
      { key: 'WX_WORK_AGENT_ID', group: 'wecom' },
      { key: 'WX_WORK_CALLBACK_TOKEN', group: 'wecom' },
      { key: 'WX_WORK_CALLBACK_AES_KEY', group: 'wecom' },
      { key: 'WX_WORK_STAFF_DEPARTMENT_ID', group: 'wecom' },
    ],
  },
  {
    key: 'wecom.manual',
    stage: 'wecom_miniapp',
    title: '企微 / 小程序后台人工核对',
    summary: '合法域名、可见范围、统一回调、手机号权限',
    unlocks: '确保微信侧后台配置与本地参数一致，避免回调失败与消息不可达',
    risk: '任一项未配置都会造成「参数正确但线上不可用」的隐蔽故障',
    required: true,
    manual: true,
    dependsOn: ['wecom.access'],
    manualItems: [
      '小程序后台 → 开发管理 → 开发设置 → 服务器域名：request / uploadFile / downloadFile 合法域名已加入公网 API 域名（https）',
      '企微后台 → 应用管理 → 自建应用：可见范围已包含全部员工（否则通讯录同步与消息不可达）',
      '企微后台 → 自建应用 → 接收消息：API 接收 URL 已统一为 https://<PUBLIC_API_URL>/api/wecom/callback，并勾选「微信客服消息和事件」',
      '企微后台 → 通讯录 → 成员字段：已开放「手机号」读取权限（管理员后台确认）',
      '企微后台 → 应用管理 → 微信客服：已授权自建应用并绑定客服账号（启用微信客服时必配）',
    ],
  },
  {
    key: 'wecom.employees',
    stage: 'wecom_miniapp',
    title: '企微员工同步',
    summary: 'Employee 在职员工数 > 0',
    unlocks: '员工可用于侧边栏登录、客户归属分配与销售任务派单',
    risk: '无在职员工时，侧边栏无人可登录、客户无归属顾问可选',
    required: true,
    dependsOn: ['wecom.access'],
    actionPath: '/employees?from=setup',
  },

  // ─── 2 支付与收款 ───
  {
    key: 'payment.credentials',
    stage: 'payment',
    title: '支付模式与凭据',
    summary: '按 WX_PAY_MODE 校验所选分支必填项、AppID 一致性与私钥解析',
    unlocks: '小程序 JSAPI 下单、退款与支付回调验签可用',
    risk: '凭据缺失、AppID 不一致或私钥无法解析时，下单/退款直接失败',
    required: true,
    dependsOn: ['foundation.public_url'],
    probes: ['payment.private_key'],
    fields: [
      { key: 'WX_PAY_MODE', group: 'wepay', branch: 'common' },
      { key: 'WX_PAY_APP_ID', group: 'wepay', branch: 'common' },
      { key: 'WX_PAY_MCH_ID', group: 'wepay', branch: 'direct' },
      { key: 'WX_PAY_API_KEY', group: 'wepay', branch: 'direct' },
      { key: 'WX_PAY_SERIAL_NO', group: 'wepay', branch: 'direct' },
      { key: 'WX_PAY_PRIVATE_KEY_PEM', group: 'wepay', branch: 'direct' },
      { key: 'WX_PAY_PUBLIC_KEY_ID', group: 'wepay', branch: 'direct' },
      { key: 'WX_PAY_PUBLIC_KEY_PEM', group: 'wepay', branch: 'direct' },
      { key: 'WX_PAY_PRIVATE_KEY_PATH', group: 'wepay', branch: 'direct' },
      { key: 'WX_PAY_PUBLIC_KEY_PATH', group: 'wepay', branch: 'direct' },
      // 服务商模式（branch=partner）字段：由接入方在平台参数/扩展中补充对应配置项
      { key: 'WX_PAY_SUB_MCH_ID', group: 'wepay', branch: 'partner' },
      { key: 'WX_PAY_SUB_APP_ID', group: 'wepay', branch: 'partner' },
      { key: 'WX_PAY_SP_MCH_ID', group: 'wepay', branch: 'partner' },
      { key: 'WX_PAY_SP_API_KEY', group: 'wepay', branch: 'partner' },
      { key: 'WX_PAY_SP_SERIAL_NO', group: 'wepay', branch: 'partner' },
      { key: 'WX_PAY_SP_PRIVATE_KEY_PEM', group: 'wepay', branch: 'partner' },
      { key: 'WX_PAY_SP_PRIVATE_KEY_PATH', group: 'wepay', branch: 'partner' },
      { key: 'WX_PAY_SP_PUBLIC_KEY_ID', group: 'wepay', branch: 'partner' },
      { key: 'WX_PAY_SP_PUBLIC_KEY_PEM', group: 'wepay', branch: 'partner' },
      { key: 'WX_PAY_SP_PUBLIC_KEY_PATH', group: 'wepay', branch: 'partner' },
    ],
  },
  {
    key: 'payment.manual',
    stage: 'payment',
    title: '商户平台人工核对',
    summary: '商户号绑 AppID / APIv3 协议 / 证书与回调',
    unlocks: '确保微信商户平台侧配置与本地凭据匹配，支付与退款可真实走通',
    risk: '未绑定 AppID 或未开通 APIv3 协议时，下单会报签名/权限错误',
    required: true,
    manual: true,
    dependsOn: ['payment.credentials'],
    manualItems: [
      '微信商户平台 → 产品中心 → AppID 账号管理：商户号已绑定小程序 AppID（与 WX_APP_ID 一致）',
      '微信商户平台 → 账户中心 → API 安全：已设置 APIv3 密钥并开通 APIv3 协议',
      '已上传商户 API 证书（apiclient_cert.pem / apiclient_key.pem）并把序列号填入 WX_PAY_SERIAL_NO',
      '已下载微信支付公钥并填入 WX_PAY_PUBLIC_KEY_ID / PEM（或平台证书）',
      '支付回调地址公网可达：https://<PUBLIC_API_URL>/api/payments/wechat/callback',
    ],
  },

  // ─── 3 AI 接入与开业冷启动 ───
  {
    key: 'ai.llm',
    stage: 'ai_launch',
    title: 'LLM 默认接入与最小对话冒烟',
    summary: '默认 LlmConfig 就绪，可列出模型并完成最小对话',
    unlocks: '客服自动接待、侧边栏 Copilot、内容生成等 AI 场景可用',
    risk: '未配置或接入停用时，所有 AI 能力不可用（自动回复退化为人工/模板）',
    required: true,
    dependsOn: [],
    probes: ['ai.models', 'ai.chat'],
    fields: [{ key: 'LLM_DEFAULT_CONFIG_ID', group: 'llm' }],
    actionPath: '/settings/ai?from=setup',
  },
  {
    key: 'launch.catalog',
    stage: 'ai_launch',
    title: '开业基础数据',
    summary: '至少 1 个上架商品 / 启用会员等级 / 启用兑换卡模板',
    unlocks: '小程序可展示并售卖商品，会员成长与兑换卡核销可用',
    risk: '缺少上架商品/等级/兑换卡时，小程序首页与营销转化链路为空',
    required: true,
    dependsOn: [],
    actionPath: '/products?from=setup',
  },
  {
    key: 'launch.welcome',
    stage: 'ai_launch',
    title: '加好友欢迎语与默认欢迎礼',
    summary: '欢迎语文案或默认欢迎礼已配置',
    unlocks: '顾客加企微好友后收到欢迎语与默认欢迎礼',
    risk: '未配置时仍走内置默认文案且无默认欢迎礼，转化触点较弱',
    required: true,
    dependsOn: [],
    actionPath: '/live-codes?tab=welcome&from=setup',
  },
];

export const SETUP_STEP_KEYS = SETUP_STEPS.map((s) => s.key);

/**
 * 初始化引导页准入权限（超管恒可进入；其余任一命中即可）：
 * 页面导航、后端 setup 三个接口、admin-nav 守卫共用同一清单。
 */
export const SETUP_ACCESS_PERMISSIONS = [
  'system:read',
  'setting:base:read',
  'setting:channel:read',
  'setting:ai:read',
  'setting:kf:read',
  'setting:rules:read',
  'llmconfig:read',
  'employee:read',
] as const;

// ============================================
// 主动探针：错误码修复指引 + 展示标签
// ============================================

/** 通用探针错误码修复指引（消费方可通过扩展 probeErrorHints 追加/覆写） */
export const SETUP_PROBE_ERROR_HINTS: Record<string, string> = {
  WECOM_NOT_CONFIGURED: '企微凭据未配置：请先填写并保存 WX_WORK_CORP_ID / WX_WORK_SECRET 等',
  WECOM_GETTOKEN_FAILED:
    '企微 gettoken 失败：常见为 CorpID/Secret 错误（40001/40013）、服务器 IP 未加入自建应用「企业可信 IP」（60020）、接口无权限（48002）',
  WECOM_DEPARTMENTS_EMPTY:
    '企微根部门下没有可见部门：请检查自建应用可见范围与 WX_WORK_STAFF_DEPARTMENT_ID',
  WECOM_ERRCODE_40013: '无效的 CorpID：核对 WX_WORK_CORP_ID',
  WECOM_ERRCODE_40001: '无效的 Secret：核对 WX_WORK_SECRET 是否被重置',
  WECOM_ERRCODE_60020:
    '服务器 IP 不在企微可信 IP 白名单：到企微后台自建应用「企业可信 IP」添加服务器出口 IP',
  WECOM_ERRCODE_48002: '企微接口无权限：检查自建应用可见范围与通讯录权限',
  MINIAPP_NOT_CONFIGURED: '小程序凭据未配置：请先填写并保存 WX_APP_ID / WX_APP_SECRET',
  MINIAPP_TOKEN_FAILED:
    '小程序 access_token 获取失败：常见为 AppID/Secret 错误（40125）、IP 白名单未放行（40164）',
  LLM_NOT_READY:
    'LLM 默认接入未就绪：请到「系统设置 → 平台参数 → AI 参数与模型接入」添加启用的 LLM 接入并在本步选择',
  LLM_MODELS_FAILED: '模型列表拉取失败：检查 apiUrl 是否可达（勿填 localhost）、apiKey 是否正确',
  LLM_CHAT_FAILED: '最小对话冒烟失败：检查模型名、apiKey 余额与上下文长度限制',
  PAY_PRIVATE_KEY_INVALID:
    '支付商户私钥无法解析：请检查 WX_PAY_PRIVATE_KEY_PEM 是否为合法 PEM（-----BEGIN PRIVATE KEY-----），或 WX_PAY_PRIVATE_KEY_PATH 指向的文件是否可读',
  UNKNOWN_PROBE: '未知探针 key：请刷新管理端页面后重试',
  UNKNOWN: '未知错误：请查看 API 日志定位（探针已记录原始错误）',
};

/** 主动探针中文名（消费方可通过扩展 probeLabels 追加/覆写） */
export const SETUP_PROBE_LABELS: Record<string, string> = {
  'miniapp.token': '小程序 access_token 可用性',
  'wecom.org': '企微 gettoken + 根部门部门数',
  'ai.models': 'LLM 模型列表（/models）',
  'ai.chat': 'LLM 最小对话冒烟',
  'payment.private_key': '支付商户私钥解析',
};

/** 后端 metrics 字段中文标签（消费方可通过扩展 metricLabels 追加/覆写） */
export const SETUP_METRIC_LABELS: Record<string, string> = {
  databaseOk: '数据库连通',
  databaseMessage: '数据库详情',
  redisOk: 'Redis 连通',
  redisMessage: 'Redis 详情',
  superAdminCount: '超管数量',
  publicApiUrl: '公网 API 地址',
  serverUrl: '文件访问地址前缀',
  appId: 'AppID',
  appSecretConfigured: 'AppSecret 已配置',
  corpId: '企微 CorpID',
  staffDeptId: '销售部门 ID',
  wecomDeptCount: '企微部门数',
  employeeActiveCount: '在职员工数',
  payMode: '支付模式',
  missing: '缺失项',
  appIdMatch: '支付 AppID 与小程序一致',
  privateKeyConfigured: '私钥已配置',
  privateKeyOk: '私钥解析通过',
  privateKeyMessage: '私钥校验说明',
  defaultConfigId: '默认接入配置 ID',
  defaultConfigName: '默认接入配置名',
  defaultConfigHost: '默认接入地址',
  defaultConfigEnabled: '默认接入已启用',
  readySource: '就绪来源',
  activeProductCount: '上架商品数',
  activeLevelCount: '启用会员等级数',
  activeCouponTemplateCount: '启用兑换卡模板数',
  welcomeTextConfigured: '欢迎语文案已配置',
  welcomeDefaultCardConfigured: '默认欢迎礼已配置',
  thresholdPct: '阈值(%)',
};

export const getSetupProbeErrorHint = (
  code: string | null | undefined,
  hints: Readonly<Record<string, string>> = SETUP_PROBE_ERROR_HINTS,
): string | undefined => {
  if (!code) return undefined;
  return hints[code];
};

// ============================================
// 权限 / 模块可见性（与 admin-nav / enabledModules 体系一致）
// ============================================

export interface SetupAccessUser {
  permissions?: string[];
  roles?: Array<{ slug?: string; role?: { slug?: string } } | null> | null;
}

export type SetupAccessOptions = {
  /** 实例级模块开关集合（与 admin-nav parseEnabledModules 一致） */
  enabledModules?: ReadonlySet<string>;
  /** 该入口依赖的模块开关 key（未开启时不可访问，对 super_admin 同样生效） */
  requiredModule?: string;
  /** 覆盖准入权限清单（缺省使用 SETUP_ACCESS_PERMISSIONS，或复合向导自身的合并清单） */
  permissions?: readonly string[];
};

const isSetupSuperAdmin = (user?: SetupAccessUser | null): boolean =>
  Boolean(user?.roles?.some((r) => r?.slug === 'super_admin' || r?.role?.slug === 'super_admin'));

const hasAnyPermission = (
  user: SetupAccessUser | null | undefined,
  permission: string | string[] | null | undefined,
): boolean => {
  if (permission === undefined || permission === null) return true;
  if (isSetupSuperAdmin(user)) return true;
  const owned = user?.permissions ?? [];
  return Array.isArray(permission)
    ? permission.some((p) => owned.includes(p))
    : owned.includes(permission);
};

/** 步骤/阶段可见性：模块开关（对超管同样生效）+ 权限裁剪 */
export const canSeeSetupItem = (
  item: { permission?: string | string[] | null; module?: string },
  user?: SetupAccessUser | null,
  enabledModules?: ReadonlySet<string>,
): boolean => {
  if (enabledModules !== undefined && item.module && !enabledModules.has(item.module)) {
    return false;
  }
  return hasAnyPermission(user, item.permission);
};

/** 是否可进入初始化引导（纯函数，前后端共用） */
export const canAccessSetup = (
  user?: SetupAccessUser | null,
  options?: SetupAccessOptions,
): boolean => {
  if (!user) return false;
  if (
    options?.enabledModules !== undefined &&
    options.requiredModule &&
    !options.enabledModules.has(options.requiredModule)
  ) {
    return false;
  }
  if (isSetupSuperAdmin(user)) return true;
  const owned = new Set(user.permissions ?? []);
  const permissions = options?.permissions ?? SETUP_ACCESS_PERMISSIONS;
  return permissions.some((p) => owned.has(p));
};

export const getSetupStepDef = (
  key: string,
  steps: readonly SetupStepDef[] = SETUP_STEPS,
): SetupStepDef | undefined => steps.find((s) => s.key === key);

export const getSetupStageDef = (
  key: string,
  stages: readonly SetupStageDef[] = SETUP_STAGES,
): SetupStageDef | undefined => stages.find((s) => s.key === key);

// ============================================
// 声明式组合器（消费方注入扩展阶段/步骤、覆写字段与就绪逻辑）
// ============================================

export interface SetupWizardExtension {
  /** 扩展阶段：命中已有 key 则原地覆写，否则按 key 追加（可用 after 指定插入位置） */
  stages?: readonly SetupStageDef[];
  /** 扩展步骤：命中已有 key 则替换，否则追加到末尾 */
  steps?: readonly SetupStepDef[];
  /** 局部覆写已有步骤字段（含 readiness 以替换内置就绪逻辑） */
  overrideSteps?: Readonly<Record<string, Partial<Omit<SetupStepDef, 'key'>>>>;
  /** 局部覆写已有阶段字段 */
  overrideStages?: Readonly<Record<string, Partial<Omit<SetupStageDef, 'key'>>>>;
  removeSteps?: readonly string[];
  removeStages?: readonly string[];
  /** 追加准入权限（并入 SETUP_ACCESS_PERMISSIONS） */
  accessPermissions?: readonly string[];
  /** 追加/覆写探针错误码修复指引 */
  probeErrorHints?: Readonly<Record<string, string>>;
  /** 追加/覆写探针中文名 */
  probeLabels?: Readonly<Record<string, string>>;
  /** 追加/覆写 metrics 中文标签 */
  metricLabels?: Readonly<Record<string, string>>;
}

const cloneStepDef = (def: SetupStepDef): SetupStepDef => ({
  ...def,
  dependsOn: [...def.dependsOn],
  ...(def.fields ? { fields: def.fields.map((f) => ({ ...f })) } : {}),
  ...(def.probes ? { probes: [...def.probes] } : {}),
  ...(def.manualItems ? { manualItems: [...def.manualItems] } : {}),
  ...(Array.isArray(def.permission) ? { permission: [...def.permission] } : {}),
});

const cloneStageDef = (def: SetupStageDef): SetupStageDef => ({
  ...def,
  dependsOn: [...def.dependsOn],
  ...(Array.isArray(def.permission) ? { permission: [...def.permission] } : {}),
});

const normalizeExtensions = (
  extensions?: SetupWizardExtension | readonly SetupWizardExtension[],
): SetupWizardExtension[] => {
  if (!extensions) return [];
  return Array.isArray(extensions)
    ? [...(extensions as readonly SetupWizardExtension[])]
    : [extensions as SetupWizardExtension];
};

/**
 * 声明式组合初始化步骤（纯函数，不修改入参）：
 * 按扩展顺序依次应用 removeSteps → overrideSteps → steps（替换/追加）。
 */
export const composeSetupSteps = (
  baseSteps: readonly SetupStepDef[] = SETUP_STEPS,
  extensions?: SetupWizardExtension | readonly SetupWizardExtension[],
): SetupStepDef[] => {
  let result = baseSteps.map(cloneStepDef);

  for (const ext of normalizeExtensions(extensions)) {
    if (ext.removeSteps?.length) {
      const removed = new Set(ext.removeSteps);
      result = result.filter((s) => !removed.has(s.key));
    }

    if (ext.overrideSteps) {
      result = result.map((step) => {
        const patch = ext.overrideSteps![step.key];
        if (!patch) return step;
        return cloneStepDef({ ...step, ...patch, key: step.key });
      });
    }

    if (ext.steps?.length) {
      for (const step of ext.steps) {
        const cloned = cloneStepDef(step);
        const idx = result.findIndex((s) => s.key === cloned.key);
        if (idx >= 0) result[idx] = cloned;
        else result.push(cloned);
      }
    }
  }

  return result;
};

/**
 * 声明式组合初始化阶段（纯函数，不修改入参）：
 * 按扩展顺序应用 removeStages → overrideStages → stages（命中 key 覆写；新阶段按 after 插入或追加）。
 */
export const composeSetupStages = (
  baseStages: readonly SetupStageDef[] = SETUP_STAGES,
  extensions?: SetupWizardExtension | readonly SetupWizardExtension[],
): SetupStageDef[] => {
  let result = baseStages.map(cloneStageDef);

  for (const ext of normalizeExtensions(extensions)) {
    if (ext.removeStages?.length) {
      const removed = new Set(ext.removeStages);
      result = result.filter((s) => !removed.has(s.key));
    }

    if (ext.overrideStages) {
      result = result.map((stage) => {
        const patch = ext.overrideStages![stage.key];
        if (!patch) return stage;
        return cloneStageDef({ ...stage, ...patch, key: stage.key });
      });
    }

    if (ext.stages?.length) {
      for (const stage of ext.stages) {
        const cloned = cloneStageDef(stage);
        const idx = result.findIndex((s) => s.key === cloned.key);
        if (idx >= 0) {
          result[idx] = cloned;
          continue;
        }
        if (cloned.after) {
          const anchorIdx = result.findIndex((s) => s.key === cloned.after);
          if (anchorIdx >= 0) {
            result.splice(anchorIdx + 1, 0, cloned);
            continue;
          }
        }
        result.push(cloned);
      }
    }
  }

  return result.map((stage, idx) => ({ ...stage, index: idx }));
};

export interface SetupWizardView {
  stages: readonly SetupStageDef[];
  steps: readonly SetupStepDef[];
  accessPermissions: readonly string[];
  probeErrorHints: Readonly<Record<string, string>>;
  probeLabels: Readonly<Record<string, string>>;
  metricLabels: Readonly<Record<string, string>>;
  coreStageTotal: number;
  getStep(key: string): SetupStepDef | undefined;
  getStage(key: string): SetupStageDef | undefined;
  getProbeErrorHint(code: string | null | undefined): string | undefined;
  getProbeLabel(key: string): string;
  getMetricLabel(key: string): string;
  canAccess(
    user?: SetupAccessUser | null,
    options?: Omit<SetupAccessOptions, 'permissions'>,
  ): boolean;
  canSeeStep(
    step: Pick<SetupStepDef, 'permission' | 'module'>,
    user?: SetupAccessUser | null,
    enabledModules?: ReadonlySet<string>,
  ): boolean;
  canSeeStage(
    stage: Pick<SetupStageDef, 'permission' | 'module'>,
    user?: SetupAccessUser | null,
    enabledModules?: ReadonlySet<string>,
  ): boolean;
}

export interface ComposeSetupWizardBase {
  stages?: readonly SetupStageDef[];
  steps?: readonly SetupStepDef[];
  accessPermissions?: readonly string[];
  probeErrorHints?: Readonly<Record<string, string>>;
  probeLabels?: Readonly<Record<string, string>>;
  metricLabels?: Readonly<Record<string, string>>;
}

const mergeRecord = (
  base: Readonly<Record<string, string>>,
  extensions: readonly SetupWizardExtension[],
  pick: (ext: SetupWizardExtension) => Readonly<Record<string, string>> | undefined,
): Record<string, string> => {
  const merged: Record<string, string> = { ...base };
  for (const ext of extensions) {
    const extra = pick(ext);
    if (extra) Object.assign(merged, extra);
  }
  return merged;
};

/** 声明式组合完整引导向导：阶段 + 步骤 + 准入权限 + 标签/修复指引 */
export const composeSetupWizard = (
  extensions?: SetupWizardExtension | readonly SetupWizardExtension[],
  base?: ComposeSetupWizardBase,
): SetupWizardView => {
  const list = normalizeExtensions(extensions);
  const stages = composeSetupStages(base?.stages ?? SETUP_STAGES, list);
  const stageKeys = new Set(stages.map((s) => s.key));
  // 阶段被移除时，其步骤一并剔除，避免出现孤儿步骤
  const steps = composeSetupSteps(base?.steps ?? SETUP_STEPS, list).filter((s) =>
    stageKeys.has(s.stage),
  );

  const permissionList: string[] = [...(base?.accessPermissions ?? SETUP_ACCESS_PERMISSIONS)];
  for (const ext of list) {
    for (const p of ext.accessPermissions ?? []) {
      if (!permissionList.includes(p)) permissionList.push(p);
    }
  }

  const probeErrorHints = mergeRecord(
    base?.probeErrorHints ?? SETUP_PROBE_ERROR_HINTS,
    list,
    (e) => e.probeErrorHints,
  );
  const probeLabels = mergeRecord(
    base?.probeLabels ?? SETUP_PROBE_LABELS,
    list,
    (e) => e.probeLabels,
  );
  const metricLabels = mergeRecord(
    base?.metricLabels ?? SETUP_METRIC_LABELS,
    list,
    (e) => e.metricLabels,
  );

  const stepByKey = new Map(steps.map((s) => [s.key, s]));
  const stageByKey = new Map(stages.map((s) => [s.key, s]));

  return {
    stages,
    steps,
    accessPermissions: permissionList,
    probeErrorHints,
    probeLabels,
    metricLabels,
    coreStageTotal: stages.filter((s) => s.core).length,
    getStep: (key) => stepByKey.get(key),
    getStage: (key) => stageByKey.get(key),
    getProbeErrorHint: (code) => getSetupProbeErrorHint(code, probeErrorHints),
    getProbeLabel: (key) => probeLabels[key] ?? key,
    getMetricLabel: (key) => metricLabels[key] ?? key,
    canAccess: (user, options) => canAccessSetup(user, { ...options, permissions: permissionList }),
    canSeeStep: (step, user, enabledModules) => canSeeSetupItem(step, user, enabledModules),
    canSeeStage: (stage, user, enabledModules) => canSeeSetupItem(stage, user, enabledModules),
  };
};

/** 底座默认向导视图（未注入任何扩展） */
export const DEFAULT_SETUP_WIZARD: SetupWizardView = composeSetupWizard();

// ============================================
// UX 状态（SETUP_WIZARD_STATE 单条 JSON）
// ============================================

const SetupStampSchema = z.object({
  at: z.string(),
  byId: z.string().nullable().optional(),
  /** 人工确认时的备注 */
  note: z.string().max(500).nullable().optional(),
});

export const SetupWizardStateSchema = z.object({
  /** 全部核心阶段完成后用户确认「完成初始化」的时间 */
  completedAt: z.string().nullable().optional(),
  completedById: z.string().nullable().optional(),
  /** 人工确认步骤：stepKey → 确认戳 */
  manualConfirmed: z.record(z.string(), SetupStampSchema).optional().default({}),
  /** 跳过步骤：stepKey → 跳过戳（仅 required=false 且 skippable 步骤） */
  skipped: z.record(z.string(), SetupStampSchema).optional().default({}),
  updatedAt: z.string().nullable().optional(),
});
export type SetupWizardState = z.infer<typeof SetupWizardStateSchema>;

export const SetupConfirmActionSchema = z.enum(['confirm_manual', 'skip', 'unskip', 'complete']);
export type SetupConfirmAction = z.infer<typeof SetupConfirmActionSchema>;

export const SetupRunProbeInputSchema = z.object({
  stepKey: z.string().min(1),
  probeKey: z.string().min(1).optional(),
});
export type SetupRunProbeInput = z.infer<typeof SetupRunProbeInputSchema>;

export const SetupConfirmStepInputSchema = z.object({
  stepKey: z.string().min(1).optional(),
  action: SetupConfirmActionSchema,
});
export type SetupConfirmStepInput = z.infer<typeof SetupConfirmStepInputSchema>;

export const parseSetupWizardState = (raw: string | null | undefined): SetupWizardState => {
  if (!raw) return { manualConfirmed: {}, skipped: {} };
  try {
    const parsed = SetupWizardStateSchema.safeParse(JSON.parse(raw));
    if (parsed.success) return parsed.data;
  } catch {
    // 损坏的 JSON 按空状态处理（仅 UX 态，不影响业务派生）
  }
  return { manualConfirmed: {}, skipped: {} };
};

/** 纯函数：应用一次 confirmSetupStep 动作，返回新状态（不修改入参） */
export const applySetupConfirmAction = (
  state: SetupWizardState,
  action: SetupConfirmAction,
  opts: { stepKey?: string; userId?: string | null; now?: string },
): SetupWizardState => {
  const now = opts.now ?? new Date().toISOString();
  const byId = opts.userId ?? null;
  const base: SetupWizardState = {
    ...state,
    manualConfirmed: { ...(state.manualConfirmed ?? {}) },
    skipped: { ...(state.skipped ?? {}) },
    updatedAt: now,
  };
  if (action === 'complete') {
    return { ...base, completedAt: now, completedById: byId };
  }
  const stepKey = opts.stepKey;
  if (!stepKey) return base;
  if (action === 'confirm_manual') {
    base.manualConfirmed[stepKey] = { at: now, byId };
    delete base.skipped[stepKey];
    return base;
  }
  if (action === 'skip') {
    base.skipped[stepKey] = { at: now, byId };
    delete base.manualConfirmed[stepKey];
    return base;
  }
  // unskip
  delete base.skipped[stepKey];
  return base;
};

// ============================================
// 派生结果（setupStatus / runSetupProbe 出参）
// ============================================

export interface SetupProbeError {
  code: string;
  message: string;
  hint?: string;
}

export interface SetupProbeResult {
  probeKey: string;
  ok: boolean;
  summary: string;
  detail?: Record<string, unknown>;
  error?: SetupProbeError | null;
  durationMs: number;
  checkedAt: string;
  /** 命中进程内缓存（同 settingsVersion 且未过期） */
  cached: boolean;
  settingsVersion: number;
}

export interface SetupStepResult {
  key: string;
  stageKey: SetupStageKey;
  title: string;
  summary: string;
  status: SetupStepStatus;
  required: boolean;
  manual: boolean;
  skippable: boolean;
  dependsOn: string[];
  /** 前置未完成 → 锁定 */
  locked: boolean;
  /** 锁定原因（未完成的前置阶段/步骤标题） */
  lockedBy: string[];
  metrics: Record<string, unknown>;
  blockers: string[];
  warnings: string[];
  manualConfirmed: boolean;
  manualConfirmedAt: string | null;
  skipped: boolean;
  skippedAt: string | null;
  /** 该步骤最近一次主动探针结果（来自进程内缓存，同 settingsVersion） */
  probeResults: SetupProbeResult[];
}

export interface SetupStageResult {
  key: SetupStageKey;
  index: number;
  title: string;
  description: string;
  core: boolean;
  dependsOn: SetupStageKey[];
  status: SetupStageStatus;
  locked: boolean;
  lockedBy: string[];
  /** 必填步骤完成数 / 必填步骤总数 */
  requiredDone: number;
  requiredTotal: number;
  steps: SetupStepResult[];
}

export interface SetupNextStep {
  key: string;
  title: string;
  stageKey: SetupStageKey;
  stageTitle: string;
}

export interface SetupStatusResult {
  checkedAt: string;
  settingsVersion: number;
  stages: SetupStageResult[];
  steps: SetupStepResult[];
  coreStageTotal: number;
  coreStageCompleted: number;
  coreCompleted: boolean;
  nextStep: SetupNextStep | null;
  completedAt: string | null;
  completedById: string | null;
}

export interface SetupRunProbeResult {
  stepKey: string;
  settingsVersion: number;
  results: SetupProbeResult[];
}

export interface SetupConfirmStepResult {
  success: true;
  state: SetupWizardState;
}

/** 兼容别名：与 NavPermissionUser 同形（供 setup 访问判定复用） */
export type SetupPermissionUser = NavPermissionUser;
