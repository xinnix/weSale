import { Suspense } from 'react';
import type { Metadata } from 'next';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import MobileCtaBar from '@/components/MobileCtaBar';
import { UtmCapture } from '@/components/UtmCapture';
import { TrackPageView } from '@/components/TrackPageView';
import HeroB from '@/components/home-b/HeroB';
import OneDaySection from '@/components/home-b/OneDaySection';
import ThreeWordsSection from '@/components/home-b/ThreeWordsSection';
import BoundarySection from '@/components/home-b/BoundarySection';
import LedgerSection from '@/components/home-b/LedgerSection';
import DeepDiveSection from '@/components/home-b/DeepDiveSection';
import CtaB from '@/components/home-b/CtaB';

/**
 * 首页 A/B 的 B 组：老板的一天（docs/product/pitch-plan.md）。
 * 对外不直接访问——访客始终打开 /，由 middleware 按分组改写到这里（见 src/middleware.ts）。
 * A 组 = 原首页 app/page.tsx，保持原样。
 */
export const metadata: Metadata = {
  title: '如故 Remo — 生意照常，你不用照常忙｜AI 原生私域运营系统',
  description:
    '如故 Remo，AI 原生私域运营系统。咨询它接，客户它记，该跟的单它跟——等你打开手机，大部分已经处理好了。简单，自动，智能。',
};

export default function HomeBPage() {
  return (
    <>
      <Suspense fallback={null}>
        <UtmCapture />
        <TrackPageView variant="b" />
      </Suspense>
      <Header />
      {/* 页面壳（Header / Footer / 悬浮条 / 埋点）与 A 组一致，只换 main 里的叙事 */}
      <main className="w-full flex-1" data-ab="b">
        {/* 主线：变化 → 为什么 → 底气 → 账 */}
        <HeroB />
        <OneDaySection />
        <ThreeWordsSection />
        <BoundarySection />
        <LedgerSection />
        {/* 深度内容默认收起 */}
        <DeepDiveSection />
        <CtaB />
      </main>
      <Footer />
      <MobileCtaBar />
    </>
  );
}
