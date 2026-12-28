/**
 * 管理后台信息架构（IA）单一来源。
 *
 * 四处消费，禁止各自硬编码：
 *   1. apps/admin 菜单渲染与命令面板 / 面包屑（AdminLayout / CommandPalette）
 *   2. apps/admin 路由表 + 路由级权限守卫（App.tsx）
 *   3. apps/admin 角色权限勾选树（PermissionCheckboxGroup）
 *   4. apps/api 启动期与数据库 permissions 表的双向校验（AdminNavConsistencyService）
 *
 * 判定链：
 *   - 路由访问（canAccessNavPage）：用户持有该页 permission / anyPermissions 任一即可进入；
 *   - 侧边栏展示（canSeeNavPage）：模块开关已启用（如配置了 module）AND canAccessNavPage。
 *     即使对 super_admin，被模块开关关闭的页面也不在侧边栏展示，但直链仍受权限守卫保护可访。
 *
 * 扩展机制：
 *   - 下游行业定制实例可通过 `composeAdminNav` / `composeGrantGroups` 以声明式方式追加或覆写分组，
 *     避免直接分叉整份配置表导致未来升级合并冲突。
 *
 * 漂移防护：
 *   - `GRANT_GROUPS` 是「可授予权限」的唯一清单，本文件声明的每个 permission 必须在其中存在
 *     （admin-nav.spec.ts 静态校验）；
 *   - API 启动期用数据库 permissions 表做双向校验（见 AdminNavConsistencyService）。
 */

import { SETUP_ACCESS_PERMISSIONS } from './setup-wizard.js';

/** 底座内置的可选模块开关枚举（如故 weSale 默认全开，可按实例裁剪） */
export const ADMIN_MODULE_KEYS = [
  'pos',
  'externalOrder',
  'contentStudio',
  'styleTraining',
] as const;

export type AdminModuleKey = (typeof ADMIN_MODULE_KEYS)[number];

/**
 * 底座默认关闭的可选模块列表。
 * weSale 通用底座默认全功能开箱可见（空数组）；
 * 实例部署可通过 `VITE_DISABLED_MODULES` 关闭不需要的模块，或通过 `VITE_ENABLED_MODULES` 显式声明白名单。
 */
export const DEFAULT_DISABLED_MODULES: readonly string[] = [];

/** 权限判定所需的最小用户形状（与 JwtStrategy.validate 返回一致） */
export interface NavPermissionUser {
  permissions?: string[];
  roles?: Array<{ slug?: string; role?: { slug?: string } } | null> | null;
}

/** 聚合页子 Tab 元数据（供面包屑与 ⌘K 命令面板单源派生） */
export interface AdminNavTabMeta {
  key: string;
  label: string;
  /** 显式跳转路径；缺省时由 `${page.key}?tab=${key}` 派生 */
  path?: string;
  /** 子 Tab 权限（缺省继承所属页面权限） */
  permission?: string | readonly string[];
  /** 额外搜索关键词（如旧页面名 / 业务别名） */
  keywords?: readonly string[];
}

export interface AdminNavLeaf {
  /** 路由 path，必须与 App.tsx 的 <Route path> 严格一致（相对 AdminLayout 根） */
  key: string;
  label: string;
  icon: string;
  /**
   * 页面可见所需权限（向后兼容单权/多权写法）：
   *   null      = 登录即可见（仅工作台，除非声明了 anyPermissions）
   *   string    = 精确匹配
   *   string[]  = 任一命中即可
   */
  permission: string | string[] | null;
  /**
   * 合并多 Tab 聚合页的任一命中权限清单（与 permission 合并取并集）：
   * 只要具备任一子 Tab 的权限即可看见入口并进入页面。
   */
  anyPermissions?: readonly string[];
  /** 实例级模块开关；未开启时即使 super_admin 也不在侧边栏展示（直链仍受权限守卫保护） */
  module?: string;
  /** 组内二级分区（映射 antd Menu 的 ItemGroup），缺省归入组默认区 */
  section?: string;
  /** 聚合页子 Tab 清单（用于命令面板模糊搜索直达与面包屑展示） */
  tabs?: readonly AdminNavTabMeta[];
}

/** NavPage 别名（与 AdminNavLeaf 等价） */
export type NavPage = AdminNavLeaf;

export interface AdminNavGroup {
  key: string;
  label: string;
  icon: string;
  /** 组内二级分区定义（顺序即渲染顺序） */
  sections?: Array<{ key: string; label: string }>;
  pages: AdminNavLeaf[];
}

export type AdminNavEntry = AdminNavGroup | AdminNavLeaf;

/** 组 vs 叶子判别：组一定有 pages */
export const isNavGroup = (entry: AdminNavEntry): entry is AdminNavGroup =>
  Array.isArray((entry as AdminNavGroup).pages);

/**
 * 如故 Remo 通用底座 IA（1 顶级工作台 + 7 业务域，共 31 项；含 4 项可选模块开关）：
 *   - 经营分析（3）：经营看板 / AI 效率与 Copilot（3 Tab）/ 经营洞察助手
 *   - 客户与会员（4）：客户管理 / 标签与分群（2 Tab）/ 画像与记忆（2 Tab）/ 积分与等级（3 Tab）
 *   - 商品与交易（5）：商品管理 / 订单管理 / 门店管理 / [externalOrder]公域订单 / [pos]收银台
 *   - 营销与内容（6）：兑换卡中心（2 Tab）/ 营销自动化（2 Tab）/ 计划群发 / 资讯管理（2 Tab）
 *                     + 内容与获客：[contentStudio]AI 内容工坊（4 Tab）/ 获客码与物料（3 Tab，含加好友欢迎语）
 *   - 客服与销售（5）：客服工作台（2 Tab）/ 员工管理 / 销售任务与场景（2 Tab）/ 客服账号 / [styleTraining]语气风格
 *   - AI 与自动化（3）：Agent 配置（2 Tab）/ 知识库 / 自动化与审计（2 Tab）
 *   - 系统设置（4）：平台参数（6 Tab，含系统体检与 LLM 接入）/ 消息与通知日志（3 Tab）/ 管理员 / 角色权限
 *
 * ⚠️ 全部既有 `resource:action` 权限键保持零变更：角色已授权限与数据库 permissions 表零迁移。
 */
export const ADMIN_NAV: AdminNavEntry[] = [
  { key: '/dashboard', label: '工作台', icon: 'DashboardOutlined', permission: null },
  {
    key: 'boards',
    label: '经营分析',
    icon: 'FundOutlined',
    pages: [
      { key: '/insight', label: '经营看板', icon: 'FundOutlined', permission: 'insight:read' },
      {
        key: '/opsboard',
        label: 'AI 效率与 Copilot',
        icon: 'DashboardOutlined',
        permission: 'opsboard:read',
        anyPermissions: ['opsboard:read', 'copilot:read', 'llmusage:read'],
        tabs: [
          {
            key: 'overview',
            label: 'AI 效率总览',
            permission: 'opsboard:read',
            keywords: ['运营看板', 'AI效率'],
          },
          {
            key: 'copilot',
            label: 'Copilot 话术报表',
            permission: 'copilot:read',
            keywords: ['话术', '报表', 'copilot'],
          },
          {
            key: 'usage',
            label: 'AI 用量与成本',
            permission: 'llmusage:read',
            keywords: ['LLM', 'token', '用量', '成本'],
          },
        ],
      },
      {
        key: '/agent-chat',
        label: '经营洞察助手',
        icon: 'MessageOutlined',
        permission: 'agentchat:read',
      },
    ],
  },
  {
    key: 'customers',
    label: '客户与会员',
    icon: 'TeamOutlined',
    pages: [
      { key: '/customers', label: '客户管理', icon: 'UserOutlined', permission: 'contact:read' },
      {
        key: '/customer-tags',
        label: '标签与分群',
        icon: 'TagsOutlined',
        permission: 'contacttag:read',
        anyPermissions: ['contacttag:read', 'segment:read'],
        tabs: [
          { key: 'tags', label: '客户标签', permission: 'contacttag:read', keywords: ['标签词表'] },
          {
            key: 'segments',
            label: '动态分群',
            permission: 'segment:read',
            keywords: ['客户分群'],
          },
        ],
      },
      {
        key: '/customer-memories',
        label: '画像与记忆',
        icon: 'BulbOutlined',
        permission: 'contact:read',
        anyPermissions: ['contact:read', 'setting:rules:read'],
        tabs: [
          { key: 'memories', label: '客户记忆', permission: 'contact:read', keywords: ['画像'] },
          {
            key: 'preferences',
            label: '偏好引导题目',
            permission: 'setting:rules:read',
            keywords: ['偏好题目'],
          },
        ],
      },
      {
        key: '/points',
        label: '积分与等级',
        icon: 'GiftOutlined',
        permission: 'points:read',
        anyPermissions: ['points:read', 'level:read', 'gift:read'],
        tabs: [
          { key: 'ledger', label: '积分账本', permission: 'points:read', keywords: ['会员积分'] },
          {
            key: 'levels',
            label: '会员等级',
            permission: 'level:read',
            keywords: ['等级', '成长值'],
          },
          { key: 'gifts', label: '积分商城礼品', permission: 'gift:read', keywords: ['礼品管理'] },
        ],
      },
    ],
  },
  {
    key: 'commerce',
    label: '商品与交易',
    icon: 'ShoppingOutlined',
    pages: [
      {
        key: '/products',
        label: '商品管理',
        icon: 'ShoppingOutlined',
        permission: ['product:read', 'productCategory:read', 'inventory:read'],
        tabs: [
          {
            key: 'products',
            label: '商品列表',
            permission: 'product:read',
            keywords: ['商品管理'],
          },
          {
            key: 'categories',
            label: '分类管理',
            permission: 'productCategory:read',
            keywords: ['商品分类'],
          },
          {
            key: 'inventory',
            label: '库存管理',
            permission: 'inventory:read',
            keywords: ['库存', '盘点', '出入库', '售罄'],
          },
        ],
      },
      { key: '/orders', label: '订单管理', icon: 'FileTextOutlined', permission: 'order:read' },
      { key: '/stores', label: '门店管理', icon: 'ShopOutlined', permission: 'store:read' },
      {
        key: '/external-orders',
        label: '公域订单',
        icon: 'FileTextOutlined',
        permission: 'externalOrder:read',
        module: 'externalOrder',
      },
      {
        key: '/pos',
        label: '收银台',
        icon: 'ScanOutlined',
        permission: 'pos:operate',
        module: 'pos',
      },
    ],
  },
  {
    key: 'marketing',
    label: '营销与内容',
    icon: 'RocketOutlined',
    sections: [{ key: 'growth', label: '内容与获客' }],
    pages: [
      {
        key: '/coupon-templates',
        label: '兑换卡中心',
        icon: 'CreditCardOutlined',
        permission: 'coupon:read',
        tabs: [
          {
            key: 'templates',
            label: '兑换卡模板',
            permission: 'coupon:read',
            keywords: ['兑换卡', '卡券'],
          },
          {
            key: 'records',
            label: '发卡记录',
            permission: 'coupon:read',
            keywords: ['领券', '核销记录'],
          },
        ],
      },
      {
        key: '/marketing-strategies',
        label: '营销自动化',
        icon: 'ThunderboltOutlined',
        permission: 'marketingStrategy:read',
        anyPermissions: ['marketingStrategy:read', 'marketingRun:read'],
        tabs: [
          {
            key: 'strategies',
            label: '营销策略',
            permission: 'marketingStrategy:read',
            keywords: ['策略引擎'],
          },
          {
            key: 'runs',
            label: '营销记录',
            permission: 'marketingRun:read',
            keywords: ['触发记录'],
          },
        ],
      },
      {
        key: '/campaigns',
        label: '计划群发',
        icon: 'NotificationOutlined',
        permission: 'campaign:read',
      },
      {
        key: '/articles',
        label: '资讯管理',
        icon: 'FileTextOutlined',
        permission: 'article:read',
        tabs: [
          {
            key: 'articles',
            label: '资讯文章',
            permission: 'article:read',
            keywords: ['文章'],
          },
          {
            key: 'comments',
            label: '评论管理',
            permission: 'article:read',
            keywords: ['评论审核'],
          },
        ],
      },
      {
        key: '/content-tasks',
        label: 'AI 内容工坊',
        icon: 'BulbOutlined',
        permission: 'content:read',
        anyPermissions: ['content:read', 'moment:read'],
        module: 'contentStudio',
        section: 'growth',
        tabs: [
          { key: 'tasks', label: '内容任务', permission: 'content:read' },
          {
            key: 'moments',
            label: '朋友圈内容',
            permission: 'moment:read',
            keywords: ['朋友圈草稿'],
          },
          { key: 'assets', label: '素材库', permission: 'content:read' },
          { key: 'templates', label: '风格模板', permission: 'content:read' },
        ],
      },
      {
        key: '/live-codes',
        label: '获客码与物料',
        icon: 'QrcodeOutlined',
        permission: 'livecode:read',
        anyPermissions: ['livecode:read', 'material:read', 'acquisitionlink:read'],
        section: 'growth',
        tabs: [
          {
            key: 'wecom',
            label: '企微活码',
            permission: 'livecode:read',
            keywords: ['联系我', '活码'],
          },
          {
            key: 'welcome',
            label: '加好友欢迎语',
            permission: 'livecode:read',
            keywords: ['欢迎语', '欢迎礼', 'welcome'],
          },
          {
            key: 'material',
            label: '小程序物料',
            permission: 'material:read',
            keywords: ['二维码', '包裹卡'],
          },
          {
            key: 'acquisition',
            label: '获客链接',
            permission: 'acquisitionlink:read',
            keywords: ['获客助手', '加好友链接'],
          },
        ],
      },
    ],
  },
  {
    key: 'service',
    label: '客服与销售',
    icon: 'CustomerServiceOutlined',
    pages: [
      {
        key: '/kf/sessions',
        label: '客服工作台',
        icon: 'MessageOutlined',
        permission: 'kf:read',
        tabs: [
          { key: 'queue', label: '待接入队列', permission: 'kf:read', keywords: ['人工队列'] },
          { key: 'all', label: '全部会话', permission: 'kf:read', keywords: ['客服会话'] },
        ],
      },
      {
        key: '/employees',
        label: '员工管理',
        icon: 'TeamOutlined',
        permission: 'employee:read',
      },
      {
        key: '/copilot-tasks',
        label: '销售任务与场景',
        icon: 'FieldTimeOutlined',
        permission: 'copilottask:read',
        anyPermissions: ['copilottask:read', 'copilottaskrule:read', 'serviceScenario:read'],
        tabs: [
          {
            key: 'tasks',
            label: '销售任务',
            permission: 'copilottask:read',
            keywords: ['跟进任务', '复购任务'],
          },
          {
            key: 'rules',
            label: '任务规则与服务场景',
            permission: ['copilottaskrule:read', 'serviceScenario:read'],
            keywords: ['任务规则', '服务场景', '提醒文案'],
          },
        ],
      },
      {
        key: '/kf/accounts',
        label: '客服账号',
        icon: 'CustomerServiceOutlined',
        permission: 'kf:read',
      },
      {
        key: '/kf/style',
        label: '语气风格',
        icon: 'SoundOutlined',
        permission: 'styleTraining:read',
        module: 'styleTraining',
      },
    ],
  },
  {
    key: 'ai',
    label: 'AI 与自动化',
    icon: 'RobotOutlined',
    pages: [
      {
        key: '/agent-profiles',
        label: 'Agent 配置',
        icon: 'RobotOutlined',
        permission: 'agentprofile:read',
        tabs: [
          { key: 'profiles', label: '场景配置', permission: 'agentprofile:read' },
          { key: 'tools', label: '工具清单', permission: 'agentprofile:read' },
        ],
      },
      { key: '/knowledge', label: '知识库', icon: 'BookOutlined', permission: 'knowledge:read' },
      {
        key: '/agent-triggers',
        label: '自动化与审计',
        icon: 'ClockCircleOutlined',
        permission: 'agenttrigger:read',
        anyPermissions: ['agenttrigger:read', 'agentrun:read'],
        tabs: [
          { key: 'triggers', label: '定时触发器', permission: 'agenttrigger:read' },
          { key: 'runs', label: '执行审计', permission: 'agentrun:read' },
        ],
      },
    ],
  },
  {
    key: 'system',
    label: '系统设置',
    icon: 'SettingOutlined',
    pages: [
      {
        key: '/setup',
        label: '初始化引导',
        icon: 'RocketOutlined',
        // 任一初始化相关只读权限或超管即可进入；步骤/阶段/字段按权限裁剪
        permission: [...SETUP_ACCESS_PERMISSIONS],
      },
      {
        key: '/settings',
        label: '平台参数',
        icon: 'SettingOutlined',
        // 五个配置域 + 系统体检（system:read）+ LLM 接入（llmconfig:read）任一可读即可进入，
        // 页内 Tab 与分组卡片按权限细分裁剪
        permission: [
          'system:read',
          'setting:base:read',
          'setting:channel:read',
          'setting:ai:read',
          'setting:kf:read',
          'setting:rules:read',
          'llmconfig:read',
        ],
        tabs: [
          {
            key: 'overview',
            label: '配置总览与系统体检',
            path: '/settings/overview',
            keywords: ['系统体检', '配置总览', '健康检查'],
          },
          {
            key: 'rules',
            label: '业务规则',
            path: '/settings/rules',
            permission: 'setting:rules:read',
            keywords: ['积分规则', '生命周期', '群发开关'],
          },
          {
            key: 'ai',
            label: 'AI 参数与模型接入',
            path: '/settings/ai',
            permission: ['setting:ai:read', 'llmconfig:read'],
            keywords: ['LLM 接入', 'AI 参数', '大模型'],
          },
          {
            key: 'wechat',
            label: '微信生态',
            path: '/settings/wechat',
            permission: 'setting:channel:read',
            keywords: ['小程序', '支付', '企微', '侧边栏'],
          },
          {
            key: 'kf',
            label: '客服接待',
            path: '/settings/kf',
            permission: 'setting:kf:read',
            keywords: ['微信客服', '接待策略', '话术'],
          },
          {
            key: 'base',
            label: '基础与存储',
            path: '/settings/base',
            permission: 'setting:base:read',
            keywords: ['公网地址', '文件存储', 'OSS'],
          },
        ],
      },
      {
        key: '/notify/records',
        label: '消息与通知日志',
        icon: 'FileSearchOutlined',
        permission: 'notify:read',
        anyPermissions: ['notify:read', 'event:read'],
        tabs: [
          {
            key: 'notify',
            label: '通知推送记录',
            permission: 'notify:read',
            keywords: ['通知中心', '企微应用消息', '外发通知'],
          },
          {
            key: 'events',
            label: '企微事件记录',
            permission: 'event:read',
            keywords: ['事件回调', '企微日志'],
          },
          {
            key: 'messages',
            label: '企微消息记录',
            permission: 'event:read',
            keywords: ['收发消息'],
          },
        ],
      },
      {
        key: '/admins',
        label: '管理员',
        icon: 'SafetyCertificateOutlined',
        permission: 'admin:read',
      },
      {
        key: '/roles',
        label: '角色权限',
        icon: 'TeamOutlined',
        permission: 'role:read',
      },
    ],
  },
];

/** 拍平所有页面（顺序即菜单顺序） */
export const ADMIN_NAV_PAGES: AdminNavLeaf[] = ADMIN_NAV.flatMap((entry) =>
  isNavGroup(entry) ? entry.pages : [entry],
);

/** 提取单个页面声明的全部权限字符串（合并 permission 与 anyPermissions） */
export const getNavPagePermissions = (
  page: Pick<AdminNavLeaf, 'permission' | 'anyPermissions'>,
): string[] => {
  const result: string[] = [];
  if (page.permission !== null && page.permission !== undefined) {
    if (Array.isArray(page.permission)) result.push(...page.permission);
    else result.push(page.permission);
  }
  if (page.anyPermissions?.length) {
    result.push(...page.anyPermissions);
  }
  return Array.from(new Set(result));
};

/** 页面声明的全部权限字符串（拍平去重数组） */
export const ADMIN_NAV_PERMISSIONS: string[] = Array.from(
  new Set(ADMIN_NAV_PAGES.flatMap((page) => getNavPagePermissions(page))),
);

/**
 * 解析实例级模块开关集合：
 *   - 未设置 `envValue`（或空白）时：从 `knownModules` 中排除 `defaultDisabled` 作为默认开启集合
 *     （weSale 底座 `DEFAULT_DISABLED_MODULES = []`，默认全部内置可选模块开启；
 *      若传入 `defaultDisabled = ['pos', ...]`，则默认关闭对应模块）；
 *   - `envValue` 为 `'all'` / `'*'`：开启全部 `knownModules`；
 *   - `envValue` 为 `'none'`：关闭全部可选模块（返回空集合）；
 *   - `envValue` 为逗号分隔模块名：仅开启指定模块（显式白名单，支持自定义扩展模块名）；
 *   - 可选 `disabledEnvValue`（如 `VITE_DISABLED_MODULES`）：在结果上进一步剔除指定模块
 *     （`'all'` / `'*'` 清空全部）。
 */
export const parseEnabledModules = (
  envValue?: string | null,
  defaultDisabled: readonly string[] = DEFAULT_DISABLED_MODULES,
  disabledEnvValue?: string | null,
  knownModules: readonly string[] = ADMIN_MODULE_KEYS,
): Set<string> => {
  const trimmed = envValue?.trim() ?? '';
  let result: Set<string>;

  if (!trimmed) {
    const disabledSet = new Set(defaultDisabled);
    result = new Set(knownModules.filter((m) => !disabledSet.has(m)));
  } else {
    const tokens = trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const hasAll = tokens.some((t) => t.toLowerCase() === 'all' || t === '*');
    const hasNone = tokens.some((t) => t.toLowerCase() === 'none');
    if (hasAll) {
      result = new Set(knownModules);
    } else if (hasNone) {
      result = new Set<string>();
    } else {
      result = new Set(tokens);
    }
  }

  const disabledTrimmed = disabledEnvValue?.trim() ?? '';
  if (disabledTrimmed) {
    const disabledTokens = disabledTrimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (disabledTokens.some((t) => t.toLowerCase() === 'all' || t === '*')) {
      result.clear();
    } else {
      for (const token of disabledTokens) {
        result.delete(token);
      }
    }
  }

  return result;
};

/**
 * 判断页面所属实例模块是否启用：
 *   - 未挂 `module` 的页面恒启用；
 *   - 传入 `enabledModules` 时：以该集合为准（集合中存在才启用）；
 *   - 未传入 `enabledModules` 时：按 `defaultDisabled` 判定（不在默认关闭清单即启用）。
 */
export const isNavPageModuleEnabled = (
  page: Pick<AdminNavLeaf, 'module'>,
  enabledModules?: ReadonlySet<string>,
  defaultDisabled: readonly string[] = DEFAULT_DISABLED_MODULES,
): boolean => {
  if (!page.module) return true;
  if (enabledModules !== undefined) return enabledModules.has(page.module);
  return !defaultDisabled.includes(page.module);
};

/** 是否 super_admin（整站放行权限判定，但仍受实例级模块开关隐藏控制） */
export const isSuperAdminUser = (user?: NavPermissionUser | null): boolean =>
  Boolean(user?.roles?.some((r) => r?.slug === 'super_admin' || r?.role?.slug === 'super_admin'));

/** 单个页面权限判定（不含模块开关过滤，用于路由守卫直链鉴权） */
export const canAccessNavPage = (
  page: Pick<AdminNavLeaf, 'permission' | 'anyPermissions'>,
  user?: NavPermissionUser | null,
): boolean => {
  const required = getNavPagePermissions(page);
  if (required.length === 0) return true;
  if (isSuperAdminUser(user)) return true;
  const owned = user?.permissions ?? [];
  return required.some((p) => owned.includes(p));
};

/**
 * 单个页面可见性判定（用于侧边栏导航与命令面板）：
 *   - 当传入 `enabledModules` 时：先检查模块开关，**即使对 super_admin，被模块开关关闭的页面也不可见**；
 *   - 未传入 `enabledModules` 时：只做权限判定（兼容既有权限单测与路由直链守卫）。
 */
export const canSeeNavPage = (
  page: Pick<AdminNavLeaf, 'permission' | 'anyPermissions' | 'module'>,
  user?: NavPermissionUser | null,
  enabledModules?: ReadonlySet<string>,
): boolean => {
  if (enabledModules !== undefined && !isNavPageModuleEnabled(page, enabledModules)) {
    return false;
  }
  return canAccessNavPage(page, user);
};

/** 判断聚合页下的单个子 Tab 对当前用户是否可见 */
export const canSeeNavTab = (
  tab: Pick<AdminNavTabMeta, 'permission'>,
  page: Pick<AdminNavLeaf, 'permission' | 'anyPermissions'>,
  user?: NavPermissionUser | null,
): boolean => {
  if (isSuperAdminUser(user)) return true;
  if (!tab.permission) return canAccessNavPage(page, user);
  const owned = user?.permissions ?? [];
  return typeof tab.permission === 'string'
    ? owned.includes(tab.permission)
    : tab.permission.some((p) => owned.includes(p));
};

/**
 * 解析当前路径应高亮的菜单项。
 * 取「最长前缀命中」——`/kf/sessions/xxx` 命中 `/kf/sessions` 而非短前缀。
 */
export const resolveNavSelectedKey = (
  pathname: string,
  pages: AdminNavLeaf[] = ADMIN_NAV_PAGES,
): string => {
  let best = '';
  for (const page of pages) {
    if (pathname === page.key || pathname.startsWith(`${page.key}/`)) {
      if (page.key.length > best.length) best = page.key;
    }
  }
  return best || pathname;
};

/** 解析当前路径所属的组 key（用于默认/自动展开；返回全部命中组） */
export const resolveNavOpenKeys = (
  pathname: string,
  entries: AdminNavEntry[] = ADMIN_NAV,
): string[] => {
  const keys: string[] = [];
  for (const entry of entries) {
    if (!isNavGroup(entry)) continue;
    if (entry.pages.some((p) => pathname === p.key || pathname.startsWith(`${p.key}/`))) {
      keys.push(entry.key);
    }
  }
  return keys;
};

// ============================================
// 声明式导航与权限组合器（供下游定制实例扩展底座 IA，避免整表覆写冲突）
// ============================================

export interface AdminNavGroupPatch {
  /** 目标分组 key（命中已有分组则合并；未命中则作为新分组插入） */
  key: string;
  /** 覆写或指定分组名称 */
  label?: string;
  /** 覆写或指定分组图标 */
  icon?: string;
  /** 覆写或指定分组内二级分区 */
  sections?: Array<{ key: string; label: string }>;
  /** 新建分组时插入到指定 entry key 之后 */
  after?: string;
  /** 新建分组时插入到指定 entry key 之前 */
  before?: string;
  /** 追加或按 page.key 原地覆写的页面清单 */
  pages?: readonly AdminNavLeaf[];
  /** 从该分组移除的页面 key 清单 */
  removePages?: readonly string[];
}

export interface AdminNavExtension {
  /** 按 key 移除已有分组或顶级页面 */
  removeEntries?: readonly string[];
  /** 追加或按 key 覆写顶级叶子页面 */
  topPages?: readonly AdminNavLeaf[];
  /** 合并已有分组或新增分组 */
  groups?: readonly AdminNavGroupPatch[];
  /** 按 page.key 全局局部覆写任意叶子属性（如调整 label / module / tabs / anyPermissions） */
  patchPages?: Readonly<Record<string, Partial<Omit<AdminNavLeaf, 'key'>>>>;
}

const cloneNavLeaf = (leaf: AdminNavLeaf): AdminNavLeaf => ({
  ...leaf,
  permission: Array.isArray(leaf.permission) ? [...leaf.permission] : leaf.permission,
  ...(leaf.anyPermissions ? { anyPermissions: [...leaf.anyPermissions] } : {}),
  ...(leaf.tabs
    ? {
        tabs: leaf.tabs.map((tab) => ({
          ...tab,
          ...(Array.isArray(tab.permission) ? { permission: [...tab.permission] } : {}),
          ...(tab.keywords ? { keywords: [...tab.keywords] } : {}),
        })),
      }
    : {}),
});

const cloneNavEntry = (entry: AdminNavEntry): AdminNavEntry =>
  isNavGroup(entry)
    ? {
        ...entry,
        ...(entry.sections ? { sections: entry.sections.map((s) => ({ ...s })) } : {}),
        pages: entry.pages.map(cloneNavLeaf),
      }
    : cloneNavLeaf(entry);

/**
 * 声明式组合导航注册表（纯函数，不修改入参）：
 * 支持在底座 `ADMIN_NAV` 上按需移除条目、追加/覆写顶级页、合并/新增业务域分组，以及按路径局部 patch 页面属性。
 */
export const composeAdminNav = (
  baseEntries: readonly AdminNavEntry[],
  extensions?: AdminNavExtension | readonly AdminNavExtension[],
): AdminNavEntry[] => {
  let result = baseEntries.map(cloneNavEntry);
  if (!extensions) return result;
  const list: readonly AdminNavExtension[] = Array.isArray(extensions)
    ? extensions
    : [extensions as AdminNavExtension];

  for (const ext of list) {
    if (ext.removeEntries?.length) {
      const removed = new Set(ext.removeEntries);
      result = result.filter((entry) => !removed.has(entry.key));
    }

    if (ext.topPages?.length) {
      for (const page of ext.topPages) {
        const cloned = cloneNavLeaf(page);
        const existingIdx = result.findIndex((e) => !isNavGroup(e) && e.key === cloned.key);
        if (existingIdx >= 0) {
          result[existingIdx] = cloned;
        } else {
          const firstGroupIdx = result.findIndex(isNavGroup);
          if (firstGroupIdx >= 0) {
            result.splice(firstGroupIdx, 0, cloned);
          } else {
            result.push(cloned);
          }
        }
      }
    }

    if (ext.groups?.length) {
      for (const patch of ext.groups) {
        const existingIdx = result.findIndex((e) => isNavGroup(e) && e.key === patch.key);
        if (existingIdx >= 0) {
          const existing = result[existingIdx] as AdminNavGroup;
          if (patch.label !== undefined) existing.label = patch.label;
          if (patch.icon !== undefined) existing.icon = patch.icon;
          if (patch.sections !== undefined) {
            existing.sections = patch.sections.map((s) => ({ ...s }));
          }
          if (patch.removePages?.length) {
            const removedPages = new Set(patch.removePages);
            existing.pages = existing.pages.filter((p) => !removedPages.has(p.key));
          }
          if (patch.pages?.length) {
            for (const page of patch.pages) {
              const cloned = cloneNavLeaf(page);
              const pageIdx = existing.pages.findIndex((p) => p.key === cloned.key);
              if (pageIdx >= 0) {
                existing.pages[pageIdx] = cloned;
              } else {
                existing.pages.push(cloned);
              }
            }
          }
        } else {
          const created: AdminNavGroup = {
            key: patch.key,
            label: patch.label ?? patch.key,
            icon: patch.icon ?? 'SettingOutlined',
            ...(patch.sections ? { sections: patch.sections.map((s) => ({ ...s })) } : {}),
            pages: (patch.pages ?? []).map(cloneNavLeaf),
          };
          if (patch.before) {
            const idx = result.findIndex((e) => e.key === patch.before);
            if (idx >= 0) result.splice(idx, 0, created);
            else result.push(created);
          } else if (patch.after) {
            const idx = result.findIndex((e) => e.key === patch.after);
            if (idx >= 0) result.splice(idx + 1, 0, created);
            else result.push(created);
          } else {
            result.push(created);
          }
        }
      }
    }

    if (ext.patchPages) {
      const patches = ext.patchPages;
      const applyPatch = (leaf: AdminNavLeaf): AdminNavLeaf => {
        const patch = patches[leaf.key];
        if (!patch) return leaf;
        return cloneNavLeaf({ ...leaf, ...patch, key: leaf.key });
      };
      result = result.map((entry) =>
        isNavGroup(entry) ? { ...entry, pages: entry.pages.map(applyPatch) } : applyPatch(entry),
      );
    }

    result = result.filter((entry) => !isNavGroup(entry) || entry.pages.length > 0);
  }

  return result;
};

// ============================================
// 可授予权限清单（角色勾选树唯一来源）
//
// 与 ADMIN_NAV 的关系：ADMIN_NAV 决定「页面能否进入」，
// GRANT_GROUPS 决定「角色页能勾选什么」。两者由 admin-nav.spec.ts 静态对齐，
// 并由 API 启动期与 permissions 表做双向校验（僵尸权限告警）。
// ============================================

export interface GrantActionDef {
  action: string;
  label: string;
  hint?: string;
}

export interface GrantResourceDef {
  /** 权限资源名（`${resource}:${action}` 的前半段） */
  resource: string;
  label: string;
  actions: GrantActionDef[];
}

export interface GrantGroupDef {
  /** 对齐 ADMIN_NAV 组 key；'ungrouped' 为兜底 */
  key: string;
  label: string;
  resources: GrantResourceDef[];
}

export interface GrantGroupPatch {
  /** 目标分组 key（命中已有分组则合并；未命中则新建分组） */
  key: string;
  label?: string;
  after?: string;
  before?: string;
  /** 追加或按 resource 原地覆写的资源列表 */
  resources?: readonly GrantResourceDef[];
  /** 从该分组移除的 resource 名称清单 */
  removeResources?: readonly string[];
}

export interface GrantGroupExtension {
  /** 移除指定 key 的分组 */
  removeGroups?: readonly string[];
  /** 合并已有分组或新增分组 */
  groups?: readonly GrantGroupPatch[];
}

const cloneGrantResource = (res: GrantResourceDef): GrantResourceDef => ({
  ...res,
  actions: res.actions.map((a) => ({ ...a })),
});

const cloneGrantGroup = (group: GrantGroupDef): GrantGroupDef => ({
  ...group,
  resources: group.resources.map(cloneGrantResource),
});

/**
 * 声明式组合可授予权限分组（纯函数，不修改入参）：
 * 配合 `composeAdminNav` 使用，让下游定制实例在不修改底座文件的前提下扩展角色勾选树。
 */
export const composeGrantGroups = (
  baseGroups: readonly GrantGroupDef[],
  extensions?: GrantGroupExtension | readonly GrantGroupExtension[],
): GrantGroupDef[] => {
  let result = baseGroups.map(cloneGrantGroup);
  if (!extensions) return result;
  const list: readonly GrantGroupExtension[] = Array.isArray(extensions)
    ? extensions
    : [extensions as GrantGroupExtension];

  for (const ext of list) {
    if (ext.removeGroups?.length) {
      const removed = new Set(ext.removeGroups);
      result = result.filter((g) => !removed.has(g.key));
    }

    if (ext.groups?.length) {
      for (const patch of ext.groups) {
        const existingIdx = result.findIndex((g) => g.key === patch.key);
        if (existingIdx >= 0) {
          const existing = result[existingIdx];
          if (patch.label !== undefined) existing.label = patch.label;
          if (patch.removeResources?.length) {
            const removedRes = new Set(patch.removeResources);
            existing.resources = existing.resources.filter((r) => !removedRes.has(r.resource));
          }
          if (patch.resources?.length) {
            for (const res of patch.resources) {
              const cloned = cloneGrantResource(res);
              const resIdx = existing.resources.findIndex((r) => r.resource === cloned.resource);
              if (resIdx >= 0) {
                existing.resources[resIdx] = cloned;
              } else {
                existing.resources.push(cloned);
              }
            }
          }
        } else {
          const created: GrantGroupDef = {
            key: patch.key,
            label: patch.label ?? patch.key,
            resources: (patch.resources ?? []).map(cloneGrantResource),
          };
          if (patch.before) {
            const idx = result.findIndex((g) => g.key === patch.before);
            if (idx >= 0) result.splice(idx, 0, created);
            else result.push(created);
          } else if (patch.after) {
            const idx = result.findIndex((g) => g.key === patch.after);
            if (idx >= 0) result.splice(idx + 1, 0, created);
            else result.push(created);
          } else {
            result.push(created);
          }
        }
      }
    }

    result = result.filter((g) => g.resources.length > 0);
  }

  return result;
};

const CRUD = (
  labels: Partial<Record<'create' | 'read' | 'update' | 'delete', string>> = {},
): GrantActionDef[] => [
  { action: 'read', label: labels.read ?? '查看' },
  { action: 'create', label: labels.create ?? '新建' },
  { action: 'update', label: labels.update ?? '编辑' },
  { action: 'delete', label: labels.delete ?? '删除' },
];

const SETTING_DOMAIN_ACTIONS: GrantActionDef[] = [
  { action: 'read', label: '查看' },
  { action: 'update', label: '编辑' },
];

export const GRANT_GROUPS: GrantGroupDef[] = [
  {
    key: 'boards',
    label: '经营分析',
    resources: [
      { resource: 'insight', label: '经营看板', actions: [{ action: 'read', label: '查看' }] },
      {
        resource: 'opsboard',
        label: 'AI 效率总览（原「运营看板」）',
        actions: [{ action: 'read', label: '查看' }],
      },
      {
        resource: 'copilot',
        label: 'Copilot 话术报表',
        actions: [{ action: 'read', label: '查看' }],
      },
      {
        resource: 'llmusage',
        label: 'AI 用量与成本',
        actions: [{ action: 'read', label: '查看' }],
      },
      {
        resource: 'agentchat',
        label: '经营洞察助手',
        actions: [{ action: 'read', label: '使用聊天 / 企微机器人' }],
      },
    ],
  },
  {
    key: 'customers',
    label: '客户与会员',
    resources: [
      {
        resource: 'contact',
        label: '客户管理 / 客户记忆',
        actions: [{ action: 'read', label: '查看' }],
      },
      {
        resource: 'contacttag',
        label: '客户标签',
        actions: [
          { action: 'read', label: '查看' },
          { action: 'write', label: '打标 / 代处理（含调整客户归属）' },
          { action: 'review', label: '审批 AI 建议标签' },
        ],
      },
      { resource: 'segment', label: '动态分群', actions: CRUD() },
      {
        resource: 'points',
        label: '积分账本',
        actions: [
          { action: 'read', label: '查看' },
          { action: 'adjust', label: '手动调分' },
        ],
      },
      { resource: 'level', label: '会员等级', actions: CRUD() },
      { resource: 'gift', label: '积分商城礼品', actions: CRUD() },
    ],
  },
  {
    key: 'commerce',
    label: '商品与交易',
    resources: [
      { resource: 'product', label: '商品管理', actions: CRUD() },
      { resource: 'productCategory', label: '商城商品分类', actions: CRUD() },
      {
        resource: 'inventory',
        label: '库存管理（库存总览 / 盘点与出入库 / 流水）',
        actions: [
          { action: 'read', label: '查看库存与流水' },
          { action: 'adjust', label: '调整库存' },
        ],
      },
      {
        resource: 'order',
        label: '订单管理',
        actions: [
          { action: 'read', label: '查看' },
          { action: 'ship', label: '发货' },
          { action: 'refund', label: '退款' },
          { action: 'cancel', label: '取消 / 退积分' },
        ],
      },
      { resource: 'store', label: '门店管理', actions: CRUD() },
      {
        resource: 'externalOrder',
        label: '公域订单',
        actions: [
          { action: 'read', label: '查看' },
          { action: 'import', label: '导入核销' },
        ],
      },
      {
        resource: 'pos',
        label: '收银台',
        actions: [{ action: 'operate', label: '开单 / 交付确认' }],
      },
    ],
  },
  {
    key: 'marketing',
    label: '营销与内容',
    resources: [
      { resource: 'coupon', label: '兑换卡中心（模板 / 发卡记录）', actions: CRUD() },
      { resource: 'marketingStrategy', label: '营销策略', actions: CRUD() },
      {
        resource: 'marketingRun',
        label: '营销记录',
        actions: [{ action: 'read', label: '查看' }],
      },
      { resource: 'campaign', label: '计划群发', actions: CRUD() },
      { resource: 'article', label: '资讯管理（文章 / 评论）', actions: CRUD() },
      {
        resource: 'content',
        label: 'AI 内容工坊（内容任务 / 素材库 / 风格模板）',
        actions: [
          { action: 'read', label: '查看' },
          { action: 'create', label: '新建' },
          { action: 'update', label: '编辑' },
          { action: 'delete', label: '删除' },
          { action: 'publish', label: '发布' },
        ],
      },
      { resource: 'moment', label: '朋友圈内容', actions: CRUD() },
      { resource: 'livecode', label: '企微活码 / 加好友欢迎语', actions: CRUD() },
      {
        resource: 'acquisitionlink',
        label: '获客链接（企微获客助手加好友链接 / 活动归因）',
        actions: CRUD(),
      },
      {
        resource: 'material',
        label: '小程序物料',
        actions: [{ action: 'read', label: '生成小程序码' }],
      },
    ],
  },
  {
    key: 'service',
    label: '客服与销售',
    resources: [
      {
        resource: 'kf',
        label: '客服工作台 / 客服账号',
        actions: [
          { action: 'read', label: '查看会话与账号' },
          { action: 'write', label: '接管 / 发消息 / 关闭会话' },
        ],
      },
      {
        resource: 'employee',
        label: '员工管理（企微通讯录同步 / 顾问分配）',
        actions: [
          { action: 'read', label: '查看' },
          { action: 'create', label: '新建 / 从企微同步' },
          { action: 'update', label: '编辑' },
          { action: 'delete', label: '删除' },
        ],
      },
      {
        resource: 'copilottask',
        label: '销售任务',
        actions: [
          { action: 'read', label: '查看' },
          { action: 'write', label: '新建 / 改状态' },
        ],
      },
      {
        resource: 'copilottaskrule',
        label: '任务规则（登记表参数配置）',
        actions: [
          { action: 'read', label: '查看' },
          { action: 'update', label: '编辑（启停/延迟/标题/派单）' },
        ],
      },
      {
        resource: 'serviceScenario',
        label: '服务场景（提醒文案配置）',
        actions: [
          { action: 'read', label: '查看' },
          { action: 'update', label: '编辑（启停/偏移/模板）' },
        ],
      },
      { resource: 'styleTraining', label: '语气风格', actions: CRUD() },
    ],
  },
  {
    key: 'ai',
    label: 'AI 与自动化',
    resources: [
      {
        resource: 'agentprofile',
        label: 'Agent 配置（含工具清单 Tab）',
        actions: CRUD(),
      },
      { resource: 'knowledge', label: '知识库', actions: CRUD() },
      { resource: 'agenttrigger', label: '定时触发器', actions: CRUD() },
      { resource: 'agentrun', label: '执行审计', actions: [{ action: 'read', label: '查看' }] },
    ],
  },
  {
    key: 'system',
    label: '系统设置',
    resources: [
      { resource: 'system', label: '系统体检', actions: [{ action: 'read', label: '查看' }] },
      {
        resource: 'setting:base',
        label: '平台参数 · 基础设施（公网地址 / 文件存储）',
        actions: SETTING_DOMAIN_ACTIONS,
      },
      {
        resource: 'setting:channel',
        label: '平台参数 · 渠道凭据（小程序 / 支付 / 企微 / 侧边栏）',
        actions: SETTING_DOMAIN_ACTIONS,
      },
      {
        resource: 'setting:ai',
        label: '平台参数 · AI（LLM / 向量 / 领域包 / 机器人 / 商城导购）',
        actions: SETTING_DOMAIN_ACTIONS,
      },
      { resource: 'llmconfig', label: 'LLM 接入（AI 模型凭据）', actions: CRUD() },
      {
        resource: 'setting:rules',
        label: '平台参数 · 业务规则与偏好题目（积分 / 生命周期 / 画像 / 内容 / 群发 / 自动化开关）',
        actions: SETTING_DOMAIN_ACTIONS,
      },
      {
        resource: 'setting:kf',
        label: '平台参数 · 微信客服（接入凭据 / 接待策略 / 话术 / 合规 / 媒体回执）',
        actions: SETTING_DOMAIN_ACTIONS,
      },
      {
        resource: 'notify',
        label: '通知推送（员工企微应用消息）',
        actions: [
          { action: 'read', label: '查看通知推送记录' },
          { action: 'update', label: '重试 / 发送测试通知' },
        ],
      },
      {
        resource: 'event',
        label: '企微日志（事件记录 / 消息记录）',
        actions: [{ action: 'read', label: '查看' }],
      },
      {
        resource: 'landingstats',
        label: '落地页统计（如故官网自用非菜单页，仅供内部排查时直连 URL）',
        actions: [{ action: 'read', label: '查看' }],
      },
      {
        resource: 'admin',
        label: '管理员',
        actions: [
          { action: 'read', label: '查看' },
          { action: 'create', label: '新建' },
          { action: 'update', label: '编辑 / 启停' },
          { action: 'delete', label: '删除' },
          { action: 'manage_roles', label: '分配角色' },
        ],
      },
      { resource: 'role', label: '角色权限', actions: CRUD() },
    ],
  },
];

/** 可授予的全部权限字符串（布局顺序拍平） */
export const GRANT_PERMISSIONS: string[] = GRANT_GROUPS.flatMap((group) =>
  group.resources.flatMap((r) => r.actions.map((a) => `${r.resource}:${a.action}`)),
);

/**
 * 刻意不进入菜单的页面权限（有页面、有权限，但 ADMIN_NAV 不列）。
 * - `landingstats:read`：如故 Remo 官网自用落地页统计（/landing-stats），非通用商家经营菜单项，
 *   保留 URL 直连排查，不进入默认侧边栏。
 * 供 spec 的「孤立 read 权限」检查豁免，避免每次都要改断言。
 */
export const NON_NAV_PAGE_PERMISSIONS: string[] = ['landingstats:read'];

/** permission 字符串 → 中文说明（供旧数据/兜底展示） */
export const GRANT_PERMISSION_LABELS: Record<string, string> = Object.fromEntries(
  GRANT_PERMISSIONS.map((permission) => {
    const resource = permission.slice(0, permission.lastIndexOf(':'));
    const action = permission.slice(permission.lastIndexOf(':') + 1);
    const res = GRANT_GROUPS.flatMap((g) => g.resources).find((r) => r.resource === resource);
    const act = res?.actions.find((a) => a.action === action);
    return [permission, `${res?.label ?? resource} · ${act?.label ?? action}`];
  }),
);

// ============================================
// RBAC 迁移映射（旧 menu:* → 新资源权限）
//
// 2026-10-25 菜单/权限收口的一次性迁移表。放在 shared 而不是迁移脚本里，
// 是为了让迁移脚本与 spec 共用同一份数据（否则两处漂移，测的与实际跑的不是一个东西）。
// 迁移完成后本表可删除；保留至今仅为兼容未迁移的实例。
// ============================================

export const MENU_PERMISSION_MIGRATION_MAP: Record<string, string[]> = {
  'menu:insight': ['agentchat:read', 'llmusage:read', 'copilot:read', 'agentrun:read'],
  'menu:customer': ['contact:read', 'segment:read', 'contacttag:read'],
  'menu:commerce': ['order:read', 'product:read', 'externalOrder:read'],
  'menu:membership': ['points:read', 'level:read', 'gift:read', 'coupon:read'],
  'menu:marketing': [
    'content:read',
    'moment:read',
    'campaign:read',
    'article:read',
    'livecode:read',
    'material:read',
    'marketingStrategy:read',
    'marketingRun:read',
  ],
  'menu:service': [
    'kf:read',
    'copilottask:read',
    'copilottaskrule:read',
    'copilot:read',
    'styleTraining:read',
  ],
  'menu:ai': [
    'llmconfig:read',
    'agentprofile:read',
    'agenttrigger:read',
    'knowledge:read',
    'llmusage:read',
    'agentrun:read',
  ],
  'menu:settings': [
    'system:read',
    'setting:base:read',
    'setting:channel:read',
    'setting:ai:read',
    'setting:kf:read',
    'setting:rules:read',
    'event:read',
    'admin:read',
    'role:read',
  ],
  'menu:wecom': ['employee:read', 'event:read'],
  'menu:admins': ['admin:read'],
  'menu:roles': ['role:read'],
  'menu:agentchat': ['agentchat:read'],
  'menu:llmusage': ['llmusage:read'],
  'menu:copilotanalytics': ['copilot:read'],
  'menu:kf': ['kf:read'],
  'menu:copilot': ['copilot:read'],
  'menu:articles': ['article:read'],
  'menu:livecode': ['livecode:read'],
  'menu:material': ['material:read'],
  'menu:moment': ['moment:read'],
  'menu:landingstats': ['landingstats:read'],
  'menu:llmconfig': ['llmconfig:read'],
  'menu:agentprofile': ['agentprofile:read'],
  'menu:agenttrigger': ['agenttrigger:read'],
  'menu:employees': ['employee:read'],
  'menu:agents': [],
  'menu:landinglead': [],
};

/** 旧全局 setting:read/update → 5 个配置域（保持原可见范围不变） */
export const SETTING_DOMAIN_KEYS = ['base', 'channel', 'ai', 'kf', 'rules'] as const;
