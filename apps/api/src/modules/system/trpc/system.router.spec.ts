import * as crypto from 'crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let currentSettings: Record<string, string | undefined> = {};

const getWechatServiceMock = vi.fn();

vi.mock('../../../trpc/trpc', () => {
  const createProcedure = () => {
    const p: {
      query: (fn: unknown) => unknown;
      mutation: (fn: unknown) => unknown;
      input: () => unknown;
    } = {
      query: (fn: unknown) => fn,
      mutation: (fn: unknown) => fn,
      input: () => p,
    };
    return p;
  };
  return {
    router: (def: unknown) => def,
    permissionProcedure: () => createProcedure(),
    protectedProcedure: createProcedure(),
    getSettingsService: () => ({
      get: (key: string) => currentSettings[key],
      getSource: (key: string) => (currentSettings[key] ? 'db' : 'none'),
      getVersion: () => 1,
    }),
    getRedisService: () => ({ ping: async () => true }),
    getWechatService: () => getWechatServiceMock(),
    getWecomApiService: () => ({}),
  };
});

vi.mock('../../../prisma/prisma.service', () => ({
  PrismaService: class {},
}));

import { buildConstraintChecks } from './system.router';
import type { PrismaService } from '../../../prisma/prisma.service';

const BEGIN_PRIVATE = ['-----BEGIN', 'PRIVATE KEY-----'].join(' ');
const END_PRIVATE = ['-----END', 'PRIVATE KEY-----'].join(' ');
function generatePemPrivateKey(): string {
  const pair = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return pair.privateKey;
}

function makePrisma() {
  return {
    llmConfig: { findUnique: async () => null },
    employee: { count: async () => 1 },
  } as unknown as PrismaService;
}

async function findCheck(key: string) {
  const checks = await buildConstraintChecks(makePrisma(), (k) => currentSettings[k] ?? '');
  return checks.find((c) => c.key === key);
}

const tmpDirs: string[] = [];

beforeEach(() => {
  currentSettings = {};
  getWechatServiceMock.mockReset();
  getWechatServiceMock.mockReturnValue({ isTradeManaged: vi.fn(async () => true) });
});

afterEach(() => {
  while (tmpDirs.length) rmSync(tmpDirs.pop()!, { recursive: true, force: true });
});

describe('wepay 私钥解析校验（canParsePrivateKey）', () => {
  it('未配置私钥时不暴露解析检查项', async () => {
    currentSettings = {};
    expect(await findCheck('wepay_private_key')).toMatchObject({ ok: false });
    expect(await findCheck('wepay_private_key_parse')).toBeUndefined();
  });

  it('合法 PEM 内容 → 两项均 ok', async () => {
    currentSettings = { WX_PAY_PRIVATE_KEY_PEM: generatePemPrivateKey() };
    expect(await findCheck('wepay_private_key')).toMatchObject({ ok: true });
    expect(await findCheck('wepay_private_key_parse')).toMatchObject({
      ok: true,
      message: '私钥解析通过',
    });
  });

  it('非法 PEM 内容 → 解析校验失败并带原因', async () => {
    currentSettings = { WX_PAY_PRIVATE_KEY_PEM: 'garbage' };
    const bad = await findCheck('wepay_private_key_parse');
    expect(bad).toMatchObject({ ok: false });
    expect(bad!.message).toContain('解析失败');
  });

  it('路径回落读取：文件合法则通过；文件不可读则失败', async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'wesale-pay-key-'));
    tmpDirs.push(dir);
    const keyPath = path.join(dir, 'apiclient_key.pem');
    writeFileSync(keyPath, generatePemPrivateKey());

    currentSettings = { WX_PAY_PRIVATE_KEY_PATH: keyPath };
    expect(await findCheck('wepay_private_key')).toMatchObject({ ok: true });
    expect(await findCheck('wepay_private_key_parse')).toMatchObject({ ok: true });

    currentSettings = { WX_PAY_PRIVATE_KEY_PATH: path.join(dir, 'missing.pem') };
    expect(await findCheck('wepay_private_key')).toMatchObject({ ok: true });
    const unreadable = await findCheck('wepay_private_key_parse');
    expect(unreadable).toMatchObject({ ok: false });
    expect(unreadable!.message).toContain('不可读');
  });

  it('PEM 内容优先于路径（与支付服务同语义）', async () => {
    currentSettings = {
      WX_PAY_PRIVATE_KEY_PEM: `${BEGIN_PRIVATE}\n${END_PRIVATE}`,
      WX_PAY_PRIVATE_KEY_PATH: '/definitely/not/exist/key.pem',
    };
    const res = await findCheck('wepay_private_key_parse');
    expect(res).toMatchObject({ ok: false });
    expect(res!.message).toContain('解析失败');
  });
});
