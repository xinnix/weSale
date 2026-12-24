import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  SETUP_STEPS,
  applySetupConfirmAction,
  composeSetupWizard,
  type SetupStageDef,
  type SetupProbeResult,
  type SetupStepDef,
} from '@wesale/shared';
import {
  BUILTIN_SETUP_EVALUATORS,
  checkWechatPayPrivateKey,
  evaluateSetupStatus,
  getMergedSetupEvaluators,
  loadSetupSnapshot,
} from './setup-status.util';
import type {
  SetupEvaluatorContext,
  SetupLlmConfigLite,
  SetupPassiveResult,
  SetupPassiveSnapshot,
  SetupStepEvaluator,
} from './setup.types';

const { privateKey: TEST_PEM } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});

const evalBuiltin = (key: string, ctx: SetupEvaluatorContext): SetupPassiveResult => {
  const result = BUILTIN_SETUP_EVALUATORS[key](ctx);
  if (result instanceof Promise) throw new Error(`内置 evaluator ${key} 不应异步`);
  return result;
};

const makeSnapshot = (over: Partial<SetupPassiveSnapshot> = {}): SetupPassiveSnapshot => ({
  databaseOk: true,
  databaseMessage: '连接正常',
  redisOk: true,
  redisMessage: '连接正常',
  superAdminCount: 1,
  employeeActiveCount: 2,
  activeProductCount: 1,
  activeLevelCount: 1,
  activeCouponTemplateCount: 1,
  welcomeTextConfigured: true,
  welcomeDefaultCardConfigured: true,
  llmDefaultConfig: null,
  ext: {},
  ...over,
});

const makeVal = (over: Record<string, string> = {}) => {
  const base: Record<string, string> = {
    PUBLIC_API_URL: 'https://api.example.com',
    SERVER_URL: 'https://api.example.com',
    WX_APP_ID: 'wx123',
    WX_APP_SECRET: 'secret',
    WX_WORK_CORP_ID: 'corp1',
    WX_WORK_SECRET: 'wsecret',
    WX_WORK_AGENT_ID: '1000002',
    WX_WORK_CALLBACK_TOKEN: 'token',
    WX_WORK_CALLBACK_AES_KEY: 'aeskey',
    WX_WORK_STAFF_DEPARTMENT_ID: '1',
    WX_PAY_MODE: 'direct',
    WX_PAY_APP_ID: 'wx123',
    WX_PAY_MCH_ID: 'mch1',
    WX_PAY_API_KEY: 'v3key',
    WX_PAY_SERIAL_NO: 'serial1',
    WX_PAY_PUBLIC_KEY_ID: 'pubkeyid',
    WX_PAY_PUBLIC_KEY_PEM: '-----BEGIN PUBLIC KEY-----\nfake\n-----END PUBLIC KEY-----',
    WX_PAY_PRIVATE_KEY_PEM: TEST_PEM,
    LLM_DEFAULT_CONFIG_ID: 'cfg1',
    ...over,
  };
  return (key: string) => (base[key] ?? '').trim();
};

const LLM_CFG: SetupLlmConfigLite = {
  id: 'cfg1',
  name: '测试接入',
  apiUrl: 'https://llm.example.com/v1',
  apiKey: 'sk-test',
  model: 'test-model',
  enabled: true,
};

const emptyState = { manualConfirmed: {}, skipped: {} };

const evaluate = (
  over: Partial<SetupPassiveSnapshot> = {},
  vals: Record<string, string> = {},
  opts: Partial<Parameters<typeof evaluateSetupStatus>[0]> = {},
) =>
  evaluateSetupStatus({
    snapshot: makeSnapshot(over),
    val: makeVal(vals),
    state: emptyState,
    probes: [],
    settingsVersion: 1,
    ...opts,
  });

const hasBlock = (result: Awaited<ReturnType<typeof evaluateSetupStatus>>, key: string) =>
  result.steps.find((s) => s.key === key)!;

describe('checkWechatPayPrivateKey', () => {
  it('未配置 / 合法 PEM / 非法 PEM 三种判定', () => {
    expect(checkWechatPayPrivateKey('', '').configured).toBe(false);
    expect(checkWechatPayPrivateKey(TEST_PEM, '').ok).toBe(true);
    const bad = checkWechatPayPrivateKey('not-a-pem', '');
    expect(bad.configured).toBe(true);
    expect(bad.ok).toBe(false);
    expect(bad.message).toContain('解析失败');
  });

  it('PEM 缺失但文件路径不可读时返回 configured=true / ok=false', () => {
    const res = checkWechatPayPrivateKey('', '/definitely/not/exist/key.pem');
    expect(res.configured).toBe(true);
    expect(res.ok).toBe(false);
    expect(res.message).toContain('不可读');
  });
});

describe('loadSetupSnapshot', () => {
  it('汇总关键表计数、LLM 默认接入与扩展快照', async () => {
    const prisma = {
      admin: { count: vi.fn(async () => 2) },
      employee: { count: vi.fn(async () => 3) },
      product: { count: vi.fn(async () => 4) },
      membershipLevel: { count: vi.fn(async () => 5) },
      couponTemplate: { count: vi.fn(async () => 6) },
      llmConfig: { findUnique: vi.fn(async () => LLM_CFG) },
    };
    const snapshot = await loadSetupSnapshot({
      prisma,
      val: makeVal({ WELCOME_MESSAGE_TEXT: 'hello', WELCOME_DEFAULT_CARD: '{}' }),
      pingRedis: async () => true,
    });
    expect(snapshot).toMatchObject({
      databaseOk: true,
      redisOk: true,
      superAdminCount: 2,
      employeeActiveCount: 3,
      activeProductCount: 4,
      activeLevelCount: 5,
      activeCouponTemplateCount: 6,
      welcomeTextConfigured: true,
      welcomeDefaultCardConfigured: true,
    });
    expect(snapshot.llmDefaultConfig?.id).toBe('cfg1');
    expect(prisma.llmConfig.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'cfg1' } }),
    );
  });

  it('单表失败不拖垮整体（DB 查询失败 → databaseOk=false）', async () => {
    const prisma = {
      admin: {
        count: vi.fn(async () => {
          throw new Error('db down');
        }),
      },
      employee: {
        count: vi.fn(async () => {
          throw new Error('boom');
        }),
      },
      product: { count: vi.fn(async () => 0) },
      membershipLevel: { count: vi.fn(async () => 0) },
      couponTemplate: { count: vi.fn(async () => 0) },
      llmConfig: { findUnique: vi.fn(async () => null) },
    };
    const snapshot = await loadSetupSnapshot({
      prisma,
      val: makeVal(),
      pingRedis: async () => {
        throw new Error('redis down');
      },
    });
    expect(snapshot.databaseOk).toBe(false);
    expect(snapshot.databaseMessage).toContain('db down');
    expect(snapshot.redisOk).toBe(false);
    expect(snapshot.employeeActiveCount).toBe(0);
  });
});

describe('BUILTIN_SETUP_EVALUATORS 被动派生', () => {
  it('底座步骤均有内置 evaluator 覆盖', () => {
    for (const step of SETUP_STEPS) {
      if (step.manual) continue;
      expect(BUILTIN_SETUP_EVALUATORS[step.readiness ?? step.key], step.key).toBeDefined();
    }
  });

  it('foundation.infra / super_admin / public_url / miniapp_basic', () => {
    const snap = makeSnapshot();
    expect(evalBuiltin('foundation.infra', { snapshot: snap, val: makeVal() }).ready).toBe(true);
    expect(
      evalBuiltin('foundation.infra', {
        snapshot: makeSnapshot({ redisOk: false }),
        val: makeVal(),
      }).blockers[0],
    ).toContain('Redis');
    expect(
      evalBuiltin('foundation.super_admin', {
        snapshot: makeSnapshot({ superAdminCount: 0 }),
        val: makeVal(),
      }).ready,
    ).toBe(false);
    expect(
      evalBuiltin('foundation.public_url', {
        snapshot: snap,
        val: makeVal({ PUBLIC_API_URL: 'http://api.example.com' }),
      }).blockers[0],
    ).toContain('https');
    expect(
      evalBuiltin('foundation.public_url', {
        snapshot: snap,
        val: makeVal({ PUBLIC_API_URL: 'https://localhost:3000' }),
      }).blockers[0],
    ).toContain('localhost');
    expect(
      evalBuiltin('foundation.miniapp_basic', {
        snapshot: snap,
        val: makeVal({ WX_APP_SECRET: '' }),
      }).blockers[0],
    ).toContain('WX_APP_SECRET');
  });

  it('payment.credentials 直连模式：全量通过 / 缺失项 / AppID 不一致 / 私钥不可解析', () => {
    const snap = makeSnapshot();
    expect(evalBuiltin('payment.credentials', { snapshot: snap, val: makeVal() })).toMatchObject({
      ready: true,
      blockers: [],
      metrics: { payMode: 'direct', appIdMatch: true, privateKeyOk: true },
    });

    const missing = evalBuiltin('payment.credentials', {
      snapshot: snap,
      val: makeVal({ WX_PAY_MCH_ID: '', WX_PAY_API_KEY: '' }),
    });
    expect(missing.ready).toBe(false);
    expect(missing.blockers[0]).toContain('WX_PAY_MCH_ID');
    expect(missing.blockers[0]).toContain('WX_PAY_API_KEY');

    const mismatch = evalBuiltin('payment.credentials', {
      snapshot: snap,
      val: makeVal({ WX_PAY_APP_ID: 'wx_other' }),
    });
    expect(mismatch.blockers.some((b) => b.includes('不一致'))).toBe(true);

    const badKey = evalBuiltin('payment.credentials', {
      snapshot: snap,
      val: makeVal({ WX_PAY_PRIVATE_KEY_PEM: 'bad' }),
    });
    expect(badKey.blockers.some((b) => b.includes('私钥解析失败'))).toBe(true);
  });

  it('payment.credentials 服务商模式（partner）走 WX_PAY_SP_* 字段与 sub_appid 一致性', () => {
    const snap = makeSnapshot();
    const partnerVal = makeVal({
      WX_PAY_MODE: 'partner',
      WX_PAY_SUB_MCH_ID: 'sub1',
      WX_PAY_SP_MCH_ID: 'sp1',
      WX_PAY_SP_API_KEY: 'spkey',
      WX_PAY_SP_SERIAL_NO: 'spserial',
      WX_PAY_SP_PUBLIC_KEY_ID: 'sppub',
      WX_PAY_SP_PUBLIC_KEY_PEM: '-----BEGIN PUBLIC KEY-----\nx\n-----END PUBLIC KEY-----',
      WX_PAY_SP_PRIVATE_KEY_PEM: TEST_PEM,
    });
    const result = evalBuiltin('payment.credentials', {
      snapshot: snap,
      val: partnerVal,
    });
    expect(result.ready).toBe(true);
    expect(result.metrics.payMode).toBe('partner');
    expect(result.warnings.some((w) => w.includes('WX_PAY_SUB_APP_ID'))).toBe(true);

    // partner 必填缺失时列出服务商字段
    const missing = evalBuiltin('payment.credentials', {
      snapshot: snap,
      val: makeVal({ WX_PAY_MODE: 'partner' }),
    });
    expect(missing.ready).toBe(false);
    expect(missing.blockers[0]).toContain('WX_PAY_SP_MCH_ID');

    // 指定 WX_PAY_SUB_APP_ID 后与小程序 AppID 比对
    const subMismatch = evalBuiltin('payment.credentials', {
      snapshot: snap,
      val: makeVal({
        ...Object.fromEntries(
          [
            'WX_PAY_MODE',
            'WX_PAY_SUB_MCH_ID',
            'WX_PAY_SP_MCH_ID',
            'WX_PAY_SP_API_KEY',
            'WX_PAY_SP_SERIAL_NO',
            'WX_PAY_SP_PUBLIC_KEY_ID',
            'WX_PAY_SP_PUBLIC_KEY_PEM',
            'WX_PAY_SP_PRIVATE_KEY_PEM',
          ].map((k) => [
            k,
            k === 'WX_PAY_MODE'
              ? 'partner'
              : k.includes('PEM')
                ? k.includes('PRIVATE')
                  ? TEST_PEM
                  : '-----BEGIN PUBLIC KEY-----\nx\n-----END PUBLIC KEY-----'
                : 'v',
          ]),
        ),
        WX_PAY_SUB_APP_ID: 'wx_sub_other',
      }),
    });
    expect(subMismatch.blockers.some((b) => b.includes('不一致'))).toBe(true);
  });

  it('ai.llm：默认接入就绪 / 停用阻塞 / 历史全局键带警告 / 未配置阻塞', () => {
    const snap = makeSnapshot({ llmDefaultConfig: LLM_CFG });
    const ready = evalBuiltin('ai.llm', { snapshot: snap, val: makeVal() });
    expect(ready.ready).toBe(true);
    expect(ready.metrics.readySource).toBe('config');

    const disabled = evalBuiltin('ai.llm', {
      snapshot: makeSnapshot({ llmDefaultConfig: { ...LLM_CFG, enabled: false } }),
      val: makeVal(),
    });
    expect(disabled.ready).toBe(false);

    const legacy = evalBuiltin('ai.llm', {
      snapshot: makeSnapshot({ llmDefaultConfig: null }),
      val: makeVal({
        LLM_DEFAULT_CONFIG_ID: '',
        LLM_API_URL: 'https://legacy.example.com/v1',
        LLM_API_KEY: 'k',
        LLM_MODEL: 'm',
      }),
    });
    expect(legacy.ready).toBe(true);
    expect(legacy.warnings.some((w) => w.includes('历史全局'))).toBe(true);

    const none = evalBuiltin('ai.llm', {
      snapshot: makeSnapshot({ llmDefaultConfig: null }),
      val: makeVal({ LLM_DEFAULT_CONFIG_ID: '' }),
    });
    expect(none.ready).toBe(false);
    expect(none.blockers[0]).toContain('LLM 未配置');

    const local = evalBuiltin('ai.llm', {
      snapshot: makeSnapshot({
        llmDefaultConfig: { ...LLM_CFG, apiUrl: 'http://localhost:11434/v1' },
      }),
      val: makeVal(),
    });
    expect(local.ready).toBe(true);
    expect(local.warnings.some((w) => w.includes('本机'))).toBe(true);
  });

  it('launch.catalog / launch.welcome / wecom.employees', () => {
    expect(
      evalBuiltin('launch.catalog', {
        snapshot: makeSnapshot({
          activeProductCount: 0,
          activeLevelCount: 0,
          activeCouponTemplateCount: 0,
        }),
        val: makeVal(),
      }).blockers,
    ).toHaveLength(3);
    expect(evalBuiltin('launch.catalog', { snapshot: makeSnapshot(), val: makeVal() }).ready).toBe(
      true,
    );

    const noWelcome = evalBuiltin('launch.welcome', {
      snapshot: makeSnapshot({ welcomeTextConfigured: false, welcomeDefaultCardConfigured: false }),
      val: makeVal(),
    });
    expect(noWelcome.ready).toBe(false);
    const cardOnly = evalBuiltin('launch.welcome', {
      snapshot: makeSnapshot({ welcomeTextConfigured: false, welcomeDefaultCardConfigured: true }),
      val: makeVal(),
    });
    expect(cardOnly.ready).toBe(true);
    expect(cardOnly.warnings.some((w) => w.includes('欢迎语'))).toBe(true);

    expect(
      evalBuiltin('wecom.employees', {
        snapshot: makeSnapshot({ employeeActiveCount: 0 }),
        val: makeVal(),
      }).ready,
    ).toBe(false);
  });
});

describe('evaluateSetupStatus 聚合', () => {
  it('初始状态：foundation 全部就绪后 wecom_miniapp 未锁定，否则锁定；coreCompleted=false', async () => {
    const result = await evaluate({ llmDefaultConfig: LLM_CFG, superAdminCount: 0 });
    expect(result.coreStageTotal).toBe(4);
    expect(result.coreCompleted).toBe(false);
    const foundation = result.stages.find((s) => s.key === 'foundation')!;
    const wecom = result.stages.find((s) => s.key === 'wecom_miniapp')!;
    expect(hasBlock(result, 'foundation.super_admin').status).toBe('blocked');
    expect(wecom.locked).toBe(true);
    expect(wecom.status).toBe('locked');
    expect(wecom.lockedBy).toContain('底座与公网入口');
    // foundation 自身不锁定；其他跨阶段步骤依赖 foundation.public_url 但未被阶段 lockedBy 覆盖时按步骤依赖锁定
    expect(hasBlock(result, 'foundation.infra').locked).toBe(false);
    expect(hasBlock(result, 'payment.credentials').locked).toBe(true);
    expect(result.nextStep?.key).toBe('foundation.super_admin');
  });

  it('全量就绪：4 阶段 complete、coreCompleted=true、nextStep=null', async () => {
    const state = applySetupConfirmAction(emptyState, 'confirm_manual', {
      stepKey: 'wecom.manual',
      now: '2026-01-01T00:00:00.000Z',
      userId: 'u1',
    });
    const state2 = applySetupConfirmAction(state, 'confirm_manual', {
      stepKey: 'payment.manual',
      now: '2026-01-01T00:00:00.000Z',
      userId: 'u1',
    });
    const result = await evaluate({ llmDefaultConfig: LLM_CFG }, {}, { state: state2 });
    expect(result.stages.every((s) => s.status === 'complete')).toBe(true);
    expect(result.coreStageCompleted).toBe(4);
    expect(result.coreCompleted).toBe(true);
    expect(result.nextStep).toBeNull();
  });

  it('人工步骤：未确认 = manual_pending，确认后 = ready 且记录确认时间', async () => {
    const pending = await evaluate({ llmDefaultConfig: LLM_CFG });
    const manual = hasBlock(pending, 'wecom.manual');
    expect(manual.status).toBe('manual_pending');
    expect(manual.manualConfirmed).toBe(false);

    const state = applySetupConfirmAction(emptyState, 'confirm_manual', {
      stepKey: 'wecom.manual',
      now: '2026-01-01T00:00:00.000Z',
      userId: 'u1',
    });
    const done = await evaluate({ llmDefaultConfig: LLM_CFG }, {}, { state });
    const manualDone = hasBlock(done, 'wecom.manual');
    expect(manualDone.status).toBe('ready');
    expect(manualDone.manualConfirmedAt).toBe('2026-01-01T00:00:00.000Z');
  });

  it('探针失败覆盖 ready → probe_failed 并带错误码提示；同版本缓存结果展示', async () => {
    const probes: SetupProbeResult[] = [
      {
        probeKey: 'miniapp.token',
        ok: false,
        summary: '获取失败',
        error: { code: 'MINIAPP_TOKEN_FAILED', message: 'invalid secret', hint: '检查 AppSecret' },
        durationMs: 12,
        checkedAt: new Date().toISOString(),
        cached: true,
        settingsVersion: 1,
      },
    ];
    const result = await evaluate({ llmDefaultConfig: LLM_CFG }, {}, { probes });
    const miniapp = hasBlock(result, 'miniapp.access');
    expect(miniapp.status).toBe('probe_failed');
    expect(miniapp.blockers[0]).toContain('MINIAPP_TOKEN_FAILED');
    expect(miniapp.probeResults).toHaveLength(1);
    expect(miniapp.probeResults[0].cached).toBe(true);
  });

  it('跳过：仅 skippable 可选步骤生效，required 步骤即使有 skip 记录也不 skipped', async () => {
    const state = {
      manualConfirmed: {},
      skipped: {
        'wecom.manual': { at: '2026-01-01T00:00:00.000Z' },
        'foundation.infra': { at: '2026-01-01T00:00:00.000Z' },
      },
    };
    const result = await evaluate({ llmDefaultConfig: LLM_CFG }, {}, { state });
    expect(hasBlock(result, 'wecom.manual').status).toBe('manual_pending');
    expect(hasBlock(result, 'foundation.infra').status).toBe('ready');
  });

  it('扩展：composeSetupWizard 注入自定义阶段/步骤、evaluator 与 readiness 覆写', async () => {
    const customStage: SetupStageDef = {
      key: 'custom_stage',
      title: '行业扩展阶段',
      description: '扩展',
      core: false,
      dependsOn: ['foundation'],
      after: 'foundation',
    };
    const customStep: SetupStepDef = {
      key: 'custom.check',
      stage: 'custom_stage',
      title: '行业校验',
      summary: '自定义',
      unlocks: 'x',
      risk: 'y',
      required: true,
      dependsOn: [],
      readiness: 'custom.readiness',
    };
    const wizard = composeSetupWizard({
      stages: [customStage],
      steps: [customStep],
      overrideSteps: {
        'foundation.infra': { readiness: 'custom.infra' },
      },
    });
    const evaluators: Record<string, SetupStepEvaluator> = {
      ...getMergedSetupEvaluators(),
      'custom.infra': () => ({
        ready: true,
        metrics: { customInfra: true },
        blockers: [],
        warnings: [],
      }),
      'custom.readiness': ({ snapshot }) => ({
        ready: (snapshot.ext.cust as { ok?: boolean } | undefined)?.ok === true,
        metrics: { customFlag: (snapshot.ext.cust as { ok?: boolean } | undefined)?.ok },
        blockers: (snapshot.ext.cust as { ok?: boolean } | undefined)?.ok ? [] : ['扩展未就绪'],
        warnings: [],
      }),
    };
    const snapshot = makeSnapshot({
      superAdminCount: 0,
      llmDefaultConfig: LLM_CFG,
      ext: { cust: { ok: false } },
    });
    const result = await evaluateSetupStatus({
      snapshot,
      val: makeVal(),
      state: emptyState,
      probes: [],
      settingsVersion: 1,
      wizard,
      evaluators,
    });
    expect(result.stages.map((s) => s.key)).toEqual([
      'foundation',
      'custom_stage',
      'wecom_miniapp',
      'payment',
      'ai_launch',
    ]);
    expect(result.coreStageTotal).toBe(4); // custom_stage core=false 不计入
    expect(hasBlock(result, 'foundation.infra').metrics).toEqual({ customInfra: true });
    const custom = hasBlock(result, 'custom.check');
    expect(custom.status).toBe('blocked');
    expect(custom.blockers).toEqual(['扩展未就绪']);
    // custom_stage 非核心，nextStep 仍从核心阶段里挑
    expect(result.nextStep?.key).toBe('foundation.super_admin');
  });

  it('可见性裁剪：按权限过滤隐藏步骤与阶段，且隐藏依赖不阻塞可见步骤', async () => {
    const wizard = composeSetupWizard({
      overrideSteps: {
        'foundation.miniapp_basic': { permission: 'setting:channel:read' },
        'miniapp.access': { permission: 'setting:channel:read' },
        'wecom.access': { permission: 'setting:channel:read' },
        'wecom.manual': { permission: 'setting:channel:read' },
        'wecom.employees': { permission: 'employee:read' },
      },
    });
    const result = await evaluateSetupStatus({
      snapshot: makeSnapshot({ llmDefaultConfig: LLM_CFG }),
      val: makeVal(),
      state: emptyState,
      probes: [],
      settingsVersion: 1,
      wizard,
      evaluators: getMergedSetupEvaluators(),
      user: { permissions: ['system:read'] },
    });
    expect(result.steps.some((s) => s.key === 'miniapp.access')).toBe(false);
    expect(result.steps.some((s) => s.key === 'wecom.access')).toBe(false);
    // wecom_miniapp 阶段仍保留（其自身无权限限制），但只剩 invisible? employees hidden too → 阶段 requiredTotal=0
    const wecom = result.stages.find((s) => s.key === 'wecom_miniapp')!;
    expect(wecom.steps).toHaveLength(0);
    expect(wecom.requiredTotal).toBe(0);
  });

  it('未知 readiness 无注册 evaluator → blocked 并提示注册', async () => {
    const wizard = composeSetupWizard({
      steps: [
        {
          key: 'orphan.step',
          stage: 'foundation',
          title: '孤立步骤',
          summary: 's',
          unlocks: 'u',
          risk: 'r',
          required: true,
          dependsOn: [],
          readiness: 'not.registered',
        },
      ],
    });
    const result = await evaluateSetupStatus({
      snapshot: makeSnapshot({ llmDefaultConfig: LLM_CFG }),
      val: makeVal(),
      state: emptyState,
      probes: [],
      settingsVersion: 1,
      wizard,
      evaluators: getMergedSetupEvaluators(),
    });
    const orphan = hasBlock(result, 'orphan.step');
    expect(orphan.status).toBe('blocked');
    expect(orphan.blockers[0]).toContain('未注册');
  });
});

describe('getMergedSetupEvaluators', () => {
  it('扩展 evaluator 覆写内置同 key', () => {
    const merged = getMergedSetupEvaluators([
      {
        evaluators: {
          'foundation.infra': () => ({
            ready: true,
            metrics: { fromExt: true },
            blockers: [],
            warnings: [],
          }),
        },
      },
    ]);
    const res = merged['foundation.infra']({
      snapshot: makeSnapshot(),
      val: makeVal(),
    }) as SetupPassiveResult;
    expect(res.metrics).toEqual({ fromExt: true });
  });
});
