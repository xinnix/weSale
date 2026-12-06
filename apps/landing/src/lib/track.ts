import { parseAbCookie } from './ab';

/**
 * 落地页埋点公共件：会话 id、分组读取、上报通道。
 * TrackPageView（访问）与 TrackInteractions（点击 / 播放）共用。
 */

export const SESSION_KEY = 'wesale_sid';

export type TrackEventName = 'page_view' | 'cta_click' | 'video_play';

export interface TrackPayload {
  /** 缺省 page_view */
  event?: TrackEventName;
  path: string;
  /** 点击目标（站内路径 / 锚点 / 外域主机名 / 按钮文字）或视频文件名 */
  target?: string;
  /** 首页 A/B 分组；没有 cookie（直进二级页、禁用 cookie）时为空 */
  variant?: string | null;
  referrer?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  sessionId?: string;
}

export function getOrCreateSessionId(): string {
  if (typeof window === 'undefined') return '';
  try {
    let sid = sessionStorage.getItem(SESSION_KEY);
    if (!sid) {
      sid = crypto.randomUUID();
      sessionStorage.setItem(SESSION_KEY, sid);
    }
    return sid;
  } catch {
    return '';
  }
}

/** 当前访客的首页分组（middleware 写入的 cookie）；取不到返回 null */
export function readAbVariant(): string | null {
  if (typeof document === 'undefined') return null;
  return parseAbCookie(document.cookie);
}

function resolveEndpoint(): string {
  const endpoint = process.env.NEXT_PUBLIC_TRACK_ENDPOINT || '/api/landing/track';
  return endpoint.startsWith('http') ? endpoint : `${window.location.origin}${endpoint}`;
}

/**
 * 上报一次事件。埋点绝不能影响页面——所有失败静默。
 *
 * event / target / variant 是后加的字段，API 入参是白名单校验，旧版 API 会直接拒收。
 * 新版 landing 若先于 API 上线：访问事件自动退回旧载荷重发，保住 PV；
 * 交互事件没有旧载荷可退，直接放弃——不能把点击伪装成访问，那会污染 PV。
 */
export function sendTrack(payload: TrackPayload): void {
  if (typeof window === 'undefined') return;
  const url = resolveEndpoint();
  const { event = 'page_view', target, variant, ...legacy } = payload;
  const extended: Record<string, unknown> = { ...legacy, event };
  if (target) extended.target = target;
  if (variant) extended.variant = variant;

  // 先走 fetch 是为了拿回执（sendBeacon 没有回执，感知不到被旧版 API 拒收）；keepalive 保证离开页面时也能送达
  fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(extended),
    keepalive: true,
  })
    .then((res) => {
      if (!res.ok && event === 'page_view') beacon(url, legacy);
    })
    .catch(() => {
      if (event === 'page_view') beacon(url, legacy);
    });
}

function beacon(url: string, body: Record<string, unknown>) {
  try {
    navigator.sendBeacon?.(url, new Blob([JSON.stringify(body)], { type: 'application/json' }));
  } catch {
    // silent fail
  }
}
