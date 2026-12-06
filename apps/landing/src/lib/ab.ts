/**
 * 首页 A/B 实验：A = 原首页（体系视角），B = 老板的一天（docs/product/pitch-plan.md）。
 *
 * 分流在 middleware 完成；这里是 middleware / 埋点 / 页面三处共用的常量与纯函数。
 * 不要引入任何依赖运行环境的东西——middleware 跑在 edge runtime。
 */

export const AB_COOKIE = 'wesale_ab_home';
export const AB_QUERY = 'ab';
/** B 组页面的真实路由。对外始终以 / 访问（middleware 改写），直链一律跳回首页 */
export const AB_PATH_B = '/home-b';
/** 分组 cookie 保留 30 天：实验期间同一访客始终看同一版 */
export const AB_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

export const AB_VARIANTS = ['a', 'b'] as const;
export type AbVariant = (typeof AB_VARIANTS)[number];

export const isAbVariant = (value: unknown): value is AbVariant => value === 'a' || value === 'b';

/** 从 Cookie 请求头里取分组；没有、或不是 a/b，一律返回 null。 */
export function parseAbCookie(cookieHeader: string): AbVariant | null {
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0 || part.slice(0, eq).trim() !== AB_COOKIE) continue;
    try {
      const value = decodeURIComponent(part.slice(eq + 1).trim());
      if (isAbVariant(value)) return value;
    } catch {
      return null;
    }
  }
  return null;
}
