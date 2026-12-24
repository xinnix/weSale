import { describe, expect, it, vi } from 'vitest';
import {
  SETUP_ACCESS_PERMISSIONS,
  SETUP_STAGES,
  SETUP_STAGE_KEYS,
  SETUP_STEP_KEYS,
  SETUP_STEPS,
  SETTING_GROUPS,
} from '@wesale/shared';
import { SETUP_WIZARD_COMPOSED } from '../../shared/config/adminConfig';
import { STEP_SYNC_ACTIONS } from './actions';
import {
  filterFieldsByPayMode,
  formatDateTime,
  formatMetricValue,
  getMetricLabel,
  getPaymentFieldBranches,
  getProbeLabel,
  hasSetupPermission,
  resolvePaymentMode,
  setupGroupUpdatePermission,
  stepFieldGroups,
  STAGE_STATUS_META,
  STEP_STATUS_META,
} from './constants';

describe('初始化引导 admin 常量与工具', () => {
  it('步骤/阶段状态展示元数据覆盖全部状态；组合向导与 shared 底座一致', () => {
    for (const s of [
      'ready',
      'pending',
      'blocked',
      'probe_failed',
      'manual_pending',
      'skipped',
    ] as const) {
      expect(STEP_STATUS_META[s]?.label).toBeTruthy();
    }
    for (const s of [
      'locked',
      'complete',
      'blocked',
      'probe_failed',
      'manual_pending',
      'in_progress',
      'pending',
      'skipped',
    ] as const) {
      expect(STAGE_STATUS_META[s]?.label).toBeTruthy();
    }
    expect(SETUP_STAGES.map((s) => s.key)).toEqual([...SETUP_STAGE_KEYS]);
    expect(SETUP_WIZARD_COMPOSED.stages.map((s) => s.key)).toEqual([...SETUP_STAGE_KEYS]);
    expect(SETUP_WIZARD_COMPOSED.coreStageTotal).toBe(4);
    for (const key of SETUP_STEP_KEYS) {
      expect(SETUP_WIZARD_COMPOSED.getStep(key)?.key).toBe(key);
    }
    expect(SETUP_WIZARD_COMPOSED.getStage('foundation')?.title).toBe('底座与公网入口');
  });

  it('stepFieldGroups：支付整组按分支裁剪，base 附带 SERVER_URL，其余按步骤字段裁剪', () => {
    expect(stepFieldGroups(SETUP_WIZARD_COMPOSED.getStep('foundation.public_url')!)).toEqual([
      { groupKey: 'base', fieldKeys: ['PUBLIC_API_URL', 'SERVER_URL'] },
    ]);

    const wecom = stepFieldGroups(SETUP_WIZARD_COMPOSED.getStep('wecom.access')!);
    expect(wecom).toHaveLength(1);
    expect(wecom[0].groupKey).toBe('wecom');
    expect(wecom[0].fieldKeys).toEqual([
      'WX_WORK_CORP_ID',
      'WX_WORK_SECRET',
      'WX_WORK_AGENT_ID',
      'WX_WORK_CALLBACK_TOKEN',
      'WX_WORK_CALLBACK_AES_KEY',
      'WX_WORK_STAFF_DEPARTMENT_ID',
    ]);

    const pay = stepFieldGroups(SETUP_WIZARD_COMPOSED.getStep('payment.credentials')!);
    expect(pay).toEqual([{ groupKey: 'wepay', payment: true }]);

    expect(stepFieldGroups(SETUP_WIZARD_COMPOSED.getStep('foundation.infra')!)).toEqual([]);
  });

  it('支付分支：resolvePaymentMode 优先 edits，其次已加载字段，缺省 direct；filterFieldsByPayMode 按分支裁剪', () => {
    const groups = [
      {
        fields: [
          { key: 'WX_PAY_MODE', value: 'partner' },
          { key: 'WX_PAY_MCH_ID', value: 'm1' },
        ],
      },
    ];
    expect(resolvePaymentMode(groups, {})).toBe('partner');
    expect(resolvePaymentMode(groups, { WX_PAY_MODE: 'direct' })).toBe('direct');
    expect(resolvePaymentMode([{ fields: [] }], {})).toBe('direct');

    const branches = getPaymentFieldBranches();
    expect(branches.WX_PAY_MODE).toBe('common');
    expect(branches.WX_PAY_MCH_ID).toBe('direct');
    expect(branches.WX_PAY_SP_MCH_ID).toBe('partner');

    const fields = [
      { key: 'WX_PAY_MODE' },
      { key: 'WX_PAY_MCH_ID' },
      { key: 'WX_PAY_SP_MCH_ID' },
      { key: 'SOME_UNKNOWN' },
    ];
    expect(filterFieldsByPayMode(fields, 'direct', branches).map((f) => f.key)).toEqual([
      'WX_PAY_MODE',
      'WX_PAY_MCH_ID',
      'SOME_UNKNOWN',
    ]);
    expect(filterFieldsByPayMode(fields, 'partner', branches).map((f) => f.key)).toEqual([
      'WX_PAY_MODE',
      'WX_PAY_SP_MCH_ID',
      'SOME_UNKNOWN',
    ]);
  });

  it('formatMetricValue / formatDateTime 覆盖布尔、时间、数组与空值', () => {
    expect(formatMetricValue('databaseOk', true)).toBe('是');
    expect(formatMetricValue('databaseOk', false)).toBe('否');
    expect(formatMetricValue('employeeActiveCount', 12)).toBe('12');
    expect(formatMetricValue('missing', ['a', 'b'])).toBe('2 项');
    expect(formatMetricValue('missing', [])).toBe('—');
    expect(formatMetricValue('publicApiUrl', '')).toBe('—');
    expect(formatMetricValue('checkedAt', '2026-12-24T02:03:04.000Z')).toMatch(
      /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/,
    );
    expect(formatDateTime(null)).toBe('—');
    expect(formatDateTime('not-a-date')).toBe('not-a-date');
  });

  it('指标/探针标签来自组合向导，未知 key 有兜底', () => {
    expect(getMetricLabel('activeProductCount')).toBe('上架商品数');
    expect(getMetricLabel('unknownMetric')).toBe('unknownMetric');
    expect(getProbeLabel('payment.private_key')).toBe('支付商户私钥解析');
    expect(getProbeLabel('custom.probe')).toBe('custom.probe');
    expect(SETUP_WIZARD_COMPOSED.probeLabels).toEqual(
      expect.objectContaining({
        'miniapp.token': expect.any(String),
        'wecom.org': expect.any(String),
        'payment.private_key': expect.any(String),
        'ai.models': expect.any(String),
        'ai.chat': expect.any(String),
      }),
    );
  });

  it('hasSetupPermission：超管恒通过，普通账号按权限点判断', () => {
    const superUser = { roles: [{ slug: 'super_admin' }], permissions: [] };
    const reader = { roles: [{ slug: 'operator' }], permissions: [...SETUP_ACCESS_PERMISSIONS] };
    const nobody = { roles: [{ slug: 'operator' }], permissions: [] };

    expect(hasSetupPermission(superUser, 'setting:base:update')).toBe(true);
    expect(hasSetupPermission(reader, 'setting:base:read')).toBe(true);
    expect(hasSetupPermission(reader, setupGroupUpdatePermission('base'))).toBe(false);
    expect(hasSetupPermission(nobody, 'setting:base:read')).toBe(false);
    expect(hasSetupPermission(null, 'system:read')).toBe(false);
  });

  it('STEP_SYNC_ACTIONS 的动作指向真实步骤且权限点合法', async () => {
    for (const key of Object.keys(STEP_SYNC_ACTIONS)) {
      expect(SETUP_STEP_KEYS).toContain(key);
    }
    for (const action of Object.values(STEP_SYNC_ACTIONS).flat()) {
      expect(action.permission).toMatch(/^[a-z]+:(read|create|update|delete)$/);
      expect(action.label.length).toBeGreaterThan(0);
    }
    const mutate = vi.fn(async () => ({ created: 2, updated: 3 }));
    const res = await STEP_SYNC_ACTIONS['wecom.employees'][0].run({
      employee: { syncFromWecom: { mutate } },
    } as never);
    expect(mutate).toHaveBeenCalledWith();
    expect(res.ok).toBe(true);
    expect(res.message).toContain('created=2');
  });

  it('所有步骤清单字段引用的分组都存在于 shared SETTING_GROUPS', () => {
    const known = new Set(SETTING_GROUPS.map((g) => g.key));
    for (const step of SETUP_STEPS) {
      for (const f of step.fields ?? []) {
        expect(known.has(f.group), `${step.key} → ${f.group}`).toBe(true);
      }
    }
  });
});
