'use client';

import { useRef, useState } from 'react';

import { ArrowRight, Receipt } from '@/components/icons';

export default function HeroSection() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoStarted, setVideoStarted] = useState(false);

  return (
    <section className="relative flex min-h-[calc(100vh-5rem)] items-center overflow-hidden bg-canvas-deep py-16 lg:py-24">
      {/* 背景：冷灰紫画布 + 淡紫/青柠柔和氛围光 + 品牌轨道系统 */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="animate-hero-drift-a absolute -top-36 left-1/4 h-[520px] w-[520px] rounded-full bg-accent/[0.09] blur-[130px]" />
        <div className="animate-hero-drift-b absolute right-0 top-1/4 h-[460px] w-[460px] rounded-full bg-accent-bright/[0.11] blur-[140px]" />
        <div className="absolute -bottom-36 left-12 h-[340px] w-[420px] rounded-full bg-lime/[0.14] blur-[130px]" />

        {/* 轨道系统：三圈淡紫发丝轨道 + 光点反向环绕 */}
        <div className="absolute inset-0 hidden items-center justify-center lg:flex">
          <div className="relative h-[880px] w-[880px]">
            <div className="absolute inset-0 rounded-full border border-accent/[0.09]" />
            <div className="absolute -inset-[170px] rounded-full border border-accent/[0.05]" />
            <div className="absolute inset-[150px] translate-x-6 -translate-y-4">
              <div className="absolute inset-0 rounded-full border border-accent/[0.12]" />
              <div className="animate-orbit-3 absolute inset-0">
                <span className="absolute left-1/2 top-0 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/70 shadow-[0_0_10px_2px_rgba(110,71,176,0.35)]" />
              </div>
            </div>
            {/* 主轨道光点 */}
            <div className="animate-orbit-1 absolute inset-0">
              <span className="absolute left-1/2 top-0 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent shadow-[0_0_16px_4px_rgba(110,71,176,0.45)]" />
            </div>
            {/* 外轨道光点：反向 */}
            <div className="animate-orbit-2 absolute -inset-[170px]">
              <span className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent-bright/85 shadow-[0_0_12px_3px_rgba(110,71,176,0.35)]" />
            </div>
          </div>
        </div>
      </div>

      <div className="relative z-10 mx-auto w-full max-w-7xl px-6 lg:px-12">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-14">
          {/* 左侧主张：小程序同源衬线展示标题 + 墨黑终态主按钮 */}
          <div className="flex flex-col items-start lg:col-span-6">
            <h1 className="mb-6 font-serif text-4xl font-medium leading-[1.2] tracking-[-0.015em] text-ink sm:text-5xl lg:text-[58px]">
              <span className="text-accent">理解在前</span>，
              <br />
              交易在后。
            </h1>

            <p className="mb-6 max-w-xl text-base leading-[1.8] sm:text-lg">
              <span className="font-medium text-ink">把一次性的流量，沉淀为一段会生长的关系。</span>
              <span className="text-ink-soft">
                复购不靠优惠，靠记得和理解每一位客户——在对的时机，递上用心的服务与成交。
              </span>
            </p>

            {/* 生态锚点条：呼应小程序「今日为你」的青柠圆点 spark 语汇 */}
            <div className="mb-9 flex items-start gap-2.5 rounded-2xl border border-accent-line/55 bg-white/80 px-4 py-2.5 shadow-sm backdrop-blur-sm sm:inline-flex sm:items-center">
              <span
                aria-hidden
                className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-lime-mist text-[11px] text-lime-ink sm:mt-0"
              >
                ✦
              </span>
              <p className="font-mono text-xs leading-relaxed tracking-wide text-ink-soft">
                微信客服 AI 接待 · 企微智能副驾 · 小程序会员运营 —— 跑在商家自有的微信生态里
              </p>
            </div>

            <div className="flex w-full flex-wrap items-center gap-3.5 sm:w-auto">
              <a href="/solutions" className="btn-cta px-7 py-3.5">
                <span>查看行业案例</span>
                <ArrowRight className="h-4 w-4" />
              </a>
              <a href="/benefits" className="btn-secondary px-7 py-3.5">
                <Receipt className="h-4 w-4 text-accent" />
                <span>算一笔商家的账</span>
              </a>
            </div>
          </div>

          {/* 介绍视频：玻璃拟态白框承托，对齐小程序 .glass-card 材质 */}
          <div className="flex justify-center lg:col-span-6 lg:justify-end">
            <div className="flex w-full max-w-2xl flex-col">
              <div className="glass-card rounded-[26px] p-2.5 shadow-card-lg">
                <div className="relative overflow-hidden rounded-[18px] bg-canvas-deep">
                  <video
                    ref={videoRef}
                    src="/videos/remo-intro.mp4"
                    poster="/videos/remo-title-card.jpg"
                    controls
                    playsInline
                    preload="metadata"
                    aria-label="如故 Remo 系统整体介绍视频"
                    className="aspect-video w-full"
                    onPlay={() => setVideoStarted(true)}
                  />
                  {/* 封面覆盖层：Chromium 预载后会用视频首帧盖掉 poster 属性，故用图层固定封面 */}
                  {!videoStarted && (
                    <button
                      type="button"
                      aria-label="播放介绍视频"
                      onClick={() => videoRef.current?.play()}
                      className="group absolute inset-0 flex items-center justify-center"
                    >
                      <img
                        src="/videos/remo-title-card.jpg"
                        alt=""
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                      <div
                        aria-hidden
                        className="absolute inset-0 bg-gradient-to-t from-cta/35 via-cta/10 to-transparent"
                      />
                      <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-cta/90 text-canvas ring-4 ring-white/40 shadow-card-lg transition-transform duration-200 group-hover:scale-105 group-hover:bg-accent sm:h-16 sm:w-16">
                        <svg
                          viewBox="0 0 24 24"
                          className="ml-0.5 h-5 w-5 fill-current sm:ml-1 sm:h-6 sm:w-6"
                        >
                          <path d="M8 5v14l11-7z" />
                        </svg>
                      </span>
                    </button>
                  )}
                </div>
              </div>
              <p className="mt-3.5 text-center font-mono text-xs tracking-widest text-ink-muted">
                90 秒视频 · 看懂如故 Remo
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
