import * as crypto from 'crypto';
import axios from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Formatter, Rsa } from 'wechatpay-axios-plugin';
import { WechatPayService } from './wechat-pay.service';
import {
  verifyWechatpayWebhookSignature,
  WEBHOOK_MAX_SKEW_SECONDS,
} from './wechat-webhook-signature';

/**
 * 微信支付回调显式验签单测：
 * - 用真实 RSA 密钥对构造合法/伪造签名回调；
 * - 用真实 AES-256-GCM 加密构造回调通知报文；
 * - 拦截 axios.get，阻止平台证书自动下载触网。
 */

function generateKeyPair() {
  return crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
}

const merchantKeys = generateKeyPair();
const platformKeys = generateKeyPair();

const APP_ID = 'wx_test_app';
const MCH_ID = '1900000001';
const API_KEY = '0123456789abcdef0123456789abcdef';
const PUBLIC_KEY_ID = 'PUB_KEY_ID_TEST';

function settingsValues(extra: Record<string, string> = {}) {
  return {
    WX_PAY_APP_ID: APP_ID,
    WX_PAY_MCH_ID: MCH_ID,
    WX_PAY_API_KEY: API_KEY,
    WX_PAY_SERIAL_NO: 'TEST_MCH_SERIAL',
    WX_PAY_PRIVATE_KEY_PEM: merchantKeys.privateKey,
    WX_PAY_PUBLIC_KEY_ID: PUBLIC_KEY_ID,
    WX_PAY_PUBLIC_KEY_PEM: platformKeys.publicKey,
    WX_PAY_NOTIFY_URL: 'https://api.example.com/payments/wechat/callback',
    ...extra,
  };
}

function createService(extra: Record<string, string> = {}) {
  const values = settingsValues(extra);
  const settings: any = {
    get: vi.fn((key: string) => values[key]),
    getVersion: vi.fn(() => 1),
  };
  const service = new WechatPayService(settings);
  return { service, settings };
}

/** 真实 AES-256-GCM 加密（密文 + 16 字节 auth tag 拼 base64，与微信支付规范一致） */
function encryptResource(payload: unknown, apiKey: string, aad = 'transaction') {
  const nonce = 'abcdef123456';
  const cipher = crypto.createCipheriv(
    'aes-256-gcm',
    Buffer.from(apiKey, 'utf8'),
    Buffer.from(nonce, 'utf8'),
  );
  cipher.setAAD(Buffer.from(aad));
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(payload), 'utf8'),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  return {
    algorithm: 'AEAD_AES_256_GCM',
    ciphertext: encrypted.toString('base64'),
    associated_data: aad,
    nonce,
    original_type: 'transaction',
  };
}

function buildSignedCallback(
  eventType: string,
  payload: unknown,
  opts: {
    serial?: string;
    privateKey?: string;
    timestamp?: number;
  } = {},
) {
  const resource = encryptResource(payload, API_KEY);
  const body = JSON.stringify({
    id: 'EV-0001',
    create_time: '2026-12-20T10:00:00+08:00',
    resource_type: 'encrypt-resource',
    event_type: eventType,
    summary: '支付成功',
    resource,
  });
  const timestamp = opts.timestamp ?? Math.floor(Date.now() / 1000);
  const nonce = 'callbackNonce123456';
  const signature = Rsa.sign(
    Formatter.joinedByLineFeed(String(timestamp), nonce, body),
    opts.privateKey ?? platformKeys.privateKey,
  );
  return {
    body,
    headers: {
      'wechatpay-timestamp': String(timestamp),
      'wechatpay-nonce': nonce,
      'wechatpay-signature': signature,
      'wechatpay-serial': opts.serial ?? PUBLIC_KEY_ID,
    },
  };
}

function payPayload(overrides: Record<string, unknown> = {}) {
  return {
    appid: APP_ID,
    mchid: MCH_ID,
    out_trade_no: 'WS20261220AAAAAA',
    transaction_id: 'wx_tx_001',
    trade_type: 'JSAPI',
    trade_state: 'SUCCESS',
    trade_state_desc: '支付成功',
    bank_type: 'OTHERS',
    attach: 'order_1',
    success_time: '2026-12-20T10:00:00+08:00',
    payer: { openid: 'o_user' },
    amount: { total: 9900, payer_total: 9900, currency: 'CNY', payer_currency: 'CNY' },
    ...overrides,
  };
}

function refundPayload(overrides: Record<string, unknown> = {}) {
  return {
    mchid: MCH_ID,
    out_trade_no: 'WS20261220AAAAAA',
    transaction_id: 'wx_tx_001',
    out_refund_no: 'WSR20261220AAAAAA',
    refund_id: 'wx_refund_001',
    refund_status: 'SUCCESS',
    success_time: '2026-12-20T11:00:00+08:00',
    amount: { total: 9900, refund: 5000, payer_total: 9900, payer_refund: 5000 },
    ...overrides,
  };
}

describe('verifyWechatpayWebhookSignature', () => {
  const now = 1_800_000_000;
  const key = platformKeys.publicKey;
  const opts = {
    resolveKey: (serial: string) => (serial === PUBLIC_KEY_ID ? key : undefined),
    nowSeconds: () => now,
  };

  function signed(rawBody: string, timestamp: number, serial = PUBLIC_KEY_ID) {
    const nonce = 'nonce123';
    const signature = Rsa.sign(
      Formatter.joinedByLineFeed(String(timestamp), nonce, rawBody),
      platformKeys.privateKey,
    );
    return {
      'wechatpay-timestamp': String(timestamp),
      'wechatpay-nonce': nonce,
      'wechatpay-signature': signature,
      'wechatpay-serial': serial,
    };
  }

  it('缺少任一验签头拒收', async () => {
    const body = '{}';
    const headers = signed(body, now);
    for (const keyName of Object.keys(headers)) {
      const partial: Record<string, string> = { ...headers };
      delete partial[keyName];
      await expect(
        verifyWechatpayWebhookSignature({ ...opts, rawBody: body, headers: partial }),
      ).rejects.toThrow('缺少验签头');
    }
  });

  it('时间戳过期（超过 300s 窗口）拒收', async () => {
    const body = '{}';
    const headers = signed(body, now - WEBHOOK_MAX_SKEW_SECONDS - 1);
    await expect(
      verifyWechatpayWebhookSignature({ ...opts, rawBody: body, headers }),
    ).rejects.toThrow('时间戳超出允许窗口');
  });

  it('时间戳来自未来（超过 300s 窗口）拒收', async () => {
    const body = '{}';
    const headers = signed(body, now + WEBHOOK_MAX_SKEW_SECONDS + 1);
    await expect(
      verifyWechatpayWebhookSignature({ ...opts, rawBody: body, headers }),
    ).rejects.toThrow('时间戳超出允许窗口');
  });

  it('未知 serial：未命中时补拉一次，仍未命中拒收', async () => {
    const body = '{}';
    const headers = signed(body, now, 'UNKNOWN_SERIAL');
    const refetchKeys = vi.fn(async () => undefined);
    await expect(
      verifyWechatpayWebhookSignature({ ...opts, rawBody: body, headers, refetchKeys }),
    ).rejects.toThrow('未找到序列号 UNKNOWN_SERIAL');
    expect(refetchKeys).toHaveBeenCalledTimes(1);
  });

  it('未知 serial：补拉后命中新证书则验签通过', async () => {
    const body = '{}';
    const headers = signed(body, now, 'ROTATED_SERIAL');
    let keys: Record<string, string> = { [PUBLIC_KEY_ID]: key };
    const refetchKeys = vi.fn(async () => {
      keys = { ...keys, ROTATED_SERIAL: key };
    });
    await expect(
      verifyWechatpayWebhookSignature({
        ...opts,
        rawBody: body,
        headers,
        resolveKey: (serial) => keys[serial],
        refetchKeys,
      }),
    ).resolves.toBeUndefined();
    expect(refetchKeys).toHaveBeenCalledTimes(1);
  });

  it('签名不匹配（报文被篡改）拒收', async () => {
    const body = '{"a":1}';
    const headers = signed(body, now);
    await expect(
      verifyWechatpayWebhookSignature({ ...opts, rawBody: `${body} `, headers }),
    ).rejects.toThrow('签名不匹配');
  });

  it('合法签名通过', async () => {
    const body = '{"a":1}';
    const headers = signed(body, now);
    await expect(
      verifyWechatpayWebhookSignature({ ...opts, rawBody: body, headers }),
    ).resolves.toBeUndefined();
  });
});

describe('WechatPayService 回调验签', () => {
  let getSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    getSpy = vi.spyOn(axios, 'get').mockRejectedValue(new Error('offline'));
  });

  afterEach(() => {
    getSpy.mockRestore();
  });

  it('支付回调：合法签名 + 解密成功', async () => {
    const { service } = createService();
    const { body, headers } = buildSignedCallback('TRANSACTION.SUCCESS', payPayload());

    const result = await service.handleCallback(body, headers);

    expect(result).toMatchObject({
      success: true,
      orderId: 'order_1',
      orderNo: 'WS20261220AAAAAA',
      transactionId: 'wx_tx_001',
      amount: 9900,
    });
    expect(result.paidAt).toEqual(new Date('2026-12-20T10:00:00+08:00'));
  });

  it('支付回调：平台证书序列号走 platformCerts 验签通过', async () => {
    const { service } = createService();
    (service as any).platformCerts = { PLATFORM_CERT_SERIAL: platformKeys.publicKey };
    const { body, headers } = buildSignedCallback('TRANSACTION.SUCCESS', payPayload(), {
      serial: 'PLATFORM_CERT_SERIAL',
    });

    const result = await service.handleCallback(body, headers);
    expect(result.success).toBe(true);
  });

  it('支付回调：缺少验签头拒收', async () => {
    const { service } = createService();
    const { body } = buildSignedCallback('TRANSACTION.SUCCESS', payPayload());

    await expect(service.handleCallback(body, {})).rejects.toThrow('缺少验签头');
  });

  it('支付回调：时间戳过期拒收', async () => {
    const { service } = createService();
    const expiredTs = Math.floor(Date.now() / 1000) - WEBHOOK_MAX_SKEW_SECONDS - 10;
    const { body, headers } = buildSignedCallback('TRANSACTION.SUCCESS', payPayload(), {
      timestamp: expiredTs,
    });

    await expect(service.handleCallback(body, headers)).rejects.toThrow('时间戳超出允许窗口');
  });

  it('支付回调：未知 serial 拒收', async () => {
    const { service } = createService();
    const { body, headers } = buildSignedCallback('TRANSACTION.SUCCESS', payPayload(), {
      serial: 'UNKNOWN_SERIAL',
    });

    await expect(service.handleCallback(body, headers)).rejects.toThrow(
      '未找到序列号 UNKNOWN_SERIAL',
    );
  });

  it('支付回调：篡改报文导致签名不匹配拒收', async () => {
    const { service } = createService();
    const { body, headers } = buildSignedCallback('TRANSACTION.SUCCESS', payPayload());

    await expect(service.handleCallback(`${body} `, headers)).rejects.toThrow('签名不匹配');
  });

  it('支付回调：伪造私钥签名拒收', async () => {
    const { service } = createService();
    const { body, headers } = buildSignedCallback('TRANSACTION.SUCCESS', payPayload(), {
      privateKey: merchantKeys.privateKey,
    });

    await expect(service.handleCallback(body, headers)).rejects.toThrow('签名不匹配');
  });

  it('退款回调：合法签名 + 解密成功', async () => {
    const { service } = createService();
    const { body, headers } = buildSignedCallback('REFUND.SUCCESS', refundPayload());

    const result = await service.handleRefundCallback(body, headers);

    expect(result).toMatchObject({
      orderId: 'WS20261220AAAAAA',
      orderNo: 'WS20261220AAAAAA',
      refundId: 'wx_refund_001',
      refundNo: 'WSR20261220AAAAAA',
      refundStatus: 'SUCCESS',
      amount: { total: 9900, refund: 5000, payerTotal: 9900, payerRefund: 5000 },
    });
    expect(result.refundedAt).toEqual(new Date('2026-12-20T11:00:00+08:00'));
  });

  it('退款回调：签名错误拒收', async () => {
    const { service } = createService();
    const { body, headers } = buildSignedCallback('REFUND.SUCCESS', refundPayload(), {
      privateKey: merchantKeys.privateKey,
    });

    await expect(service.handleRefundCallback(body, headers)).rejects.toThrow('签名不匹配');
  });

  it('退款回调：缺少验签头拒收', async () => {
    const { service } = createService();
    const { body } = buildSignedCallback('REFUND.SUCCESS', refundPayload());

    await expect(service.handleRefundCallback(body, {})).rejects.toThrow('缺少验签头');
  });
});
