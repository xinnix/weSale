import { describe, expect, it, vi } from 'vitest';
import { ArticleService } from './article.service';

/**
 * 公开端资讯列表/详情回归：展示类型（displayType）随列表 select 下发，
 * 存量缺省 NORMAL 由数据库默认值兜底；排序与可见性口径不变。
 */
describe('ArticleService 资讯展示类型', () => {
  function setup() {
    const prisma = {
      article: {
        findMany: vi.fn(async () => []),
        findFirst: vi.fn(async () => null),
        update: vi.fn(),
      },
    };
    return { service: new ArticleService(prisma as any), prisma };
  }

  it('列表 select 含 displayType（头图/弹窗/普通三档），排序与可见性不变', async () => {
    const { service, prisma } = setup();
    await service.listPublished(20);
    expect(prisma.article.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: 'PUBLISHED', deletedAt: null },
        orderBy: [{ isPinned: 'desc' }, { sort: 'asc' }, { publishedAt: 'desc' }],
        take: 20,
        select: expect.objectContaining({ displayType: true, isPinned: true }),
      }),
    );
  });

  it('详情整条返回（含 displayType），命中后浏览量自增', async () => {
    const { service, prisma } = setup();
    const row = { id: 'a1', displayType: 'BANNER' };
    prisma.article.findFirst.mockResolvedValueOnce(row);
    await expect(service.getPublishedById('a1')).resolves.toBe(row);
    expect(prisma.article.update).toHaveBeenCalledWith({
      where: { id: 'a1' },
      data: { viewCount: { increment: 1 } },
    });
  });

  it('未发布/已删文章查无且不自增浏览量', async () => {
    const { service, prisma } = setup();
    await expect(service.getPublishedById('missing')).resolves.toBeNull();
    expect(prisma.article.update).not.toHaveBeenCalled();
  });
});
