import {
  SETUP_PROBE_ERROR_HINTS,
  type SetupProbeResult,
  type SetupWizardView,
} from '@wesale/shared';
import { getSetupProbeHandlers, getSetupWizard } from './setup-extensions';
import {
  checkPayPrivateKeyForMode,
  resolveLlmTargetFromParts,
  type SetupLlmTarget,
} from './setup-status.util';
import type {
  RunSetupProbesParams,
  SetupProbeContext,
  SetupProbeDeps,
  SetupProbeHandler,
  SetupProbeOutcome,
} from './setup.types';

/** 探针结果缓存：成功 5 分钟、失败 30 秒（避免重复点击反复外呼，同时失败可快速重试） */
const PROBE_OK_TTL_MS = 5 * 60_000;
const PROBE_FAIL_TTL_MS = 30_000;
/** 单次 mast 请求超时 */
const PROBE_FETCH_TIMEOUT_MS = 10_000;
const LLM_CHAT_TIMEOUT_MS = 15_000;

interface ProbeCacheEntry {
  result: SetupProbeResult;
  expiresAt: number;
  settingsVersion: number;
}

const probeCache = new Map<string, ProbeCacheEntry>();

/** 仅供测试重置探针缓存 */
export function __resetSetupProbeCacheForTest() {
  probeCache.clear();
}

/** 返回与当前 settingsVersion 匹配且未过期的缓存结果（cached=true） */
export function getCachedSetupProbes(
  settingsVersion: number,
  now: () => number = Date.now,
): SetupProbeResult[] {
  const ts = now();
  const out: SetupProbeResult[] = [];
  for (const entry of probeCache.values()) {
    if (entry.settingsVersion !== settingsVersion) continue;
    if (entry.expiresAt <= ts) continue;
    out.push({ ...entry.result, cached: true });
  }
  return out;
}

const errMsg = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** 从企微错误 message（「... (errcode: N)」）提取 errcode 并映射为可翻译错误码 */
function wecomErrorCode(e: unknown, fallback: string): string {
  const msg = errMsg(e);
  const m = msg.match(/errcode:\s*(-?\d+)/);
  if (m) {
    const code = `WECOM_ERRCODE_${m[1]}`;
    if (SETUP_PROBE_ERROR_HINTS[code]) return code;
  }
  return fallback;
}

const getFetch = (deps: SetupProbeDeps): typeof fetch => deps.fetchImpl ?? fetch;

// ============================================
// 内置通用探针处理器
// ============================================

const probeMiniappToken: SetupProbeHandler = async ({ val, deps }) => {
  if (!val('WX_APP_ID') || !val('WX_APP_SECRET')) {
    return {
      ok: false,
      code: 'MINIAPP_NOT_CONFIGURED',
      message: '小程序凭据未配置：缺少 WX_APP_ID / WX_APP_SECRET',
    };
  }
  try {
    const token = await deps.wechat.getAccessToken();
    return {
      ok: true,
      summary: `access_token 获取成功（${token.slice(0, 8)}…）`,
      detail: { appId: val('WX_APP_ID') },
    };
  } catch (e) {
    return { ok: false, code: 'MINIAPP_TOKEN_FAILED', message: errMsg(e) };
  }
};

const probeWecomOrg: SetupProbeHandler = async ({ val, deps }) => {
  const corpId = val('WX_WORK_CORP_ID');
  const secret = val('WX_WORK_SECRET');
  if (!corpId || !secret) {
    return {
      ok: false,
      code: 'WECOM_NOT_CONFIGURED',
      message: '企微凭据未配置：缺少 WX_WORK_CORP_ID / WX_WORK_SECRET',
    };
  }
  let token: string;
  try {
    token = await deps.wecomApi.getAccessToken(corpId, secret);
  } catch (e) {
    return {
      ok: false,
      code: wecomErrorCode(e, 'WECOM_GETTOKEN_FAILED'),
      message: errMsg(e),
    };
  }
  const rootRaw = val('WX_WORK_STAFF_DEPARTMENT_ID');
  const rootDeptId = rootRaw && /^\d+$/.test(rootRaw) ? Number(rootRaw) : undefined;
  try {
    const res = await deps.wecomApi.listDepartments(token, rootDeptId);
    const depts: Array<{ name?: string; id?: number }> = Array.isArray(res?.department)
      ? res.department
      : [];
    const detail = {
      rootDeptId: rootDeptId ?? null,
      departmentCount: depts.length,
      sampleDepartments: depts.slice(0, 5).map((d) => d.name ?? d.id),
    };
    if (depts.length === 0) {
      return {
        ok: false,
        code: 'WECOM_DEPARTMENTS_EMPTY',
        message: `gettoken 成功但根部门（${rootDeptId ?? '全量'}）下没有可见部门：请检查应用可见范围与 WX_WORK_STAFF_DEPARTMENT_ID`,
        detail,
      };
    }
    return {
      ok: true,
      summary: `gettoken 成功，根部门（${rootDeptId ?? '全量'}）下部门数 ${depts.length}`,
      detail,
    };
  } catch (e) {
    return {
      ok: false,
      code: wecomErrorCode(e, 'WECOM_DEPARTMENTS_EMPTY'),
      message: errMsg(e),
    };
  }
};

async function resolveProbeLlmTarget(ctx: {
  val: (key: string) => string;
  deps: SetupProbeDeps;
}): Promise<{ target: SetupLlmTarget | null; reason: string | null }> {
  const { deps, val } = ctx;
  const defaultId = val('LLM_DEFAULT_CONFIG_ID');
  let cfg: any = null;
  if (defaultId) {
    try {
      cfg = await deps.prisma.llmConfig.findUnique({
        where: { id: defaultId },
        select: { id: true, name: true, apiUrl: true, apiKey: true, model: true, enabled: true },
      });
    } catch {
      cfg = null;
    }
  }
  const target = resolveLlmTargetFromParts({
    defaultConfigId: defaultId,
    llmDefaultConfig: cfg,
    legacyApiUrl: val('LLM_API_URL'),
    legacyApiKey: val('LLM_API_KEY'),
    legacyModel: val('LLM_MODEL'),
  });
  if (target) return { target, reason: null };
  const reason = defaultId
    ? 'LLM 默认接入指向的 LlmConfig 不存在、已停用或配置不全'
    : 'LLM 未配置：请在「平台参数 → AI 参数」添加启用的 LLM 接入并选择默认接入';
  return { target: null, reason };
}

const probeAiModels: SetupProbeHandler = async (ctx) => {
  const { target, reason } = await resolveProbeLlmTarget(ctx);
  if (!target) {
    return { ok: false, code: 'LLM_NOT_READY', message: reason ?? 'LLM 未就绪' };
  }
  const fetchImpl = getFetch(ctx.deps);
  try {
    const res = await fetchImpl(`${target.apiUrl.replace(/\/+$/, '')}/models`, {
      headers: { Authorization: `Bearer ${target.apiKey}` },
      signal: AbortSignal.timeout(PROBE_FETCH_TIMEOUT_MS),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return {
        ok: false,
        code: 'LLM_MODELS_FAILED',
        message: `拉取模型列表失败：HTTP ${res.status} ${text.slice(0, 120)}`,
        detail: { configName: target.name, host: target.apiUrl },
      };
    }
    const data: any = await res.json();
    const models: string[] = (Array.isArray(data?.data) ? data.data : [])
      .map((m: any) => m?.id)
      .filter((id: unknown): id is string => typeof id === 'string');
    const detail = {
      configName: target.name,
      host: target.apiUrl,
      count: models.length,
      models: models.slice(0, 20),
      configuredModel: target.model,
    };
    if (models.length === 0) {
      return {
        ok: false,
        code: 'LLM_MODELS_FAILED',
        message:
          '上游 /models 返回空列表：请确认 apiUrl 是否 OpenAI 兼容（应返回 { data: [{ id }] }）',
        detail,
      };
    }
    const hasConfigured = models.includes(target.model);
    return {
      ok: true,
      summary: `模型列表可用：${models.length} 个模型${hasConfigured ? '（默认模型在列表中）' : `（注意：默认模型 ${target.model} 不在列表中）`}`,
      detail,
    };
  } catch (e) {
    return { ok: false, code: 'LLM_MODELS_FAILED', message: errMsg(e) };
  }
};

const probeAiChat: SetupProbeHandler = async (ctx) => {
  const { target, reason } = await resolveProbeLlmTarget(ctx);
  if (!target) {
    return { ok: false, code: 'LLM_NOT_READY', message: reason ?? 'LLM 未就绪' };
  }
  const fetchImpl = getFetch(ctx.deps);
  try {
    const res = await fetchImpl(`${target.apiUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${target.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: target.model,
        messages: [{ role: 'user', content: 'ping' }],
        max_tokens: 16,
        stream: false,
      }),
      signal: AbortSignal.timeout(LLM_CHAT_TIMEOUT_MS),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return {
        ok: false,
        code: 'LLM_CHAT_FAILED',
        message: `最小对话失败：HTTP ${res.status} ${text.slice(0, 160)}`,
        detail: { configName: target.name, model: target.model },
      };
    }
    const data: any = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || content.trim() === '') {
      return {
        ok: false,
        code: 'LLM_CHAT_FAILED',
        message: '上游返回空回复或响应不符合 OpenAI 兼容格式（缺少 choices[0].message.content）',
        detail: { configName: target.name, model: target.model },
      };
    }
    const reply = content.trim();
    return {
      ok: true,
      summary: `最小对话成功（模型 ${data?.model ?? target.model}，回复「${reply.slice(0, 30)}」）`,
      detail: {
        configName: target.name,
        model: data?.model ?? target.model,
        reply: reply.slice(0, 100),
      },
    };
  } catch (e) {
    return { ok: false, code: 'LLM_CHAT_FAILED', message: errMsg(e) };
  }
};

const probePaymentPrivateKey: SetupProbeHandler = async ({ val }) => {
  const check = checkPayPrivateKeyForMode(val);
  const detail = {
    payMode: check.payMode,
    configured: check.configured,
    ok: check.ok,
  };
  if (!check.configured) {
    return {
      ok: false,
      code: 'PAY_PRIVATE_KEY_INVALID',
      message:
        check.payMode === 'partner'
          ? '服务商商户私钥未配置：缺少 WX_PAY_SP_PRIVATE_KEY_PEM / WX_PAY_SP_PRIVATE_KEY_PATH'
          : '商户私钥未配置：缺少 WX_PAY_PRIVATE_KEY_PEM / WX_PAY_PRIVATE_KEY_PATH',
      detail,
    };
  }
  if (!check.ok) {
    return { ok: false, code: 'PAY_PRIVATE_KEY_INVALID', message: check.message, detail };
  }
  return {
    ok: true,
    summary: `私钥解析通过（${check.payMode === 'partner' ? '服务商' : '直连'}模式）`,
    detail,
  };
};

export const BUILTIN_SETUP_PROBE_HANDLERS: Record<string, SetupProbeHandler> = {
  'miniapp.token': probeMiniappToken,
  'wecom.org': probeWecomOrg,
  'ai.models': probeAiModels,
  'ai.chat': probeAiChat,
  'payment.private_key': probePaymentPrivateKey,
};

/** 合并后的探针处理器（内置 + 扩展；扩展同 key 覆写内置） */
export function getMergedSetupProbeHandlers(
  extensions?: Parameters<typeof getSetupProbeHandlers>[0],
): Record<string, SetupProbeHandler> {
  return { ...BUILTIN_SETUP_PROBE_HANDLERS, ...getSetupProbeHandlers(extensions) };
}

// ============================================
// 对外：执行一组探针（显式点击才调用；带缓存）
// ============================================

function buildResult(
  probeKey: string,
  outcome: SetupProbeOutcome,
  started: number,
  nowMs: number,
  settingsVersion: number,
  getHint: (code: string | null | undefined) => string | undefined,
): SetupProbeResult {
  const common = {
    probeKey,
    ...(outcome.detail ? { detail: outcome.detail } : {}),
    durationMs: Math.max(0, nowMs - started),
    checkedAt: new Date(nowMs).toISOString(),
    cached: false,
    settingsVersion,
  };
  if (outcome.ok) {
    return { ...common, ok: true, summary: outcome.summary, error: null };
  }
  const failure = outcome as Extract<SetupProbeOutcome, { ok: false }>;
  const hint = getHint(failure.code);
  return {
    ...common,
    ok: false,
    summary: failure.message,
    error: { code: failure.code, message: failure.message, ...(hint ? { hint } : {}) },
  };
}

export async function runSetupProbes(params: RunSetupProbesParams): Promise<SetupProbeResult[]> {
  const { stepDef, deps } = params;
  const handlers = params.handlers ?? getMergedSetupProbeHandlers();
  const wizard: SetupWizardView = params.wizard ?? getSetupWizard();
  const getHint = (code: string | null | undefined) => wizard.getProbeErrorHint(code);
  const nowFn = deps.now ?? Date.now;
  const settingsVersion = deps.settings.getVersion?.() ?? 0;
  const definedKeys = stepDef.probes ?? [];
  const keys = (params.probeKeys ?? definedKeys).filter((k) => definedKeys.includes(k));
  const val = (key: string) => (deps.settings.get(key) ?? '').trim();

  const results = await Promise.all(
    keys.map(async (probeKey) => {
      const nowMs = nowFn();
      const cached = probeCache.get(probeKey);
      if (cached && cached.settingsVersion === settingsVersion && cached.expiresAt > nowMs) {
        return { ...cached.result, cached: true };
      }
      const started = nowMs;
      const handler = handlers[probeKey];
      let outcome: SetupProbeOutcome;
      if (!handler) {
        outcome = {
          ok: false,
          code: 'UNKNOWN_PROBE',
          message: `未知探针: ${probeKey}`,
        };
      } else {
        try {
          const ctx: SetupProbeContext = { val, deps, prisma: deps.prisma };
          outcome = await handler(ctx);
        } catch (e) {
          outcome = { ok: false, code: 'UNKNOWN', message: errMsg(e) };
        }
      }
      const finished = nowFn();
      const result = buildResult(probeKey, outcome, started, finished, settingsVersion, getHint);
      const expiresAt = finished + (result.ok ? PROBE_OK_TTL_MS : PROBE_FAIL_TTL_MS);
      probeCache.set(probeKey, { result, expiresAt, settingsVersion });
      return result;
    }),
  );
  return results;
}
