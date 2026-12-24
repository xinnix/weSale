import {
  isSuperAdminUser,
  type NavPermissionUser,
  type SetupFieldBranch,
  type SetupStageStatus,
  type SetupStepDef,
  type SetupStepStatus,
  type SetupWizardView,
} from '@wesale/shared';
import { SETUP_WIZARD_COMPOSED } from '../../shared/config/adminConfig';

/** 步骤/阶段状态展示元数据（图标在 SetupStatusIcon 中按 status 分支渲染） */
export const STEP_STATUS_META: Record<SetupStepStatus, { label: string; color: string }> = {
  ready: { label: '已完成', color: 'success' },
  pending: { label: '待配置', color: 'default' },
  blocked: { label: '有阻塞', color: 'error' },
  probe_failed: { label: '探测失败', color: 'warning' },
  manual_pending: { label: '待人工确认', color: 'processing' },
  skipped: { label: '已跳过', color: 'default' },
};

export const STAGE_STATUS_META: Record<SetupStageStatus, { label: string; color: string }> = {
  locked: { label: '未解锁', color: 'default' },
  complete: { label: '已完成', color: 'success' },
  blocked: { label: '有阻塞', color: 'error' },
  probe_failed: { label: '探测失败', color: 'warning' },
  manual_pending: { label: '待人工确认', color: 'processing' },
  in_progress: { label: '进行中', color: 'processing' },
  pending: { label: '待开始', color: 'default' },
  skipped: { label: '已跳过', color: 'default' },
};

/** 主动探针中文名（来自组合向导，含扩展注册） */
export const getProbeLabel = (
  probeKey: string,
  wizard: SetupWizardView = SETUP_WIZARD_COMPOSED,
): string => wizard.getProbeLabel(probeKey);

/** 后端 metrics 字段中文标签（来自组合向导，含扩展注册） */
export const getMetricLabel = (
  key: string,
  wizard: SetupWizardView = SETUP_WIZARD_COMPOSED,
): string => wizard.getMetricLabel(key);

const TIME_KEYS = new Set(['checkedAt', 'manualConfirmedAt', 'skippedAt', 'completedAt']);

export const formatDateTime = (value: string | number | Date | null | undefined): string => {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

/** 指标值展示：布尔 / 时间 / 数组统一成可读文本 */
export const formatMetricValue = (key: string, value: unknown): string => {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? '是' : '否';
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.length > 0 ? `${value.length} 项` : '—';
  const s = String(value);
  if (TIME_KEYS.has(key)) return formatDateTime(s);
  return s;
};

/** 页面内直填字段涉及的分组规格 */
export interface SetupFieldGroupSpec {
  groupKey: string;
  fieldKeys?: string[];
  /** 支付分组：按 WX_PAY_MODE 分支裁剪字段 */
  payment?: boolean;
}

const PAYMENT_GROUPS = new Set(['wepay']);

export const stepFieldGroups = (step: SetupStepDef): SetupFieldGroupSpec[] => {
  const fields = step.fields ?? [];
  if (fields.length === 0) return [];
  const order: string[] = [];
  const byGroup = new Map<string, string[]>();
  for (const f of fields) {
    if (!byGroup.has(f.group)) {
      byGroup.set(f.group, []);
      order.push(f.group);
    }
    byGroup.get(f.group)!.push(f.key);
  }
  return order.map((groupKey) => {
    if (PAYMENT_GROUPS.has(groupKey)) {
      return { groupKey, payment: true };
    }
    const fieldKeys = [...byGroup.get(groupKey)!];
    if (groupKey === 'base' && !fieldKeys.includes('SERVER_URL')) fieldKeys.push('SERVER_URL');
    return { groupKey, fieldKeys };
  });
};

/** 支付分支字段映射（key → branch），供编辑器按 WX_PAY_MODE 裁剪字段 */
export const getPaymentFieldBranches = (
  wizard: SetupWizardView = SETUP_WIZARD_COMPOSED,
): Record<string, SetupFieldBranch> => {
  const step =
    wizard.getStep('payment.credentials') ??
    wizard.steps.find((s) => s.key === 'payment.credentials');
  const map: Record<string, SetupFieldBranch> = {};
  for (const f of step?.fields ?? []) {
    if (PAYMENT_GROUPS.has(f.group) && f.branch) map[f.key] = f.branch;
  }
  return map;
};

/** 从已加载的分组字段与本地编辑态解析当前支付模式（WX_PAY_MODE，缺省 direct） */
export const resolvePaymentMode = (
  groups: Array<{ fields: Array<{ key: string; value?: string | null }> }>,
  edits: Record<string, string>,
): 'direct' | 'partner' => {
  const raw =
    edits.WX_PAY_MODE ??
    groups.flatMap((g) => g.fields).find((f) => f.key === 'WX_PAY_MODE')?.value ??
    '';
  return String(raw).toLowerCase() === 'partner' ? 'partner' : 'direct';
};

/** 按支付模式过滤字段：common 恒显；direct/partner 仅对应模式显示；无 branch 恒显 */
export const filterFieldsByPayMode = <T extends { key: string }>(
  fields: T[],
  payMode: 'direct' | 'partner',
  branches: Record<string, SetupFieldBranch>,
): T[] =>
  fields.filter((f) => {
    const branch = branches[f.key];
    if (!branch || branch === 'common') return true;
    return branch === payMode;
  });

export type SetupAuthUser = NavPermissionUser | null | undefined;

export const hasSetupPermission = (user: SetupAuthUser, permission: string): boolean =>
  isSuperAdminUser(user) || (user?.permissions ?? []).includes(permission);

export const setupGroupUpdatePermission = (domain: string): string => `setting:${domain}:update`;
export const setupGroupReadPermission = (domain: string): string => `setting:${domain}:read`;
