import { describe, expect, it } from 'vitest';
import {
  NOTIFY_RULES,
  getNotifyRule,
  resolveNotifyEnabled,
  truncateUtf8Bytes,
} from './notify-template';

function settings(map: Record<string, string | undefined>) {
  return { get: (k: string) => map[k] } as any;
}

describe('resolveNotifyEnabled', () => {
  it('缺省/空值视为开启，仅显式 false 关闭', () => {
    expect(resolveNotifyEnabled(settings({}), 'K')).toBe(true);
    expect(resolveNotifyEnabled(settings({ K: '' }), 'K')).toBe(true);
    expect(resolveNotifyEnabled(settings({ K: 'true' }), 'K')).toBe(true);
    expect(resolveNotifyEnabled(settings({ K: 'false' }), 'K')).toBe(false);
  });
});

describe('getNotifyRule', () => {
  it('注册 wesale 自有规则（含获客助手告警），未注册类型返回 undefined', () => {
    expect(getNotifyRule('STAFF.CONTENT_TASK_ASSIGNED')).toBe(
      NOTIFY_RULES['STAFF.CONTENT_TASK_ASSIGNED'],
    );
    expect(getNotifyRule('STAFF.KF_ESCALATION')).toBe(NOTIFY_RULES['STAFF.KF_ESCALATION']);
    expect(getNotifyRule('ACQUISITION.QUOTA_ALERT')).toBe(NOTIFY_RULES['ACQUISITION.QUOTA_ALERT']);
    expect(getNotifyRule('ACQUISITION.LINK_ALERT')).toBe(NOTIFY_RULES['ACQUISITION.LINK_ALERT']);
    expect(getNotifyRule('STAFF.BEAUTICIAN_BOUND')).toBeUndefined();
  });
});

describe('ACQUISITION.*.buildCard', () => {
  it('额度告警：无 link（纯文本），缺省标题回落；开关键独立', () => {
    const rule = NOTIFY_RULES['ACQUISITION.QUOTA_ALERT'];
    expect(rule.enabledSettingKey).toBe('NOTIFY_ACQUISITION_QUOTA_ENABLED');
    expect(
      rule.buildCard({
        vars: { title: '获客助手额度不足', body: '剩余 5 次' },
        settings: settings({}),
      }),
    ).toEqual({ title: '获客助手额度不足', body: '剩余 5 次' });
    expect(rule.buildCard({ vars: {}, settings: settings({}) })).toEqual({
      title: '获客助手额度告警',
      body: '',
    });
  });

  it('链接告警：无 link（纯文本），标题缺省回落；开关键独立', () => {
    const rule = NOTIFY_RULES['ACQUISITION.LINK_ALERT'];
    expect(rule.enabledSettingKey).toBe('NOTIFY_ACQUISITION_LINK_ENABLED');
    expect(
      rule.buildCard({
        vars: { title: '获客链接已删除', body: '链接不可用' },
        settings: settings({}),
      }),
    ).toEqual({ title: '获客链接已删除', body: '链接不可用' });
    expect(rule.buildCard({ vars: {}, settings: settings({}) })).toEqual({
      title: '获客链接告警',
      body: '',
    });
  });
});

describe('STAFF.CONTENT_TASK_ASSIGNED.buildCard', () => {
  const rule = NOTIFY_RULES['STAFF.CONTENT_TASK_ASSIGNED'];

  it('卡片标题/正文 + URL 动作指向侧边栏物料页', () => {
    const card = rule.buildCard({
      vars: { taskId: 't1', mainTitle: '新品上新', serverUrl: 'https://api.example.com/' },
      settings: settings({}),
    });
    expect(card).toEqual({
      title: '小红书物料已派给你',
      body: '《新品上新》\n图片按序保存、文案一键复制',
      link: { type: 'URL', url: 'https://api.example.com/sidebar/#/materials/t1' },
      btnText: '查看物料',
    });
  });

  it('超长主推标题超过 512B → 砍标题行保留操作说明', () => {
    const card = rule.buildCard({
      vars: { taskId: 't1', mainTitle: '长'.repeat(400), serverUrl: 'https://api.example.com' },
      settings: settings({}),
    });
    expect(card.body).toBe('图片按序保存、文案一键复制');
    expect(card.link).toEqual({
      type: 'URL',
      url: 'https://api.example.com/sidebar/#/materials/t1',
    });
  });
});

describe('STAFF.KF_ESCALATION.buildCard', () => {
  const rule = NOTIFY_RULES['STAFF.KF_ESCALATION'];
  const baseVars = {
    nickname: '王客户',
    reason: '意图识别: AFTERSALE',
    summary: '想退货',
    category: '专属顾问',
    mode: 'TRANSFER',
    externalUserId: 'wo',
  };

  it('有 sidebarUrl → URL 卡片带「查看交接」按钮 + auto=1 深链', () => {
    const card = rule.buildCard({
      vars: baseVars,
      settings: settings({ SIDEBAR_EXTERNAL_URL: 'https://api.example.com/sidebar/' }),
    });
    expect(card.title).toBe('【AI转人工·专属顾问】王客户转接给您');
    expect(card.body).toContain('升级原因：意图识别: AFTERSALE');
    expect(card.body).toContain('诉求：想退货');
    expect(card.link).toEqual({
      type: 'URL',
      url: 'https://api.example.com/sidebar/#/handoff?externalUserId=wo&auto=1',
    });
    expect(card.btnText).toBe('查看交接');
  });

  it('自定义模板占位符 + NOTIFY 知会前缀', () => {
    const card = rule.buildCard({
      vars: { ...baseVars, mode: 'NOTIFY' },
      settings: settings({
        SIDEBAR_EXTERNAL_URL: 'https://api.example.com/sidebar/',
        KF_ESCALATION_NOTIFY_TEMPLATE: '客户{{nickname}}（{{category}}）升级：{{reason}}',
      }),
    });
    expect(card.title).toBe('【AI知会·专属顾问】王客户需您跟进');
    expect(card.body).toBe('客户王客户（专属顾问）升级：意图识别: AFTERSALE');
  });

  it('无 sidebarUrl → 纯文本（无 link），自定义模板只发模板内容', () => {
    const card = rule.buildCard({
      vars: baseVars,
      settings: settings({ KF_ESCALATION_NOTIFY_TEMPLATE: '客户{{nickname}}升级：{{reason}}' }),
    });
    expect(card.link).toBeUndefined();
    expect(card.title).toBe('客户王客户升级：意图识别: AFTERSALE');
    expect(card.body).toBe('');
  });

  it('无 sidebarUrl 无模板 → 默认文本分首行/正文，NOTIFY 语义区分', () => {
    const notif = rule.buildCard({
      vars: { ...baseVars, mode: 'NOTIFY', summary: null },
      settings: settings({}),
    });
    expect(notif.title).toContain('顾问知会');
    expect(notif.title).toContain('AI 继续接待中');
    expect(notif.body).toContain('升级原因：意图识别: AFTERSALE');
    expect(notif.body).not.toContain('诉求摘要');
    expect(notif.body).toContain('企微侧边栏「跟进」');

    const transfer = rule.buildCard({ vars: baseVars, settings: settings({}) });
    expect(transfer.title).toBe('【AI 转人工】客户 王客户 已转接给您');
    expect(transfer.body).toContain('诉求摘要：想退货');
  });

  it('超长标题/正文按 UTF-8 字节上限截断', () => {
    const card = rule.buildCard({
      vars: { ...baseVars, nickname: '长'.repeat(200), summary: '长'.repeat(600) },
      settings: settings({ SIDEBAR_EXTERNAL_URL: 'https://api.example.com/sidebar/' }),
    });
    expect(Buffer.byteLength(card.title, 'utf8')).toBeLessThanOrEqual(128);
    expect(Buffer.byteLength(card.body, 'utf8')).toBeLessThanOrEqual(512);
    expect(truncateUtf8Bytes('abc', 128)).toBe('abc');
  });
});
