import { generateKeyPairSync } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSetupStepDef } from '@wesale/shared';
import {
  __resetSetupProbeCacheForTest,
  getCachedSetupProbes,
  getMergedSetupProbeHandlers,
  runSetupProbes,
} from './setup-probes';
import type { SetupProbeDeps } from './setup.types';

const { privateKey: TEST_PEM } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});

const makeSettings = (over: Record<string, string> = {}, version = 1) => {
  const base: Record<string, string> = {
    WX_APP_ID: 'wx123',
    WX_APP_SECRET: 'secret',
    WX_WORK_CORP_ID: 'corp1',
    WX_WORK_SECRET: 'wsecret',
    WX_WORK_STAFF_DEPARTMENT_ID: '1',
    WX_PAY_MODE: 'direct',
    WX_PAY_PRIVATE_KEY_PEM: TEST_PEM,
    LLM_DEFAULT_CONFIG_ID: 'cfg1',
    ...over,
  };
  return {
    get: (key: string) => base[key],
    getVersion: () => version,
  };
};

const makeDeps = (
  over: Partial<SetupProbeDeps> = {},
  settingsOver: Record<string, string> = {},
  version = 1,
): SetupProbeDeps => ({
  prisma: {
    llmConfig: {
      findUnique: vi.fn(async () => ({
        id: 'cfg1',
        name: '测试接入',
        apiUrl: 'https://llm.example.com/v1',
        apiKey: 'sk-test',
        model: 'test-model',
        enabled: true,
      })),
    },
  },
  settings: makeSettings(settingsOver, version),
  wechat: { getAccessToken: vi.fn(async () => 'wx_access_token_123456') },
  wecomApi: {
    getAccessToken: vi.fn(async () => 'wecom_token'),
    listDepartments: vi.fn(async () => ({
      department: [
        { id: 1, name: '总部' },
        { id: 2, name: '销售部' },
      ],
    })),
  },
  ...over,
});

const step = (key: string) => getSetupStepDef(key)!;

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

beforeEach(() => {
  __resetSetupProbeCacheForTest();
});

describe('runSetupProbes 内置通用探针', () => {
  it('miniapp.token：凭据缺失 / 成功 / 失败', async () => {
    const missing = await runSetupProbes({
      stepDef: step('miniapp.access'),
      deps: makeDeps({}, { WX_APP_SECRET: '' }),
    });
    expect(missing[0].ok).toBe(false);
    expect(missing[0].error?.code).toBe('MINIAPP_NOT_CONFIGURED');

    __resetSetupProbeCacheForTest();
    const ok = await runSetupProbes({ stepDef: step('miniapp.access'), deps: makeDeps() });
    expect(ok[0].ok).toBe(true);
    expect(ok[0].summary).toContain('access_token');

    __resetSetupProbeCacheForTest();
    const failed = await runSetupProbes({
      stepDef: step('miniapp.access'),
      deps: makeDeps({
        wechat: {
          getAccessToken: vi.fn(async () => {
            throw new Error('invalid appsecret');
          }),
        },
      }),
    });
    expect(failed[0].ok).toBe(false);
    expect(failed[0].error?.code).toBe('MINIAPP_TOKEN_FAILED');
    expect(failed[0].error?.hint).toBeTruthy();
  });

  it('wecom.org：gettoken 成功 + 部门数 > 0；根部门 id 透传；空部门报错', async () => {
    const deps = makeDeps();
    const ok = await runSetupProbes({ stepDef: step('wecom.access'), deps });
    expect(ok[0].ok).toBe(true);
    expect(ok[0].detail).toMatchObject({ rootDeptId: 1, departmentCount: 2 });
    expect(deps.wecomApi.getAccessToken).toHaveBeenCalledWith('corp1', 'wsecret');
    expect(deps.wecomApi.listDepartments).toHaveBeenCalledWith('wecom_token', 1);

    __resetSetupProbeCacheForTest();
    const empty = await runSetupProbes({
      stepDef: step('wecom.access'),
      deps: makeDeps({
        wecomApi: {
          getAccessToken: vi.fn(async () => 'wecom_token'),
          listDepartments: vi.fn(async () => ({ department: [] })),
        },
      }),
    });
    expect(empty[0].ok).toBe(false);
    expect(empty[0].error?.code).toBe('WECOM_DEPARTMENTS_EMPTY');
  });

  it('wecom.org：gettoken 抛 errcode 映射为可翻译错误码并带 hint', async () => {
    const res = await runSetupProbes({
      stepDef: step('wecom.access'),
      deps: makeDeps({
        wecomApi: {
          getAccessToken: vi.fn(async () => {
            throw new Error(
              '获取企业微信 access_token 失败: not allow to access from your ip (errcode: 60020)',
            );
          }),
          listDepartments: vi.fn(),
        },
      }),
    });
    expect(res[0].ok).toBe(false);
    expect(res[0].error?.code).toBe('WECOM_ERRCODE_60020');
    expect(res[0].error?.hint).toContain('可信 IP');
  });

  it('ai.models / ai.chat：OpenAI 兼容成功与失败分支', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          data: [{ id: 'test-model' }, { id: 'other-model' }],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ model: 'test-model', choices: [{ message: { content: 'pong' } }] }),
      );
    const deps = makeDeps({ fetchImpl: fetchImpl as unknown as typeof fetch });
    const results = await runSetupProbes({ stepDef: step('ai.llm'), deps });
    expect(results).toHaveLength(2);
    expect(results[0].ok).toBe(true);
    expect(results[0].detail).toMatchObject({ count: 2, configuredModel: 'test-model' });
    expect(results[1].ok).toBe(true);
    expect(results[1].detail).toMatchObject({ reply: 'pong' });
    const [modelsCall, chatCall] = fetchImpl.mock.calls as unknown as [string, RequestInit][];
    expect(modelsCall[0]).toBe('https://llm.example.com/v1/models');
    expect(chatCall[0]).toBe('https://llm.example.com/v1/chat/completions');
    expect(chatCall[1].method).toBe('POST');
  });

  it('ai.models：HTTP 失败与空模型列表；未就绪 LLM_NOT_READY', async () => {
    const httpFail = await runSetupProbes({
      stepDef: step('ai.llm'),
      probeKeys: ['ai.models'],
      deps: makeDeps({
        fetchImpl: vi.fn(async () =>
          jsonResponse({ error: 'unauthorized' }, 401),
        ) as unknown as typeof fetch,
      }),
    });
    expect(httpFail[0].ok).toBe(false);
    expect(httpFail[0].error?.code).toBe('LLM_MODELS_FAILED');

    __resetSetupProbeCacheForTest();
    const emptyList = await runSetupProbes({
      stepDef: step('ai.llm'),
      probeKeys: ['ai.models'],
      deps: makeDeps({
        fetchImpl: vi.fn(async () => jsonResponse({ data: [] })) as unknown as typeof fetch,
      }),
    });
    expect(emptyList[0].ok).toBe(false);
    expect(emptyList[0].error?.message).toContain('空列表');

    __resetSetupProbeCacheForTest();
    const notReady = await runSetupProbes({
      stepDef: step('ai.llm'),
      probeKeys: ['ai.chat'],
      deps: makeDeps({}, { LLM_DEFAULT_CONFIG_ID: '' }),
    });
    expect(notReady[0].error?.code).toBe('LLM_NOT_READY');
  });

  it('payment.private_key：合法 PEM 通过 / 非法 PEM 失败', async () => {
    const ok = await runSetupProbes({ stepDef: step('payment.credentials'), deps: makeDeps() });
    expect(ok[0].ok).toBe(true);
    expect(ok[0].detail).toMatchObject({ payMode: 'direct', configured: true, ok: true });

    __resetSetupProbeCacheForTest();
    const bad = await runSetupProbes({
      stepDef: step('payment.credentials'),
      deps: makeDeps({}, { WX_PAY_PRIVATE_KEY_PEM: 'not-a-pem' }),
    });
    expect(bad[0].ok).toBe(false);
    expect(bad[0].error?.code).toBe('PAY_PRIVATE_KEY_INVALID');
    expect(bad[0].error?.hint).toContain('WX_PAY_PRIVATE_KEY_PEM');
  });

  it('probeKeys 只执行指定探针；未知 key 被过滤', async () => {
    const res = await runSetupProbes({
      stepDef: step('ai.llm'),
      probeKeys: ['ai.chat', 'not.in.step'],
      deps: makeDeps({
        fetchImpl: vi.fn(async () =>
          jsonResponse({ choices: [{ message: { content: 'pong' } }] }),
        ) as unknown as typeof fetch,
      }),
    });
    expect(res).toHaveLength(1);
    expect(res[0].probeKey).toBe('ai.chat');
  });
});

describe('探针缓存', () => {
  it('成功 5 分钟内命中 cache；settingsVersion 变更后重新执行', async () => {
    let now = 1_000_000;
    const deps = makeDeps({
      now: () => now,
      settings: makeSettings({}, 1),
    });
    const first = await runSetupProbes({ stepDef: step('miniapp.access'), deps });
    expect(first[0].cached).toBe(false);

    now += 60_000;
    const second = await runSetupProbes({ stepDef: step('miniapp.access'), deps });
    expect(second[0].cached).toBe(true);
    expect(deps.wechat.getAccessToken).toHaveBeenCalledTimes(1);
    expect(getCachedSetupProbes(1, () => now)).toHaveLength(1);
    expect(getCachedSetupProbes(2, () => now)).toHaveLength(0);

    const afterVersionBump = await runSetupProbes({
      stepDef: step('miniapp.access'),
      deps: makeDeps({ now: () => now }, {}, 2),
    });
    expect(afterVersionBump[0].cached).toBe(false);
  });

  it('失败结果 30 秒后过期重试；成功结果 5 分钟后过期', async () => {
    let now = 1_000_000;
    const failedDeps = makeDeps({
      now: () => now,
      wechat: {
        getAccessToken: vi.fn(async () => {
          throw new Error('fail');
        }),
      },
    });
    await runSetupProbes({ stepDef: step('miniapp.access'), deps: failedDeps });
    now += 31_000;
    const retry = await runSetupProbes({ stepDef: step('miniapp.access'), deps: failedDeps });
    expect(retry[0].cached).toBe(false);
    expect(failedDeps.wechat.getAccessToken).toHaveBeenCalledTimes(2);

    __resetSetupProbeCacheForTest();
    now = 1_000_000;
    const okDeps = makeDeps({ now: () => now });
    await runSetupProbes({ stepDef: step('miniapp.access'), deps: okDeps });
    now += 4 * 60_000;
    expect(
      (await runSetupProbes({ stepDef: step('miniapp.access'), deps: okDeps }))[0].cached,
    ).toBe(true);
    now += 2 * 60_000;
    expect(
      (await runSetupProbes({ stepDef: step('miniapp.access'), deps: okDeps }))[0].cached,
    ).toBe(false);
  });
});

describe('扩展探针注册', () => {
  it('自定义 handlers 可注册/覆写探针处理器', async () => {
    const res = await runSetupProbes({
      stepDef: { key: 'custom', probes: ['custom.ping'] },
      deps: makeDeps(),
      handlers: {
        ...getMergedSetupProbeHandlers(),
        'custom.ping': async () => ({ ok: true, summary: 'pong', detail: { x: 1 } }),
      },
    });
    expect(res[0]).toMatchObject({ ok: true, summary: 'pong', detail: { x: 1 } });

    const unknown = await runSetupProbes({
      stepDef: { key: 'custom', probes: ['missing.probe'] },
      deps: makeDeps(),
      handlers: getMergedSetupProbeHandlers(),
    });
    expect(unknown[0].ok).toBe(false);
    expect(unknown[0].error?.code).toBe('UNKNOWN_PROBE');
  });

  it('自定义 handler 抛异常 → UNKNOWN 错误码，不拖垮其他探针', async () => {
    const res = await runSetupProbes({
      stepDef: { key: 'custom', probes: ['boom', 'fine'] },
      deps: makeDeps(),
      handlers: {
        boom: async () => {
          throw new Error('kaboom');
        },
        fine: async () => ({ ok: true, summary: 'ok' }),
      },
    });
    expect(res[0].ok).toBe(false);
    expect(res[0].error?.code).toBe('UNKNOWN');
    expect(res[0].summary).toContain('kaboom');
    expect(res[1].ok).toBe(true);
  });
});
