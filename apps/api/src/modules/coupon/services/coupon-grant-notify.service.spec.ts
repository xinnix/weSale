import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { CouponGrantNotifyService } from './coupon-grant-notify.service';

const FUTURE = new Date(Date.now() + 7 * 24 * 3600 * 1000);

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** webp 魔数（RIFF....WEBP）：detectImageFormat 判为 unknown，模拟商品主图 webp */
const WEBP_BYTES = [0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50];
const HTML_BYTES = Array.from(Buffer.from('<html>404</html>', 'utf8'));

function toArrayBuffer(bytes: number[]): ArrayBuffer {
  return Uint8Array.from(bytes).buffer;
}

function okImageResponse(bytes: number[]) {
  return {
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'image/png' }),
    arrayBuffer: async () => toArrayBuffer(bytes),
  };
}

function buildInput(overrides: Record<string, any> = {}) {
  return {
    grantId: 'g1',
    userId: 'u1',
    couponToken: 'tok123',
    templateName: '新人礼券',
    coverImage: 'images/x.png',
    expireAt: FUTURE,
    ...overrides,
  };
}

function buildDeps() {
  const prisma = {
    contact: { findFirst: vi.fn().mockResolvedValue(null) },
    conversationSession: { findFirst: vi.fn().mockResolvedValue(null) },
    user: { findUnique: vi.fn().mockResolvedValue(null) },
    couponGrant: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
  };
  const settings = { get: vi.fn((key: string) => '') };
  const wecomApi = {
    getAccessToken: vi.fn().mockResolvedValue('at'),
    uploadTempImage: vi.fn().mockResolvedValue({ media_id: 'm1' }),
    sendKfMessage: vi.fn().mockResolvedValue({ errcode: 0 }),
  };
  const wechat = { sendSubscribeMessage: vi.fn().mockResolvedValue({ ok: true }) };
  const redis = {
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue(undefined),
  };
  return { prisma, settings, wecomApi, wechat, redis };
}

function buildService(deps: ReturnType<typeof buildDeps>) {
  return new CouponGrantNotifyService(
    deps.prisma as any,
    deps.settings as any,
    deps.wecomApi as any,
    deps.wechat as any,
    deps.redis as any,
  );
}

describe('CouponGrantNotifyService 双通道站外通知', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(okImageResponse(PNG_MAGIC)));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('KF 命中：48h 窗口内发小程序卡片 → 置 NOTIFIED（CLAIMED 竞态不覆盖）', async () => {
    const deps = buildDeps();
    deps.prisma.contact.findFirst.mockResolvedValue({ id: 'c1', externalUserId: 'wo1' });
    deps.prisma.conversationSession.findFirst.mockResolvedValue({ openKfId: 'kf1' });
    deps.settings.get.mockImplementation((key: string) => (key === 'MINIAPP_APPID' ? 'wxapp' : ''));
    const svc = buildService(deps);
    const hit = await svc.notifyGrant(buildInput());
    expect(hit).toBeUndefined();
    expect(deps.wecomApi.sendKfMessage).toHaveBeenCalledWith(
      'at',
      expect.objectContaining({
        touser: 'wo1',
        open_kfid: 'kf1',
        msgtype: 'miniprogram',
        miniprogram: expect.objectContaining({
          appid: 'wxapp',
          pagepath: 'pages/coupon/redeem.html?token=tok123',
        }),
      }),
    );
    expect(deps.prisma.couponGrant.updateMany).toHaveBeenCalledWith({
      where: { id: 'g1', touchStatus: { not: 'CLAIMED' } },
      data: { touchStatus: 'NOTIFIED', notifiedAt: expect.any(Date) },
    });
    // KF 命中即返回，不落订阅消息
    expect(deps.wechat.sendSubscribeMessage).not.toHaveBeenCalled();
  });

  it('无关联企微客户 → 降级订阅消息', async () => {
    const deps = buildDeps();
    deps.prisma.user.findUnique.mockResolvedValue({ openid: 'o1' });
    deps.settings.get.mockImplementation((key: string) =>
      key === 'SUBSCRIBE_TMPL_COUPON' ? 'tmpl1' : '',
    );
    const svc = buildService(deps);
    await svc.notifyGrant(buildInput());
    expect(deps.wechat.sendSubscribeMessage).toHaveBeenCalledWith(
      'o1',
      'tmpl1',
      { thing1: { value: '新人礼券' }, time2: { value: expect.any(String) } },
      'pages/index',
    );
    expect(deps.prisma.couponGrant.updateMany).toHaveBeenCalledWith({
      where: { id: 'g1', touchStatus: { not: 'CLAIMED' } },
      data: { touchStatus: 'NOTIFIED', notifiedAt: expect.any(Date) },
    });
  });

  it('不在 48h 窗口 → 降级订阅消息', async () => {
    const deps = buildDeps();
    deps.prisma.contact.findFirst.mockResolvedValue({ id: 'c1', externalUserId: 'wo1' });
    deps.prisma.conversationSession.findFirst.mockResolvedValue(null);
    deps.prisma.user.findUnique.mockResolvedValue({ openid: 'o1' });
    deps.settings.get.mockImplementation((key: string) =>
      key === 'SUBSCRIBE_TMPL_COUPON' ? 'tmpl1' : '',
    );
    const svc = buildService(deps);
    await svc.notifyGrant(buildInput());
    expect(deps.wecomApi.sendKfMessage).not.toHaveBeenCalled();
    expect(deps.wechat.sendSubscribeMessage).toHaveBeenCalled();
  });

  it('KF send_msg 失败 → 降级订阅消息', async () => {
    const deps = buildDeps();
    deps.prisma.contact.findFirst.mockResolvedValue({ id: 'c1', externalUserId: 'wo1' });
    deps.prisma.conversationSession.findFirst.mockResolvedValue({ openKfId: 'kf1' });
    deps.settings.get.mockImplementation((key: string) =>
      key === 'MINIAPP_APPID' ? 'wxapp' : key === 'SUBSCRIBE_TMPL_COUPON' ? 'tmpl1' : '',
    );
    deps.wecomApi.sendKfMessage.mockResolvedValue({ errcode: 95018, errmsg: 'restricted' });
    deps.prisma.user.findUnique.mockResolvedValue({ openid: 'o1' });
    const svc = buildService(deps);
    await svc.notifyGrant(buildInput());
    expect(deps.wecomApi.sendKfMessage).toHaveBeenCalled();
    expect(deps.wechat.sendSubscribeMessage).toHaveBeenCalled();
  });

  it('订阅失败（43101 未授权）→ 留 PENDING 不置 NOTIFIED、不抛错', async () => {
    const deps = buildDeps();
    deps.prisma.user.findUnique.mockResolvedValue({ openid: 'o1' });
    deps.settings.get.mockImplementation((key: string) =>
      key === 'SUBSCRIBE_TMPL_COUPON' ? 'tmpl1' : '',
    );
    deps.wechat.sendSubscribeMessage.mockResolvedValue({ ok: false, errcode: 43101 });
    const svc = buildService(deps);
    await expect(svc.notifyGrant(buildInput())).resolves.toBeUndefined();
    expect(deps.prisma.couponGrant.updateMany).not.toHaveBeenCalled();
  });

  it('模板未配置（SUBSCRIBE_TMPL_COUPON 空）→ 整链路静默跳过，不查用户不发消息', async () => {
    const deps = buildDeps();
    const svc = buildService(deps);
    await expect(svc.notifyGrant(buildInput())).resolves.toBeUndefined();
    expect(deps.prisma.user.findUnique).not.toHaveBeenCalled();
    expect(deps.wechat.sendSubscribeMessage).not.toHaveBeenCalled();
    expect(deps.prisma.couponGrant.updateMany).not.toHaveBeenCalled();
  });

  it('用户无 openid → 静默留 PENDING', async () => {
    const deps = buildDeps();
    deps.prisma.user.findUnique.mockResolvedValue({ openid: null });
    deps.settings.get.mockImplementation((key: string) =>
      key === 'SUBSCRIBE_TMPL_COUPON' ? 'tmpl1' : '',
    );
    const svc = buildService(deps);
    await expect(svc.notifyGrant(buildInput())).resolves.toBeUndefined();
    expect(deps.wechat.sendSubscribeMessage).not.toHaveBeenCalled();
    expect(deps.prisma.couponGrant.updateMany).not.toHaveBeenCalled();
  });

  it('thing1 超 20 字截断（微信模板字段上限）', async () => {
    const deps = buildDeps();
    deps.prisma.user.findUnique.mockResolvedValue({ openid: 'o1' });
    deps.settings.get.mockImplementation((key: string) =>
      key === 'SUBSCRIBE_TMPL_COUPON' ? 'tmpl1' : '',
    );
    const svc = buildService(deps);
    await svc.notifyGrant(
      buildInput({ templateName: '一二三四五六七八九十一二三四五六七八九十超长券名' }),
    );
    const data = deps.wechat.sendSubscribeMessage.mock.calls[0][2] as Record<
      string,
      { value: string }
    >;
    expect(data.thing1.value).toHaveLength(20);
  });

  it('全链路异常不外抛（降级红线）：封面拉取失败也静默返回', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    const deps = buildDeps();
    deps.prisma.contact.findFirst.mockResolvedValue({ id: 'c1', externalUserId: 'wo1' });
    deps.prisma.conversationSession.findFirst.mockResolvedValue({ openKfId: 'kf1' });
    deps.settings.get.mockImplementation((key: string) => (key === 'MINIAPP_APPID' ? 'wxapp' : ''));
    const svc = buildService(deps);
    await expect(svc.notifyGrant(buildInput())).resolves.toBeUndefined();
    expect(deps.prisma.couponGrant.updateMany).not.toHaveBeenCalled();
  });
});

/** 公网 SERVER_URL + 商品封面（resolveCardCoverUrl 不走 localhost 回落） */
function usePublicServerUrl(deps: ReturnType<typeof buildDeps>) {
  deps.settings.get.mockImplementation((key: string) => {
    if (key === 'MINIAPP_APPID') return 'wxapp';
    if (key === 'SUBSCRIBE_TMPL_COUPON') return '';
    if (key === 'SERVER_URL') return 'https://cdn.example.com';
    return '';
  });
}

describe('CouponGrantNotifyService KF 卡片封面稳健性与媒体缓存', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('封面非 PNG/JPEG（webp 魔数）→ 回落默认封面并成功出卡', async () => {
    const deps = buildDeps();
    usePublicServerUrl(deps);
    deps.prisma.contact.findFirst.mockResolvedValue({ id: 'ct1', externalUserId: 'ext1' });
    deps.prisma.conversationSession.findFirst.mockResolvedValue({ openKfId: 'kf1' });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(okImageResponse(WEBP_BYTES))
      .mockResolvedValueOnce(okImageResponse(PNG_MAGIC));
    vi.stubGlobal('fetch', fetchMock);
    const svc = buildService(deps);
    await svc.notifyGrant(buildInput({ coverImage: 'images/x.webp' }));

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe('https://cdn.example.com/images/x.webp');
    expect(fetchMock.mock.calls[1][0]).toBe(
      'https://cdn.example.com/images/default-card-cover.png',
    );
    expect(deps.wecomApi.uploadTempImage).toHaveBeenCalledWith(
      'at',
      expect.any(Buffer),
      'grant-card.png',
    );
    expect(deps.wecomApi.sendKfMessage).toHaveBeenCalledWith(
      'at',
      expect.objectContaining({
        msgtype: 'miniprogram',
        miniprogram: expect.objectContaining({ thumb_media_id: 'm1' }),
      }),
    );
    // 默认封面 media_id 写独立缓存 key
    expect(deps.redis.set).toHaveBeenCalledWith(
      'coupon:grant:card:thumb_media_id:default',
      'm1',
      expect.any(Number),
    );
    expect(deps.prisma.couponGrant.updateMany).toHaveBeenCalledWith({
      where: { id: 'g1', touchStatus: { not: 'CLAIMED' } },
      data: { touchStatus: 'NOTIFIED', notifiedAt: expect.any(Date) },
    });
  });

  it('封面返回 HTML 兜底页（非图片魔数）→ 回落默认封面并成功出卡', async () => {
    const deps = buildDeps();
    usePublicServerUrl(deps);
    deps.prisma.contact.findFirst.mockResolvedValue({ id: 'ct1', externalUserId: 'ext1' });
    deps.prisma.conversationSession.findFirst.mockResolvedValue({ openKfId: 'kf1' });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ...okImageResponse(HTML_BYTES),
        headers: new Headers({ 'content-type': 'text/html' }),
      })
      .mockResolvedValueOnce(okImageResponse(PNG_MAGIC));
    vi.stubGlobal('fetch', fetchMock);
    const svc = buildService(deps);
    await svc.notifyGrant(buildInput({ coverImage: 'images/x.png' }));

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toBe(
      'https://cdn.example.com/images/default-card-cover.png',
    );
    expect(deps.wecomApi.sendKfMessage).toHaveBeenCalledWith(
      'at',
      expect.objectContaining({ msgtype: 'miniprogram' }),
    );
  });

  it('封面 HTTP 非 2xx → 回落默认封面', async () => {
    const deps = buildDeps();
    usePublicServerUrl(deps);
    deps.prisma.contact.findFirst.mockResolvedValue({ id: 'ct1', externalUserId: 'ext1' });
    deps.prisma.conversationSession.findFirst.mockResolvedValue({ openKfId: 'kf1' });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        headers: new Headers(),
        arrayBuffer: async () => toArrayBuffer([]),
      })
      .mockResolvedValueOnce(okImageResponse(PNG_MAGIC));
    vi.stubGlobal('fetch', fetchMock);
    const svc = buildService(deps);
    await svc.notifyGrant(buildInput({ coverImage: 'images/x.png' }));

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toBe(
      'https://cdn.example.com/images/default-card-cover.png',
    );
    expect(deps.wecomApi.sendKfMessage).toHaveBeenCalledWith(
      'at',
      expect.objectContaining({ msgtype: 'miniprogram' }),
    );
  });

  it('封面 fetch 抛错（网络异常/超时）→ 回落默认封面', async () => {
    const deps = buildDeps();
    usePublicServerUrl(deps);
    deps.prisma.contact.findFirst.mockResolvedValue({ id: 'ct1', externalUserId: 'ext1' });
    deps.prisma.conversationSession.findFirst.mockResolvedValue({ openKfId: 'kf1' });
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('The operation was aborted due to timeout'))
      .mockResolvedValueOnce(okImageResponse(PNG_MAGIC));
    vi.stubGlobal('fetch', fetchMock);
    const svc = buildService(deps);
    await expect(
      svc.notifyGrant(buildInput({ coverImage: 'images/x.png' })),
    ).resolves.toBeUndefined();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toBe(
      'https://cdn.example.com/images/default-card-cover.png',
    );
    expect(deps.wecomApi.sendKfMessage).toHaveBeenCalledWith(
      'at',
      expect.objectContaining({ msgtype: 'miniprogram' }),
    );
  });

  it('默认封面也失败 → 降级订阅消息不抛错；订阅未配置时留 PENDING', async () => {
    const deps = buildDeps();
    usePublicServerUrl(deps);
    deps.prisma.contact.findFirst.mockResolvedValue({ id: 'ct1', externalUserId: 'ext1' });
    deps.prisma.conversationSession.findFirst.mockResolvedValue({ openKfId: 'kf1' });
    const fetchMock = vi.fn().mockRejectedValue(new Error('network down'));
    vi.stubGlobal('fetch', fetchMock);
    const svc = buildService(deps);
    await expect(
      svc.notifyGrant(buildInput({ coverImage: 'images/x.png' })),
    ).resolves.toBeUndefined();

    // 商品封面 + 默认封面各拉一次，均失败即放弃 KF 卡片
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(deps.wecomApi.uploadTempImage).not.toHaveBeenCalled();
    expect(deps.wecomApi.sendKfMessage).not.toHaveBeenCalled();
    expect(deps.prisma.couponGrant.updateMany).not.toHaveBeenCalled();
  });

  it('默认封面也失败 + 订阅模板已配置 → 降级订阅消息并回执 NOTIFIED', async () => {
    const deps = buildDeps();
    usePublicServerUrl(deps);
    deps.settings.get.mockImplementation((key: string) => {
      if (key === 'MINIAPP_APPID') return 'wxapp';
      if (key === 'SUBSCRIBE_TMPL_COUPON') return 'tmpl1';
      if (key === 'SERVER_URL') return 'https://cdn.example.com';
      return '';
    });
    deps.prisma.contact.findFirst.mockResolvedValue({ id: 'ct1', externalUserId: 'ext1' });
    deps.prisma.conversationSession.findFirst.mockResolvedValue({ openKfId: 'kf1' });
    deps.prisma.user.findUnique.mockResolvedValue({ openid: 'oX1' });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 502,
        headers: new Headers(),
        arrayBuffer: async () => toArrayBuffer([]),
      }),
    );
    const svc = buildService(deps);
    await expect(
      svc.notifyGrant(buildInput({ coverImage: 'images/x.png' })),
    ).resolves.toBeUndefined();

    expect(deps.wecomApi.sendKfMessage).not.toHaveBeenCalled();
    expect(deps.wechat.sendSubscribeMessage).toHaveBeenCalledWith(
      'oX1',
      'tmpl1',
      expect.anything(),
      'pages/index',
    );
    expect(deps.prisma.couponGrant.updateMany).toHaveBeenCalledWith({
      where: { id: 'g1', touchStatus: { not: 'CLAIMED' } },
      data: { touchStatus: 'NOTIFIED', notifiedAt: expect.any(Date) },
    });
  });

  it('缓存命中时不重复下载/上传 → 直接用缓存 thumb_media_id 出卡', async () => {
    const deps = buildDeps();
    usePublicServerUrl(deps);
    deps.prisma.contact.findFirst.mockResolvedValue({ id: 'ct1', externalUserId: 'ext1' });
    deps.prisma.conversationSession.findFirst.mockResolvedValue({ openKfId: 'kf1' });
    deps.redis.get.mockResolvedValue('cached-media-id');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const svc = buildService(deps);
    await svc.notifyGrant(buildInput({ coverImage: 'images/x.png' }));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(deps.wecomApi.uploadTempImage).not.toHaveBeenCalled();
    expect(deps.wecomApi.sendKfMessage).toHaveBeenCalledWith(
      'at',
      expect.objectContaining({
        msgtype: 'miniprogram',
        miniprogram: expect.objectContaining({ thumb_media_id: 'cached-media-id' }),
      }),
    );
    expect(deps.prisma.couponGrant.updateMany).toHaveBeenCalled();
  });

  it('Redis 读写异常静默退回直传（不影响发卡）', async () => {
    const deps = buildDeps();
    usePublicServerUrl(deps);
    deps.prisma.contact.findFirst.mockResolvedValue({ id: 'ct1', externalUserId: 'ext1' });
    deps.prisma.conversationSession.findFirst.mockResolvedValue({ openKfId: 'kf1' });
    deps.redis.get.mockRejectedValue(new Error('redis down'));
    deps.redis.set.mockRejectedValue(new Error('redis down'));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(okImageResponse(PNG_MAGIC)));
    const svc = buildService(deps);
    await expect(
      svc.notifyGrant(buildInput({ coverImage: 'images/x.png' })),
    ).resolves.toBeUndefined();

    expect(deps.wecomApi.uploadTempImage).toHaveBeenCalled();
    expect(deps.wecomApi.sendKfMessage).toHaveBeenCalledWith(
      'at',
      expect.objectContaining({
        msgtype: 'miniprogram',
        miniprogram: expect.objectContaining({ thumb_media_id: 'm1' }),
      }),
    );
  });
});
