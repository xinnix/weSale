'use client';

import { useRef, useState } from 'react';

/**
 * 「商家的账」演示视频（intro-video v9）：替老板把账算清楚的那支片子。
 * 播放器结构与 HeroSection 的介绍视频同款（玻璃拟态边框 + poster 图层固定封面）。
 */
export default function RoiVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoStarted, setVideoStarted] = useState(false);

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="glass-card rounded-[26px] p-2.5 shadow-card-lg">
        <div className="relative overflow-hidden rounded-[18px] bg-canvas-deep">
          <video
            ref={videoRef}
            src="/videos/remo-roi.mp4"
            poster="/videos/remo-roi-poster.jpg"
            controls
            playsInline
            preload="metadata"
            aria-label="如故 Remo 商家的账：替一家美妆小店把账算清楚"
            className="aspect-video w-full"
            onPlay={() => setVideoStarted(true)}
          />
          {/* 封面覆盖层：Chromium 预载后会用视频首帧盖掉 poster 属性，故用图层固定封面 */}
          {!videoStarted && (
            <button
              type="button"
              aria-label="播放商家的账演示视频"
              onClick={() => videoRef.current?.play()}
              className="group absolute inset-0 flex items-center justify-center"
            >
              <img
                src="/videos/remo-roi-poster.jpg"
                alt=""
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div
                aria-hidden
                className="absolute inset-0 bg-gradient-to-t from-cta/25 via-cta/5 to-transparent"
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
        50 秒视频 · 替你把账算一遍
      </p>
    </div>
  );
}
