import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '@wesale/database';
import { NotifyService } from './notify.service';
import type { WecomSendResult } from './wecom-app-message.sender';

function p2002() {
  return new Prisma.PrismaClientKnownRequestError('unique violation', {
    code: 'P2002',
    clientVersion: '7.2.0',
  });
}

function buildService(
  opts: {
    settings?: Record<string, string | undefined>;
    sendResult?: WecomSendResult;
    existingRow?: Record<string, any> | null;
  } = {},
) {
  const row = (overrides: Record<string, any> = {}) => ({
    id: 'n1',
    bizType: 'STAFF.CONTENT_TASK_ASSIGNED',
    channel: 'WECOM_APP',
    recipientType: 'STAFF',
    recipientId: 'emp_1',
    wecomUserid: 'zhangxl',
    title: '小红书物料已派给你',
    body: '《新品上新》\n图片按序保存、文案一键复制',
    linkAppid: null,
    linkPage: 'http://localhost:3000/sidebar/#/materials/t1',
    payload: { taskId: 't1', btnText: '查看物料' },
    status: 'PENDING',
    retryCount: 0,
    error: null,
    sentAt: null,
    ...overrides,
  });

  const notification = {
    create: vi.fn().mockImplementation(async ({ data }: any) => row(data)),
    update: vi.fn().mockImplementation(async ({ data }: any) => row(data)),
    findMany: vi.fn().mockResolvedValue([]),
    findUnique: vi.fn().mockResolvedValue(opts.existingRow ?? null),
  };
  const settings = {
    get: (k: string) => (opts.settings ?? {})[k],
  };
  const sender = {
    sendCard: vi.fn().mockResolvedValue(opts.sendResult ?? { status: 'SENT' }),
  };
  const service = new NotifyService({ notification } as any, settings as any, sender as any);
  return { service, notification, settings, sender, row };
}

const baseDispatch = {
  bizType: 'STAFF.CONTENT_TASK_ASSIGNED',
  recipientType: 'STAFF' as const,
  recipientId: 'emp_1',
  wecomUserid: 'zhangxl',
  title: '小红书物料已派给你',
  body: '《新品上新》\n图片按序保存、文案一键复制',
  linkPage: 'http://localhost:3000/sidebar/#/materials/t1',
  payload: { taskId: 't1', btnText: '查看物料' },
  dedupeKey: 'STAFF.CONTENT_TASK_ASSIGNED:t1',
};

describe('NotifyService.dispatch', () => {
  it('同一 dedupeKey 第二次落库 P2002 → 静默跳过，只发送一次', async () => {
    const { service, notification, sender } = buildService();
    notification.create
      .mockImplementationOnce(async ({ data }: any) => ({ ...data, id: 'n1' }))
      .mockRejectedValueOnce(p2002());

    const first = await service.dispatch(baseDispatch);
    const second = await service.dispatch(baseDispatch);

    expect(first).not.toBeNull();
    expect(second).toBeNull();
    expect(notification.create).toHaveBeenCalledTimes(2);
    expect(sender.sendCard).toHaveBeenCalledTimes(1);
  });

  it('发送成功 → 更新 SENT + sentAt', async () => {
    const { service, notification, sender } = buildService();
    await service.dispatch(baseDispatch);
    expect(sender.sendCard).toHaveBeenCalledWith('zhangxl', {
      title: baseDispatch.title,
      body: baseDispatch.body,
      linkAppid: null,
      linkPage: baseDispatch.linkPage,
      btnText: '查看物料',
    });
    expect(notification.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'n1' },
        data: expect.objectContaining({ status: 'SENT', error: null, sentAt: expect.any(Date) }),
      }),
    );
  });

  it('发送失败不抛给业务方 → 落 FAILED + error', async () => {
    const { service, notification } = buildService({
      sendResult: { status: 'FAILED', error: 'network down' },
    });
    const res = await service.dispatch(baseDispatch);
    expect(res).not.toBeNull();
    expect(notification.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'FAILED', error: 'network down' }),
      }),
    );
  });

  it('降级纯文本已发送（SENT + FALLBACK_TEXT）→ error 保留降级标记便于管理端识别', async () => {
    const { service, notification } = buildService({
      sendResult: { status: 'SENT', error: 'FALLBACK_TEXT: 卡片被拒(errcode=90207) ...' },
    });
    const res = await service.dispatch(baseDispatch);
    expect(res?.status).toBe('SENT');
    expect(notification.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'SENT',
          error: 'FALLBACK_TEXT: 卡片被拒(errcode=90207) ...',
          sentAt: expect.any(Date),
        }),
      }),
    );
  });

  it('落库异常（非 P2002）也被吞掉 → warn + null', async () => {
    const { service, notification, sender } = buildService();
    notification.create.mockRejectedValueOnce(new Error('db down'));
    await expect(service.dispatch(baseDispatch)).resolves.toBeNull();
    expect(sender.sendCard).not.toHaveBeenCalled();
  });

  it('开关关闭 → 不下发也不落库', async () => {
    const { service, notification, sender } = buildService({
      settings: { NOTIFY_CONTENT_TASK_ASSIGNED_ENABLED: 'false' },
    });
    const res = await service.dispatch(baseDispatch);
    expect(res).toBeNull();
    expect(notification.create).not.toHaveBeenCalled();
    expect(sender.sendCard).not.toHaveBeenCalled();
  });

  it('未注册的 bizType → 不落库', async () => {
    const { service, notification } = buildService();
    const res = await service.dispatch({ ...baseDispatch, bizType: 'STAFF.UNKNOWN' });
    expect(res).toBeNull();
    expect(notification.create).not.toHaveBeenCalled();
  });

  it('显式 skipReason → 直接落 SKIPPED，不调 sender', async () => {
    const { service, notification, sender } = buildService();
    const res = await service.dispatch({
      ...baseDispatch,
      wecomUserid: null,
      skipReason: 'SKIPPED_NO_WECOM_USERID',
    });
    expect(res?.status).toBe('SKIPPED');
    expect(notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'SKIPPED', error: 'SKIPPED_NO_WECOM_USERID' }),
      }),
    );
    expect(sender.sendCard).not.toHaveBeenCalled();
  });
});

describe('NotifyService.deliver（缺 wecomUserid）', () => {
  it('行缺 wecomUserid → 回写 SKIPPED，不调 sender', async () => {
    const { service, notification, sender } = buildService({
      existingRow: {
        id: 'n_no_uid',
        bizType: 'STAFF.KF_ESCALATION',
        channel: 'WECOM_APP',
        recipientType: 'STAFF',
        recipientId: 'emp_1',
        wecomUserid: null,
        title: 't',
        body: 'b',
        linkAppid: null,
        linkPage: null,
        payload: null,
        status: 'PENDING',
        retryCount: 0,
        error: null,
        sentAt: null,
      },
    });
    const res = await service.retryOne('n_no_uid');
    expect(res.status).toBe('SKIPPED');
    expect(notification.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'n_no_uid' },
        data: expect.objectContaining({
          status: 'SKIPPED',
          error: 'SKIPPED_NO_WECOM_USERID',
        }),
      }),
    );
    expect(sender.sendCard).not.toHaveBeenCalled();
  });
});

describe('NotifyService.retryFailed', () => {
  it('扫 FAILED && retryCount<3，重发成功更新 SENT 并 retryCount+1', async () => {
    const failedRow = {
      id: 'n2',
      bizType: 'STAFF.KF_ESCALATION',
      channel: 'WECOM_APP',
      recipientType: 'STAFF',
      recipientId: 'emp_owner',
      wecomUserid: 'zhang_owner',
      title: '【AI转人工·专属顾问】王客户转接给您',
      body: '升级原因：意图识别: AFTERSALE',
      linkAppid: null,
      linkPage: 'https://wesale.example.com/sidebar/#/handoff?externalUserId=wo&auto=1',
      payload: { btnText: '查看交接' },
      status: 'FAILED',
      retryCount: 1,
      error: 'err',
      sentAt: null,
    };
    const { service, notification, sender } = buildService();
    notification.findMany.mockResolvedValue([failedRow]);
    notification.update.mockImplementation(async ({ data }: any) => ({ ...failedRow, ...data }));

    const res = await service.retryFailed();

    expect(res).toEqual({ retried: 1, sent: 1 });
    expect(notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: 'FAILED', retryCount: { lt: 3 }, channel: 'WECOM_APP' },
      }),
    );
    expect(sender.sendCard).toHaveBeenCalledTimes(1);
    expect(notification.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'SENT',
          retryCount: { increment: 1 },
          sentAt: expect.any(Date),
        }),
      }),
    );
  });

  it('重试后仍失败 → 落 FAILED + retryCount+1，不抛', async () => {
    const failedRow = {
      id: 'n2',
      bizType: 'STAFF.KF_ESCALATION',
      channel: 'WECOM_APP',
      recipientType: 'STAFF',
      recipientId: 'emp_owner',
      wecomUserid: 'zhang_owner',
      title: 't',
      body: 'b',
      linkAppid: null,
      linkPage: 'https://x',
      payload: null,
      status: 'FAILED',
      retryCount: 2,
      error: 'err',
      sentAt: null,
    };
    const { service, notification } = buildService({
      sendResult: { status: 'FAILED', error: 'still down' },
    });
    notification.findMany.mockResolvedValue([failedRow]);
    notification.update.mockImplementation(async ({ data }: any) => ({ ...failedRow, ...data }));

    const res = await service.retryFailed();
    expect(res).toEqual({ retried: 1, sent: 0 });
    expect(notification.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'FAILED', retryCount: { increment: 1 } }),
      }),
    );
  });
});

describe('NotifyService.retryOne', () => {
  const degradedRow = {
    id: 'n3',
    bizType: 'STAFF.CONTENT_TASK_ASSIGNED',
    channel: 'WECOM_APP',
    recipientType: 'STAFF',
    recipientId: 'emp_1',
    wecomUserid: 'zhangxl',
    title: '小红书物料已派给你',
    body: '《新品上新》\n图片按序保存、文案一键复制',
    linkAppid: 'wx_club',
    linkPage: 'pages/customer/detail?id=u1',
    payload: { btnText: '查看物料' },
    status: 'SENT',
    retryCount: 0,
    error: 'FALLBACK_TEXT: 卡片被拒(errcode=90207) invalid miniprogram appid',
    sentAt: new Date(),
  };

  it('降级纯文本的 SENT 允许重试并重发卡片，成功后清空降级标记', async () => {
    const { service, notification, sender } = buildService({
      existingRow: degradedRow,
      sendResult: { status: 'SENT' },
    });
    const res = await service.retryOne('n3');
    expect(sender.sendCard).toHaveBeenCalledWith('zhangxl', {
      title: degradedRow.title,
      body: degradedRow.body,
      linkAppid: degradedRow.linkAppid,
      linkPage: degradedRow.linkPage,
      btnText: '查看物料',
    });
    expect(res.error).toBeNull();
    expect(notification.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'SENT', error: null }),
      }),
    );
  });

  it('降级纯文本重试仍被拒 → 保持 SENT 且更新降级标记', async () => {
    const { service, notification } = buildService({
      existingRow: degradedRow,
      sendResult: { status: 'SENT', error: 'FALLBACK_TEXT: 卡片被拒(errcode=90207) again' },
    });
    const res = await service.retryOne('n3');
    expect(res.status).toBe('SENT');
    expect(notification.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'SENT',
          error: 'FALLBACK_TEXT: 卡片被拒(errcode=90207) again',
        }),
      }),
    );
  });

  it('正常 SENT 为终态，重试直接返回不重发', async () => {
    const { service, sender, notification } = buildService({
      existingRow: { ...degradedRow, error: null },
    });
    const res = await service.retryOne('n3');
    expect(res.id).toBe('n3');
    expect(sender.sendCard).not.toHaveBeenCalled();
    expect(notification.update).not.toHaveBeenCalled();
  });

  it('READ 为终态，即使带降级标记也不重发', async () => {
    const { service, sender, notification } = buildService({
      existingRow: { ...degradedRow, status: 'READ' },
    });
    const res = await service.retryOne('n3');
    expect(res.status).toBe('READ');
    expect(sender.sendCard).not.toHaveBeenCalled();
    expect(notification.update).not.toHaveBeenCalled();
  });

  it.each(['SENT', 'READ'])('终态 %s 不重发，直接返回原行', async (status) => {
    const terminalRow = {
      id: 'n_done',
      bizType: 'STAFF.CONTENT_TASK_ASSIGNED',
      channel: 'WECOM_APP',
      recipientType: 'STAFF',
      recipientId: 'emp_1',
      wecomUserid: 'zhangxl',
      title: 't',
      body: 'b',
      linkAppid: null,
      linkPage: null,
      payload: null,
      status,
      retryCount: 0,
      error: null,
      sentAt: new Date(),
    };
    const { service, notification, sender } = buildService({ existingRow: terminalRow });
    const res = await service.retryOne('n_done');
    expect(res).toBe(terminalRow);
    expect(notification.update).not.toHaveBeenCalled();
    expect(sender.sendCard).not.toHaveBeenCalled();
  });

  it('不存在 → NotFoundException', async () => {
    const { service } = buildService({ existingRow: null });
    await expect(service.retryOne('nope')).rejects.toMatchObject({ status: 404 });
  });
});

describe('NotifyService.testSend', () => {
  it('优先用传入 url，缺省回落 SIDEBAR_EXTERNAL_URL', async () => {
    const { service, sender } = buildService({
      settings: { SIDEBAR_EXTERNAL_URL: 'https://api.example.com/sidebar/' },
    });
    await service.testSend({ wecomUserid: 'zhangxl', title: '测试', body: '正文' });
    expect(sender.sendCard).toHaveBeenCalledWith('zhangxl', {
      title: '测试',
      body: '正文',
      linkPage: 'https://api.example.com/sidebar/',
      btnText: '查看详情',
    });

    sender.sendCard.mockClear();
    await service.testSend({ wecomUserid: 'zhangxl', url: 'https://custom.example.com/x' });
    expect(sender.sendCard).toHaveBeenCalledWith(
      'zhangxl',
      expect.objectContaining({ linkPage: 'https://custom.example.com/x' }),
    );
  });
});
