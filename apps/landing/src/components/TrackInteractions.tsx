'use client';

import { useEffect } from 'react';
import { readAbVariant, sendTrack } from '@/lib/track';

const MAX_TARGET = 120;

/** 把被点的元素描述成稳定、可聚合的目标：站内链接记路径，外链记主机名，按钮记文字 */
function describe(el: Element): string | null {
  if (el instanceof HTMLAnchorElement) {
    const href = el.getAttribute('href');
    if (!href) return null;
    if (href.startsWith('#')) return href;
    try {
      const url = new URL(href, window.location.href);
      return url.origin === window.location.origin ? `${url.pathname}${url.hash}` : url.hostname;
    } catch {
      return href.slice(0, MAX_TARGET);
    }
  }
  const label =
    el.getAttribute('aria-label')?.trim() || (el as HTMLElement).innerText?.trim() || '';
  return label.replace(/\s+/g, ' ').slice(0, MAX_TARGET) || null;
}

/**
 * 转化动作埋点：事件委托监听全站链接 / 按钮点击与视频播放，各组页面用同一套口径。
 * 不改任何业务组件——A 组原页面的代码保持原样，也能被同样计量。
 *
 * 不计：带 aria-expanded 的开关（菜单 / 折叠）、data-track="off" 的区域、无目标的元素。
 */
export function TrackInteractions() {
  useEffect(() => {
    const base = () => ({
      path: window.location.pathname,
      variant: readAbVariant(),
    });

    const onClick = (e: MouseEvent) => {
      const start = e.target as Element | null;
      const el = start?.closest?.('a[href], button');
      // 视频封面上的播放钮会同时触发 video_play，这里不再记成一次点击
      if (
        !el ||
        el.closest('[data-track="off"]') ||
        el.hasAttribute('aria-expanded') ||
        /^播放/.test(el.getAttribute('aria-label') ?? '')
      )
        return;
      const target = describe(el);
      if (target) sendTrack({ ...base(), event: 'cta_click', target });
    };

    // 媒体事件不冒泡，只能在捕获阶段监听
    const onPlay = (e: Event) => {
      const src = (e.target as HTMLVideoElement).currentSrc;
      if (src) sendTrack({ ...base(), event: 'video_play', target: src.split('/').pop() });
    };

    document.addEventListener('click', onClick);
    document.addEventListener('play', onPlay, true);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('play', onPlay, true);
    };
  }, []);

  return null;
}
