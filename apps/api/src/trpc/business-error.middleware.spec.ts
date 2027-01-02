import { describe, expect, it } from 'vitest';
import { TRPCError } from '@trpc/server';
import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import { BusinessException } from '../core/exceptions';
import { publicProcedure, router } from './trpc';

/**
 * businessErrorMiddleware 回归测试（tRPC v11）：
 * v11 的 next() 返回结果对象而非抛出异常，resolver 抛出的 BusinessException
 * 原先被兜底成 INTERNAL_SERVER_ERROR（500），丢失 409/400/404 等业务状态码。
 */

function businessError(
  statusCode: number,
  errorCode: string,
  details?: Record<string, unknown>,
): never {
  throw new BusinessException({
    message: `${errorCode} message`,
    errorCode,
    statusCode,
    details,
  });
}

const testRouter = router({
  conflict: publicProcedure.query(() =>
    businessError(409, 'MASTER_DATA_READONLY', { domain: 'store' }),
  ),
  badRequest: publicProcedure.query(() => businessError(400, 'ERR_BAD_INPUT', { field: 'days' })),
  notFound: publicProcedure.query(() => businessError(404, 'STORE_NOT_FOUND')),
  plainError: publicProcedure.query(() => {
    throw new Error('unexpected failure');
  }),
  ok: publicProcedure.query(() => ({ name: 'ok' })),
});

const ctx = {} as Parameters<typeof testRouter.createCaller>[0];

type HttpBody = {
  result?: { data?: unknown };
  error?: {
    code: number;
    data: {
      code: string;
      httpStatus: number;
      errorCode: string | null;
      details: unknown;
    };
  };
};

async function callHttp(path: string) {
  const res = await fetchRequestHandler({
    endpoint: '/trpc',
    req: new Request(`http://localhost/trpc/${path}`),
    router: testRouter,
    createContext: (() => ({})) as never,
  });
  return { status: res.status, body: (await res.json()) as HttpBody };
}

describe('businessErrorMiddleware (tRPC v11)', () => {
  it.each([
    ['conflict', 'CONFLICT', 409, 'MASTER_DATA_READONLY', { domain: 'store' }],
    ['badRequest', 'BAD_REQUEST', 400, 'ERR_BAD_INPUT', { field: 'days' }],
    ['notFound', 'NOT_FOUND', 404, 'STORE_NOT_FOUND', {}],
  ] as const)(
    '%s：BusinessException 映射为 TRPCError %s，并透出 errorCode/details',
    async (proc, code, httpStatus, errorCode, details) => {
      const caller = testRouter.createCaller(ctx);
      const err = (await (caller[proc]() as Promise<unknown>).catch((e) => e)) as TRPCError;

      expect(err).toBeInstanceOf(TRPCError);
      expect(err.code).toBe(code);
      expect(err.message).toBe(`${errorCode} message`);
      expect(err.cause).toBeInstanceOf(BusinessException);
      expect((err.cause as BusinessException).errorCode).toBe(errorCode);

      const { status, body } = await callHttp(proc);
      expect(status).toBe(httpStatus);
      expect(body.error?.data.code).toBe(code);
      expect(body.error?.data.httpStatus).toBe(httpStatus);
      expect(body.error?.data.errorCode).toBe(errorCode);
      expect(body.error?.data.details).toEqual(details);
    },
  );

  it('普通 Error 仍为 INTERNAL_SERVER_ERROR，不伪造 errorCode/details', async () => {
    const caller = testRouter.createCaller(ctx);
    const err = (await (caller.plainError() as Promise<unknown>).catch((e) => e)) as TRPCError;

    expect(err).toBeInstanceOf(TRPCError);
    expect(err.code).toBe('INTERNAL_SERVER_ERROR');

    const { status, body } = await callHttp('plainError');
    expect(status).toBe(500);
    expect(body.error?.data.code).toBe('INTERNAL_SERVER_ERROR');
    expect(body.error?.data.httpStatus).toBe(500);
    expect(body.error?.data.errorCode).toBeNull();
    expect(body.error?.data.details).toBeNull();
  });

  it('正常返回不受影响', async () => {
    const caller = testRouter.createCaller(ctx);
    await expect(caller.ok()).resolves.toEqual({ name: 'ok' });

    const { status, body } = await callHttp('ok');
    expect(status).toBe(200);
    expect(body.result?.data).toEqual({ name: 'ok' });
  });
});
