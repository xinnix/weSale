import { describe, expect, it } from 'vitest';
import {
  planMemoryUserBackfill,
  type BackfillContext,
  type BackfillMemoryRow,
} from './memory-user-backfill-plan';

/**
 * 顾客记忆 user_id 回填决策测试：直挂优先、手机号唯一命中、歧义/缺匹配/键冲突保持挂 contact 不动
 * （宁可少回填不可错绑）、单次运行内同人多 contact 键冲突先到先得。
 */

function makeRow(overrides: Partial<BackfillMemoryRow> = {}): BackfillMemoryRow {
  return {
    id: 'cm_1',
    contactId: 'contact_1',
    userId: null,
    stableKey: 'PREFERENCE:香型',
    contact: { userId: null, phone: '13800000001' },
    ...overrides,
  };
}

function makeCtx(overrides: Partial<BackfillContext> = {}): BackfillContext {
  return {
    usersByPhone: new Map([['13800000001', ['user_1']]]),
    occupiedUserKeys: new Set<string>(),
    ...overrides,
  };
}

describe('planMemoryUserBackfill', () => {
  it('contact.userId 直挂（OneID 权威）→ 直接回填，不查手机号', () => {
    const out = planMemoryUserBackfill(
      [makeRow({ contact: { userId: 'user_direct', phone: '13800000001' } })],
      makeCtx({ usersByPhone: new Map() }), // phone 索引为空也不影响直挂
    );
    expect(out).toEqual([{ action: 'backfill', memoryId: 'cm_1', userId: 'user_direct' }]);
  });

  it('无直挂但手机号唯一命中 → 回填', () => {
    const out = planMemoryUserBackfill([makeRow()], makeCtx());
    expect(out).toEqual([{ action: 'backfill', memoryId: 'cm_1', userId: 'user_1' }]);
  });

  it('手机号命中多个 User → 歧义跳过（歧义回填不动）', () => {
    const out = planMemoryUserBackfill(
      [makeRow()],
      makeCtx({ usersByPhone: new Map([['13800000001', ['user_1', 'user_2']]]) }),
    );
    expect(out).toEqual([{ action: 'skip', memoryId: 'cm_1', reason: 'phone_not_unique' }]);
  });

  it('无手机号/命中 0 个 → 跳过；空串手机号视为缺失', () => {
    const out = planMemoryUserBackfill(
      [
        makeRow({ id: 'cm_nophone', contact: { userId: null, phone: null } }),
        makeRow({ id: 'cm_emptyphone', contact: { userId: null, phone: '' } }),
        makeRow({ id: 'cm_nomatch', contact: { userId: null, phone: '13900000000' } }),
      ],
      makeCtx(),
    );
    expect(out.every((d) => d.action === 'skip' && d.reason === 'no_user')).toBe(true);
  });

  it('与 user 维度已有行同 (userId, stableKey) → 键冲突跳过，保持挂 contact', () => {
    const out = planMemoryUserBackfill(
      [makeRow()],
      makeCtx({ occupiedUserKeys: new Set(['user_1:PREFERENCE:香型']) }),
    );
    expect(out).toEqual([{ action: 'skip', memoryId: 'cm_1', reason: 'key_conflict' }]);
  });

  it('同人多 contact 撞同键 → 单次运行内先到先得，落败行保持挂 contact', () => {
    const rows = [
      makeRow({ id: 'cm_first', contactId: 'contact_a' }),
      makeRow({ id: 'cm_second', contactId: 'contact_b' }),
    ];
    const out = planMemoryUserBackfill(rows, makeCtx());
    expect(out).toEqual([
      { action: 'backfill', memoryId: 'cm_first', userId: 'user_1' },
      { action: 'skip', memoryId: 'cm_second', reason: 'key_conflict' },
    ]);
  });

  it('已挂 user 维度的行 → already_user_dim 跳过；contact 缺失 → contact_missing 跳过', () => {
    const out = planMemoryUserBackfill(
      [makeRow({ id: 'cm_user', userId: 'user_1' }), makeRow({ id: 'cm_orphan', contact: null })],
      makeCtx(),
    );
    expect(out).toEqual([
      { action: 'skip', memoryId: 'cm_user', reason: 'already_user_dim' },
      { action: 'skip', memoryId: 'cm_orphan', reason: 'contact_missing' },
    ]);
  });
});
