import { describe, expect, it, vi } from 'vitest';
import { SETUP_WIZARD_STATE_KEY } from '@wesale/shared';
import { readSetupState, writeSetupState } from './setup-state.util';

describe('setup-state.util', () => {
  it('readSetupState 解析单条 JSON key，空值返回空状态', () => {
    expect(readSetupState({ get: () => undefined })).toEqual({ manualConfirmed: {}, skipped: {} });
    const state = readSetupState({
      get: (key) =>
        key === SETUP_WIZARD_STATE_KEY
          ? JSON.stringify({ completedAt: '2026-01-01T00:00:00.000Z', completedById: 'u1' })
          : undefined,
    });
    expect(state.completedAt).toBe('2026-01-01T00:00:00.000Z');
    expect(state.completedById).toBe('u1');
  });

  it('writeSetupState 直写 SystemSetting 单条 key 并 reload 缓存', async () => {
    const upsert = vi.fn(async () => ({}));
    const reload = vi.fn(async () => undefined);
    const state = {
      manualConfirmed: { 'wecom.manual': { at: '2026-01-01T00:00:00.000Z', byId: 'u1' } },
      skipped: {},
      completedAt: null,
    };
    await writeSetupState({ systemSetting: { upsert } }, { reload }, state);

    expect(upsert).toHaveBeenCalledWith({
      where: { key: SETUP_WIZARD_STATE_KEY },
      update: { value: JSON.stringify(state), group: 'base', isSecret: false },
      create: {
        key: SETUP_WIZARD_STATE_KEY,
        value: JSON.stringify(state),
        group: 'base',
        isSecret: false,
      },
    });
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
