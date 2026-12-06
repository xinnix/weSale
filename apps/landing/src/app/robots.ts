import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/articles';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // 首页 A/B 的 B 组真实路由：对外只以 / 访问（中间件已把直链跳回首页），这里再兜一层
      disallow: ['/home-b'],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
