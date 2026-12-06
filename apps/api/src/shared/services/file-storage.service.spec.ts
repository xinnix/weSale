import { describe, expect, it } from 'vitest';
import { FileStorageService } from './file-storage.service';

/**
 * 回归测试一：平台参数页把 OSS_ENDPOINT 标为「选填，默认按 Region 拼接」，
 * 但 AliyunOssStrategy 构造函数曾把它列为必填，导致生产（provider=aliyun-oss、
 * endpoint 留空）在上传时抛「OSS 配置不完整，缺少环境变量: OSS_ENDPOINT」。
 * 本文件锁定：endpoint 缺省/空串 → SDK 按 region 派生；仅 Key/Secret/Bucket 必填。
 *
 * 回归测试二（2026-12-06 生产死链）：OSS_REGION 误填完整域名（oss-cn-beijing.aliyuncs.com），
 * 填了 Endpoint 后 SDK 走 endpoint 分支不再校验 region，落库 URL 按 region 手拼产出
 * `bucket.oss-cn-beijing.aliyuncs.com.aliyuncs.com` 双域名死链。
 * 本文件锁定：region 归一化；落库/凭证 URL 与 SDK 实际请求 host（bucket.endpoint.host）同源。
 */

function createService(settingsMap: Record<string, string>) {
  const settings = {
    getVersion: () => 1,
    get: (key: string) => settingsMap[key],
  };
  const config = { get: (_key: string, defaultValue?: unknown) => defaultValue };
  return new FileStorageService(config as any, settings as any);
}

const OSS_BASE = {
  FILE_STORAGE_PROVIDER: 'aliyun-oss',
  OSS_REGION: 'oss-cn-hangzhou',
  OSS_ACCESS_KEY_ID: 'test-key-id',
  OSS_ACCESS_KEY_SECRET: 'test-key-secret',
  OSS_BUCKET: 'test-bucket',
};

/** 触发策略懒初始化，并桩掉 OSS 网络调用（构造是纯内存的 initOptions，只 put 联网） */
async function stubNetwork(svc: FileStorageService) {
  await svc.getUploadCredentials('images/product');
  const strategy = (svc as unknown as { _strategy: { client: { put: unknown } } })._strategy;
  strategy.client.put = async () => ({});
}

const SAMPLE_FILE = {
  fieldname: 'file',
  originalname: 'a.jpg',
  encoding: '7bit',
  mimetype: 'image/jpeg',
  size: 1,
  buffer: Buffer.from('x'),
};

describe('FileStorageService - AliyunOssStrategy 构造校验', () => {
  it('OSS_ENDPOINT 缺省时按 region 派生，getUploadCredentials 正常出凭证', async () => {
    const svc = createService({ ...OSS_BASE });
    const credentials = await svc.getUploadCredentials('images/product');
    expect(credentials.endpoint).toBe('https://test-bucket.oss-cn-hangzhou.aliyuncs.com');
    expect(credentials.policy).toBeTruthy();
    expect(credentials.signature).toBeTruthy();
  });

  it('OSS_ENDPOINT 为空串与缺省等价（settings.get 对空值回落）', async () => {
    const svc = createService({ ...OSS_BASE, OSS_ENDPOINT: '' });
    const credentials = await svc.getUploadCredentials('images/product');
    expect(credentials.endpoint).toBe('https://test-bucket.oss-cn-hangzhou.aliyuncs.com');
  });

  it('显式配置 OSS_ENDPOINT 时，落库 URL 与凭证 endpoint 按 endpoint 派生（与 SDK 请求 host 同源）', async () => {
    const svc = createService({
      ...OSS_BASE,
      OSS_ENDPOINT: 'https://oss-cn-beijing.aliyuncs.com',
    });
    await stubNetwork(svc);
    const credentials = await svc.getUploadCredentials('images/product');
    expect(credentials.endpoint).toBe('https://test-bucket.oss-cn-beijing.aliyuncs.com');
    expect(credentials.policy).toBeTruthy();

    const result = await svc.upload(SAMPLE_FILE, 'images/product');
    expect(result.url).toMatch(
      /^https:\/\/test-bucket\.oss-cn-beijing\.aliyuncs\.com\/images\/product\//,
    );
  });

  it('Region 误填完整域名（oss-cn-beijing.aliyuncs.com）自动归一化为区域 ID（生产死链回归）', async () => {
    const svc = createService({ ...OSS_BASE, OSS_REGION: 'oss-cn-beijing.aliyuncs.com' });
    const credentials = await svc.getUploadCredentials('images/product');
    expect(credentials.endpoint).toBe('https://test-bucket.oss-cn-beijing.aliyuncs.com');
  });

  it('Region 归一化后仍非法时抛中文明确报错（不再让 SDK 抛英文合规错误）', async () => {
    const svc = createService({ ...OSS_BASE, OSS_REGION: 'beijing;drop' });
    await expect(svc.getUploadCredentials('images/product')).rejects.toThrow(
      /OSS_REGION 格式不正确/,
    );
  });

  it('Key/Secret/Bucket 缺失时抛错并指向平台参数入口（不再误导为环境变量）', async () => {
    const svc = createService({ FILE_STORAGE_PROVIDER: 'aliyun-oss' });
    await expect(svc.getUploadCredentials('images/product')).rejects.toThrow(
      /OSS 配置不完整.*OSS_ACCESS_KEY_ID.*OSS_ACCESS_KEY_SECRET.*OSS_BUCKET/,
    );
    await expect(svc.getUploadCredentials('images/product')).rejects.not.toThrow(/环境变量/);
  });
});
