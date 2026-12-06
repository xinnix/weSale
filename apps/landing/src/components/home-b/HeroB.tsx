'use client';

import { useRef, useState } from 'react';

import { ArrowRight, Receipt } from '@/components/icons';

/** B 组首屏：老板视角主张 + 介绍视频（v12「同一天，两种过法」）。结构对齐 A 组 HeroSection，便于对比首屏。 */
export default function HeroB() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoStarted, setVideoStarted] = useState(false);

  return (
    <section className="relative flex min-h-[calc(100vh-5rem)] items-center overflow-hidden py-14 lg:py-20">
      {/* 背景：只留两团氛围光。B 组首屏去掉轨道系统，让位给主张与视频 */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="animate-hero-drift-a absolute -top-32 left-1/4 h-[500px] w-[500px] rounded-full bg-accent/10 blur-[120px]" />
        <div className="animate-hero-drift-b absolute right-4 top-1/3 h-[450px] w-[450px] rounded-full bg-accent/10 blur-[140px]" />
      </div>

      <div className="relative z-10 mx-auto max-w-7xl px-6 lg:px-12">
        <div className="grid grid-cols-1 items-stretch gap-12 lg:grid-cols-12 lg:gap-14">
          <div className="flex flex-col items-start lg:col-span-6 lg:justify-between">
            <h1 className="mb-6 text-4xl font-semibold leading-[1.25] text-ink sm:text-5xl lg:text-[56px]">
              生意照常，
              <br />
              <span className="text-accent">你不用照常忙</span>。
            </h1>

            <p className="mb-5 max-w-xl text-base leading-relaxed sm:text-lg">
              <span className="font-medium text-ink">等你打开手机，大部分已经处理好了。</span>
              <span className="text-ink-soft">
                咨询它接，客户它记，该跟的单它跟——你只看一眼、点一下、问一句。
              </span>
            </p>

            <p className="mb-9 font-mono text-xs tracking-wider text-ink-soft">
              简单 · 自动 · 智能 —— 跑在商家自有的微信生态里
            </p>

            <div className="flex w-full flex-wrap items-center gap-4 sm:w-auto">
              <a
                href="/benefits"
                className="shadow-card inline-flex items-center gap-2 rounded-full bg-accent px-7 py-3.5 text-sm font-medium tracking-wide text-canvas transition-all hover:bg-accent-light"
              >
                <Receipt className="h-4 w-4" />
                <span>算一笔商家的账</span>
              </a>
              <a
                href="#one-day"
                className="inline-flex items-center gap-2 rounded-full border border-canvas-border px-7 py-3.5 text-sm font-medium tracking-wide text-ink-soft transition-all hover:border-accent hover:text-accent"
              >
                <span>看看有它的同一天</span>
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>
          </div>

          {/* 介绍视频：与 A 组同一位置、同一交互，只换内容 */}
          <div className="flex justify-center lg:col-span-6 lg:justify-end">
            <div className="flex w-full max-w-2xl flex-col justify-between">
              <div className="shadow-card-lg relative overflow-hidden rounded-2xl border border-canvas-border bg-canvas-deep">
                <video
                  ref={videoRef}
                  src="/videos/remo-day.mp4"
                  poster="/videos/remo-day-poster.jpg"
                  controls
                  playsInline
                  preload="metadata"
                  aria-label="如故 Remo：老板的一天，过两遍"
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
                      src="/videos/remo-day-poster.jpg"
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                    <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-accent/95 shadow-card-lg transition-transform duration-200 group-hover:scale-105">
                      <svg viewBox="0 0 24 24" className="ml-1 h-6 w-6 fill-canvas">
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    </span>
                  </button>
                )}
              </div>
              <p className="mt-3 text-center font-mono text-xs tracking-widest text-ink-muted">
                80 秒视频 · 老板的一天，过两遍
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
