import { describe, expect, it, vi } from 'vitest';
import { createCopilotTaskTools } from './task.tools';

/**
 * 跟进任务工具（催办/改期，反哺 item 25）：
 * 身份链 Admin.wecomUserid → Employee 在工具层解析；归属/范围判定在 CopilotTaskService
 * （范围外 404 由 service 抛出、经注册表 isError 回喂模型，工具层不做第二套判定）。
 */
function buildTools(opts?: {
  admin?: { wecomUserid: string | null } | null;
  employee?: { id: string; name: string } | null;
  urgeImpl?: (...args: any[]) => Promise<any>;
  rescheduleImpl?: (...args: any[]) => Promise<any>;
}) {
  const prisma: any = {
    admin: {
      findUnique: vi.fn(async () =>
        opts?.admin === undefined ? { wecomUserid: 'wecom-emp-1' } : opts.admin,
      ),
    },
    employee: {
      findUnique: vi.fn(async () =>
        opts?.employee === undefined ? { id: 'emp-1', name: '销售小如' } : opts.employee,
      ),
    },
  };
  const tasks = {
    urge: vi.fn(
      opts?.urgeImpl ??
        (async () => ({
          id: 't1',
          title: '复购跟进',
          status: 'PENDING',
          payload: { urgeCount: 1 },
        })),
    ),
    reschedule: vi.fn(
      opts?.rescheduleImpl ??
        (async () => ({
          id: 't1',
          title: '复购跟进',
          status: 'PENDING',
          triggerAt: new Date('2026-12-15T10:00:00+08:00'),
        })),
    ),
  };
  const tools = createCopilotTaskTools(prisma, tasks as any);
  const urge = tools.find((t) => t.name === 'urge_task')!;
  const reschedule = tools.find((t) => t.name === 'reschedule_task')!;
  return { urge, reschedule, tasks, prisma };
}

describe('urge_task 工具', () => {
  it('身份链解析成功 → 调 CopilotTaskService.urge（传 Employee.id），返回催办摘要', async () => {
    const { urge, tasks } = buildTools();

    const r = await urge.execute({ taskId: 't1', note: '顾客追问' }, { adminId: 'admin-1' });

    expect(tasks.urge).toHaveBeenCalledWith('t1', 'emp-1', '顾客追问');
    expect(r).toMatchObject({ taskId: 't1', urgeCount: 1 });
    expect(String(r.summary)).toContain('催办');
  });

  it('管理员未绑定企微成员 → 报错（注册表 isError 回喂模型礼貌回告）', async () => {
    const { urge } = buildTools({ admin: { wecomUserid: null } });

    await expect(urge.execute({ taskId: 't1' }, { adminId: 'admin-1' })).rejects.toThrow(
      '未绑定企微成员身份',
    );
  });

  it('绑定 userid 无对应 Employee（非销售身份）→ 报错', async () => {
    const { urge } = buildTools({ employee: null });

    await expect(urge.execute({ taskId: 't1' }, { adminId: 'admin-1' })).rejects.toThrow(
      '仅任务归属销售可操作',
    );
  });

  it('范围外 404 透传（service 抛 NotFoundException，工具层不吞）', async () => {
    const { urge } = buildTools({
      urgeImpl: async () => {
        const err: any = new Error('任务不存在');
        err.status = 404;
        throw err;
      },
    });

    await expect(urge.execute({ taskId: 'other' }, { adminId: 'admin-1' })).rejects.toThrow(
      '任务不存在',
    );
  });

  it('缺 taskId 报错；inputSchema 不收范围参数（只有 taskId/note）', async () => {
    const { urge } = buildTools();

    await expect(urge.execute({}, { adminId: 'admin-1' })).rejects.toThrow('taskId 不能为空');

    const shape = urge.inputSchema as unknown as { shape: Record<string, unknown> };
    expect(Object.keys(shape.shape).sort()).toEqual(['note', 'taskId']);
  });
});

describe('reschedule_task 工具', () => {
  it('合法 ISO 时间 → 调 CopilotTaskService.reschedule', async () => {
    const { reschedule, tasks } = buildTools();

    const r = await reschedule.execute(
      { taskId: 't1', triggerAt: '2026-12-15T10:00:00+08:00', reason: '顾客出差' },
      { adminId: 'admin-1' },
    );

    expect(tasks.reschedule).toHaveBeenCalledWith('t1', 'emp-1', {
      triggerAt: new Date('2026-12-15T10:00:00+08:00'),
      reason: '顾客出差',
    });
    expect(String(r.summary)).toContain('2026-12-15');
  });

  it('非法 triggerAt 报错（不触达 service）', async () => {
    const { reschedule, tasks } = buildTools();

    await expect(
      reschedule.execute({ taskId: 't1', triggerAt: '周五下午' }, { adminId: 'admin-1' }),
    ).rejects.toThrow('ISO 8601');
    expect(tasks.reschedule).not.toHaveBeenCalled();
  });

  it('缺 triggerAt 报错', async () => {
    const { reschedule } = buildTools();

    await expect(reschedule.execute({ taskId: 't1' }, { adminId: 'admin-1' })).rejects.toThrow(
      'triggerAt 不能为空',
    );
  });
});
