import type {
  SetupProbeResult,
  SetupStepDef,
  SetupWizardExtension,
  SetupWizardState,
  SetupWizardView,
} from '@wesale/shared';

/** 支付模式（WX_PAY_MODE）：direct = 直连商户；partner = 服务商（特约商户） */
export type SetupPayMode = 'direct' | 'partner';

export interface SetupLlmConfigLite {
  id: string;
  name: string;
  apiUrl: string;
  apiKey: string;
  model: string;
  enabled: boolean;
}

/** 被动快照（只读 DB / 文件 / Redis，绝不外呼外部服务） */
export interface SetupPassiveSnapshot {
  databaseOk: boolean;
  databaseMessage: string;
  redisOk: boolean;
  redisMessage: string;
  superAdminCount: number;
  employeeActiveCount: number;
  activeProductCount: number;
  activeLevelCount: number;
  activeCouponTemplateCount: number;
  welcomeTextConfigured: boolean;
  welcomeDefaultCardConfigured: boolean;
  llmDefaultConfig: SetupLlmConfigLite | null;
  /** 扩展 loadSnapshot 的产物，按 extension.id ?? 数组下标 命名空间存放 */
  ext: Record<string, unknown>;
}

export interface SetupSnapshotDeps {
  prisma: any;
  val: (key: string) => string;
  pingRedis: () => Promise<boolean>;
  now?: () => Date;
}

export interface SetupPassiveResult {
  ready: boolean;
  metrics: Record<string, unknown>;
  blockers: string[];
  warnings: string[];
}

export interface SetupEvaluatorContext {
  snapshot: SetupPassiveSnapshot;
  val: (key: string) => string;
}

/**
 * 被动派生就绪逻辑：key 对应 SetupStepDef.readiness（缺省为 step.key）。
 * 内置步骤使用内置 evaluator；消费方扩展步骤须在扩展注册 evaluators，
 * 也可用 overrideSteps + evaluators 替换内置步骤的就绪逻辑。
 */
export type SetupStepEvaluator = (
  ctx: SetupEvaluatorContext,
) => SetupPassiveResult | Promise<SetupPassiveResult>;

// ─── 主动探针扩展 ───────────────────────────────────────────────

export interface SetupProbeDeps {
  prisma: any;
  settings: {
    get(key: string): string | undefined;
    getVersion?(): number;
  };
  wechat: { getAccessToken(): Promise<string> };
  wecomApi: {
    getAccessToken(corpId: string, secret: string): Promise<string>;
    listDepartments(accessToken: string, departmentId?: number): Promise<any>;
  };
  fetchImpl?: typeof fetch;
  readFileImpl?: (filePath: string) => Promise<string | Buffer>;
  now?: () => number;
}

export interface SetupProbeContext {
  val: (key: string) => string;
  deps: SetupProbeDeps;
  prisma: any;
}

export type SetupProbeOutcome =
  | { ok: true; summary: string; detail?: Record<string, unknown> }
  | { ok: false; code: string; message: string; detail?: Record<string, unknown> };

/** 主动探针处理器：key 对应 SetupStepDef.probes 中的探针 key */
export type SetupProbeHandler = (ctx: SetupProbeContext) => Promise<SetupProbeOutcome>;

/**
 * API 侧扩展注册项：
 * - 继承 shared 的 SetupWizardExtension（stages / steps / override / remove / labels / hints / 权限）
 * - 追加被动派生 evaluators、主动探针 probeHandlers、以及被动快照 loadSnapshot。
 */
export interface SetupApiExtension extends SetupWizardExtension {
  /** 扩展命名空间（snapshot.ext 键；缺省用数组下标） */
  id?: string;
  evaluators?: Readonly<Record<string, SetupStepEvaluator>>;
  probeHandlers?: Readonly<Record<string, SetupProbeHandler>>;
  /** 追加只读被动快照（readiness 派生所需的扩展表行数等）；返回值放入 snapshot.ext[id] */
  loadSnapshot?: (ctx: {
    prisma: any;
    val: (key: string) => string;
  }) => Promise<Record<string, unknown>>;
}

export interface EvaluateSetupInput {
  snapshot: SetupPassiveSnapshot;
  val: (key: string) => string;
  state: SetupWizardState;
  /** 当前 settingsVersion 下的探针缓存结果（来自 setup-probes 缓存） */
  probes: SetupProbeResult[];
  settingsVersion: number;
  now?: Date;
  /** 组合后的向导（缺省取扩展组合结果） */
  wizard?: SetupWizardView;
  /** 合并后的 evaluator 注册表（缺省取内置 + 扩展注册） */
  evaluators?: Readonly<Record<string, SetupStepEvaluator>>;
  /** 可见性过滤：用户权限 */
  user?: Parameters<SetupWizardView['canSeeStep']>[1];
  /** 可见性过滤：实例级模块开关 */
  enabledModules?: ReadonlySet<string>;
}

export interface RunSetupProbesParams {
  stepDef: Pick<SetupStepDef, 'key' | 'probes'>;
  /** 指定只跑某个探针；省略 = 跑步骤定义的探针全集 */
  probeKeys?: string[];
  deps: SetupProbeDeps;
  /** 合并后的探针处理器注册表（缺省取内置 + 扩展注册） */
  handlers?: Readonly<Record<string, SetupProbeHandler>>;
  /** 组合后的向导（用于错误码修复指引） */
  wizard?: SetupWizardView;
}
