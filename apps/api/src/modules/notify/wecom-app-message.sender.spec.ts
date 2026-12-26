import { describe, expect, it, vi } from 'vitest';
import {
  WecomAppMessageSender,
  WECOM_CARD_PAGEPATH_SUFFIX,
  WECOM_TEXT_MAX_BYTES,
  buildCardFallbackError,
  buildCardPagePath,
  buildMiniAppCardPayload,
  buildTextCardPayload,
  buildTextPayload,
  buildUrlTemplateCardPayload,
  classifyWecomSendFailure,
  isCardFallbackTextError,
  shouldFallbackToText,
  truncateWecomText,
} from './wecom-app-message.sender';

function buildSender(settingsMap: Record<string, string | undefined>) {
  const getAccessToken = vi.fn().mockResolvedValue('token-1');
  const sendMessage = vi.fn().mockResolvedValue({ errcode: 0, errmsg: 'ok' });
  const settings = { get: (k: string) => settingsMap[k] };
  const sender = new WecomAppMessageSender(
    settings as any,
    {
      getAccessToken,
      sendMessage,
    } as any,
  );
  return { sender, getAccessToken, sendMessage, settings };
}

const CONFIGURED = {
  WX_WORK_CORP_ID: 'corp-1',
  WX_WORK_SECRET: 'test-secret',
  WX_WORK_AGENT_ID: '1000002',
};

describe('payload 拼装', () => {
  it('template_card card_action type=2（小程序 appid + pagepath）', () => {
    const payload = buildMiniAppCardPayload({
      wecomUserid: 'zhangxl',
      agentid: 1000002,
      title: '新顾客绑定',
      body: '顾客「小美」已绑定',
      appid: 'wx123',
      page: 'pages/customer/detail?id=u1',
    });
    expect(payload).toEqual({
      touser: 'zhangxl',
      msgtype: 'template_card',
      agentid: 1000002,
      template_card: {
        card_type: 'text_notice',
        main_title: { title: '新顾客绑定' },
        sub_title_text: '顾客「小美」已绑定',
        card_action: {
          type: 2,
          appid: 'wx123',
          pagepath: 'pages/customer/detail?id=u1',
        },
      },
      enable_duplicate_check: 1,
    });
    expect(WECOM_CARD_PAGEPATH_SUFFIX).toBe('');
    expect(buildCardPagePath('pages/index?id=1')).toBe('pages/index?id=1');
  });

  it('template_card card_action type=1（URL）', () => {
    const payload = buildUrlTemplateCardPayload({
      wecomUserid: 'zhangxl',
      agentid: 1000002,
      title: '标题',
      body: '正文',
      url: 'https://api.example.com/sidebar/#/handoff?auto=1',
    });
    expect(payload).toEqual({
      touser: 'zhangxl',
      msgtype: 'template_card',
      agentid: 1000002,
      template_card: {
        card_type: 'text_notice',
        main_title: { title: '标题' },
        sub_title_text: '正文',
        card_action: { type: 1, url: 'https://api.example.com/sidebar/#/handoff?auto=1' },
      },
      enable_duplicate_check: 1,
    });
  });

  it('textcard：标题 128B / 描述 512B 截断 + 按钮文案', () => {
    const payload = buildTextCardPayload({
      wecomUserid: 'zhangxl',
      agentid: 1000002,
      title: '长'.repeat(200),
      body: '长'.repeat(600),
      url: 'https://x',
      btnText: '查看交接',
    }) as any;
    expect(payload.msgtype).toBe('textcard');
    expect(Buffer.byteLength(payload.textcard.title, 'utf8')).toBeLessThanOrEqual(128);
    expect(Buffer.byteLength(payload.textcard.description, 'utf8')).toBeLessThanOrEqual(512);
    expect(payload.textcard.url).toBe('https://x');
    expect(payload.textcard.btntxt).toBe('查看交接');
  });

  it('text：title + body 以换行拼接，空 body 只发 title', () => {
    expect(
      (buildTextPayload({ wecomUserid: 'u', agentid: 1, title: 'A', body: 'B' }) as any).text,
    ).toEqual({ content: 'A\nB' });
    expect(
      (buildTextPayload({ wecomUserid: 'u', agentid: 1, title: 'A', body: '' }) as any).text,
    ).toEqual({ content: 'A' });
  });
});

describe('WecomAppMessageSender.sendCard', () => {
  it('URL 卡片默认走 textcard（同现行 KF 升级通知，带按钮文案）', async () => {
    const { sender, getAccessToken, sendMessage } = buildSender(CONFIGURED);
    const result = await sender.sendCard('zhangxl', {
      title: '【AI转人工·专属顾问】王客户转接给您',
      body: '升级原因：x',
      linkPage: 'https://api.example.com/sidebar/#/handoff?externalUserId=wo&auto=1',
      btnText: '查看交接',
    });
    expect(result).toEqual({ status: 'SENT' });
    expect(getAccessToken).toHaveBeenCalledWith('corp-1', 'test-secret');
    expect(sendMessage).toHaveBeenCalledWith('token-1', {
      touser: 'zhangxl',
      msgtype: 'textcard',
      agentid: 1000002,
      textcard: {
        title: '【AI转人工·专属顾问】王客户转接给您',
        description: '升级原因：x',
        url: 'https://api.example.com/sidebar/#/handoff?externalUserId=wo&auto=1',
        btntxt: '查看交接',
      },
    });
  });

  it('NOTIFY_WECOM_URL_CARD_MODE=template_card → card_action type=1', async () => {
    const { sender, sendMessage } = buildSender({
      ...CONFIGURED,
      NOTIFY_WECOM_URL_CARD_MODE: 'template_card',
    });
    await sender.sendCard('zhangxl', {
      title: '标题',
      body: '正文',
      linkPage: 'https://api.example.com/sidebar/#/materials/t1',
    });
    const payload = sendMessage.mock.calls[0][1] as any;
    expect(payload.msgtype).toBe('template_card');
    expect(payload.template_card.card_action).toEqual({
      type: 1,
      url: 'https://api.example.com/sidebar/#/materials/t1',
    });
  });

  it('linkAppid + linkPage → template_card card_action type=2', async () => {
    const { sender, sendMessage } = buildSender(CONFIGURED);
    await sender.sendCard('zhangxl', {
      title: '标题',
      body: '正文',
      linkAppid: 'wx_club',
      linkPage: 'pages/customer/detail?id=u1',
    });
    const payload = sendMessage.mock.calls[0][1] as any;
    expect(payload.msgtype).toBe('template_card');
    expect(payload.template_card.card_action).toEqual({
      type: 2,
      appid: 'wx_club',
      pagepath: 'pages/customer/detail?id=u1',
    });
  });

  it('无链接 → 纯文本消息', async () => {
    const { sender, sendMessage } = buildSender(CONFIGURED);
    await sender.sendCard('zhangxl', { title: '标题', body: '正文' });
    const payload = sendMessage.mock.calls[0][1] as any;
    expect(payload.msgtype).toBe('text');
    expect(payload.text.content).toBe('标题\n正文');
  });

  it('未配置 WX_WORK 三键 → SKIPPED_WECOM_NOT_CONFIGURED，不调企微', async () => {
    const { sender, getAccessToken, sendMessage } = buildSender({});
    const result = await sender.sendCard('zhangxl', {
      title: 't',
      body: 'b',
      linkPage: 'https://x',
    });
    expect(result).toEqual({ status: 'SKIPPED', error: 'SKIPPED_WECOM_NOT_CONFIGURED' });
    expect(getAccessToken).not.toHaveBeenCalled();
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it('缺 wecomUserid → SKIPPED', async () => {
    const { sender, sendMessage } = buildSender(CONFIGURED);
    const result = await sender.sendCard('', { title: 't', body: 'b' });
    expect(result).toEqual({ status: 'SKIPPED', error: 'SKIPPED_NO_WECOM_USERID' });
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it('sendMessage 返回 errcode≠0 → 按错误分类返回', async () => {
    const { sender, sendMessage } = buildSender(CONFIGURED);
    sendMessage.mockResolvedValueOnce({ errcode: 81013, errmsg: 'not in scope' });
    const result = await sender.sendCard('zhangxl', { title: 't', body: 'b' });
    expect(result.status).toBe('SKIPPED');
    expect(result.error).toContain('81013');
  });

  it('sendMessage 抛 81013 → SKIPPED', async () => {
    const { sender, sendMessage } = buildSender(CONFIGURED);
    sendMessage.mockRejectedValueOnce(
      new Error('企业微信 API 错误: not in scope (errcode: 81013)'),
    );
    const result = await sender.sendCard('zhangxl', { title: 't', body: 'b' });
    expect(result.status).toBe('SKIPPED');
  });

  it('81013（template_card 路径）→ SKIPPED 且不降级纯文本（只发一次）', async () => {
    const { sender, sendMessage } = buildSender(CONFIGURED);
    sendMessage.mockRejectedValueOnce(
      new Error('企业微信 API 错误: userid not found (errcode: 81013)'),
    );
    const result = await sender.sendCard('zhangxl', {
      title: 't',
      body: 'b',
      linkAppid: 'wx_club',
      linkPage: 'pages/customer/detail?id=u1',
    });
    expect(result.status).toBe('SKIPPED');
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect((sendMessage.mock.calls[0][1] as any).msgtype).toBe('template_card');
  });

  it('90207（小程序 template_card 被拒）→ 降级纯文本并 SENT，保留降级标记', async () => {
    const { sender, sendMessage } = buildSender(CONFIGURED);
    sendMessage
      .mockRejectedValueOnce(
        new Error('企业微信 API 错误: invalid miniprogram appid (errcode: 90207)'),
      )
      .mockResolvedValueOnce({ errcode: 0, errmsg: 'ok' });

    const result = await sender.sendCard('zhangxl', {
      title: '新顾客绑定',
      body: '顾客「小美」已绑定',
      linkAppid: 'wx_club',
      linkPage: 'pages/customer/detail?id=u1',
    });

    expect(result.status).toBe('SENT');
    expect(result.error).toContain('FALLBACK_TEXT');
    expect(result.error).toContain('errcode=90207');
    expect(result.error).toContain('wx_club');
    expect(result.error).toContain('pages/customer/detail?id=u1');
    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect((sendMessage.mock.calls[0][1] as any).msgtype).toBe('template_card');
    expect(sendMessage.mock.calls[1][1]).toEqual({
      touser: 'zhangxl',
      msgtype: 'text',
      agentid: 1000002,
      text: {
        content: '新顾客绑定\n顾客「小美」已绑定\n查看详情：pages/customer/detail?id=u1',
      },
    });
  });

  it('90207 以返回体 errcode 形式出现同样降级纯文本', async () => {
    const { sender, sendMessage } = buildSender(CONFIGURED);
    sendMessage
      .mockResolvedValueOnce({ errcode: 90207, errmsg: 'invalid miniprogram appid' })
      .mockResolvedValueOnce({ errcode: 0, errmsg: 'ok' });
    const result = await sender.sendCard('zhangxl', {
      title: 't',
      body: 'b',
      linkAppid: 'a',
      linkPage: 'p',
    });
    expect(result.status).toBe('SENT');
    expect(result.error).toContain('FALLBACK_TEXT');
    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect((sendMessage.mock.calls[1][1] as any).msgtype).toBe('text');
  });

  it('template_card URL 卡（type=1）被拒 40058 → 降级纯文本并 SENT', async () => {
    const { sender, sendMessage } = buildSender({
      ...CONFIGURED,
      NOTIFY_WECOM_URL_CARD_MODE: 'template_card',
    });
    sendMessage
      .mockRejectedValueOnce(new Error('企业微信 API 错误: bad card (errcode: 40058)'))
      .mockResolvedValueOnce({ errcode: 0, errmsg: 'ok' });
    const result = await sender.sendCard('zhangxl', {
      title: '标题',
      body: '正文',
      linkPage: 'https://api.example.com/sidebar/#/materials/t1',
    });
    expect(result.status).toBe('SENT');
    expect(result.error).toContain('FALLBACK_TEXT');
    expect(result.error).toContain('errcode=40058');
    expect(result.error).toContain('未配置');
    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect((sendMessage.mock.calls[0][1] as any).msgtype).toBe('template_card');
    expect((sendMessage.mock.calls[1][1] as any).text.content).toBe(
      '标题\n正文\n查看详情：https://api.example.com/sidebar/#/materials/t1',
    );
  });

  it('textcard 被拒 90207 不降级纯文本（保持现状，仅发一次）', async () => {
    const { sender, sendMessage } = buildSender(CONFIGURED);
    sendMessage.mockRejectedValueOnce(
      new Error('企业微信 API 错误: invalid miniprogram appid (errcode: 90207)'),
    );
    const result = await sender.sendCard('zhangxl', {
      title: 't',
      body: 'b',
      linkPage: 'https://x',
    });
    expect(result.status).toBe('FAILED');
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect((sendMessage.mock.calls[0][1] as any).msgtype).toBe('textcard');
  });

  it('降级纯文本也失败 → FAILED', async () => {
    const { sender, sendMessage } = buildSender(CONFIGURED);
    sendMessage
      .mockRejectedValueOnce(
        new Error('企业微信 API 错误: invalid miniprogram appid (errcode: 90207)'),
      )
      .mockRejectedValueOnce(new Error('企业微信 API 错误: system busy (errcode: -1)'));

    const result = await sender.sendCard('zhangxl', {
      title: 't',
      body: 'b',
      linkAppid: 'a',
      linkPage: 'p',
    });

    expect(result.status).toBe('FAILED');
    expect(result.error).toContain('errcode: -1');
    expect(sendMessage).toHaveBeenCalledTimes(2);
  });

  it('降级纯文本返回 errcode≠0 → 按 classify 归类', async () => {
    const { sender, sendMessage } = buildSender(CONFIGURED);
    sendMessage
      .mockRejectedValueOnce(
        new Error('企业微信 API 错误: invalid miniprogram appid (errcode: 90207)'),
      )
      .mockResolvedValueOnce({ errcode: 81013, errmsg: 'userid not found' });
    const result = await sender.sendCard('zhangxl', {
      title: 't',
      body: 'b',
      linkAppid: 'a',
      linkPage: 'p',
    });
    expect(result.status).toBe('SKIPPED');
  });
});

describe('卡片降级辅助函数', () => {
  it('shouldFallbackToText：覆盖 90207/90206/40058，不误伤 81013', () => {
    expect(shouldFallbackToText(new Error('企业微信 API 错误: x (errcode: 90207)'))).toBe(true);
    expect(shouldFallbackToText(new Error('企业微信 API 错误: x (errcode: 90206)'))).toBe(true);
    expect(shouldFallbackToText(new Error('企业微信 API 错误: x (errcode: 40058)'))).toBe(true);
    expect(shouldFallbackToText(new Error('企业微信 API 错误: x (errcode: 81013)'))).toBe(false);
    expect(shouldFallbackToText(new Error('fetch failed'))).toBe(false);
  });

  it('isCardFallbackTextError：仅识别降级标记前缀', () => {
    expect(isCardFallbackTextError('FALLBACK_TEXT: 卡片被拒')).toBe(true);
    expect(isCardFallbackTextError('invalid miniprogram appid')).toBe(false);
    expect(isCardFallbackTextError(null)).toBe(false);
    expect(
      buildCardFallbackError({ errcode: 90206, errmsg: 'x', appid: 'wx1', page: 'p' }),
    ).toMatch(/^FALLBACK_TEXT: .*errcode=90206/);
    expect(
      buildCardFallbackError({ errcode: null, errmsg: 'x'.repeat(600), appid: 'wx1', page: 'p' })
        .length,
    ).toBeLessThanOrEqual(500);
  });

  it('纯文本文案超长按字节截断到企微上限内', () => {
    const long = '新'.repeat(2000);
    const payload = buildTextPayload({
      wecomUserid: 'u',
      agentid: 1,
      title: '标题',
      body: long,
      page: 'pages/x',
    }) as any;
    expect(Buffer.byteLength(payload.text.content, 'utf8')).toBeLessThanOrEqual(
      WECOM_TEXT_MAX_BYTES,
    );
    expect(payload.text.content.endsWith('…')).toBe(true);
    expect(truncateWecomText('short')).toBe('short');
  });
});

describe('classifyWecomSendFailure', () => {
  it.each([
    ['invaliduser', '企业微信 API 错误: invaliduser (errcode: 60111)'],
    ['unlicenseduser', '企业微信 API 错误: unlicenseduser'],
    ['81013', '企业微信 API 错误: user not found (errcode: 81013)'],
  ])('%s → SKIPPED', (_name, message) => {
    expect(classifyWecomSendFailure(new Error(message)).status).toBe('SKIPPED');
  });

  it('网络/5xx/其他 errcode → FAILED', () => {
    expect(classifyWecomSendFailure(new Error('fetch failed')).status).toBe('FAILED');
    expect(classifyWecomSendFailure(new Error('errcode: 500')).status).toBe('FAILED');
    expect(classifyWecomSendFailure('plain string').status).toBe('FAILED');
  });

  it('错误信息截断至 500 字符', () => {
    const res = classifyWecomSendFailure(new Error('x'.repeat(1000)));
    expect(res.error?.length).toBe(500);
  });
});
