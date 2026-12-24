import {
  ADMIN_NAV,
  GRANT_GROUPS,
  composeAdminNav,
  composeGrantGroups,
  composeSetupWizard,
  isNavGroup,
  type AdminNavEntry,
  type AdminNavExtension,
  type AdminNavLeaf,
  type GrantGroupDef,
  type GrantGroupExtension,
  type SetupWizardExtension,
  type SetupWizardView,
} from '@wesale/shared';

/**
 * 管理端可注入组合配置（IA / 权限勾选树 / 初始化引导扩展的消费方注册点）。
 *
 * 底座默认全部为空数组（零行业定制）：
 *   - 下游实例在此注入 shared 层声明的扩展（与 API 侧 `SETUP_API_EXTENSIONS` 对应同一份契约）；
 *   - 所有消费方（App.tsx / AdminLayout / CommandPalette / PermissionCheckboxGroup / setup 模块）
 *     统一读取本文件的组合结果，禁止直接引用静态 ADMIN_NAV / GRANT_GROUPS / SETUP_* 常量；
 *   - 数组为空时组合结果与静态常量完全等价，保持默认行为不变。
 */
export const ADMIN_NAV_EXTENSIONS: AdminNavExtension[] = [];
export const GRANT_GROUP_EXTENSIONS: GrantGroupExtension[] = [];
export const SETUP_EXTENSIONS: SetupWizardExtension[] = [];

/** 组合后的导航树（默认 = ADMIN_NAV） */
export const ADMIN_NAV_COMPOSED: AdminNavEntry[] = composeAdminNav(ADMIN_NAV, ADMIN_NAV_EXTENSIONS);

/** 拍平后的页面清单（顺序即菜单顺序） */
export const ADMIN_NAV_PAGES_COMPOSED: AdminNavLeaf[] = ADMIN_NAV_COMPOSED.flatMap((entry) =>
  isNavGroup(entry) ? entry.pages : [entry],
);

/** 组合后的角色可授予权限分组（默认 = GRANT_GROUPS） */
export const ADMIN_GRANT_GROUPS_COMPOSED: GrantGroupDef[] = composeGrantGroups(
  GRANT_GROUPS,
  GRANT_GROUP_EXTENSIONS,
);

/** 组合后的初始化引导向导视图（默认 = SETUP_STAGES / SETUP_STEPS） */
export const SETUP_WIZARD_COMPOSED: SetupWizardView = composeSetupWizard(SETUP_EXTENSIONS);
