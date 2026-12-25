import fs from 'node:fs';
import path from 'node:path';
import {
  getSetupStepDef,
  getSetupStageDef,
  type SetupNextStep,
  type SetupProbeResult,
  type SetupStageResult,
  type SetupStageStatus,
  type SetupStatusResult,
  type SetupStepResult,
  type SetupStepStatus,
  type SetupWizardView,
} from '@wesale/shared';
import { isLocalLlmEndpoint, llmEndpointHost } from '../../shared/utils/llm-endpoint';
import { canParsePrivateKey, normalizePemMaterial } from '../payment/services/wechat-pay-pem.util';
import { SETUP_API_EXTENSIONS, getSetupEvaluators, getSetupWizard } from './setup-extensions';
import type {
  EvaluateSetupInput,
  SetupEvaluatorContext,
  SetupLlmConfigLite,
  SetupPassiveResult,
  SetupPassiveSnapshot,
  SetupPayMode,
  SetupSnapshotDeps,
  SetupStepEvaluator,
} from './setup.types';

// ============================================
// 被动快照（只读 DB / Redis / 设置缓存，不外呼）
// ============================================

async function safe<T>(promise: Promise<T>, fallback: T): Promise<T> {
  try {
    return await promise;
  } catch {
    return fallback;
  }
}

const LLM_SELECT = {
  id: true,
  name: true,
  apiUrl: true,
  apiKey: true,
  model: true,
  enabled: true,
} as const;

/** 被动快照加载：所有查询独立容错，单表/单服务失败不拖垮整个 setupStatus */
export async function loadSetupSnapshot(deps: SetupSnapshotDeps): Promise<SetupPassiveSnapshot> {
  const prisma = deps.prisma;
  const val = deps.val;

  // DB 连通性用第一个只读查询判断
  let databaseOk = true;
  let databaseMessage = '连接正常';
  let superAdminCount = 0;
  try {
    superAdminCount = await prisma.admin.count({
      where: {
        isActive: true,
        deletedAt: null,
        roles: { some: { role: { slug: 'super_admin' } } },
      },
    });
  } catch (e: any) {
    databaseOk = false;
    databaseMessage = `连接失败：${e?.message ?? e}`;
  }

  const redis = await safe(
    deps.pingRedis().then((ok) => ({ ok, message: ok ? '连接正常' : '未连接' })),
    { ok: false, message: '连接失败' },
  );

  const [
    employeeActiveCount,
    activeProductCount,
    activeLevelCount,
    activeCouponTemplateCount,
    llmDefaultConfigRaw,
  ] = await Promise.all([
    safe(
      prisma.employee.count({
        where: { isActive: true, wecomUserid: { not: '' } },
      }),
      0,
    ),
    safe(prisma.product.count({ where: { status: 'ACTIVE', deletedAt: null } }), 0),
    safe(prisma.membershipLevel.count({ where: { isActive: true } }), 0),
    safe(prisma.couponTemplate.count({ where: { status: 'ACTIVE', deletedAt: null } }), 0),
    (async (): Promise<SetupLlmConfigLite | null> => {
      const id = val('LLM_DEFAULT_CONFIG_ID');
      if (!id) return null;
      return safe(prisma.llmConfig.findUnique({ where: { id }, select: LLM_SELECT }), null);
    })(),
  ]);

  // 扩展被动快照（按扩展顺序，单扩展失败不影响其余）
  const ext: Record<string, unknown> = {};
  const extensions = SETUP_API_EXTENSIONS;
  for (let i = 0; i < extensions.length; i++) {
    const extension = extensions[i];
    if (!extension.loadSnapshot) continue;
    const namespace = extension.id ?? String(i);
    const data = await safe(extension.loadSnapshot({ prisma, val }), null);
    if (data) ext[namespace] = data;
  }

  return {
    databaseOk,
    databaseMessage,
    redisOk: redis.ok,
    redisMessage: redis.message,
    superAdminCount,
    employeeActiveCount,
    activeProductCount,
    activeLevelCount,
    activeCouponTemplateCount,
    welcomeTextConfigured: !!val('WELCOME_MESSAGE_TEXT'),
    welcomeDefaultCardConfigured: !!val('WELCOME_DEFAULT_CARD'),
    llmDefaultConfig: llmDefaultConfigRaw,
    ext,
  };
}

// ============================================
// LLM 目标解析（默认接入优先，历史全局键兜底）
// ============================================

export interface SetupLlmTarget {
  configId: string | null;
  name: string;
  apiUrl: string;
  apiKey: string;
  model: string;
  source: 'config' | 'legacy';
}

export function resolveLlmTargetFromParts(params: {
  defaultConfigId: string;
  llmDefaultConfig: SetupLlmConfigLite | null;
  legacyApiUrl: string;
  legacyApiKey: string;
  legacyModel: string;
}): SetupLlmTarget | null {
  if (params.defaultConfigId) {
    const cfg = params.llmDefaultConfig;
    if (!cfg || !cfg.enabled || !cfg.apiUrl || !cfg.apiKey || !cfg.model) return null;
    return {
      configId: cfg.id,
      name: cfg.name,
      apiUrl: cfg.apiUrl,
      apiKey: cfg.apiKey,
      model: cfg.model,
      source: 'config',
    };
  }
  if (params.legacyApiUrl && params.legacyApiKey && params.legacyModel) {
    return {
      configId: null,
      name: '历史全局 LLM 配置',
      apiUrl: params.legacyApiUrl,
      apiKey: params.legacyApiKey,
      model: params.legacyModel,
      source: 'legacy',
    };
  }
  return null;
}

export function resolveSetupLlmTarget(
  val: (key: string) => string,
  snapshot: Pick<SetupPassiveSnapshot, 'llmDefaultConfig'>,
): SetupLlmTarget | null {
  return resolveLlmTargetFromParts({
    defaultConfigId: val('LLM_DEFAULT_CONFIG_ID'),
    llmDefaultConfig: snapshot.llmDefaultConfig,
    legacyApiUrl: val('LLM_API_URL'),
    legacyApiKey: val('LLM_API_KEY'),
    legacyModel: val('LLM_MODEL'),
  });
}

// ============================================
// 支付私钥校验（被动派生与主动探针共用）
// ============================================

export interface PayPrivateKeyCheck {
  configured: boolean;
  ok: boolean;
  message: string;
}

export function checkWechatPayPrivateKey(pem: string, filePath: string): PayPrivateKeyCheck {
  const trimmedPem = (pem ?? '').trim();
  const trimmedPath = (filePath ?? '').trim();
  if (!trimmedPem && !trimmedPath) {
    return { configured: false, ok: false, message: '未配置商户私钥（PEM 内容或文件路径）' };
  }
  let material: string | Buffer;
  if (trimmedPem.includes('PRIVATE KEY')) {
    material = normalizePemMaterial(trimmedPem, 'PRIVATE KEY');
  } else if (trimmedPath) {
    // 与 WechatPayService 一致：PEM 内容不含私钥头时回落文件路径
    try {
      material = normalizePemMaterial(fs.readFileSync(path.resolve(trimmedPath)), 'PRIVATE KEY');
    } catch {
      return { configured: true, ok: false, message: `私钥文件不可读：${trimmedPath}` };
    }
  } else {
    // 无路径可回落：交给 canParsePrivateKey 给出可读原因
    material = normalizePemMaterial(trimmedPem, 'PRIVATE KEY');
  }
  const checked = canParsePrivateKey(material);
  return {
    configured: true,
    ok: checked.ok,
    message: checked.ok ? '私钥解析通过' : `私钥解析失败：${checked.reason ?? '未知原因'}`,
  };
}

/** 按 WX_PAY_MODE 校验当前分支的商户私钥（partner 分支用服务商私钥键） */
export function checkPayPrivateKeyForMode(
  val: (key: string) => string,
): PayPrivateKeyCheck & { payMode: SetupPayMode } {
  const payMode: SetupPayMode =
    val('WX_PAY_MODE').toLowerCase() === 'partner' ? 'partner' : 'direct';
  const check =
    payMode === 'partner'
      ? checkWechatPayPrivateKey(
          val('WX_PAY_SP_PRIVATE_KEY_PEM'),
          val('WX_PAY_SP_PRIVATE_KEY_PATH'),
        )
      : checkWechatPayPrivateKey(val('WX_PAY_PRIVATE_KEY_PEM'), val('WX_PAY_PRIVATE_KEY_PATH'));
  return { ...check, payMode };
}

// ============================================
// 内置被动派生 evaluator
// ============================================

const MISSING_WECOM_LABELS: Array<[string, string]> = [
  ['WX_WORK_CORP_ID', '企业 ID（WX_WORK_CORP_ID）'],
  ['WX_WORK_SECRET', '自建应用 Secret（WX_WORK_SECRET）'],
  ['WX_WORK_AGENT_ID', '自建应用 AgentId（WX_WORK_AGENT_ID）'],
  ['WX_WORK_CALLBACK_TOKEN', '回调 Token（WX_WORK_CALLBACK_TOKEN）'],
  ['WX_WORK_CALLBACK_AES_KEY', '回调 EncodingAESKey（WX_WORK_CALLBACK_AES_KEY）'],
  ['WX_WORK_STAFF_DEPARTMENT_ID', '员工根部门 ID（WX_WORK_STAFF_DEPARTMENT_ID）'],
];

const PAY_LABELS: Record<string, string> = {
  WX_PAY_APP_ID: '支付 AppID（WX_PAY_APP_ID）',
  WX_PAY_MCH_ID: '商户号（WX_PAY_MCH_ID）',
  WX_PAY_API_KEY: 'APIv3 密钥（WX_PAY_API_KEY）',
  WX_PAY_SERIAL_NO: '商户证书序列号（WX_PAY_SERIAL_NO）',
  WX_PAY_PUBLIC_KEY_ID: '微信支付公钥 ID（WX_PAY_PUBLIC_KEY_ID）',
  WX_PAY_PUBLIC_KEY_PEM: '微信支付公钥 PEM（WX_PAY_PUBLIC_KEY_PEM）',
  WX_PAY_SUB_MCH_ID: '特约商户号（WX_PAY_SUB_MCH_ID）',
  WX_PAY_SP_MCH_ID: '服务商商户号（WX_PAY_SP_MCH_ID）',
  WX_PAY_SP_API_KEY: '服务商 APIv3 密钥（WX_PAY_SP_API_KEY）',
  WX_PAY_SP_SERIAL_NO: '服务商证书序列号（WX_PAY_SP_SERIAL_NO）',
  WX_PAY_SP_PUBLIC_KEY_ID: '服务商支付公钥 ID（WX_PAY_SP_PUBLIC_KEY_ID）',
  WX_PAY_SP_PUBLIC_KEY_PEM: '服务商支付公钥 PEM（WX_PAY_SP_PUBLIC_KEY_PEM）',
};

const localUrlWarning = (apiUrl: string) =>
  apiUrl && isLocalLlmEndpoint(apiUrl)
    ? `接入地址指向本机（${llmEndpointHost(apiUrl)}）：仅模型服务与 API 同机部署时可用，跨机部署请改为内网/公网地址`
    : null;

export function derivePayment(
  _snapshot: SetupPassiveSnapshot,
  val: (key: string) => string,
): SetupPassiveResult {
  const payMode: SetupPayMode =
    val('WX_PAY_MODE').toLowerCase() === 'partner' ? 'partner' : 'direct';
  const warnings: string[] = [];
  const blockers: string[] = [];
  const missing: string[] = [];

  const requireOneOf = (keys: string[], label: string) => {
    if (keys.some((k) => !!val(k))) return;
    missing.push(label);
  };

  if (payMode === 'direct') {
    for (const key of [
      'WX_PAY_APP_ID',
      'WX_PAY_MCH_ID',
      'WX_PAY_API_KEY',
      'WX_PAY_SERIAL_NO',
      'WX_PAY_PUBLIC_KEY_ID',
    ]) {
      if (!val(key)) missing.push(PAY_LABELS[key] ?? key);
    }
    requireOneOf(['WX_PAY_PRIVATE_KEY_PEM', 'WX_PAY_PRIVATE_KEY_PATH'], '商户私钥（PEM 或路径）');
    requireOneOf(
      ['WX_PAY_PUBLIC_KEY_PEM', 'WX_PAY_PUBLIC_KEY_PATH'],
      '微信支付公钥 PEM（或公钥/平台证书路径）',
    );
  } else {
    for (const key of [
      'WX_PAY_APP_ID',
      'WX_PAY_SUB_MCH_ID',
      'WX_PAY_SP_MCH_ID',
      'WX_PAY_SP_API_KEY',
      'WX_PAY_SP_SERIAL_NO',
      'WX_PAY_SP_PUBLIC_KEY_ID',
    ]) {
      if (!val(key)) missing.push(PAY_LABELS[key] ?? key);
    }
    requireOneOf(
      ['WX_PAY_SP_PRIVATE_KEY_PEM', 'WX_PAY_SP_PRIVATE_KEY_PATH'],
      '服务商私钥（PEM 或路径）',
    );
    requireOneOf(
      ['WX_PAY_SP_PUBLIC_KEY_PEM', 'WX_PAY_SP_PUBLIC_KEY_PATH'],
      '服务商支付公钥 PEM（或公钥/平台证书路径）',
    );
    if (!val('WX_PAY_SUB_APP_ID')) {
      warnings.push(
        '未单独配置 WX_PAY_SUB_APP_ID，将回落到 WX_PAY_APP_ID；若特约商户与小程序不同主体请补 WX_PAY_SUB_APP_ID',
      );
    }
  }

  if (missing.length > 0) {
    blockers.push(`缺少必填项：${missing.join('、')}`);
  }

  // AppID 一致性：与系统体检同口径（partner 比对 sub_appid || wepay_app_id）
  const wepayAppId = val('WX_PAY_APP_ID');
  const payAppIdForMini =
    payMode === 'partner' ? val('WX_PAY_SUB_APP_ID') || wepayAppId : wepayAppId;
  const miniAppId = val('WX_APP_ID');
  const appIdComparable = !!payAppIdForMini && !!miniAppId;
  const appIdMatch = appIdComparable && payAppIdForMini === miniAppId;
  if (appIdComparable && !appIdMatch) {
    blockers.push(
      `支付 AppID（${payAppIdForMini}）与小程序 AppID（${miniAppId}）不一致：JSAPI 下单要求两者一致`,
    );
  } else if (!appIdComparable) {
    warnings.push('尚未配置支付 AppID 或小程序 AppID，暂无法校验一致性');
  }

  const privateKeyCheck = checkPayPrivateKeyForMode(val);
  if (privateKeyCheck.configured && !privateKeyCheck.ok) {
    blockers.push(privateKeyCheck.message);
  }

  return {
    ready: blockers.length === 0,
    metrics: {
      payMode,
      missing,
      appIdMatch,
      privateKeyConfigured: privateKeyCheck.configured,
      privateKeyOk: privateKeyCheck.ok,
      privateKeyMessage: privateKeyCheck.message,
    },
    blockers,
    warnings,
  };
}

const ok = (
  metrics: Record<string, unknown> = {},
  warnings: string[] = [],
): SetupPassiveResult => ({
  ready: true,
  metrics,
  blockers: [],
  warnings,
});

const no = (
  blockers: string[],
  metrics: Record<string, unknown> = {},
  warnings: string[] = [],
): SetupPassiveResult => ({ ready: false, metrics, blockers, warnings });

/** 底座内置步骤的被动派生（全部通用，零行业逻辑） */
export const BUILTIN_SETUP_EVALUATORS: Record<string, SetupStepEvaluator> = {
  'foundation.infra': ({ snapshot }) => {
    const blockers: string[] = [];
    if (!snapshot.databaseOk) blockers.push(`数据库连接失败：${snapshot.databaseMessage}`);
    if (!snapshot.redisOk)
      blockers.push('Redis 未连接：分布式锁/缓存/限流不可用，请检查 REDIS_* 配置');
    return blockers.length === 0
      ? ok({ databaseOk: true, redisOk: true })
      : no(blockers, {
          databaseOk: snapshot.databaseOk,
          databaseMessage: snapshot.databaseMessage,
          redisOk: snapshot.redisOk,
          redisMessage: snapshot.redisMessage,
        });
  },
  'foundation.super_admin': ({ snapshot }) =>
    snapshot.superAdminCount > 0
      ? ok({ superAdminCount: snapshot.superAdminCount })
      : no(['尚未创建启用中的超级管理员账号（需至少 1 个）'], { superAdminCount: 0 }),
  'foundation.public_url': ({ val }) => {
    const url = val('PUBLIC_API_URL');
    const blockers: string[] = [];
    if (!url) blockers.push('未配置 PUBLIC_API_URL：请填写公网 API 地址（https://）');
    else if (!url.startsWith('https://'))
      blockers.push('PUBLIC_API_URL 必须以 https:// 开头（微信回调与 JS-SDK 签名要求）');
    else if (/^https:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(url)) {
      blockers.push('PUBLIC_API_URL 不能指向 localhost / 127.0.0.1（微信侧无法访问）');
    }
    return blockers.length === 0
      ? ok({ publicApiUrl: url, serverUrl: val('SERVER_URL') })
      : no(blockers, { publicApiUrl: url || null });
  },
  'foundation.miniapp_basic': ({ val }) => {
    const missing: string[] = [];
    if (!val('WX_APP_ID')) missing.push('小程序 AppID（WX_APP_ID）');
    if (!val('WX_APP_SECRET')) missing.push('小程序 AppSecret（WX_APP_SECRET）');
    if (missing.length === 0) {
      return ok({ appId: val('WX_APP_ID'), appSecretConfigured: true });
    }
    return no([`缺少必填项：${missing.join('、')}`], {
      appId: val('WX_APP_ID') || null,
      appSecretConfigured: !!val('WX_APP_SECRET'),
    });
  },
  'miniapp.access': ({ val }) => {
    const missing: string[] = [];
    if (!val('WX_APP_ID')) missing.push('WX_APP_ID');
    if (!val('WX_APP_SECRET')) missing.push('WX_APP_SECRET');
    return missing.length === 0
      ? ok({ appId: val('WX_APP_ID') })
      : no([`小程序凭据未配置：${missing.join('、')}`], { appId: val('WX_APP_ID') || null });
  },
  'wecom.access': ({ val }) => {
    const missing = MISSING_WECOM_LABELS.filter(([k]) => !val(k)).map(([, label]) => label);
    const metrics = {
      corpId: val('WX_WORK_CORP_ID') || null,
      staffDeptId: val('WX_WORK_STAFF_DEPARTMENT_ID') || null,
    };
    return missing.length === 0 ? ok(metrics) : no([`缺少必填项：${missing.join('、')}`], metrics);
  },
  'wecom.employees': ({ snapshot }) =>
    snapshot.employeeActiveCount > 0
      ? ok({ employeeActiveCount: snapshot.employeeActiveCount })
      : no(['尚无在职员工：到「员工管理」从企微同步或手动添加至少 1 名员工'], {
          employeeActiveCount: 0,
        }),
  'payment.credentials': ({ snapshot, val }) => derivePayment(snapshot, val),
  'ai.llm': ({ snapshot, val }) => {
    const defaultId = val('LLM_DEFAULT_CONFIG_ID');
    const cfg = snapshot.llmDefaultConfig;
    const target = resolveSetupLlmTarget(val, snapshot);
    const metrics: Record<string, unknown> = {
      defaultConfigId: defaultId || null,
      defaultConfigName: cfg?.name ?? null,
      defaultConfigHost: cfg?.apiUrl ? llmEndpointHost(cfg.apiUrl) : null,
      defaultConfigEnabled: cfg?.enabled ?? null,
      readySource: target?.source ?? 'none',
    };
    const warnings: string[] = [];
    const blockers: string[] = [];
    if (target) {
      const localWarn = localUrlWarning(target.apiUrl);
      if (localWarn) warnings.push(localWarn);
      if (target.source === 'legacy') {
        warnings.push(
          '当前走历史全局 LLM_* 配置：建议在「平台参数 → AI 参数」添加接入并在本步选择「对话默认接入」完成收敛',
        );
      }
    } else if (defaultId) {
      blockers.push(
        cfg
          ? '「对话默认接入」指向的 LlmConfig 已停用或缺少地址/密钥/模型：请到「平台参数 → AI 参数」修复该接入，或在本步重新选择'
          : '「对话默认接入」指向的 LlmConfig 不存在（可能已删除）：请在本步重新选择默认接入',
      );
    } else {
      blockers.push(
        'LLM 未配置：请到「平台参数 → AI 参数」添加启用的 LLM 接入，并在本步选择默认接入',
      );
    }
    return blockers.length === 0
      ? { ready: true, metrics, blockers, warnings }
      : no(blockers, metrics, warnings);
  },
  'launch.catalog': ({ snapshot }) => {
    const metrics = {
      activeProductCount: snapshot.activeProductCount,
      activeLevelCount: snapshot.activeLevelCount,
      activeCouponTemplateCount: snapshot.activeCouponTemplateCount,
    };
    const blockers: string[] = [];
    if (snapshot.activeProductCount === 0) {
      blockers.push('尚无上架商品（ACTIVE）：到「商品管理」上架至少 1 个商品');
    }
    if (snapshot.activeLevelCount === 0) {
      blockers.push('尚无启用中的会员等级：到「积分与等级 → 会员等级」创建至少 1 个等级');
    }
    if (snapshot.activeCouponTemplateCount === 0) {
      blockers.push('尚无启用中的兑换卡模板：到「兑换卡中心」创建至少 1 个启用的模板');
    }
    return blockers.length === 0 ? ok(metrics) : no(blockers, metrics);
  },
  'launch.welcome': ({ snapshot }) => {
    const warnings: string[] = [];
    const blockers: string[] = [];
    if (!snapshot.welcomeTextConfigured) {
      warnings.push(
        '尚未自定义欢迎语（WELCOME_MESSAGE_TEXT），当前使用内置默认文案；可跳转「加好友欢迎语」预览与修改',
      );
    }
    if (!snapshot.welcomeDefaultCardConfigured) {
      warnings.push('尚未配置默认欢迎礼（WELCOME_DEFAULT_CARD），顾客加好友后不会收到默认礼');
    }
    const metrics = {
      welcomeTextConfigured: snapshot.welcomeTextConfigured,
      welcomeDefaultCardConfigured: snapshot.welcomeDefaultCardConfigured,
    };
    if (!snapshot.welcomeTextConfigured && !snapshot.welcomeDefaultCardConfigured) {
      blockers.push('尚未配置加好友欢迎语或默认欢迎礼：到「获客码与物料 → 加好友欢迎语」完成配置');
    }
    return blockers.length === 0 ? ok(metrics, warnings) : no(blockers, metrics, warnings);
  },
};

/** 合并后的 evaluator 注册表（内置 + 扩展；扩展同 key 覆写内置就绪逻辑） */
export function getMergedSetupEvaluators(
  extensions = SETUP_API_EXTENSIONS,
): Record<string, SetupStepEvaluator> {
  return { ...BUILTIN_SETUP_EVALUATORS, ...getSetupEvaluators(extensions) };
}

// ============================================
// 状态聚合（DAG 锁定 / 阶段聚合 / nextStep）
// ============================================

const evalFallback: SetupStepEvaluator = ({ val: _val }) => ({
  ready: false,
  metrics: {},
  blockers: ['未注册被动派生就绪逻辑（请在 setup 扩展 evaluators 中注册该 readiness key）'],
  warnings: [],
});

export async function evaluateSetupStatus(input: EvaluateSetupInput): Promise<SetupStatusResult> {
  const wizard: SetupWizardView = input.wizard ?? getSetupWizard();
  const evaluators = input.evaluators ?? getMergedSetupEvaluators();
  const { snapshot, val, state, probes, settingsVersion } = input;
  const now = input.now ?? new Date();
  const confirmedMap = state.manualConfirmed ?? {};
  const skippedMap = state.skipped ?? {};

  // 可见性裁剪：隐藏的步骤/阶段不参与状态、计数与锁定
  const visibleStages = wizard.stages.filter((s) =>
    wizard.canSeeStage(s, input.user, input.enabledModules),
  );
  const visibleStageKeys = new Set(visibleStages.map((s) => s.key));
  const visibleSteps = wizard.steps.filter(
    (s) => visibleStageKeys.has(s.stage) && wizard.canSeeStep(s, input.user, input.enabledModules),
  );

  const rawSteps = new Map<string, SetupStepResult>();

  for (const def of visibleSteps) {
    const readinessKey = def.readiness ?? def.key;
    const evaluator = evaluators[readinessKey] ?? evalFallback;
    let passive: SetupPassiveResult;
    try {
      passive = await evaluator({ snapshot, val } as SetupEvaluatorContext);
    } catch (e: any) {
      passive = {
        ready: false,
        metrics: {},
        blockers: [`被动派生执行失败：${e?.message ?? e}`],
        warnings: [],
      };
    }

    const confirmation = confirmedMap[def.key];
    const skippedStamp = def.skippable ? skippedMap[def.key] : undefined;
    const stepProbeKeys = def.probes ?? [];
    const stepProbes = stepProbeKeys
      .map((key) => probes.find((p) => p.probeKey === key))
      .filter((p): p is SetupProbeResult => Boolean(p));

    let status: SetupStepStatus;
    let blockers = passive.ready ? [] : [...passive.blockers];
    const warnings = [...passive.warnings];

    if (skippedStamp) {
      status = 'skipped';
      blockers = [];
    } else if (def.manual) {
      if (confirmation) {
        status = 'ready';
        blockers = [];
      } else {
        status = 'manual_pending';
        blockers = ['请完成人工核对清单后勾选确认'];
      }
    } else if (!passive.ready) {
      status = passive.blockers.length > 0 ? 'blocked' : 'pending';
    } else if (stepProbes.some((p) => !p.ok)) {
      status = 'probe_failed';
      blockers = stepProbes
        .filter((p) => !p.ok)
        .map(
          (p) =>
            `${p.probeKey}${p.error?.code ? ` [${p.error.code}]` : ''}：${p.error?.message ?? p.summary}`,
        );
    } else {
      status = 'ready';
    }

    rawSteps.set(def.key, {
      key: def.key,
      stageKey: def.stage,
      title: def.title,
      summary: def.summary,
      status,
      required: def.required,
      manual: !!def.manual,
      skippable: !!def.skippable,
      dependsOn: [...def.dependsOn],
      locked: false,
      lockedBy: [],
      metrics: passive.metrics,
      blockers,
      warnings,
      manualConfirmed: !!confirmation,
      manualConfirmedAt: confirmation?.at ?? null,
      skipped: !!skippedStamp,
      skippedAt: skippedStamp?.at ?? null,
      probeResults: stepProbes,
    });
  }

  const stageMap = new Map<string, SetupStageResult>();
  const stageResults: SetupStageResult[] = [];

  for (const stageDef of visibleStages) {
    const stageStepDefs = visibleSteps.filter((s) => s.stage === stageDef.key);
    const lockedByStages = stageDef.dependsOn
      .filter(
        (depKey) => visibleStageKeys.has(depKey) && stageMap.get(depKey)?.status !== 'complete',
      )
      .map((depKey) => getSetupStageDef(depKey, wizard.stages)?.title ?? depKey);
    const stageLocked = lockedByStages.length > 0;

    let requiredDone = 0;
    let requiredTotal = 0;
    for (const def of stageStepDefs) {
      const step = rawSteps.get(def.key)!;
      const lockedBy = [...lockedByStages];
      if (!stageLocked) {
        for (const depKey of def.dependsOn) {
          const dep = rawSteps.get(depKey);
          if (!dep) continue; // 依赖步骤被权限/模块隐藏时忽略，避免隐藏步骤阻塞可见步骤
          if (dep.status !== 'ready' && dep.status !== 'skipped') {
            const depLabel = getSetupStepDef(depKey, wizard.steps)?.title ?? depKey;
            if (!lockedBy.includes(depLabel)) lockedBy.push(depLabel);
          }
        }
      }
      step.locked = lockedBy.length > 0;
      step.lockedBy = lockedBy;
      if (def.required) {
        requiredTotal++;
        if (step.status === 'ready' || step.status === 'skipped') requiredDone++;
      }
    }

    const stageSteps = stageStepDefs.map((d) => rawSteps.get(d.key)!);
    const requiredSteps = stageSteps.filter((s) => s.required);
    let status: SetupStageStatus;
    if (stageLocked) {
      status = 'locked';
    } else if (requiredSteps.length > 0) {
      if (requiredSteps.every((s) => s.status === 'ready' || s.status === 'skipped')) {
        status = 'complete';
      } else if (requiredSteps.some((s) => s.status === 'blocked')) {
        status = 'blocked';
      } else if (requiredSteps.some((s) => s.status === 'probe_failed')) {
        status = 'probe_failed';
      } else if (requiredSteps.some((s) => s.status === 'manual_pending')) {
        status = 'manual_pending';
      } else if (requiredSteps.some((s) => s.status === 'ready' || s.status === 'skipped')) {
        status = 'in_progress';
      } else {
        status = 'pending';
      }
    } else if (stageSteps.length > 0 && stageSteps.every((s) => s.status === 'skipped')) {
      status = 'skipped';
    } else if (
      stageSteps.length > 0 &&
      stageSteps.every((s) => s.status === 'ready' || s.status === 'skipped')
    ) {
      status = 'complete';
    } else if (stageSteps.some((s) => s.status === 'blocked')) {
      status = 'blocked';
    } else if (stageSteps.some((s) => s.status === 'probe_failed')) {
      status = 'probe_failed';
    } else if (stageSteps.some((s) => s.status === 'ready')) {
      status = 'in_progress';
    } else {
      status = 'pending';
    }

    const stageResult: SetupStageResult = {
      key: stageDef.key,
      index: stageDef.index ?? stageResults.length,
      title: stageDef.title,
      description: stageDef.description,
      core: stageDef.core,
      dependsOn: [...stageDef.dependsOn],
      status,
      locked: stageLocked,
      lockedBy: lockedByStages,
      requiredDone,
      requiredTotal,
      steps: stageSteps,
    };
    stageMap.set(stageDef.key, stageResult);
    stageResults.push(stageResult);
  }

  const steps = visibleSteps.map((def) => rawSteps.get(def.key)!);
  const coreStages = stageResults.filter((s) => s.core);
  const coreStageCompleted = coreStages.filter((s) => s.status === 'complete').length;

  let nextStep: SetupNextStep | null = null;
  for (const stage of coreStages) {
    for (const step of stage.steps) {
      if (step.locked) continue;
      if (step.required && step.status !== 'ready' && step.status !== 'skipped') {
        nextStep = {
          key: step.key,
          title: step.title,
          stageKey: stage.key,
          stageTitle: stage.title,
        };
        break;
      }
    }
    if (nextStep) break;
  }

  return {
    checkedAt: now.toISOString(),
    settingsVersion,
    stages: stageResults,
    steps,
    coreStageTotal: coreStages.length,
    coreStageCompleted,
    coreCompleted: coreStages.length > 0 && coreStageCompleted === coreStages.length,
    nextStep,
    completedAt: state.completedAt ?? null,
    completedById: state.completedById ?? null,
  };
}
