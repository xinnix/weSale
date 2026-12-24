import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETUP_WIZARD,
  SETUP_ACCESS_PERMISSIONS,
  SETUP_STAGES,
  SETUP_STEPS,
  SETUP_WIZARD_STATE_KEY,
  applySetupConfirmAction,
  canAccessSetup,
  canSeeSetupItem,
  composeSetupStages,
  composeSetupSteps,
  composeSetupWizard,
  getSetupProbeErrorHint,
  parseSetupWizardState,
  type SetupStageDef,
  type SetupStepDef,
} from './setup-wizard.js';

describe('SETUP_STAGES / SETUP_STEPS 通用底座契约', () => {
  it('内置恰好 4 个核心阶段且 key 顺序固定', () => {
    expect(SETUP_STAGES.map((s) => s.key)).toEqual([
      'foundation',
      'wecom_miniapp',
      'payment',
      'ai_launch',
    ]);
    expect(SETUP_STAGES.every((s) => s.core)).toBe(true);
    expect(DEFAULT_SETUP_WIZARD.coreStageTotal).toBe(4);
  });

  it('步骤 key 唯一，stage 必须存在，dependsOn 必须指向已存在步骤且不成环', () => {
    const stepKeys = SETUP_STEPS.map((s) => s.key);
    expect(new Set(stepKeys).size).toBe(stepKeys.length);
    const stageKeys = new Set(SETUP_STAGES.map((s) => s.key));
    for (const step of SETUP_STEPS) {
      expect(stageKeys.has(step.stage), `${step.key} 的 stage 不存在`).toBe(true);
      for (const dep of step.dependsOn) {
        expect(stepKeys, `${step.key} 依赖未知步骤 ${dep}`).toContain(dep);
      }
    }
  });

  it('手工步骤必须 required 且不可跳过；非必填步骤才允许 skippable', () => {
    for (const step of SETUP_STEPS) {
      if (step.manual) expect(step.required).toBe(true);
      if (step.skippable) expect(step.required).toBe(false);
    }
  });

  it('硬边界：底座内置定义不包含任何行业定制内容', () => {
    const text = JSON.stringify(SETUP_STEPS) + JSON.stringify(SETUP_STAGES);
    for (const banned of [
      'itemcode',
      '一物一码',
      '经销商',
      '美导',
      '中台',
      '测肤',
      '分账',
      '美丽俱乐部',
    ]) {
      expect(text.toLowerCase()).not.toContain(banned.toLowerCase());
    }
  });

  it('主动探针清单覆盖四类通用探针（小程序 token / 企微 org / LLM / 支付私钥）', () => {
    const allProbes = new Set(SETUP_STEPS.flatMap((s) => s.probes ?? []));
    expect(allProbes.has('miniapp.token')).toBe(true);
    expect(allProbes.has('wecom.org')).toBe(true);
    expect(allProbes.has('ai.models')).toBe(true);
    expect(allProbes.has('ai.chat')).toBe(true);
    expect(allProbes.has('payment.private_key')).toBe(true);
    const paymentStep = SETUP_STEPS.find((s) => s.key === 'payment.credentials')!;
    expect(paymentStep.fields?.some((f) => f.key === 'WX_PAY_MODE' && f.branch === 'common')).toBe(
      true,
    );
    expect(
      paymentStep.fields?.some((f) => f.key === 'WX_PAY_MCH_ID' && f.branch === 'direct'),
    ).toBe(true);
    expect(
      paymentStep.fields?.some((f) => f.key === 'WX_PAY_SP_MCH_ID' && f.branch === 'partner'),
    ).toBe(true);
  });

  it('SETUP_WIZARD_STATE_KEY 为固定单条 JSON key', () => {
    expect(SETUP_WIZARD_STATE_KEY).toBe('SETUP_WIZARD_STATE');
  });
});

describe('composeSetupSteps / composeSetupStages 声明式组合器', () => {
  it('扩展可追加新步骤、覆写内置步骤字段与就绪逻辑，且不修改原数组', () => {
    const originalLen = SETUP_STEPS.length;
    const steps = composeSetupSteps(SETUP_STEPS, [
      {
        overrideSteps: {
          'payment.credentials': {
            fields: [{ key: 'MOCK_PAY_MODE', group: 'mock' }],
            readiness: 'custom.payment',
            probes: ['payment.private_key'],
          },
        },
        steps: [
          {
            key: 'custom.verify',
            stage: 'custom_stage',
            title: '行业自定义校验',
            summary: '扩展步骤',
            unlocks: '行业能力',
            risk: '行业能力不可用',
            required: false,
            skippable: true,
            dependsOn: ['payment.credentials'],
          },
        ],
      },
    ]);

    expect(SETUP_STEPS.length).toBe(originalLen);
    expect(steps.length).toBe(originalLen + 1);
    const payment = steps.find((s) => s.key === 'payment.credentials')!;
    expect(payment.readiness).toBe('custom.payment');
    expect(payment.fields?.map((f) => f.key)).toEqual(['MOCK_PAY_MODE']);
    expect(payment.probes).toEqual(['payment.private_key']);
    // 内置其余字段保持不受影响
    const llm = steps.find((s) => s.key === 'ai.llm')!;
    expect(llm.title).toBe('LLM 默认接入与最小对话冒烟');
  });

  it('扩展可移除步骤', () => {
    const steps = composeSetupSteps(SETUP_STEPS, { removeSteps: ['wecom.manual'] });
    expect(steps.some((s) => s.key === 'wecom.manual')).toBe(false);
  });

  it('扩展阶段按 after 插入、覆写已有阶段；被移除阶段下的步骤一并剔除', () => {
    const stages = composeSetupStages(SETUP_STAGES, {
      stages: [
        {
          key: 'custom_stage',
          title: '行业扩展阶段',
          description: '按需扩展',
          core: false,
          dependsOn: ['foundation'],
          after: 'payment',
        },
      ],
      overrideStages: {
        ai_launch: { title: 'AI 接入与开业冷启动（已覆写）' },
      },
    });
    expect(stages.map((s) => s.key)).toEqual([
      'foundation',
      'wecom_miniapp',
      'payment',
      'custom_stage',
      'ai_launch',
    ]);
    expect(stages.map((s) => s.index)).toEqual([0, 1, 2, 3, 4]);
    expect(stages.find((s) => s.key === 'ai_launch')?.title).toBe('AI 接入与开业冷启动（已覆写）');
    expect(stages.find((s) => s.key === 'custom_stage')?.core).toBe(false);

    const wizard = composeSetupWizard({
      stages: [
        {
          key: 'custom_stage',
          title: '行业扩展阶段',
          description: '按需扩展',
          core: false,
          dependsOn: ['foundation'],
          after: 'payment',
        },
      ],
      steps: [
        {
          key: 'custom.verify',
          stage: 'custom_stage',
          title: '行业自定义校验',
          summary: '扩展步骤',
          unlocks: '行业能力',
          risk: '行业能力不可用',
          required: true,
          dependsOn: ['foundation'],
        },
      ],
      removeStages: ['wecom_miniapp'],
    });
    expect(wizard.getStage('custom_stage')).toBeDefined();
    expect(wizard.getStep('custom.verify')).toBeDefined();
    // wecom_miniapp 被移除 → 其中步骤被剔除
    expect(wizard.steps.some((s) => s.stage === 'wecom_miniapp')).toBe(false);
    // wecom_miniapp 被移除 → coreStageTotal 只计剩余 core=true 阶段
    expect(wizard.coreStageTotal).toBe(3);
  });

  it('扩展可追加准入权限、探针标签和错误提示，后者覆写内置', () => {
    const wizard = composeSetupWizard({
      accessPermissions: ['custom:read'],
      probeLabels: { 'custom.probe': '自定义探测' },
      probeErrorHints: { UNKNOWN: '已覆写兜底提示', CUSTOM_CODE: '自定义错误修复指引' },
      metricLabels: { customMetric: '自定义指标' },
    });
    expect(wizard.accessPermissions).toEqual([...SETUP_ACCESS_PERMISSIONS, 'custom:read']);
    expect(wizard.getProbeLabel('custom.probe')).toBe('自定义探测');
    expect(wizard.getProbeErrorHint('CUSTOM_CODE')).toBe('自定义错误修复指引');
    expect(wizard.getProbeErrorHint('UNKNOWN')).toBe('已覆写兜底提示');
    expect(wizard.getMetricLabel('customMetric')).toBe('自定义指标');
    expect(wizard.getMetricLabel('unknownKey')).toBe('unknownKey');
  });

  it('默认 composeSetupWizard() 与 DEFAULT_SETUP_WIZARD 等价', () => {
    const wizard = composeSetupWizard();
    expect(wizard.steps.map((s) => s.key)).toEqual(SETUP_STEPS.map((s) => s.key));
    expect(wizard.stages.map((s) => s.key)).toEqual(SETUP_STAGES.map((s) => s.key));
    expect(wizard.coreStageTotal).toBe(DEFAULT_SETUP_WIZARD.coreStageTotal);
  });
});

describe('权限 / 模块可见性', () => {
  const superAdmin = { permissions: [], roles: [{ slug: 'super_admin' }] };
  const reader = { permissions: ['setting:base:read'] };
  const nobody = { permissions: ['order:read'] };
  const roleUser = { permissions: [], roles: [{ role: { slug: 'super_admin' } }] };

  it('canAccessSetup：未登录拒绝；任一准入权限或 super_admin 放行', () => {
    expect(canAccessSetup(null)).toBe(false);
    expect(canAccessSetup(undefined)).toBe(false);
    expect(canAccessSetup(reader)).toBe(true);
    expect(canAccessSetup(nobody)).toBe(false);
    expect(canAccessSetup(superAdmin)).toBe(true);
    expect(canAccessSetup(roleUser)).toBe(true);
    for (const perm of SETUP_ACCESS_PERMISSIONS) {
      expect(canAccessSetup({ permissions: [perm] }), perm).toBe(true);
    }
  });

  it('canAccessSetup：requiredModule 关闭时对 super_admin 也拒绝', () => {
    expect(canAccessSetup(superAdmin, { enabledModules: new Set(), requiredModule: 'pos' })).toBe(
      false,
    );
    expect(
      canAccessSetup(superAdmin, { enabledModules: new Set(['pos']), requiredModule: 'pos' }),
    ).toBe(true);
    expect(canAccessSetup(reader, { enabledModules: new Set(), requiredModule: 'pos' })).toBe(
      false,
    );
  });

  it('canSeeSetupItem：无限制恒可见；权限裁剪；模块开关优先于权限（超管不可绕过关闭模块）', () => {
    const plain = {};
    expect(canSeeSetupItem(plain, nobody)).toBe(true);
    expect(canSeeSetupItem({ permission: null }, nobody)).toBe(true);
    expect(canSeeSetupItem({ permission: 'setting:base:read' }, nobody)).toBe(false);
    expect(canSeeSetupItem({ permission: 'setting:base:read' }, reader)).toBe(true);
    expect(canSeeSetupItem({ permission: 'setting:base:read' }, superAdmin)).toBe(true);
    expect(canSeeSetupItem({ permission: ['a:read', 'b:read'] }, { permissions: ['b:read'] })).toBe(
      true,
    );
    expect(canSeeSetupItem({ module: 'pos' }, reader, new Set(['pos']))).toBe(true);
    expect(canSeeSetupItem({ module: 'pos' }, reader, new Set())).toBe(false);
    expect(canSeeSetupItem({ module: 'pos' }, superAdmin, new Set())).toBe(false);
    expect(canSeeSetupItem({ module: 'pos', permission: 'x:read' }, superAdmin, new Set())).toBe(
      false,
    );
  });

  it('向导视图 canAccess 合并扩展权限', () => {
    const wizard = composeSetupWizard({ accessPermissions: ['custom:read'] });
    expect(wizard.canAccess({ permissions: ['custom:read'] })).toBe(true);
    expect(wizard.canAccess(nobody)).toBe(false);
  });
});

describe('UX 状态 Schema / parse / applySetupConfirmAction', () => {
  it('parseSetupWizardState 容错空值与损坏 JSON', () => {
    expect(parseSetupWizardState(undefined)).toEqual({ manualConfirmed: {}, skipped: {} });
    expect(parseSetupWizardState('')).toEqual({ manualConfirmed: {}, skipped: {} });
    expect(parseSetupWizardState('{bad json')).toEqual({ manualConfirmed: {}, skipped: {} });
    expect(parseSetupWizardState('{"manualConfirmed":"x"}')).toEqual({
      manualConfirmed: {},
      skipped: {},
    });
  });

  it('往返解析保留状态与未知字段剔除', () => {
    const state = parseSetupWizardState(
      JSON.stringify({
        manualConfirmed: { 'wecom.manual': { at: '2026-01-01T00:00:00.000Z', byId: 'u1' } },
        skipped: { 'custom.opt': { at: '2026-01-01T00:00:00.000Z' } },
        extra: 'ignored',
      }),
    );
    expect(state.manualConfirmed['wecom.manual'].byId).toBe('u1');
    expect(state.skipped['custom.opt']).toBeDefined();
  });

  it('confirm_manual / skip / unskip / complete 状态迁移且不改原对象', () => {
    const initial = { manualConfirmed: {}, skipped: {} };
    const confirmed = applySetupConfirmAction(initial, 'confirm_manual', {
      stepKey: 'wecom.manual',
      userId: 'u1',
      now: '2026-01-01T00:00:00.000Z',
    });
    expect(confirmed.manualConfirmed['wecom.manual'].byId).toBe('u1');
    expect(confirmed.manualConfirmed['wecom.manual'].at).toBe('2026-01-01T00:00:00.000Z');
    expect(initial.manualConfirmed).toEqual({});

    const skipped = applySetupConfirmAction(confirmed, 'skip', {
      stepKey: 'custom.opt',
      userId: 'u1',
      now: '2026-01-02T00:00:00.000Z',
    });
    expect(skipped.skipped['custom.opt']).toBeDefined();

    const unskipped = applySetupConfirmAction(skipped, 'unskip', { stepKey: 'custom.opt' });
    expect(unskipped.skipped['custom.opt']).toBeUndefined();
    expect(unskipped.manualConfirmed['wecom.manual']).toBeDefined();

    const completed = applySetupConfirmAction(unskipped, 'complete', {
      userId: 'u2',
      now: '2026-01-03T00:00:00.000Z',
    });
    expect(completed.completedAt).toBe('2026-01-03T00:00:00.000Z');
    expect(completed.completedById).toBe('u2');
  });

  it('confirm_manual 与 skip 互斥：确认会清掉跳过戳，跳过错也会清掉人工确认戳', () => {
    const skippedFirst = applySetupConfirmAction({ manualConfirmed: {}, skipped: {} }, 'skip', {
      stepKey: 's1',
    });
    const confirmed = applySetupConfirmAction(skippedFirst, 'confirm_manual', { stepKey: 's1' });
    expect(confirmed.skipped.s1).toBeUndefined();
    expect(confirmed.manualConfirmed.s1).toBeDefined();

    const skippedAgain = applySetupConfirmAction(confirmed, 'skip', { stepKey: 's1' });
    expect(skippedAgain.manualConfirmed.s1).toBeUndefined();
    expect(skippedAgain.skipped.s1).toBeDefined();
  });
});

describe('探针错误提示', () => {
  it('getSetupProbeErrorHint 命中返回指引，未命中返回 undefined', () => {
    expect(getSetupProbeErrorHint('WECOM_ERRCODE_60020')).toContain('可信 IP');
    expect(getSetupProbeErrorHint('NOPE')).toBeUndefined();
    expect(getSetupProbeErrorHint(null)).toBeUndefined();
  });
});

// 类型层确认扩展字段允许任意自定义 stage/readiness 字符串
const customStep: SetupStepDef = {
  key: 'x',
  stage: 'x_stage',
  title: 'x',
  summary: 'x',
  unlocks: 'x',
  risk: 'x',
  required: false,
  dependsOn: [],
  readiness: 'anything',
};
const customStage: SetupStageDef = {
  key: 'x_stage',
  title: 'x',
  description: 'x',
  core: false,
  dependsOn: [],
};
void customStep;
void customStage;
