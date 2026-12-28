import type { Metadata, Viewport } from 'next';
import { TrackInteractions } from '@/components/TrackInteractions';
import { SITE_URL } from '@/lib/articles';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#F6F5F8',
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: '如故 Remo — 理解在前，交易在后｜AI 原生私域运营系统',
  description:
    '如故 Remo，AI 原生私域运营系统：把一次性的流量，沉淀为一段会生长的关系。复购不靠优惠，靠记得和理解每一位客户的偏好、顾虑、周期与承诺，在对的时机递上用心的服务与成交。',
  keywords: [
    '如故',
    'Remo',
    'Rememory',
    '再次记起',
    'AI原生私域',
    '私域运营系统',
    '企微侧边栏',
    '智能副驾',
    '微信客服',
    'AI接待',
    '会员积分',
    '渠道归因',
    '微信支付',
  ],
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon-32x32.png', type: 'image/png', sizes: '32x32' },
      { url: '/icon.png', type: 'image/png', sizes: '512x512' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    type: 'website',
    locale: 'zh_CN',
    siteName: '如故 Remo',
    title: '如故 Remo — 理解在前，交易在后',
    description:
      '把一次性的流量，沉淀为一段会生长的关系。AI 原生私域运营系统：复购不靠优惠，靠用心的服务。',
    images: [
      {
        url: '/logo-mark.png',
        width: 640,
        height: 640,
        alt: '如故 Remo',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: '如故 Remo — 理解在前，交易在后',
    description:
      '把一次性的流量，沉淀为一段会生长的关系。AI 原生私域运营系统：复购不靠优惠，靠用心的服务。',
    images: ['/logo-mark.png'],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <head>
        {/* 首页 A/B：首屏渲染前把分组 cookie 写到 <html data-ab-home>，导航分栏据此显隐（不等 hydration，不闪屏） */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var m=document.cookie.match(/(?:^|;\\s*)wesale_ab_home=([ab])(?:;|$)/);if(m)document.documentElement.setAttribute('data-ab-home',m[1])}catch(e){}`,
          }}
        />
        <noscript>
          {/* 滚动渐入依赖 JS：无 JS 环境下内容直接可见 */}
          <style>{`.reveal-item,.reveal-stagger>*{opacity:1;transform:none}`}</style>
        </noscript>
      </head>
      <body className="flex min-h-screen flex-col bg-canvas-deep text-ink">
        {/* 全站点击 / 播放埋点：事件委托，不改任何业务组件 */}
        <TrackInteractions />
        {children}
      </body>
    </html>
  );
}
