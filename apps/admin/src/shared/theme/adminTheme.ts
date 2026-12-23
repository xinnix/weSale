import type { ThemeConfig } from 'antd';

/**
 * 如故 Remo（weSale）通用管理端 Ant Design v5 品牌色板与全局主题 Token。
 * 默认对齐品牌紫系（#6E4BC4）+ 浅灰画布（#F5F6FA）+ 深紫灰侧栏（#1A1628），
 * 下游实例可通过 `createAdminTheme` 按品牌覆写色板。
 */
export interface AdminBrandColors {
  primary: string;
  primaryHover: string;
  primaryActive: string;
  primaryBg: string;
  siderBg: string;
  siderSubBg: string;
  layoutBg: string;
  borderSecondary: string;
}

export const ADMIN_BRAND_COLORS: AdminBrandColors = {
  primary: '#6E4BC4',
  primaryHover: '#8465D1',
  primaryActive: '#5837A8',
  primaryBg: '#F4F0FC',
  siderBg: '#1A1628',
  siderSubBg: '#141020',
  layoutBg: '#F5F6FA',
  borderSecondary: '#ECECF2',
};

export function createAdminTheme(overrides?: Partial<AdminBrandColors>): ThemeConfig {
  const colors: AdminBrandColors = { ...ADMIN_BRAND_COLORS, ...overrides };

  return {
    token: {
      colorPrimary: colors.primary,
      colorLink: colors.primary,
      colorLinkHover: colors.primaryHover,
      colorLinkActive: colors.primaryActive,
      borderRadius: 8,
      colorBgLayout: colors.layoutBg,
      colorBorderSecondary: colors.borderSecondary,
      fontFamily:
        "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans', sans-serif",
    },
    components: {
      Layout: {
        bodyBg: colors.layoutBg,
        headerBg: '#FFFFFF',
        siderBg: colors.siderBg,
        headerPadding: '0 24px',
        headerHeight: 56,
      },
      Menu: {
        darkItemBg: colors.siderBg,
        darkSubMenuItemBg: colors.siderSubBg,
        darkItemSelectedBg: colors.primary,
        darkItemHoverBg: 'rgba(110, 75, 196, 0.22)',
        darkItemColor: 'rgba(255, 255, 255, 0.78)',
        darkItemHoverColor: '#FFFFFF',
        darkItemSelectedColor: '#FFFFFF',
        itemBorderRadius: 8,
        itemMarginInline: 8,
      },
      Card: {
        borderRadiusLG: 10,
        headerFontSize: 15,
      },
      Table: {
        headerBg: '#FAFAFC',
        headerColor: '#4B485B',
        borderColor: colors.borderSecondary,
        rowHoverBg: '#FAF8FF',
      },
      Tabs: {
        inkBarColor: colors.primary,
        itemSelectedColor: colors.primary,
        itemHoverColor: colors.primaryHover,
      },
    },
  };
}

export const adminTheme: ThemeConfig = createAdminTheme();
