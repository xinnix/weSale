'use client';

import { useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { getOrCreateSessionId, readAbVariant, sendTrack } from '@/lib/track';

type Props = {
  /**
   * 页面实际渲染的分组。首页 B 组由页面显式声明（以渲染结果为准）；
   * 其余页面不传，回落到分组 cookie——访客从哪一版首页过来，就记到哪一组。
   */
  variant?: string;
};

export function TrackPageView({ variant }: Props = {}) {
  const searchParams = useSearchParams();

  useEffect(() => {
    sendTrack({
      path: window.location.pathname,
      referrer: document.referrer || null,
      utmSource: searchParams.get('utm_source'),
      utmMedium: searchParams.get('utm_medium'),
      utmCampaign: searchParams.get('utm_campaign'),
      sessionId: getOrCreateSessionId(),
      variant: variant ?? readAbVariant(),
    });
  }, [searchParams, variant]);

  return null;
}
