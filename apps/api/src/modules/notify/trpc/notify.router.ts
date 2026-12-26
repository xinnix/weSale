import { z } from 'zod';
import { Prisma } from '@wesale/database';
import { router, permissionProcedure, getNotifyService } from '../../../trpc/trpc';
import { isCardFallbackTextError } from '../wecom-app-message.sender';

/** 附加 degradedToText 标记：卡片被拒降级纯文本的记录（error 带 FALLBACK_TEXT 前缀） */
function withDegradedFlag<T extends { error: string | null }>(
  row: T,
): T & { degradedToText: boolean } {
  return { ...row, degradedToText: isCardFallbackTextError(row.error) };
}

const listInputSchema = z
  .object({
    page: z.number().int().positive().optional(),
    limit: z.number().int().positive().max(200).optional(),
    pageSize: z.number().int().positive().max(200).optional(),
    bizType: z.string().optional(),
    status: z.enum(['PENDING', 'SENT', 'SKIPPED', 'FAILED', 'READ']).optional(),
    wecomUserid: z.string().optional(),
    recipientType: z.string().optional(),
  })
  .optional();

/**
 * 通知推送记录（管理端，2026-12-22 通知中心 P0）。
 * list 只读；retry 单条重发；testSend 给指定企微 userid 发测试卡片（真机验证卡片形态）。
 * 权限：notify:read 查看、notify:update 重试/测试发送。
 */
export const notifyRouter = router({
  list: permissionProcedure('notify', 'read')
    .input(listInputSchema)
    .query(async ({ ctx, input }) => {
      const page = input?.page ?? 1;
      const pageSize = input?.limit ?? input?.pageSize ?? 20;
      const where: Prisma.NotificationWhereInput = {};
      if (input?.bizType) where.bizType = input.bizType;
      if (input?.status) where.status = input.status;
      if (input?.wecomUserid) {
        where.wecomUserid = { contains: input.wecomUserid, mode: 'insensitive' };
      }
      if (input?.recipientType) where.recipientType = input.recipientType;

      const [items, total] = await Promise.all([
        ctx.prisma.notification.findMany({
          where,
          skip: (page - 1) * pageSize,
          take: pageSize,
          orderBy: { createdAt: 'desc' },
        }),
        ctx.prisma.notification.count({ where }),
      ]);
      return {
        items: items.map(withDegradedFlag),
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      };
    }),

  retry: permissionProcedure('notify', 'update')
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ input }) => withDegradedFlag(await getNotifyService().retryOne(input.id))),

  testSend: permissionProcedure('notify', 'update')
    .input(
      z.object({
        wecomUserid: z.string().trim().min(1).max(64),
        title: z.string().trim().max(100).optional(),
        body: z.string().trim().max(500).optional(),
        url: z.string().trim().max(500).optional(),
      }),
    )
    .mutation(({ input }) => getNotifyService().testSend(input)),
});
