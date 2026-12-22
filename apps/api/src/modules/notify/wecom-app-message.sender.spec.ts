import { describe, expect, it, vi } from 'vitest';
import {
  WecomAppMessageSender,
  WECOM_CARD_PAGEPATH_SUFFIX,
  buildCardPagePath,
  buildMiniAppCardPayload,
  buildTextCardPayload,
  buildTextPayload,
  buildUrlTemplateCardPayload,
  classifyWecomSendFailure,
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
