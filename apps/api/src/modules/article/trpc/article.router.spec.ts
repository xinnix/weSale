import { describe, expect, it, vi } from 'vitest';
import { articleRouter } from './article.router';

function createCaller(prismaOverrides: Record<string, any> = {}) {
  const prisma: any = {
    article: {
      findUnique: vi.fn(async ({ where }: any) => ({ id: where.id, status: 'DRAFT' })),
      create: vi.fn(async ({ data }: any) => ({ id: 'art_new', ...data })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
      updateMany: vi.fn(async () => ({ count: 1 })),
      ...prismaOverrides.article,
    },
    $transaction: vi.fn(async (fn: any) => fn(prisma)),
  };
  const caller = articleRouter.createCaller({
    prisma,
    user: {
      id: 'admin1',
      permissions: ['article:create', 'article:update'],
      roles: [],
    },
  } as any);
  return { caller: caller as any, prisma };
}

/**
 * 资讯展示类型（#134 最终口径）：displayType 随 create/update 落库；
 * 多篇 POPUP 允许共存（不互斥清零），由小程序按文章+本地日期做每日频控选首条未关闭弹窗。
 */
describe('article router 展示类型 displayType', () => {
  it('create 缺省 displayType=NORMAL', async () => {
    const { caller, prisma } = createCaller();
    const res = await caller.create({ data: { title: '普通文章', content: '<p>正文</p>' } });

    expect(prisma.article.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ displayType: 'NORMAL', isPinned: false }),
      }),
    );
    expect(res.displayType).toBe('NORMAL');
  });

  it('create 接受 displayType=BANNER/POPUP 并落库，PUBLISHED 补发布时间', async () => {
    const { caller, prisma } = createCaller();
    await caller.create({
      data: {
        title: '头图文章',
        content: '<p>正文</p>',
        displayType: 'BANNER',
        status: 'PUBLISHED',
      },
    });
    expect(prisma.article.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          displayType: 'BANNER',
          publishedAt: expect.any(Date),
          createdById: 'admin1',
        }),
      }),
    );
  });

  it('create 带 displayType=POPUP 不触发互斥清零（#134 最终口径允许多篇弹窗共存）', async () => {
    const { caller, prisma } = createCaller();
    const res = await caller.create({
      data: { title: '双旦活动', content: '<p>正文</p>', displayType: 'POPUP' },
    });

    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.article.updateMany).not.toHaveBeenCalled();
    expect(res.displayType).toBe('POPUP');
  });

  it('update 可切换展示类型，且不触发互斥清零', async () => {
    const { caller, prisma } = createCaller();
    const res = await caller.update({ id: 'art_1', data: { displayType: 'POPUP' } });

    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.article.updateMany).not.toHaveBeenCalled();
    expect(prisma.article.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'art_1' },
        data: expect.objectContaining({ displayType: 'POPUP' }),
      }),
    );
    expect(res.displayType).toBe('POPUP');
  });

  it('update 未带 displayType 时不写该字段', async () => {
    const { caller, prisma } = createCaller();
    await caller.update({ id: 'art_1', data: { title: '改标题' } });

    const call = prisma.article.update.mock.calls[0][0];
    expect(call.data).not.toHaveProperty('displayType');
  });

  it('非法展示类型被契约拒绝，不落库', async () => {
    const { caller, prisma } = createCaller();
    await expect(caller.update({ id: 'art_1', data: { displayType: 'HERO' } })).rejects.toThrow();
    expect(prisma.article.update).not.toHaveBeenCalled();
  });
});
