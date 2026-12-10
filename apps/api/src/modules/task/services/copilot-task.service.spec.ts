import { describe, expect, it, vi } from 'vitest';
import { CopilotTaskService } from './copilot-task.service';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * 构造带 mock 依赖的 CopilotTaskService。
 * contact.findUnique 可注入归属销售（null = 客户不存在 / ownerEmployeeId 缺省 = 无主）。
 * 复购排期行为已迁规则引擎（copilot-task-rules.service.spec），本 spec 覆盖任务域核心。
 */
function createTaskService(opts?: {
  createImpl?: (args: any) => Promise<any>;
  contact?: { id: string; ownerEmployeeId: string | null } | null;
  task?: Record<string, unknown> | null;
}) {
  const copilotTask = {
    create: vi.fn(opts?.createImpl ?? (async (args: any) => ({ id: 't-new', ...args.data }))),
    findFirst: vi.fn(async () => ({ id: 't-existing' })),
    findUnique: vi.fn(async () =>
      opts?.task === undefined
        ? {
            id: 't1',
            title: '跟进任务',
            status: 'PENDING',
            triggerAt: new Date(),
            payload: {},
            assigneeId: 'emp-1',
          }
        : opts.task,
    ),
    update: vi.fn(async (args: any) => ({ id: args.where.id, ...args.data })),
    updateMany: vi.fn(async () => ({ count: 1 })),
  };
  const contact = {
    findUnique: vi.fn(async () =>
      opts?.contact === undefined ? { id: 'c1', ownerEmployeeId: null } : opts.contact,
    ),
  };
  const prisma: any = { copilotTask, contact };
  const service = new CopilotTaskService(prisma, {
    deriveAdvisorAction: async () => null,
  } as any);
  return { service, copilotTask, prisma, contact };
}

describe('CopilotTaskService.createTask（通用入口）', () => {
  it('解析 Contact 归属销售派单（assigneeId = ownerEmployeeId）', async () => {
    const { service, copilotTask } = createTaskService({
      contact: { id: 'c1', ownerEmployeeId: 'emp-1' },
    });

    const r = await service.createTask({
      contactId: 'c1',
      taskType: 'FOLLOW_UP',
      sourceType: 'ADMIN_MANUAL',
      sourceId: null,
      title: '回访客户',
      payload: { note: '问问使用情况' },
    });

    expect(r.id).toBe('t-new');
    const args = copilotTask.create.mock.calls[0][0];
    expect(args.data.assigneeId).toBe('emp-1');
    expect(args.data.taskType).toBe('FOLLOW_UP');
    expect(args.data.title).toBe('回访客户');
  });

  it('无主客户生成无主任务（assigneeId NULL，侧边栏全员可见兜底）', async () => {
    const { service, copilotTask } = createTaskService();

    await service.createTask({ contactId: 'c1', taskType: 'FOLLOW_UP', title: 'x' });

    expect(copilotTask.create.mock.calls[0][0].data.assigneeId).toBeNull();
  });

  it('contact 不存在抛 NotFound（admin 手建需要 UI 反馈）', async () => {
    const { service } = createTaskService({ contact: null });

    await expect(
      service.createTask({ contactId: 'ghost', taskType: 'FOLLOW_UP', title: 'x' }),
    ).rejects.toThrow('客户档案不存在');
  });

  it('重复调用幂等：唯一约束冲突（P2002）静默跳过并回返已存在任务', async () => {
    const { service, copilotTask } = createTaskService({
      createImpl: async () => {
        const err: any = new Error('Unique constraint failed');
        err.code = 'P2002';
        throw err;
      },
    });

    const r = await service.createTask({
      contactId: 'c1',
      taskType: 'REPURCHASE',
      sourceType: 'ORDER',
      sourceId: 'o1',
      title: 'x',
    });

    expect(r.id).toBe('t-existing');
    expect(copilotTask.create).toHaveBeenCalledTimes(1);
    expect(copilotTask.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { taskType: 'REPURCHASE', sourceType: 'ORDER', sourceId: 'o1' },
      }),
    );
  });

  it('subjectRef 透传落库（规则引擎关单键）', async () => {
    const { service, copilotTask } = createTaskService();

    await service.createTask({
      contactId: 'c1',
      taskType: 'AFTERSALE_FOLLOW_UP',
      sourceType: 'EVENT',
      sourceId: 'o1',
      title: '退款安抚',
      subjectRef: 'o1',
    });

    expect(copilotTask.create.mock.calls[0][0].data.subjectRef).toBe('o1');
  });

  it('triggerAt 缺省 = 立即到期', async () => {
    const { service, copilotTask } = createTaskService();

    await service.createTask({ contactId: 'c1', taskType: 'FOLLOW_UP', title: 'x' });

    const triggerAt = new Date(copilotTask.create.mock.calls[0][0].data.triggerAt);
    expect(Math.abs(Date.now() - triggerAt.getTime())).toBeLessThan(2000);
  });
});

describe('CopilotTaskService.listDueForContact（可见性）', () => {
  it('有身份销售：可见无主任务 + 派给自己的任务', async () => {
    const { service, prisma } = createTaskService();
    prisma.copilotTask.findMany = vi.fn(async () => []);

    await service.listDueForContact('c1', { assigneeId: 'emp-1' });

    expect(prisma.copilotTask.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          contactId: 'c1',
          status: 'PENDING',
          OR: [{ assigneeId: null }, { assigneeId: 'emp-1' }],
        }),
      }),
    );
  });

  it('无身份成员（非 Employee 白名单）：仅无主任务', async () => {
    const { service, prisma } = createTaskService();
    prisma.copilotTask.findMany = vi.fn(async () => []);

    await service.listDueForContact('c1', { assigneeId: null });

    expect(prisma.copilotTask.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ contactId: 'c1', assigneeId: null }),
      }),
    );
  });
});

describe('CopilotTaskService.complete', () => {
  it('sent → DONE 并回填 handledBy 与完成时间（不动派单归属）', async () => {
    const { service, prisma } = createTaskService();
    prisma.copilotTask.updateMany = vi.fn(async () => ({ count: 1 }));

    const r = await service.complete('t1', 'sent', 'memberA');

    expect(r.status).toBe('DONE');
    expect(prisma.copilotTask.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 't1', status: 'PENDING' },
        data: expect.objectContaining({ status: 'DONE', handledBy: 'memberA' }),
      }),
    );
  });

  it('dismissed → DISMISSED', async () => {
    const { service, prisma } = createTaskService();
    prisma.copilotTask.updateMany = vi.fn(async () => ({ count: 1 }));

    const r = await service.complete('t1', 'dismissed', 'memberA');

    expect(r.status).toBe('DISMISSED');
  });

  it('任务不存在或已处理（count=0）报错', async () => {
    const { service, prisma } = createTaskService();
    prisma.copilotTask.updateMany = vi.fn(async () => ({ count: 0 }));

    await expect(service.complete('t1', 'sent', 'memberA')).rejects.toThrow('任务不存在或已处理');
  });
});

describe('CopilotTaskService.urge（催办，反哺 item 25）', () => {
  it('归属销售催办：urgeCount 累计 + lastUrgedAt/lastUrgedBy 落 payload，不改状态', async () => {
    const { service, copilotTask } = createTaskService({
      task: {
        id: 't1',
        title: '复购跟进',
        status: 'PENDING',
        triggerAt: new Date(),
        payload: { urgeCount: 1 },
        assigneeId: 'emp-1',
      },
    });

    const r = await service.urge('t1', 'emp-1', '顾客追问进度');

    expect(r.id).toBe('t1');
    const args = copilotTask.update.mock.calls[0][0];
    expect(args.where).toEqual({ id: 't1' });
    expect(args.data.payload).toMatchObject({
      urgeCount: 2,
      lastUrgedBy: 'emp-1',
      urgeNote: '顾客追问进度',
    });
    expect(args.data.payload.lastUrgedAt).toBeTruthy();
    expect(args.data.status).toBeUndefined();
  });

  it('无主任务任何销售可催办（对齐侧边栏可见性兜底）', async () => {
    const { service } = createTaskService({
      task: {
        id: 't1',
        title: null,
        status: 'PENDING',
        triggerAt: new Date(),
        payload: null,
        assigneeId: null,
      },
    });

    await expect(service.urge('t1', 'emp-2')).resolves.toBeDefined();
  });

  it('他人派单任务 404 不泄露存在性', async () => {
    const { service } = createTaskService({
      task: {
        id: 't1',
        title: null,
        status: 'PENDING',
        triggerAt: new Date(),
        payload: null,
        assigneeId: 'emp-other',
      },
    });

    await expect(service.urge('t1', 'emp-1')).rejects.toThrow('任务不存在');
  });

  it('任务 id 不存在 404', async () => {
    const { service } = createTaskService({ task: null });

    await expect(service.urge('ghost', 'emp-1')).rejects.toThrow('任务不存在');
  });

  it('非 PENDING（已处理/已关闭）不可催办', async () => {
    const { service } = createTaskService({
      task: {
        id: 't1',
        title: null,
        status: 'DONE',
        triggerAt: new Date(),
        payload: null,
        assigneeId: 'emp-1',
      },
    });

    await expect(service.urge('t1', 'emp-1')).rejects.toThrow('任务不存在或已处理');
  });
});

describe('CopilotTaskService.reschedule（改期，反哺 item 25）', () => {
  it('只动 triggerAt，原因落 payload 审计', async () => {
    const { service, copilotTask } = createTaskService({
      task: {
        id: 't1',
        title: '复购跟进',
        status: 'PENDING',
        triggerAt: new Date(),
        payload: { orderNo: 'WS1' },
        assigneeId: 'emp-1',
      },
    });
    const next = new Date('2026-12-15T10:00:00+08:00');

    await service.reschedule('t1', 'emp-1', { triggerAt: next, reason: '顾客出差' });

    const args = copilotTask.update.mock.calls[0][0];
    expect(args.data.triggerAt).toEqual(next);
    expect(args.data.payload).toMatchObject({ orderNo: 'WS1', rescheduleReason: '顾客出差' });
    expect(args.data.status).toBeUndefined();
  });

  it('范围外 404 / 非 PENDING 404', async () => {
    const { service } = createTaskService({
      task: {
        id: 't1',
        title: null,
        status: 'EXPIRED',
        triggerAt: new Date(),
        payload: null,
        assigneeId: 'emp-other',
      },
    });
    const next = new Date();

    await expect(service.reschedule('t1', 'emp-1', { triggerAt: next })).rejects.toThrow(
      '任务不存在',
    );
  });
});

describe('CopilotTaskService.expireStaleTasks', () => {
  it('仅降级触发超过 30 天的 PENDING 任务', async () => {
    const { service, prisma } = createTaskService();

    await service.expireStaleTasks();

    const args = prisma.copilotTask.updateMany.mock.calls[0][0];
    expect(args.where).toMatchObject({ status: 'PENDING' });
    expect(new Date(args.where.triggerAt.lt).getTime()).toBeLessThan(Date.now() - 29 * DAY_MS);
    expect(args.data.status).toBe('EXPIRED');
  });
});
