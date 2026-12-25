import { describe, expect, it } from 'vitest';
import {
  ADMIN_MODULE_KEYS,
  ADMIN_NAV,
  ADMIN_NAV_PAGES,
  ADMIN_NAV_PERMISSIONS,
  DEFAULT_DISABLED_MODULES,
  GRANT_GROUPS,
  GRANT_PERMISSIONS,
  NON_NAV_PAGE_PERMISSIONS,
  canAccessNavPage,
  canSeeNavPage,
  canSeeNavTab,
  composeAdminNav,
  composeGrantGroups,
  isNavGroup,
  isNavPageModuleEnabled,
  parseEnabledModules,
  resolveNavOpenKeys,
  resolveNavSelectedKey,
} from './admin-nav.js';

describe('ADMIN_NAV 结构（通用底座 IA 收口）', () => {
  it('路由 key 唯一', () => {
    const keys = ADMIN_NAV_PAGES.map((p) => p.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('1 顶级工作台 + 7 业务域，菜单项收口至 26~32 项', () => {
    const topLeaves = ADMIN_NAV.filter((e) => !isNavGroup(e));
    const groups = ADMIN_NAV.filter(isNavGroup);
    expect(topLeaves.map((e) => e.key)).toEqual(['/dashboard']);
    expect(groups.map((g) => g.key)).toEqual([
      'boards',
      'customers',
      'commerce',
      'marketing',
      'service',
      'ai',
      'system',
    ]);
    expect(ADMIN_NAV_PAGES.length).toBeGreaterThanOrEqual(26);
    expect(ADMIN_NAV_PAGES.length).toBeLessThanOrEqual(32);
  });

  it('初始化引导 /setup 注册在「系统设置」组首位', () => {
    const system = ADMIN_NAV.find((e) => isNavGroup(e) && e.key === 'system');
    expect(system && isNavGroup(system)).toBe(true);
    if (system && isNavGroup(system)) {
      expect(system.pages[0]?.key).toBe('/setup');
      expect(system.pages[0]?.label).toBe('初始化引导');
    }
    const setupPage = ADMIN_NAV_PAGES.find((p) => p.key === '/setup');
    expect(setupPage?.permission).toEqual([
      'system:read',
      'setting:base:read',
      'setting:channel:read',
      'setting:ai:read',
      'setting:kf:read',
      'setting:rules:read',
      'llmconfig:read',
      'employee:read',
    ]);
  });

  it('组 key 与页面 key 不重名（避免 Menu 选中态串台）', () => {
    const groupKeys = ADMIN_NAV.filter(isNavGroup).map((g) => g.key);
    const pageKeys = new Set(ADMIN_NAV_PAGES.map((p) => p.key));
    for (const g of groupKeys) expect(pageKeys.has(g)).toBe(false);
  });

  it('页面 key 均为绝对路径', () => {
    for (const page of ADMIN_NAV_PAGES) expect(page.key.startsWith('/')).toBe(true);
  });

  it('组内页面的 section 必须在组声明的 sections 中', () => {
    for (const entry of ADMIN_NAV) {
      if (!isNavGroup(entry)) continue;
      const declared = new Set((entry.sections ?? []).map((s) => s.key));
      for (const page of entry.pages) {
        if (page.section) expect(declared.has(page.section)).toBe(true);
      }
    }
  });

  it('组至少一个页面（空组会把 antd Menu 渲染成死节点）', () => {
    for (const entry of ADMIN_NAV) {
      if (isNavGroup(entry)) expect(entry.pages.length).toBeGreaterThan(0);
    }
  });
});

describe('实例级模块开关（Feature Flags）', () => {
  it('weSale 底座默认全部通用模块开启（DEFAULT_DISABLED_MODULES = []）', () => {
    expect(ADMIN_MODULE_KEYS).toEqual(['pos', 'externalOrder', 'contentStudio', 'styleTraining']);
    expect(DEFAULT_DISABLED_MODULES).toEqual([]);
    expect([...parseEnabledModules()]).toEqual([...ADMIN_MODULE_KEYS]);
    expect([...parseEnabledModules('')]).toEqual([...ADMIN_MODULE_KEYS]);
  });

  it('parseEnabledModules 支持白名单、黑名单、defaultDisabled、all / * / none', () => {
    // 传入 defaultDisabled（供下游实例默认关闭）
    const customDisabled = ['pos', 'externalOrder', 'contentStudio', 'styleTraining'];
    expect([...parseEnabledModules('', customDisabled)]).toEqual([]);
    expect([...parseEnabledModules('pos, contentStudio', customDisabled)]).toEqual([
      'pos',
      'contentStudio',
    ]);
    expect([...parseEnabledModules('all', customDisabled)]).toEqual([...ADMIN_MODULE_KEYS]);
    expect([...parseEnabledModules('*', customDisabled)]).toEqual([...ADMIN_MODULE_KEYS]);
    expect([...parseEnabledModules('none')]).toEqual([]);

    // weSale 底座通过 VITE_DISABLED_MODULES 裁剪关闭指定模块
    expect([...parseEnabledModules(undefined, [], 'pos, styleTraining')]).toEqual([
      'externalOrder',
      'contentStudio',
    ]);
    expect([...parseEnabledModules('all', [], 'externalOrder')]).toEqual([
      'pos',
      'contentStudio',
      'styleTraining',
    ]);
    expect([...parseEnabledModules(undefined, [], '*')]).toEqual([]);
  });

  it('isNavPageModuleEnabled 对无 module 页面恒启用，对挂 module 页面按开关集合与 defaultDisabled 判定', () => {
    const posPage = ADMIN_NAV_PAGES.find((p) => p.key === '/pos')!;
    const orderPage = ADMIN_NAV_PAGES.find((p) => p.key === '/orders')!;
    expect(posPage.module).toBe('pos');
    expect(isNavPageModuleEnabled(orderPage, new Set())).toBe(true);
    // 底座默认全开
    expect(isNavPageModuleEnabled(posPage)).toBe(true);
    // 传入 defaultDisabled 时关闭
    expect(isNavPageModuleEnabled(posPage, undefined, ['pos'])).toBe(false);
    // 传入显式 enabledModules 集合时按集合判定
    expect(isNavPageModuleEnabled(posPage, new Set())).toBe(false);
    expect(isNavPageModuleEnabled(posPage, new Set(['pos']))).toBe(true);
  });

  it('即使对 super_admin，被模块开关关闭的页面在侧边栏也不可见，但直链权限判定仍放行', () => {
    const superAdmin = { permissions: [], roles: [{ slug: 'super_admin' }] };
    const allOff = parseEnabledModules('none');
    const posPage = ADMIN_NAV_PAGES.find((p) => p.key === '/pos')!;
    const extOrderPage = ADMIN_NAV_PAGES.find((p) => p.key === '/external-orders')!;
    const contentPage = ADMIN_NAV_PAGES.find((p) => p.key === '/content-tasks')!;
    const stylePage = ADMIN_NAV_PAGES.find((p) => p.key === '/kf/style')!;

    for (const page of [posPage, extOrderPage, contentPage, stylePage]) {
      expect(canSeeNavPage(page, superAdmin, allOff)).toBe(false);
      // 直链路由守卫（不传 enabledModules 或调用 canAccessNavPage）仍按权限放行
      expect(canAccessNavPage(page, superAdmin)).toBe(true);
      expect(canSeeNavPage(page, superAdmin)).toBe(true);
    }

    // 仅关闭 pos 时其余 3 个可选模块仍可见
    const withoutPos = parseEnabledModules(undefined, [], 'pos');
    expect(canSeeNavPage(posPage, superAdmin, withoutPos)).toBe(false);
    expect(canSeeNavPage(extOrderPage, superAdmin, withoutPos)).toBe(true);

    // 底座默认开启全部页面
    const defaultEnabled = parseEnabledModules();
    const defaultVisible = ADMIN_NAV_PAGES.filter((p) =>
      canSeeNavPage(p, superAdmin, defaultEnabled),
    );
    expect(defaultVisible.length).toBe(ADMIN_NAV_PAGES.length);
  });
});

describe('composeAdminNav & composeGrantGroups 声明式组合器', () => {
  it('composeAdminNav 支持新增业务域分组、合并现有分组、覆写页面属性且不修改原数组', () => {
    const originalLength = ADMIN_NAV.length;
    const originalCommercePages = (
      ADMIN_NAV.find((e) => isNavGroup(e) && e.key === 'commerce') as { pages: unknown[] }
    ).pages.length;

    const composed = composeAdminNav(ADMIN_NAV, {
      groups: [
        {
          key: 'finance',
          label: '资金结算',
          icon: 'CreditCardOutlined',
          after: 'commerce',
          pages: [
            {
              key: '/settlement',
              label: '分账对账',
              icon: 'AuditOutlined',
              permission: 'settlement:read',
            },
          ],
        },
        {
          key: 'commerce',
          label: '商品与交易中心',
          removePages: ['/pos'],
          pages: [
            {
              key: '/bundles',
              label: '套餐组合',
              icon: 'GiftOutlined',
              permission: 'product:read',
            },
          ],
        },
      ],
      patchPages: {
        '/external-orders': { label: '第三方订单', module: 'thirdPartyOrder' },
      },
    });

    // 原 ADMIN_NAV 未被原地修改
    expect(ADMIN_NAV.length).toBe(originalLength);
    expect(
      (ADMIN_NAV.find((e) => isNavGroup(e) && e.key === 'commerce') as { pages: unknown[] }).pages
        .length,
    ).toBe(originalCommercePages);

    const groupKeys = composed.filter(isNavGroup).map((g) => g.key);
    expect(groupKeys.indexOf('finance')).toBe(groupKeys.indexOf('commerce') + 1);

    const commerce = composed.find((e) => isNavGroup(e) && e.key === 'commerce');
    expect(commerce && isNavGroup(commerce)).toBe(true);
    if (commerce && isNavGroup(commerce)) {
      expect(commerce.label).toBe('商品与交易中心');
      expect(commerce.pages.some((p) => p.key === '/pos')).toBe(false);
      expect(commerce.pages.some((p) => p.key === '/bundles')).toBe(true);
      const ext = commerce.pages.find((p) => p.key === '/external-orders');
      expect(ext?.label).toBe('第三方订单');
      expect(ext?.module).toBe('thirdPartyOrder');
    }
  });

  it('composeGrantGroups 支持新增与合并权限分组且不修改原数组', () => {
    const originalLength = GRANT_GROUPS.length;
    const composed = composeGrantGroups(GRANT_GROUPS, {
      groups: [
        {
          key: 'finance',
          label: '资金结算',
          after: 'commerce',
          resources: [
            {
              resource: 'settlement',
              label: '分账对账',
              actions: [{ action: 'read', label: '查看' }],
            },
          ],
        },
        {
          key: 'commerce',
          removeResources: ['pos'],
          resources: [
            {
              resource: 'bundle',
              label: '套餐组合',
              actions: [{ action: 'read', label: '查看' }],
            },
          ],
        },
      ],
    });

    expect(GRANT_GROUPS.length).toBe(originalLength);
    expect(composed.map((g) => g.key).indexOf('finance')).toBe(
      composed.map((g) => g.key).indexOf('commerce') + 1,
    );
    const commerce = composed.find((g) => g.key === 'commerce')!;
    expect(commerce.resources.some((r) => r.resource === 'pos')).toBe(false);
    expect(commerce.resources.some((r) => r.resource === 'bundle')).toBe(true);
  });
});

describe('ADMIN_NAV ↔ GRANT_GROUPS 对齐', () => {
  it('页面上每个 permission / anyPermissions 都必须在可授予清单里（否则角色页勾不到 → 永久不可见）', () => {
    const grantable = new Set(GRANT_PERMISSIONS);
    const missing = ADMIN_NAV_PERMISSIONS.filter((p) => !grantable.has(p));
    expect(missing).toEqual([]);
  });

  it('可授予清单里不应有完全不参与导航的孤立 read 权限（新增资源时必须同步页面或标注豁免）', () => {
    const navPermissions = new Set(ADMIN_NAV_PERMISSIONS);
    const readOnly = GRANT_PERMISSIONS.filter((p) => p.endsWith(':read'));
    const exempt = new Set(NON_NAV_PAGE_PERMISSIONS);
    const orphan = readOnly.filter((p) => !navPermissions.has(p) && !exempt.has(p));
    expect(orphan).toEqual([]);
  });

  it('GRANT_GROUPS key 与 ADMIN_NAV 组 key 一一对应', () => {
    const navGroups = new Set(ADMIN_NAV.filter(isNavGroup).map((g) => g.key));
    for (const group of GRANT_GROUPS) {
      if (group.key === 'ungrouped') continue;
      expect(navGroups.has(group.key)).toBe(true);
    }
    expect(GRANT_GROUPS.map((g) => g.key)).toEqual(ADMIN_NAV.filter(isNavGroup).map((g) => g.key));
  });

  it('同一 resource 的 action 不重复', () => {
    const seen = new Set<string>();
    for (const group of GRANT_GROUPS) {
      for (const res of group.resources) {
        for (const action of res.actions) {
          const key = `${res.resource}:${action.action}`;
          expect(seen.has(key)).toBe(false);
          seen.add(key);
        }
      }
    }
  });

  it('contacttag:review 与 notify 权限均已登记在 GRANT_GROUPS', () => {
    expect(GRANT_PERMISSIONS).toContain('contacttag:review');
    expect(GRANT_PERMISSIONS).toContain('notify:read');
    expect(GRANT_PERMISSIONS).toContain('notify:update');
  });

  it('获客码与物料聚合 4 Tab（企微活码/加好友欢迎语/小程序物料/获客链接），消息与通知日志聚合 3 Tab', () => {
    const liveCodes = ADMIN_NAV_PAGES.find((p) => p.key === '/live-codes');
    expect(liveCodes?.tabs?.map((t) => t.key)).toEqual([
      'wecom',
      'welcome',
      'material',
      'acquisition',
    ]);
    const acquisitionTab = liveCodes?.tabs?.find((t) => t.key === 'acquisition');
    expect(
      canSeeNavTab(acquisitionTab!, liveCodes!, { permissions: ['acquisitionlink:read'] }),
    ).toBe(true);
    expect(canSeeNavTab(acquisitionTab!, liveCodes!, { permissions: ['livecode:read'] })).toBe(
      false,
    );
    expect(canSeeNavPage(liveCodes!, { permissions: ['acquisitionlink:read'] })).toBe(true);
    expect(canSeeNavPage(liveCodes!, { permissions: ['order:read'] })).toBe(false);

    const notifyLogs = ADMIN_NAV_PAGES.find((p) => p.key === '/notify/records');
    expect(notifyLogs?.tabs?.map((t) => t.key)).toEqual(['notify', 'events', 'messages']);
    expect(canSeeNavPage(notifyLogs!, { permissions: ['notify:read'] })).toBe(true);
    expect(canSeeNavPage(notifyLogs!, { permissions: ['event:read'] })).toBe(true);
    expect(canSeeNavPage(notifyLogs!, { permissions: ['order:read'] })).toBe(false);
  });

  it('所有声明的权限均符合 resource:action 格式', () => {
    const declared = new Set([...ADMIN_NAV_PERMISSIONS, ...GRANT_PERMISSIONS]);
    for (const perm of declared) {
      const idx = perm.lastIndexOf(':');
      expect(idx, `${perm} 缺少冒号分隔符`).toBeGreaterThan(0);
      expect(perm.slice(0, idx).length, `${perm} resource 为空`).toBeGreaterThan(0);
      expect(perm.slice(idx + 1).length, `${perm} action 为空`).toBeGreaterThan(0);
    }
  });
});

describe('canSeeNavPage / anyPermissions / canSeeNavTab 判定链', () => {
  const page = (permission: string | string[] | null, anyPermissions?: string[]) => ({
    key: '/x',
    label: 'X',
    icon: 'X',
    permission,
    anyPermissions,
  });

  it('permission=null 且无 anyPermissions 登录即可见', () => {
    expect(canSeeNavPage(page(null), { permissions: [] })).toBe(true);
  });

  it('持有权限即可见，缺少不可见', () => {
    expect(canSeeNavPage(page('order:read'), { permissions: ['order:read'] })).toBe(true);
    expect(canSeeNavPage(page('order:read'), { permissions: ['product:read'] })).toBe(false);
  });

  it('anyPermissions：多 Tab 聚合页具备任一子 Tab 权限即可见', () => {
    const opsboard = ADMIN_NAV_PAGES.find((p) => p.key === '/opsboard')!;
    expect(canSeeNavPage(opsboard, { permissions: ['copilot:read'] })).toBe(true);
    expect(canSeeNavPage(opsboard, { permissions: ['llmusage:read'] })).toBe(true);
    expect(canSeeNavPage(opsboard, { permissions: ['order:read'] })).toBe(false);

    const points = ADMIN_NAV_PAGES.find((p) => p.key === '/points')!;
    expect(canSeeNavPage(points, { permissions: ['gift:read'] })).toBe(true);
    expect(canSeeNavPage(points, { permissions: ['level:read'] })).toBe(true);
    expect(canSeeNavPage(points, { permissions: ['order:read'] })).toBe(false);
  });

  it('canSeeNavTab 精确按子 Tab 权限裁剪', () => {
    const opsboard = ADMIN_NAV_PAGES.find((p) => p.key === '/opsboard')!;
    const [overview, copilot, usage] = opsboard.tabs!;
    const copilotOnly = { permissions: ['copilot:read'] };
    expect(canSeeNavTab(overview, opsboard, copilotOnly)).toBe(false);
    expect(canSeeNavTab(copilot, opsboard, copilotOnly)).toBe(true);
    expect(canSeeNavTab(usage, opsboard, copilotOnly)).toBe(false);
  });

  it('/settings 支持 5 个配置域 + system:read + llmconfig:read 任一准入', () => {
    const settings = ADMIN_NAV_PAGES.find((p) => p.key === '/settings')!;
    for (const perm of [
      'system:read',
      'setting:base:read',
      'setting:channel:read',
      'setting:ai:read',
      'setting:kf:read',
      'setting:rules:read',
      'llmconfig:read',
    ]) {
      expect(canSeeNavPage(settings, { permissions: [perm] }), perm).toBe(true);
    }
    expect(canSeeNavPage(settings, { permissions: ['order:read'] })).toBe(false);
    expect(ADMIN_NAV_PAGES.find((p) => p.key === '/kf/settings')).toBeUndefined();
  });

  it('super_admin 无模块限制时整站放行', () => {
    expect(
      canSeeNavPage(page('role:read'), { permissions: [], roles: [{ slug: 'super_admin' }] }),
    ).toBe(true);
  });
});

describe('路由解析', () => {
  it('子路径高亮对应菜单项', () => {
    expect(resolveNavSelectedKey('/kf/sessions/abc123')).toBe('/kf/sessions');
    expect(resolveNavSelectedKey('/settings/base')).toBe('/settings');
    expect(resolveNavSelectedKey('/orders/ord_1')).toBe('/orders');
    expect(resolveNavSelectedKey('/roles/role_1')).toBe('/roles');
  });

  it('最长前缀优先（/kf/sessions 不会被 /kf 之类短前缀抢走）', () => {
    expect(resolveNavSelectedKey('/kf/style/new')).toBe('/kf/style');
    expect(resolveNavSelectedKey('/notify/records')).toBe('/notify/records');
  });

  it('未命中时回落到原路径', () => {
    expect(resolveNavSelectedKey('/nope')).toBe('/nope');
  });

  it('默认展开返回全部命中组', () => {
    expect(resolveNavOpenKeys('/kf/sessions')).toEqual(['service']);
    expect(resolveNavOpenKeys('/notify/records')).toEqual(['system']);
    expect(resolveNavOpenKeys('/adsmin')).toEqual([]);
  });
});
