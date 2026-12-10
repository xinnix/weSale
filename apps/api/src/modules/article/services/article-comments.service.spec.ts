import { describe, expect, it, vi } from 'vitest';
import {
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ArticleCommentsService } from './article-comments.service';

/** 合规服务桩：默认放行，单测按需改 checkWords 返回 */
function makeCompliance(checkWords = vi.fn().mockReturnValue({ ok: true })) {
  return { checkWords };
}

const CUSTOMER = { id: 'u1', type: 'user' };

describe('ArticleCommentsService.listComments', () => {
  it('文章顾客不可见（未发布/已删）→ 404 不泄露存在性', async () => {
    const svc = new ArticleCommentsService(
      { article: { findFirst: vi.fn().mockResolvedValue(null) } } as any,
      makeCompliance() as any,
    );
    await expect(svc.listComments('a1', { page: 1, pageSize: 20 })).rejects.toThrow(
      NotFoundException,
    );
  });

  it('列表只出 VISIBLE 且未软删的评论，时间正序分页（先发后审下架口径）', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const count = vi.fn().mockResolvedValue(0);
    const svc = new ArticleCommentsService(
      {
        article: { findFirst: vi.fn().mockResolvedValue({ id: 'a1' }) },
        articleComment: { findMany, count },
      } as any,
      makeCompliance() as any,
    );
    const res = await svc.listComments('a1', { page: 2, pageSize: 10 });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { articleId: 'a1', status: 'VISIBLE', deletedAt: null },
        orderBy: { createdAt: 'asc' },
        skip: 10,
        take: 10,
      }),
    );
    expect(res).toMatchObject({ total: 0, page: 2, pageSize: 10, totalPages: 0 });
  });
});

describe('ArticleCommentsService.addComment', () => {
  it('违禁词命中 422 不落库（先发后审红线：拦截在发布前）', async () => {
    const create = vi.fn();
    const compliance = makeCompliance(vi.fn().mockReturnValue({ ok: false, words: ['最好'] }));
    const svc = new ArticleCommentsService(
      {
        article: { findFirst: vi.fn().mockResolvedValue({ id: 'a1' }) },
        articleComment: { create },
      } as any,
      compliance as any,
    );
    await expect(svc.addComment(CUSTOMER, 'a1', '全网最好的商品')).rejects.toThrow(
      UnprocessableEntityException,
    );
    expect(create).not.toHaveBeenCalled();
  });

  it('admin token 不得以顾客身份发言（type!=="user" 401）', async () => {
    const svc = new ArticleCommentsService({} as any, makeCompliance() as any);
    await expect(svc.addComment({ id: 'ad1', type: 'admin' }, 'a1', '内容')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('合规通过 → 落库 USER 评论，昵称缺省退用户名', async () => {
    const create = vi.fn().mockResolvedValue({ id: 'c1', authorName: 'xiaoming' });
    const svc = new ArticleCommentsService(
      {
        article: { findFirst: vi.fn().mockResolvedValue({ id: 'a1' }) },
        user: { findUnique: vi.fn().mockResolvedValue({ nickname: null, username: 'xiaoming' }) },
        articleComment: { create },
      } as any,
      makeCompliance() as any,
    );
    const res = await svc.addComment(CUSTOMER, 'a1', '写得不错');
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          articleId: 'a1',
          authorType: 'USER',
          authorId: 'u1',
          authorName: 'xiaoming',
          status: 'VISIBLE',
        }),
      }),
    );
    expect(res).toMatchObject({ myLiked: false });
  });
});

describe('ArticleCommentsService.toggleCommentLike', () => {
  const visibleComment = { id: 'c1', likesCount: 3 };

  it('未赞 → 事务内建点赞行 + 计数自增', async () => {
    const $transaction = vi.fn().mockResolvedValue([{}, { likesCount: 4 }]);
    const likeCreate = vi.fn().mockResolvedValue({});
    const svc = new ArticleCommentsService(
      {
        articleComment: {
          findFirst: vi.fn().mockResolvedValue(visibleComment),
          update: vi.fn().mockResolvedValue({ likesCount: 4 }),
        },
        articleCommentLike: {
          findUnique: vi.fn().mockResolvedValue(null),
          create: likeCreate,
        },
        $transaction,
      } as any,
      makeCompliance() as any,
    );
    const res = await svc.toggleCommentLike(CUSTOMER, 'c1');
    expect(res).toEqual({ liked: true, likesCount: 4 });
    expect($transaction).toHaveBeenCalledTimes(1);
    expect(likeCreate).toHaveBeenCalledWith({
      data: { commentId: 'c1', identityType: 'USER', identityId: 'u1' },
    });
  });

  it('已赞再调 = 取消（删行 + 计数回减）', async () => {
    const $transaction = vi.fn().mockResolvedValue([{}, { likesCount: 2 }]);
    const likeDelete = vi.fn().mockResolvedValue({});
    const svc = new ArticleCommentsService(
      {
        articleComment: {
          findFirst: vi.fn().mockResolvedValue(visibleComment),
          update: vi.fn().mockResolvedValue({ likesCount: 2 }),
        },
        articleCommentLike: {
          findUnique: vi.fn().mockResolvedValue({ id: 'like1' }),
          delete: likeDelete,
        },
        $transaction,
      } as any,
      makeCompliance() as any,
    );
    const res = await svc.toggleCommentLike(CUSTOMER, 'c1');
    expect(res).toEqual({ liked: false, likesCount: 2 });
    expect(likeDelete).toHaveBeenCalledWith({ where: { id: 'like1' } });
  });

  it('并发双击撞唯一键 → 幂等返回已赞（按当前计数）', async () => {
    const svc = new ArticleCommentsService(
      {
        articleComment: {
          findFirst: vi.fn().mockResolvedValue(visibleComment),
          update: vi.fn(),
        },
        articleCommentLike: {
          findUnique: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockRejectedValue(new Error('Unique constraint failed')),
        },
        $transaction: vi.fn(),
      } as any,
      makeCompliance() as any,
    );
    const res = await svc.toggleCommentLike(CUSTOMER, 'c1');
    expect(res).toEqual({ liked: true, likesCount: 3 });
  });

  it('评论不可见（HIDDEN/跨文章）→ 404', async () => {
    const svc = new ArticleCommentsService(
      { articleComment: { findFirst: vi.fn().mockResolvedValue(null) } } as any,
      makeCompliance() as any,
    );
    await expect(svc.toggleCommentLike(CUSTOMER, 'c1')).rejects.toThrow(NotFoundException);
  });
});
