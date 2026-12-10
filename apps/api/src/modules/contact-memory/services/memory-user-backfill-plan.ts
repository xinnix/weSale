/**
 * 顾客记忆 user_id 回填决策（纯函数，无 IO）——供 scripts/memory-user-backfill.ts 与单测共用。
 *
 * 解析链（宁可少回填不可错绑）：
 * ① contact.userId 直挂（OneID 桥接产物，系统权威归并，强于手机号匹配）→ 直接采用；
 * ② contact.phone → User.phone 恰好唯一命中 → 采用；
 * ③ 无手机号 / 命中 0 个或多个 User / 与 user 维度已有同 stable_key 行冲突 → 跳过，行保持挂 contact 不动。
 */

export interface BackfillMemoryRow {
  id: string;
  contactId: string | null;
  userId: string | null;
  stableKey: string;
  contact?: { userId: string | null; phone: string | null } | null;
}

export interface BackfillContext {
  /** phone → 命中的 user id 列表（脚本侧从 users 表预聚合） */
  usersByPhone: Map<string, string[]>;
  /** user 维度已占用的 `(userId, stableKey)`（唯一索引防冲突，命中即跳过） */
  occupiedUserKeys: Set<string>;
}

export type BackfillDecision =
  | { action: 'backfill'; memoryId: string; userId: string }
  | {
      action: 'skip';
      memoryId: string;
      reason:
        | 'already_user_dim'
        | 'contact_missing'
        | 'no_user'
        | 'phone_not_unique'
        | 'key_conflict';
    };

export function planMemoryUserBackfill(
  rows: BackfillMemoryRow[],
  ctx: BackfillContext,
): BackfillDecision[] {
  // 单次运行内先到先得：同人多 contact 撞同一 (userId, stableKey) 时，
  // 后到行跳过并保持挂 contact（union 注入仍可见，零丢失）。调用方按 status 升序传入
  // （ACTIVE → NEEDS_REVIEW → SUPERSEDED），保证可注入行优先拿到 user 键。
  const plannedKeys = new Set<string>();
  return rows.map((row) => {
    if (row.userId) return { action: 'skip', memoryId: row.id, reason: 'already_user_dim' };
    if (!row.contact) return { action: 'skip', memoryId: row.id, reason: 'contact_missing' };

    // ① 直挂（权威）→ ② 手机号唯一命中
    let candidate: string | null = row.contact.userId ?? null;
    let reason: 'no_user' | 'phone_not_unique' | null = candidate ? null : 'no_user';
    if (!candidate && row.contact.phone) {
      const hits = ctx.usersByPhone.get(row.contact.phone) ?? [];
      if (hits.length === 1) {
        candidate = hits[0];
        reason = null;
      } else if (hits.length > 1) {
        reason = 'phone_not_unique';
      }
    }
    if (!candidate) {
      return { action: 'skip', memoryId: row.id, reason: reason ?? 'no_user' };
    }
    const userKey = `${candidate}:${row.stableKey}`;
    if (ctx.occupiedUserKeys.has(userKey) || plannedKeys.has(userKey)) {
      return { action: 'skip', memoryId: row.id, reason: 'key_conflict' };
    }
    plannedKeys.add(userKey);
    return { action: 'backfill', memoryId: row.id, userId: candidate };
  });
}
