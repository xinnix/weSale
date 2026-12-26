import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WecomApiService } from './wecom-api.service';

function createService() {
  // Redis 静默降级（与 spike 脚本一致）
  return new WecomApiService(null as any);
}

describe('WecomApiService 客户联系域', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    global.fetch = fetchMock as any;
  });
  afterEach(() => vi.restoreAllMocks());

  it('getMemberByCode：GET /auth/getuserinfo 返回 userid', async () => {
    fetchMock.mockResolvedValueOnce({ json: async () => ({ errcode: 0, userid: 'zhangsan' }) });
    const res = await createService().getMemberByCode('tk', 'CODE123');
    expect(res).toEqual({ userId: 'zhangsan', openId: undefined, errcode: 0 });
    expect(fetchMock.mock.calls[0][0]).toContain('auth/getuserinfo');
  });

  it('getMemberByCode：非成员（仅 openid）返回空 userId', async () => {
    fetchMock.mockResolvedValueOnce({ json: async () => ({ errcode: 0, openid: 'oXXXX' }) });
    const res = await createService().getMemberByCode('tk', 'CODE');
    expect(res.userId).toBeUndefined();
  });

  it('getExternalContact：解析 external_contact', async () => {
    fetchMock.mockResolvedValueOnce({
      json: async () => ({ errcode: 0, external_contact: { name: '王女士', avatar: 'https://x' } }),
    });
    const data = await createService().getExternalContact('tk', 'wmX');
    expect(data.external_contact.name).toBe('王女士');
    expect(fetchMock.mock.calls[0][0]).toContain('externalcontact/get');
  });

  it('markTags：POST mark_tag，body 含 add_tag', async () => {
    fetchMock.mockResolvedValueOnce({ json: async () => ({ errcode: 0 }) });
    await createService().markTags('tk', { externalUserId: 'wmX', addTag: ['tag1'] });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('externalcontact/mark_tag');
    expect(JSON.parse(init.body)).toEqual({ userid: 'wmX', add_tag: ['tag1'] });
  });

  it('addContactWay：POST add_contact_way', async () => {
    fetchMock.mockResolvedValueOnce({ json: async () => ({ errcode: 0, config_id: 'cfg1' }) });
    const res = await createService().addContactWay('tk', { type: 2, scene: 2, state: 'lc_x' });
    expect(res.config_id).toBe('cfg1');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('externalcontact/add_contact_way');
    expect(JSON.parse(init.body)).toMatchObject({ type: 2, scene: 2, state: 'lc_x' });
  });

  it('addContactWay：默认 skip_verify=true（免验证），显式 skipVerify:false 可覆盖', async () => {
    fetchMock.mockResolvedValueOnce({ json: async () => ({ errcode: 0, config_id: 'cfg1' }) });
    await createService().addContactWay('tk', { type: 2, scene: 2, state: 'lc_x' });
    const [, init1] = fetchMock.mock.calls[0];
    expect(JSON.parse(init1.body).skip_verify).toBe(true);

    fetchMock.mockResolvedValueOnce({ json: async () => ({ errcode: 0, config_id: 'cfg2' }) });
    await createService().addContactWay('tk', {
      type: 2,
      scene: 2,
      state: 'lc_x',
      skipVerify: false,
    });
    const [, init2] = fetchMock.mock.calls[1];
    expect(JSON.parse(init2.body).skip_verify).toBe(false);
    // camelCase 参数不得泄漏进请求体
    expect(JSON.parse(init2.body)).not.toHaveProperty('skipVerify');
  });

  it('delContactWay：POST del_contact_way', async () => {
    fetchMock.mockResolvedValueOnce({ json: async () => ({ errcode: 0 }) });
    await createService().delContactWay('tk', 'cfg1');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('externalcontact/del_contact_way');
    expect(JSON.parse(init.body)).toEqual({ config_id: 'cfg1' });
  });

  it('updateContactWay：POST update_contact_way，config_id 走 body', async () => {
    fetchMock.mockResolvedValueOnce({ json: async () => ({ errcode: 0 }) });
    await createService().updateContactWay('tk', {
      configId: 'cfg1',
      type: 2,
      scene: 2,
      user: ['zhangsan', 'lisi'],
      state: 'lc_x',
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('externalcontact/update_contact_way');
    expect(JSON.parse(init.body)).toEqual({
      config_id: 'cfg1',
      type: 2,
      scene: 2,
      user: ['zhangsan', 'lisi'],
      state: 'lc_x',
      remark: undefined,
      party: undefined,
    });
    // 不传 skipVerify 时不带该字段（局部更新语义）
    expect(JSON.parse(init.body)).not.toHaveProperty('skip_verify');
  });

  it('updateContactWay：skipVerify 有值才透传 skip_verify（true/false 均透传）', async () => {
    fetchMock.mockResolvedValueOnce({ json: async () => ({ errcode: 0 }) });
    await createService().updateContactWay('tk', {
      configId: 'cfg1',
      type: 2,
      scene: 2,
      skipVerify: false,
    });
    const [, init1] = fetchMock.mock.calls[0];
    expect(JSON.parse(init1.body).skip_verify).toBe(false);

    fetchMock.mockResolvedValueOnce({ json: async () => ({ errcode: 0 }) });
    await createService().updateContactWay('tk', {
      configId: 'cfg1',
      type: 2,
      scene: 2,
      skipVerify: true,
    });
    const [, init2] = fetchMock.mock.calls[1];
    expect(JSON.parse(init2.body).skip_verify).toBe(true);
  });

  it('getJsapiTicket：返回 ticket', async () => {
    fetchMock.mockResolvedValueOnce({ json: async () => ({ errcode: 0, ticket: 'TKT12345' }) });
    const res = await createService().getJsapiTicket('tk');
    expect(res).toBe('TKT12345');
  });

  it('errcode ≠0 时抛错并带 errcode 信息', async () => {
    fetchMock.mockResolvedValueOnce({
      json: async () => ({ errcode: 48001, errmsg: 'api forbidden' }),
    });
    await expect(createService().getExternalContact('tk', 'wmX')).rejects.toThrow(/48001/);
  });

  it('所有 fetch 请求均带 AbortSignal.timeout 超时信号', async () => {
    const service = createService();
    const okJson = () => ({
      json: async () => ({ errcode: 0, access_token: 'tk', expires_in: 7200 }),
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(4),
    });

    fetchMock.mockImplementation(async () => okJson());
    await service.getAccessToken('corp', 'secret');
    await service.getExternalContact('tk', 'wmX');
    await service.markTags('tk', { externalUserId: 'wmX' });
    await service.sendWelcomeMsg('tk', { code: 'WC1', content: 'hi' });
    await service.uploadTempImage(
      'tk',
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
    await service.getMedia('tk', 'MEDIA');
    await service.uploadTempAsset('tk', Buffer.from('x'));
    await service.uploadMomentAttachment('tk', Buffer.from('x'));

    expect(fetchMock).toHaveBeenCalledTimes(8);
    for (const [, init] of fetchMock.mock.calls) {
      expect(init?.signal).toBeInstanceOf(AbortSignal);
    }
  });
});

describe('WecomApiService 获客助手 customer_acquisition', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    global.fetch = fetchMock as any;
  });
  afterEach(() => vi.restoreAllMocks());

  it('listAcquisitionLinks：POST list_link，透传 limit/cursor', async () => {
    fetchMock.mockResolvedValueOnce({
      json: async () => ({ errcode: 0, link_id_list: ['lnk1'], next_cursor: 'c2' }),
    });
    const res = await createService().listAcquisitionLinks('tk', { limit: 100, cursor: 'c1' });
    expect(res.link_id_list).toEqual(['lnk1']);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/externalcontact/customer_acquisition/list_link?access_token=tk');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ limit: 100, cursor: 'c1' });
  });

  it('getAcquisitionLink：POST get，link_id 走 body', async () => {
    fetchMock.mockResolvedValueOnce({
      json: async () => ({ errcode: 0, link: { link_id: 'lnk1', url: 'https://x' } }),
    });
    const res = await createService().getAcquisitionLink('tk', 'lnk1');
    expect(res.link.link_id).toBe('lnk1');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/externalcontact/customer_acquisition/get?access_token=tk');
    expect(JSON.parse(init.body)).toEqual({ link_id: 'lnk1' });
  });

  it('createAcquisitionLink：POST create_link，snake_case 映射 range/priority_option/mark_source', async () => {
    fetchMock.mockResolvedValueOnce({
      json: async () => ({
        errcode: 0,
        link: { link_id: 'lnk1', link_name: '双十二', url: 'https://w.example/x' },
      }),
    });
    const res = await createService().createAcquisitionLink('tk', {
      linkName: '双十二',
      range: { userList: ['u1', 'u2'], departmentList: [10] },
      skipVerify: false,
      markSource: true,
      priorityOption: { priorityType: 2, priorityUseridList: ['u1'] },
    });
    expect(res.link.link_id).toBe('lnk1');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/externalcontact/customer_acquisition/create_link?access_token=tk');
    expect(JSON.parse(init.body)).toEqual({
      link_name: '双十二',
      range: { user_list: ['u1', 'u2'], department_list: [10] },
      skip_verify: false,
      priority_option: { priority_type: 2, priority_userid_list: ['u1'] },
      mark_source: true,
    });
  });

  it('createAcquisitionLink：仅部门范围时不带空 user_list；不传可选字段不带 key', async () => {
    fetchMock.mockResolvedValueOnce({
      json: async () => ({
        errcode: 0,
        link: { link_id: 'lnk2', link_name: '活动', url: 'https://w.example/y' },
      }),
    });
    await createService().createAcquisitionLink('tk', {
      linkName: '活动',
      range: { userList: [], departmentList: [10] },
    });
    const [, init] = fetchMock.mock.calls[0];
    const body = JSON.parse(init.body);
    expect(body.range).toEqual({ department_list: [10] });
    expect(body).not.toHaveProperty('priority_option');
    expect(body).not.toHaveProperty('skip_verify');
    expect(body).not.toHaveProperty('mark_source');
  });

  it('updateAcquisitionLink：POST update_link，range 覆盖式全量透传', async () => {
    fetchMock.mockResolvedValueOnce({ json: async () => ({ errcode: 0, errmsg: 'ok' }) });
    await createService().updateAcquisitionLink('tk', {
      linkId: 'lnk1',
      linkName: '新名',
      range: { userList: [], departmentList: [11] },
      skipVerify: true,
      markSource: false,
      priorityOption: { priorityType: 1 },
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/externalcontact/customer_acquisition/update_link?access_token=tk');
    expect(JSON.parse(init.body)).toEqual({
      link_id: 'lnk1',
      link_name: '新名',
      range: { user_list: [], department_list: [11] },
      skip_verify: true,
      mark_source: false,
      priority_option: { priority_type: 1 },
    });
  });

  it('updateAcquisitionLink：未传 priorityOption 时不带 priority_option', async () => {
    fetchMock.mockResolvedValueOnce({ json: async () => ({ errcode: 0 }) });
    await createService().updateAcquisitionLink('tk', {
      linkId: 'lnk1',
      range: { userList: ['u1'] },
    });
    const [, init] = fetchMock.mock.calls[0];
    const body = JSON.parse(init.body);
    expect(body.range).toEqual({ user_list: ['u1'], department_list: [] });
    expect(body).not.toHaveProperty('priority_option');
  });

  it('deleteAcquisitionLink：POST delete_link', async () => {
    fetchMock.mockResolvedValueOnce({ json: async () => ({ errcode: 0, errmsg: 'ok' }) });
    await createService().deleteAcquisitionLink('tk', 'lnk1');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/externalcontact/customer_acquisition/delete_link?access_token=tk');
    expect(JSON.parse(init.body)).toEqual({ link_id: 'lnk1' });
  });

  it('getAcquisitionCustomers：POST customer，返回 customer_list/next_cursor', async () => {
    fetchMock.mockResolvedValueOnce({
      json: async () => ({
        errcode: 0,
        customer_list: [{ external_userid: 'wm1', userid: 'u1', chat_status: 1, state: 'ca_1' }],
        next_cursor: 'nc1',
      }),
    });
    const res = await createService().getAcquisitionCustomers('tk', {
      linkId: 'lnk1',
      limit: 100,
      cursor: 'c1',
    });
    expect(res.customer_list?.[0]).toMatchObject({ external_userid: 'wm1', chat_status: 1 });
    expect(res.next_cursor).toBe('nc1');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/externalcontact/customer_acquisition/customer?access_token=tk');
    expect(JSON.parse(init.body)).toEqual({ link_id: 'lnk1', limit: 100, cursor: 'c1' });
  });

  it('getAcquisitionStatistic：POST statistic，start_time/end_time 秒级时间戳', async () => {
    fetchMock.mockResolvedValueOnce({
      json: async () => ({ errcode: 0, click_link_customer_cnt: 12, new_customer_cnt: 5 }),
    });
    const res = await createService().getAcquisitionStatistic('tk', {
      linkId: 'lnk1',
      startTime: 1700000000,
      endTime: 1700086399,
    });
    expect(res).toEqual({ errcode: 0, click_link_customer_cnt: 12, new_customer_cnt: 5 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/externalcontact/customer_acquisition/statistic?access_token=tk');
    expect(JSON.parse(init.body)).toEqual({
      link_id: 'lnk1',
      start_time: 1700000000,
      end_time: 1700086399,
    });
  });

  it('getAcquisitionQuota：GET customer_acquisition_quota（非 POST）', async () => {
    fetchMock.mockResolvedValueOnce({
      json: async () => ({
        errcode: 0,
        total: 100,
        balance: 18,
        quota_list: [{ expire_date: '2027-01-01', balance: 18 }],
      }),
    });
    const res = await createService().getAcquisitionQuota('tk');
    expect(res).toMatchObject({ total: 100, balance: 18 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/externalcontact/customer_acquisition_quota?access_token=tk');
    expect(init?.method ?? 'GET').toBe('GET');
  });

  it('8 个方法 errcode≠0 均抛带 errcode 错误', async () => {
    const cases: Array<[string, () => Promise<any>]> = [
      ['list', () => createService().listAcquisitionLinks('tk')],
      ['get', () => createService().getAcquisitionLink('tk', 'lnk')],
      [
        'create',
        () =>
          createService().createAcquisitionLink('tk', {
            linkName: 'x',
            range: { userList: ['u'] },
          }),
      ],
      ['update', () => createService().updateAcquisitionLink('tk', { linkId: 'lnk' })],
      ['delete', () => createService().deleteAcquisitionLink('tk', 'lnk')],
      ['customers', () => createService().getAcquisitionCustomers('tk', { linkId: 'lnk' })],
      [
        'statistic',
        () =>
          createService().getAcquisitionStatistic('tk', {
            linkId: 'lnk',
            startTime: 1,
            endTime: 2,
          }),
      ],
      ['quota', () => createService().getAcquisitionQuota('tk')],
    ];
    for (const [, fn] of cases) {
      fetchMock.mockResolvedValueOnce({
        json: async () => ({ errcode: 48002, errmsg: 'api forbidden' }),
      });
      await expect(fn()).rejects.toThrow(/48002/);
    }
  });
});

describe('WecomApiService.uploadTempImage（按真实字节决定 MIME 与文件名后缀）', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);
  const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);

  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue({
      json: async () => ({ errcode: 0, media_id: 'MEDIA', type: 'image' }),
    });
    global.fetch = fetchMock as any;
  });
  afterEach(() => vi.restoreAllMocks());

  function bodyText(): string {
    const [, init] = fetchMock.mock.calls[0];
    return Buffer.from(init.body).toString('latin1');
  }

  it('PNG 字节 → Content-Type: image/png + 后缀 .png（保留调用方基础名）', async () => {
    const res = await createService().uploadTempImage('tk', PNG, 'welcome-card.png');
    expect(res.media_id).toBe('MEDIA');
    const body = bodyText();
    expect(body).toContain('Content-Type: image/png');
    expect(body).toContain('filename="welcome-card.png"');
  });

  it('JPEG 字节 → Content-Type: image/jpeg + 后缀 .jpg（即使调用方传 .png 名）', async () => {
    await createService().uploadTempImage('tk', JPEG, 'card-cover.png');
    const body = bodyText();
    expect(body).toContain('Content-Type: image/jpeg');
    expect(body).toContain('filename="card-cover.jpg"');
  });

  it('JPEG 字节 + 无后缀名 → 追加 .jpg', async () => {
    await createService().uploadTempImage('tk', JPEG, 'cover');
    const body = bodyText();
    expect(body).toContain('filename="cover.jpg"');
  });

  it('非 PNG/JPEG 字节（HTML / webp / gif / 空）→ 抛明确错误且不发请求', async () => {
    const service = createService();
    for (const bad of [
      Buffer.from('<!DOCTYPE html><html></html>'),
      Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'binary'),
      Buffer.from('GIF89a', 'ascii'),
      Buffer.alloc(0),
    ]) {
      await expect(service.uploadTempImage('tk', bad, 'x.png')).rejects.toThrow(
        /unsupported image format for wecom media\/upload/,
      );
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('企微 errcode 40123 → 照旧抛企微 API 错误', async () => {
    fetchMock.mockResolvedValueOnce({
      json: async () => ({ errcode: 40123, errmsg: 'invalid image format' }),
    });
    await expect(createService().uploadTempImage('tk', PNG, 'x.png')).rejects.toThrow(/40123/);
  });
});
