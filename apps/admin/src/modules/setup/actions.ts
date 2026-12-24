import type { LooseValue } from '../../types/api';

export interface SetupSyncActionResult {
  ok: boolean;
  message: string;
}

export interface SetupSyncAction {
  key: string;
  label: string;
  description: string;
  /** 所需权限（超管始终允许；页内按钮按权限裁剪） */
  permission: string;
  run: (trpc: LooseValue) => Promise<SetupSyncActionResult>;
}

const summarizeObject = (res: unknown): string => {
  if (res === null || res === undefined) return '完成';
  if (typeof res === 'string') return res;
  if (typeof res === 'object') {
    const entries = Object.entries(res as Record<string, unknown>).filter(
      ([, v]) => typeof v === 'number' || typeof v === 'boolean',
    );
    if (entries.length > 0) {
      return entries
        .slice(0, 8)
        .map(([k, v]) => `${k}=${String(v)}`)
        .join('、');
    }
  }
  return '完成';
};

/**
 * 步骤内可一键触发的同步动作（幂等或可重复执行的既有 Mutation）。
 * 底座仅内置企微员工同步；下游实例可通过 setup 扩展在 SetupStepCard 注入专属动作，
 * 或在此表追加「步骤 key → 动作清单」。
 */
export const STEP_SYNC_ACTIONS: Record<string, SetupSyncAction[]> = {
  'wecom.employees': [
    {
      key: 'sync-wecom-employees',
      label: '从企微同步员工',
      description: '调用 employee.syncFromWecom()，拉取企微成员到本地 Employee 列表。',
      permission: 'employee:create',
      run: async (trpc) => ({
        ok: true,
        message: `同步完成：${summarizeObject(await trpc.employee.syncFromWecom.mutate())}`,
      }),
    },
  ],
};
