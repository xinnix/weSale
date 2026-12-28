'use client';

import QrExperienceCard from '@/components/QrExperienceCard';
import Reveal from '@/components/Reveal';
import { MenuBook } from '@/components/icons';
import { useWechatKf } from '@/hooks/useWechatKf';

export default function CtaSection() {
  const { inWechat, openKf } = useWechatKf();

  return (
    <section
      id="experience"
      className="scroll-mt-24 bg-grain relative overflow-hidden border-t border-accent-line/35 bg-canvas py-28 text-center"
    >
      {/* 柔和中心紫光晕，呼应品牌四星光感 */}
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 h-[420px] w-[620px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/[0.06] blur-[120px]"
      />
      <Reveal className="relative z-10 mx-auto flex max-w-3xl flex-col items-center px-6">
        <span className="chip-lilac mb-4 font-mono uppercase tracking-widest">
          理解在前 · 交易在后
        </span>
        <h2 className="mb-5 max-w-2xl font-serif text-3xl font-medium leading-tight text-ink sm:text-5xl">
          券会过期，记忆不会。
        </h2>
        <p className="mx-auto mb-10 max-w-xl text-base leading-relaxed text-ink-soft sm:text-lg">
          微信扫码，体验 AI
          客服如何有礼有节地接纳你的第一声垂询，或直接逛逛小程序商城；若在微信内浏览本页，亦可顺畅入局。
        </p>

        <div className="w-full max-w-sm">
          <QrExperienceCard inWechat={inWechat} onOpen={openKf} variant="finale" />
        </div>

        <a
          href="/decks/remo-product-deck.pdf"
          download
          className="btn-secondary group mt-8 px-5 py-2.5 text-sm text-ink-soft"
        >
          <MenuBook className="h-4 w-4 text-accent transition-transform group-hover:-translate-y-0.5" />
          下载《产品讲解》PDF · 15 页
        </a>
      </Reveal>
    </section>
  );
}
