import { NextRequest, NextResponse } from 'next/server';
import {
  AB_COOKIE,
  AB_COOKIE_MAX_AGE,
  AB_PATH_B,
  AB_QUERY,
  isAbVariant,
  type AbVariant,
} from '@/lib/ab';

export const config = {
  // 只拦首页与 B 组真实路由；静态资源与其它页面不经过这里
  matcher: ['/', '/home-b'],
};

/** 爬虫与抓取工具固定看 A 组：索引内容稳定，实验数据里也不混机器流量 */
const BOT_UA =
  /bot|spider|crawl|slurp|bingpreview|facebookexternalhit|headless|lighthouse|prerender/i;

export function middleware(req: NextRequest) {
  const url = req.nextUrl;

  // B 组路由不对外：直链回首页，看哪一版由分组决定（也就不会被当成重复页面收录）
  if (url.pathname === AB_PATH_B) {
    return NextResponse.redirect(new URL('/', req.url));
  }

  const override = url.searchParams.get(AB_QUERY);
  const fromCookie = req.cookies.get(AB_COOKIE)?.value;

  let variant: AbVariant;
  if (isAbVariant(override))
    variant = override; // 验收 / 预览：?ab=a 或 ?ab=b
  else if (isAbVariant(fromCookie))
    variant = fromCookie; // 回访：沿用上次分组
  else if (BOT_UA.test(req.headers.get('user-agent') ?? '')) variant = 'a';
  else variant = Math.random() < 0.5 ? 'a' : 'b'; // 新访客：五五分组

  const res =
    variant === 'b'
      ? NextResponse.rewrite(new URL(`${AB_PATH_B}${url.search}`, req.url))
      : NextResponse.next();

  res.cookies.set(AB_COOKIE, variant, {
    path: '/',
    maxAge: AB_COOKIE_MAX_AGE,
    sameSite: 'lax',
  });
  res.headers.set('x-ab-home', variant);
  // 同一个 URL 按访客分组返回不同内容：浏览器 / 反代 / CDN 都不得缓存首页 HTML
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}
