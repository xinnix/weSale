import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LandingTrackService } from './landing-track.service';

/**
 * 落地页埋点写入（/landing/track）：
 * - 访问 → 访问表 + 统一事件流（带首页 A/B 分组）
 * - 点击 / 播放 → 只进统一事件流（访问表的 PV 口径不能被点击污染）
 * - 埋点红线：任何失败不抛出
 */
function makeService(opts: { createFails?: boolean } = {}) {
  const views: any[] = [];
  const prisma: any = {
    landingPageView: {
      create: vi.fn(async ({ data }: any) => {
        if (opts.createFails) throw new Error('db down');
        views.push(data);
        return { createdAt: new Date('2026-11-23T10:00:00Z') };
      }),
    },
    event: { findMany: vi.fn() },
  };
  const emit = vi.fn(async (_input: unknown) => null);
  const service = new LandingTrackService(prisma, { emit } as any);
  (service as any).logger = { warn: vi.fn() };
  return { service, prisma, emit, views };
}

describe('LandingTrackService.track', () => {
  beforeEach(() => vi.clearAllMocks());

  it('访问（缺省 event）→ 落访问表 + 事件流带分组', async () => {
    const { service, prisma, emit, views } = makeService();
    await service.track({ path: '/', sessionId: 's1', variant: 'b', ip: '1.2.3.4' });

    expect(views).toHaveLength(1);
    expect(views[0]).toMatchObject({ path: '/', sessionId: 's1' });
    expect(prisma.landingPageView.create).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'behavior.page_viewed',
        sessionId: 's1',
        payload: expect.objectContaining({ path: '/', variant: 'b' }),
      }),
    );
  });

  it('旧版 landing 的访问（不带新字段）照常通过，分组为空', async () => {
    const { service, emit, views } = makeService();
    await service.track({ path: '/business' });

    expect(views).toHaveLength(1);
    expect(emit).toHaveBeenCalledWith(
      expect.objectContaining({ payload: expect.objectContaining({ path: '/business' }) }),
    );
    expect(
      (emit.mock.calls[0][0] as { payload: { variant?: string } }).payload.variant,
    ).toBeUndefined();
  });

  it('点击 → 只进事件流，不落访问表', async () => {
    const { service, prisma, emit, views } = makeService();
    await service.track({
      path: '/',
      sessionId: 's1',
      event: 'cta_click',
      target: '/benefits',
      variant: 'a',
    });

    expect(views).toHaveLength(0);
    expect(prisma.landingPageView.create).not.toHaveBeenCalled();
    expect(emit).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'behavior.cta_clicked',
        payload: { path: '/', target: '/benefits', variant: 'a' },
      }),
    );
  });

  it('播放 → behavior.video_played', async () => {
    const { service, emit, views } = makeService();
    await service.track({ path: '/', event: 'video_play', target: 'remo-day.mp4', variant: 'b' });

    expect(views).toHaveLength(0);
    expect(emit).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'behavior.video_played',
        payload: { path: '/', target: 'remo-day.mp4', variant: 'b' },
      }),
    );
  });

  it('没有目标的点击无从聚合 → 丢弃；不合法的分组值不写入', async () => {
    const { service, emit, views } = makeService();
    await service.track({ path: '/', event: 'cta_click' });
    await service.track({ path: '/', event: 'cta_click', target: '#experience', variant: 'c' });

    expect(views).toHaveLength(0);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(
      (emit.mock.calls[0][0] as { payload: { variant?: string } }).payload.variant,
    ).toBeUndefined();
  });

  it('访问表写失败 → 不抛出（埋点不能阻断请求）', async () => {
    const { service } = makeService({ createFails: true });
    await expect(service.track({ path: '/' })).resolves.toBeUndefined();
    expect((service as any).logger.warn).toHaveBeenCalledTimes(1);
  });
});

describe('LandingTrackService.getAbTest', () => {
  beforeEach(() => vi.clearAllMocks());

  it('只取 landing 来源；按分组聚合「首页访客 → 转化动作」，同一会话只算一个访客', async () => {
    const { service, prisma } = makeService();
    prisma.event.findMany.mockResolvedValue([
      { type: 'behavior.page_viewed', sessionId: 's1', payload: { path: '/', variant: 'a' } },
      { type: 'behavior.page_viewed', sessionId: 's1', payload: { path: '/', variant: 'a' } },
      {
        type: 'behavior.page_viewed',
        sessionId: 's1',
        payload: { path: '/benefits', variant: 'a' },
      },
      {
        type: 'behavior.video_played',
        sessionId: 's1',
        payload: { path: '/', target: 'remo-intro.mp4', variant: 'a' },
      },
      {
        type: 'behavior.cta_clicked',
        sessionId: 's2',
        payload: { path: '/', target: '/benefits', variant: 'a' },
      },
      {
        type: 'behavior.cta_clicked',
        sessionId: 's2',
        payload: { path: '/', target: '/solutions', variant: 'a' },
      },
      {
        type: 'behavior.cta_clicked',
        sessionId: 's2',
        payload: { path: '/', target: '其它按钮', variant: 'a' },
      },
      { type: 'behavior.page_viewed', sessionId: 's3', payload: { path: '/', variant: 'b' } },
      {
        type: 'behavior.page_viewed',
        sessionId: 's3',
        payload: { path: '/benefits', variant: 'b' },
      },
      {
        type: 'behavior.page_viewed',
        sessionId: 's3',
        payload: { path: '/solutions', variant: 'b' },
      },
      {
        type: 'behavior.cta_clicked',
        sessionId: 's3',
        payload: { path: '/', target: '#experience', variant: 'b' },
      },
      // 未分组的访问与事件不计入
      { type: 'behavior.page_viewed', sessionId: 's4', payload: { path: '/' } },
      { type: 'behavior.page_viewed', sessionId: 's5', payload: null },
    ]);
    const since = new Date('2026-11-16T00:00:00Z');

    const result = await service.getAbTest(since);

    expect(prisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ source: 'landing', occurredAt: { gte: since } }),
      }),
    );
    expect(result).toEqual({
      a: {
        homeVisitors: 2,
        videoPlays: 1,
        clicks: 3,
        calcClicks: 1,
        benefitsVisitors: 1,
        solutionsClicks: 1,
        solutionsVisitors: 0,
        experienceClicks: 0,
      },
      b: {
        homeVisitors: 1,
        videoPlays: 0,
        clicks: 1,
        calcClicks: 0,
        benefitsVisitors: 1,
        solutionsClicks: 0,
        solutionsVisitors: 1,
        experienceClicks: 1,
      },
    });
  });
});
