import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { EventService } from '../../event/services/event.service';
import { createHash } from 'crypto';

/** /landing/track 接受的事件类型：访问落访问表；点击 / 播放只进统一事件流 */
export const LANDING_TRACK_EVENTS = ['page_view', 'cta_click', 'video_play'] as const;
export type LandingTrackEvent = (typeof LANDING_TRACK_EVENTS)[number];

type AbVariant = 'a' | 'b';

const AB_EVENT_TYPES = [
  'behavior.page_viewed',
  'behavior.cta_clicked',
  'behavior.video_played',
] as const;

@Injectable()
export class LandingTrackService {
  private readonly logger = new Logger(LandingTrackService.name);

  constructor(
    private readonly prisma: PrismaService,
    // 可选：landing-stats tRPC 路由手动构造本服务（纯读路径），打点仅在 Nest DI 完整注入时生效
    private readonly eventService?: EventService,
  ) {}

  async track(input: {
    path: string;
    referrer?: string | null;
    utmSource?: string | null;
    utmMedium?: string | null;
    utmCampaign?: string | null;
    sessionId?: string | null;
    userAgent?: string | null;
    ip?: string | null;
    event?: LandingTrackEvent;
    target?: string | null;
    variant?: string | null;
  }) {
    const path = (input.path || '/').slice(0, 255);
    const referrer = (input.referrer || null)?.slice(0, 512) || null;
    const utmSource = (input.utmSource || null)?.slice(0, 128) || null;
    const utmMedium = (input.utmMedium || null)?.slice(0, 128) || null;
    const utmCampaign = (input.utmCampaign || null)?.slice(0, 128) || null;
    const userAgent = (input.userAgent || null)?.slice(0, 512) || null;
    const target = (input.target || null)?.slice(0, 255) || null;
    const variant: AbVariant | undefined =
      input.variant === 'a' || input.variant === 'b' ? input.variant : undefined;

    const sessionId =
      input.sessionId?.slice(0, 64) ||
      this.deriveSessionId({ ip: input.ip, userAgent: input.userAgent });
    const ipHash = input.ip ? this.hashIp(input.ip) : null;

    try {
      if (input.event && input.event !== 'page_view') {
        // 行为事件只进统一事件流：匿名会话没有身份键，也不该落访问表——PV 口径不能被点击污染。
        // 没有目标的点击无从聚合，直接丢弃。
        if (target) {
          await this.eventService?.emit({
            type: input.event === 'cta_click' ? 'behavior.cta_clicked' : 'behavior.video_played',
            sessionId,
            payload: { path, target, variant },
          });
        }
        return;
      }

      const view = await this.prisma.landingPageView.create({
        data: {
          path,
          referrer,
          utmSource,
          utmMedium,
          utmCampaign,
          sessionId,
          userAgent,
          ipHash,
        },
      });
      // 统一事件流打点（vision §4.3，best-effort）：匿名浏览无身份键，sessionId 串联
      void this.eventService?.emit({
        type: 'behavior.page_viewed',
        sessionId,
        payload: {
          path,
          referrer: referrer ?? undefined,
          utmSource: utmSource ?? undefined,
          utmMedium: utmMedium ?? undefined,
          utmCampaign: utmCampaign ?? undefined,
          variant,
        },
        occurredAt: view.createdAt,
      });
    } catch (err) {
      this.logger.warn(`Failed to record landing event: ${(err as Error).message}`);
    }
  }

  private deriveSessionId({ ip, userAgent }: { ip?: string | null; userAgent?: string | null }) {
    const raw = `${ip || ''}|${userAgent || ''}`;
    return createHash('sha256').update(raw).digest('hex').slice(0, 32);
  }

  private hashIp(ip: string) {
    return createHash('sha256').update(ip).digest('hex').slice(0, 32);
  }

  async getOverview(since: Date) {
    const [pv, uv, rows] = await Promise.all([
      this.prisma.landingPageView.count({ where: { createdAt: { gte: since } } }),
      this.prisma.landingPageView.groupBy({
        by: ['sessionId'],
        where: { createdAt: { gte: since }, sessionId: { not: null } },
        _count: { _all: true },
      }),
      this.prisma.landingPageView.findMany({
        where: { createdAt: { gte: since } },
        select: { sessionId: true, path: true, utmSource: true, referrer: true },
      }),
    ]);

    return {
      pv,
      uv: uv.length,
      entryCount: rows.filter((r) => !r.referrer).length,
    };
  }

  async getTimeSeries(since: Date, days: number) {
    const rows = await this.prisma.landingPageView.findMany({
      where: { createdAt: { gte: since } },
      select: { createdAt: true, sessionId: true },
    });

    const buckets = new Array(days).fill(0).map((_, i) => {
      const date = new Date();
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() - (days - 1 - i));
      return { date: date.toISOString().slice(0, 10), pv: 0, uvSet: new Set<string>() };
    });

    for (const r of rows) {
      const d = r.createdAt.toISOString().slice(0, 10);
      const idx = buckets.findIndex((b) => b.date === d);
      if (idx >= 0) {
        buckets[idx].pv += 1;
        if (r.sessionId) buckets[idx].uvSet.add(r.sessionId);
      }
    }

    return buckets.map((b) => ({ date: b.date, pv: b.pv, uv: b.uvSet.size }));
  }

  async getTopPaths(since: Date, limit = 5) {
    const rows = await this.prisma.landingPageView.groupBy({
      by: ['path'],
      where: { createdAt: { gte: since } },
      _count: { _all: true },
      orderBy: { _count: { id: 'desc' } },
      take: limit,
    });
    return rows.map((r) => ({ path: r.path, count: r._count._all }));
  }

  async getTopSources(since: Date, limit = 5) {
    const rows = await this.prisma.landingPageView.findMany({
      where: { createdAt: { gte: since } },
      select: { referrer: true, utmSource: true, sessionId: true },
    });

    const map = new Map<string, { pv: number; uvSet: Set<string> }>();
    for (const r of rows) {
      const source = r.utmSource || this.normalizeReferrer(r.referrer) || '直接访问';
      const entry = map.get(source) || { pv: 0, uvSet: new Set<string>() };
      entry.pv += 1;
      if (r.sessionId) entry.uvSet.add(r.sessionId);
      map.set(source, entry);
    }

    return Array.from(map.entries())
      .map(([source, v]) => ({ source, pv: v.pv, uv: v.uvSet.size }))
      .sort((a, b) => b.pv - a.pv)
      .slice(0, limit);
  }

  /**
   * 首页 A/B 实验：按分组聚合「首页访客 → 转化动作」。
   * 数据源是统一事件流而不是访问表——访问表没有分组列，且它的 PV 口径不能混进点击。
   * 只认 source=landing（小程序端也能上报 behavior.* 事件，不混进来）。
   */
  async getAbTest(since: Date) {
    const rows = await this.prisma.event.findMany({
      where: { source: 'landing', type: { in: [...AB_EVENT_TYPES] }, occurredAt: { gte: since } },
      select: { type: true, sessionId: true, payload: true },
    });

    const empty = () => ({
      home: new Set<string>(),
      benefits: new Set<string>(),
      solutions: new Set<string>(),
      videoPlays: 0,
      calcClicks: 0,
      solutionsClicks: 0,
      experienceClicks: 0,
      clicks: 0,
    });
    const acc: Record<AbVariant, ReturnType<typeof empty>> = { a: empty(), b: empty() };

    for (const r of rows) {
      const p = (r.payload ?? {}) as Record<string, unknown>;
      if (p.variant !== 'a' && p.variant !== 'b') continue;
      const sid = r.sessionId || '';
      const path = typeof p.path === 'string' ? p.path : '';
      const target = typeof p.target === 'string' ? p.target : '';
      const a = acc[p.variant];

      // 首页访客 = 在首页有过任何访问或动作的会话。访问事件是 best-effort 写入，
      // 只认访问事件的话，丢了访问的会话会出现「有转化、没访客」，把到达率抬高。
      if (path === '/') a.home.add(sid);

      if (r.type === 'behavior.page_viewed') {
        if (path.startsWith('/benefits')) a.benefits.add(sid);
        else if (path.startsWith('/solutions')) a.solutions.add(sid);
      } else if (r.type === 'behavior.video_played') {
        a.videoPlays += 1;
      } else {
        a.clicks += 1;
        if (target.startsWith('/benefits')) a.calcClicks += 1;
        else if (target.startsWith('/solutions')) a.solutionsClicks += 1;
        else if (target.startsWith('#experience')) a.experienceClicks += 1;
      }
    }

    const out = (a: ReturnType<typeof empty>) => ({
      homeVisitors: a.home.size,
      videoPlays: a.videoPlays,
      clicks: a.clicks,
      calcClicks: a.calcClicks,
      benefitsVisitors: a.benefits.size,
      solutionsClicks: a.solutionsClicks,
      solutionsVisitors: a.solutions.size,
      experienceClicks: a.experienceClicks,
    });
    return { a: out(acc.a), b: out(acc.b) };
  }

  private normalizeReferrer(referrer: string | null): string | null {
    if (!referrer) return null;
    try {
      const u = new URL(referrer);
      return u.hostname;
    } catch {
      return null;
    }
  }
}
