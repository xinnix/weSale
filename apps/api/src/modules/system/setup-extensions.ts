import { composeSetupWizard, type SetupWizardView } from '@wesale/shared';
import type { SetupApiExtension, SetupProbeHandler, SetupStepEvaluator } from './setup.types';

/**
 * 初始化引导 API 侧扩展注册表（消费方注入行业步骤 / 探针 / 被动快照的唯一入口）。
 *
 * 底座默认空数组（零行业定制）。下游行业实例接入方式：
 *   1. 新建 `setup-extension.ts` 实现 `SetupApiExtension`（stages/steps/overrideSteps、
 *      evaluators、probeHandlers、loadSnapshot）；
 *   2. 在本数组中加入该扩展对象（可多个，按顺序应用）；
 *   3. Admin 侧在 `apps/admin/src/shared/config/adminConfig.ts` 的 `SETUP_EXTENSIONS`
 *      注入同一份 shared 层声明的 `SetupWizardExtension`（阶段/步骤/字段），保证前后端契约一致。
 * 后端组装（getSetupWizard / getSetupEvaluators / getSetupProbeHandlers）为按需惰性读取，
 * 因此扩展也可在模块初始化时 push 注册。
 */
export const SETUP_API_EXTENSIONS: SetupApiExtension[] = [];

/** 组合后的引导向导视图（阶段 + 步骤 + 权限 + 标签/错误提示） */
export const getSetupWizard = (extensions = SETUP_API_EXTENSIONS): SetupWizardView =>
  composeSetupWizard(extensions);

/** 合并扩展注册的被动派生 evaluator（同 key 后者覆写前者） */
export const getSetupEvaluators = (
  extensions = SETUP_API_EXTENSIONS,
): Record<string, SetupStepEvaluator> => {
  const merged: Record<string, SetupStepEvaluator> = {};
  for (const ext of extensions) {
    if (ext.evaluators) Object.assign(merged, ext.evaluators);
  }
  return merged;
};

/** 合并扩展注册的主动探针处理器（同 key 后者覆写前者） */
export const getSetupProbeHandlers = (
  extensions = SETUP_API_EXTENSIONS,
): Record<string, SetupProbeHandler> => {
  const merged: Record<string, SetupProbeHandler> = {};
  for (const ext of extensions) {
    if (ext.probeHandlers) Object.assign(merged, ext.probeHandlers);
  }
  return merged;
};
