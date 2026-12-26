import { describe, expect, it, vi } from 'vitest';
import { AcquisitionLinkNotifyService, utc8DayBucket } from './acquisition-notify.service';
import { AcquisitionLinkCallbackService } from './acquisition-link-callback.service';

function makeNotifyService(overrides: Record<string, any> = {}) {
  const admin = {
    findMany: vi.fn(async () => [
      { id: 'admin_1', wecomUserid: 'xinnix', roles: [{ role: { slug: 'super_admin' } }] },
    ]),
    ...overrides.admin,
  };
  const employee = { findUnique: vi.fn(async () => null), ...overrides.employee };
  const settings = {
    get: vi.fn(() => undefined),
    ...overrides.settings,
  };
  const dispatch = vi.fn(async (input: any) => ({ id: 'n1', ...input }));
  const notify = { dispatch };
  const service = new AcquisitionLinkNotifyService(
    { employee, admin } as any,
    settings as any,
    notify as any,
  );
  return { service, employee, admin, settings, notify, dispatch };
}

describe('utc8DayBucket', () => {
  it('按 UTC+8 日切分', () => {
    expect(utc8DayBucket(new Date('2026-12-24T15:59:59Z'))).toBe('2026-12-24');
    expect(utc8DayBucket(new Date('2026-12-24T16:00:01Z'))).toBe('2026-12-25');
  });
});

describe('AcquisitionLinkNotifyService 接收人与去重', () => {
  it('接收人=绑定企微 userid 的超管，命中 Employee → STAFF 派发', async () => {
    const { service, employee, dispatch } = makeNotifyService({
      employee: { findUnique: vi.fn(async () => ({ id: 'emp_1' })) },
    });
    const ok = await service.notifyQuota('balance_low', { balance: 12 });
    expect(ok).toBe(true);
    expect(employee.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { wecomUserid: 'xinnix' } }),
    );
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        bizType: 'ACQUISITION.QUOTA_ALERT',
        recipientType: 'STAFF',
        recipientId: 'emp_1',
        wecomUserid: 'xinnix',
        title: '获客助手额度不足',
        dedupeKey: expect.stringMatching(
          /^ACQUISITION\.QUOTA_ALERT:balance_low:\d{4}-\d{2}-\d{2}$/,
        ),
      }),
    );
    expect(dispatch.mock.calls[0][0].body).toContain('12');
  });

  it('未命中 Employee → ADMIN 派发（管理端通知记录）', async () => {
    const { service, dispatch } = makeNotifyService();
    await service.notifyQuota('balance_exhausted');
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientType: 'ADMIN',
        recipientId: 'admin_1',
        wecomUserid: 'xinnix',
      }),
    );
  });

  it('优先 super_admin；无超管时取首位绑定管理员；忽略空 wecomUserid', async () => {
    const { service, dispatch } = makeNotifyService({
      admin: {
        findMany: vi.fn(async () => [
          { id: 'a_blank', wecomUserid: '  ', roles: [] },
          { id: 'a_normal', wecomUserid: 'u_normal', roles: [{ role: { slug: 'ops' } }] },
          { id: 'a_super', wecomUserid: 'u_super', roles: [{ role: { slug: 'super_admin' } }] },
        ]),
      },
    });
    await service.notifyQuota('balance_low');
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ recipientId: 'a_super', wecomUserid: 'u_super' }),
    );

    const b = makeNotifyService({
      admin: {
        findMany: vi.fn(async () => [{ id: 'a_normal', wecomUserid: 'u_normal', roles: [] }]),
      },
    });
    await b.service.notifyQuota('balance_low');
    expect(b.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ recipientId: 'a_normal', wecomUserid: 'u_normal' }),
    );
  });

  it('无已绑定企微 userid 的启用管理员 → 不派发', async () => {
    const { service, dispatch } = makeNotifyService({
      admin: { findMany: vi.fn(async () => []) },
    });
    await expect(service.notifyQuota('balance_low')).resolves.toBe(false);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('quota_expire_soon 文案带过期时间与次数', async () => {
    const { service, dispatch } = makeNotifyService();
    await service.notifyQuota('quota_expire_soon', {
      expireTime: '2026-12-31',
      expireQuotaNum: 30,
    });
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        title: '获客助手额度即将过期',
        body: expect.stringContaining('30 次'),
      }),
    );
    expect(dispatch.mock.calls[0][0].body).toContain('2026-12-31');
  });

  it('link 告警按链接按日去重（dedupeKey 含 changeType + linkId + 日期）', async () => {
    const { service, dispatch } = makeNotifyService();
    await service.notifyLink('delete_link', {
      linkId: 'lnk_1',
      linkName: '旧名',
      campaignName: '活动A',
      customerChannel: 'ca_abc123',
    });
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        bizType: 'ACQUISITION.LINK_ALERT',
        title: '获客链接已删除',
        dedupeKey: expect.stringMatching(
          /^ACQUISITION\.LINK_ALERT:delete_link:lnk_1:\d{4}-\d{2}-\d{2}$/,
        ),
        payload: expect.objectContaining({ linkId: 'lnk_1', customerChannel: 'ca_abc123' }),
      }),
    );
  });
});

describe('AcquisitionLinkCallbackService 回调分发', () => {
  function makeCallback() {
    const linkService = {
      markDeletedByLinkId: vi.fn(async (linkId: string, reason: string) => ({
        id: 'al1',
        linkId,
        linkName: '链接',
        campaignName: '活动',
        customerChannel: 'ca_1',
        status: 'DELETED',
        statusReason: reason,
      })),
    };
    const notifyService = {
      notifyQuota: vi.fn(async () => true),
      notifyLink: vi.fn(async () => true),
    };
    const service = new AcquisitionLinkCallbackService(linkService as any, notifyService as any);
    return { service, linkService, notifyService };
  }

  it('link_unavailable：本地标 DELETED(LINK_UNAVAILABLE) + 通知', async () => {
    const { service, linkService, notifyService } = makeCallback();
    await service.handleCustomerAcquisitionEvent({
      Event: 'customer_acquisition',
      ChangeType: 'link_unavailable',
      LinkId: 'lnk_1',
    });
    expect(linkService.markDeletedByLinkId).toHaveBeenCalledWith('lnk_1', 'LINK_UNAVAILABLE');
    expect(notifyService.notifyLink).toHaveBeenCalledWith(
      'link_unavailable',
      expect.objectContaining({ linkId: 'lnk_1' }),
    );
  });

  it('delete_link：本地标 DELETED(DELETE_LINK) + 通知', async () => {
    const { service, linkService, notifyService } = makeCallback();
    await service.handleCustomerAcquisitionEvent({
      ChangeType: 'delete_link',
      LinkId: 'lnk_1',
    });
    expect(linkService.markDeletedByLinkId).toHaveBeenCalledWith('lnk_1', 'DELETE_LINK');
    expect(notifyService.notifyLink).toHaveBeenCalledWith('delete_link', expect.anything());
  });

  it('额度类事件：通知并透传额度字段', async () => {
    const { service, notifyService } = makeCallback();
    await service.handleCustomerAcquisitionEvent({
      ChangeType: 'balance_low',
      Balance: '15',
    });
    expect(notifyService.notifyQuota).toHaveBeenCalledWith('balance_low', {
      balance: '15',
      expireTime: undefined,
      expireQuotaNum: undefined,
    });
    await service.handleCustomerAcquisitionEvent({
      ChangeType: 'quota_expire_soon',
      ExpireTime: '2026-12-31',
      ExpireQuotaNum: '20',
    });
    expect(notifyService.notifyQuota).toHaveBeenLastCalledWith('quota_expire_soon', {
      balance: undefined,
      expireTime: '2026-12-31',
      expireQuotaNum: '20',
    });
  });

  it('其余事件（如客户打开链接）不触发业务分支；异常吞掉不抛', async () => {
    const { service, notifyService, linkService } = makeCallback();
    await service.handleCustomerAcquisitionEvent({ ChangeType: 'open_link' });
    expect(notifyService.notifyQuota).not.toHaveBeenCalled();
    expect(notifyService.notifyLink).not.toHaveBeenCalled();
    expect(linkService.markDeletedByLinkId).not.toHaveBeenCalled();

    const failing = makeCallback();
    failing.notifyService.notifyQuota.mockRejectedValue(new Error('boom'));
    await expect(
      failing.service.handleCustomerAcquisitionEvent({ ChangeType: 'balance_low' }),
    ).resolves.toBeUndefined();
  });
});
