'use client';

import QrExperienceCard from '@/components/QrExperienceCard';
import Reveal from '@/components/Reveal';
import { MenuBook } from '@/components/icons';
import { useWechatKf } from '@/hooks/useWechatKf';

/**
 * B 组收尾体验区。结构、二维码卡、PDF 下载与 A 组 CtaSection 完全一致，只换文案；
 * id 必须保留——Header 的「体验」与移动端悬浮条的「在线咨询」都锚到这里。
 */
export default function CtaB() {
  const { inWechat, openKf } = useWechatKf();

  return (
    <section
      id="experience"
      className="scroll-mt-24 bg-grain relative overflow-hidden bg-canvas py-28 text-center"
    >
      <Reveal className="relative z-10 mx-auto flex max-w-3xl flex-col items-center px-6">
        <span className="mb-3 text-xs uppercase tracking-widest text-accent">
          简单 · 自动 · 智能
        </span>
        <h2 className="mb-5 max-w-2xl text-3xl font-semibold leading-tight text-ink sm:text-5xl">
          先当一回客人，
          <br />
          看它怎么接。
        </h2>
        <p className="mx-auto mb-10 max-w-xl text-base text-ink-soft sm:text-lg">
          微信扫码，亲自问它一句：发货、用法、优惠，看它怎么答、答得有没有依据。也可以直接逛逛小程序商城。
        </p>

        <div className="w-full max-w-sm">
          <QrExperienceCard inWechat={inWechat} onOpen={openKf} variant="finale" />
        </div>

        <a
          href="/decks/remo-product-deck.pdf"
          download
          className="group mt-8 inline-flex items-center gap-2 rounded-full border border-ink/15 px-5 py-2.5 text-sm text-ink-muted transition-colors hover:border-accent hover:text-accent"
        >
          <MenuBook className="h-4 w-4 transition-transform group-hover:-translate-y-0.5" />
          下载《产品讲解》PDF · 15 页
        </a>
      </Reveal>
    </section>
  );
}
