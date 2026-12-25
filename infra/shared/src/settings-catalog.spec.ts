import { describe, expect, it } from 'vitest';
import { SETTING_GROUPS } from './settings-catalog';

describe('settings-catalog requiresRestart 元数据', () => {
  const groupOf = (key: string) => SETTING_GROUPS.find((g) => g.key === key)!;
  const fieldOf = (groupKey: string, fieldKey: string) =>
    groupOf(groupKey).fields.find((f) => f.key === fieldKey)!;

  it('AIBOT_* 仅标记长连接三字段为需重启，日报推送目标不标记', () => {
    const aibot = groupOf('aibot').fields;
    const restartKeys = aibot.filter((f) => f.requiresRestart).map((f) => f.key);
    expect(restartKeys.sort()).toEqual(
      ['AIBOT_ENABLED', 'WX_WORK_AIBOT_ID', 'WX_WORK_AIBOT_SECRET'].sort(),
    );
    expect(fieldOf('aibot', 'AIBOT_DAILY_REPORT_CHATID').requiresRestart).toBeUndefined();
  });

  it('全目录仅上述三项标记 requiresRestart', () => {
    const allRestartKeys = SETTING_GROUPS.flatMap((g) =>
      g.fields.filter((f) => f.requiresRestart).map((f) => `${g.key}.${f.key}`),
    );
    expect(allRestartKeys.sort()).toEqual(
      ['aibot.AIBOT_ENABLED', 'aibot.WX_WORK_AIBOT_ID', 'aibot.WX_WORK_AIBOT_SECRET'].sort(),
    );
  });
});
