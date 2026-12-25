import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import type { SettingFieldView } from '@wesale/shared';
import { renderWithAntd } from '../../../test/render';
import { SettingGroupCard } from './SettingGroupCard';
import { SettingsContext, type SettingsContextValue } from './useSettings';
import type { GroupState } from '../types';

vi.mock('../../../shared/auth', () => ({
  useAuth: () => ({ user: { roles: [{ slug: 'super_admin' }], permissions: [] } }),
}));

const baseField = (overrides: Partial<SettingFieldView>): SettingFieldView => ({
  key: 'WX_APP_ID',
  label: 'AppID',
  type: 'text',
  isSecret: false,
  derivedOnly: false,
  isSet: false,
  source: 'none',
  ...overrides,
});

const createGroup = (fields: SettingFieldView[]): GroupState => ({
  key: 'aibot',
  label: '经营洞察机器人（企微智能机器人）',
  description: '机器人配置',
  domain: 'ai',
  kind: 'system',
  fields,
});

const settingsValue: SettingsContextValue = {
  groups: [],
  edits: {},
  loading: false,
  savingGroup: null,
  setEdit: vi.fn(),
  saveGroup: vi.fn(async () => {}),
  clearSetting: vi.fn(async () => {}),
  reload: vi.fn(async () => {}),
  publicOrigin: 'https://api.example.com',
};

const renderCard = (group: GroupState) =>
  renderWithAntd(
    <SettingsContext.Provider value={settingsValue}>
      <SettingGroupCard group={group} />
    </SettingsContext.Provider>,
  );

describe('SettingGroupCard 需重启 API 提示', () => {
  it('requiresRestart 字段渲染「需重启 API」标签与本组告警，普通字段不渲染', () => {
    const restartField = baseField({
      key: 'AIBOT_ENABLED',
      label: '启用长连接',
      type: 'boolean',
      defaultValue: 'false',
      requiresRestart: true,
    });
    const normalField = baseField({ key: 'AIBOT_DAILY_REPORT_CHATID', label: '经营日报推送目标' });
    renderCard(createGroup([restartField, normalField]));

    expect(screen.getByText('需重启 API')).toBeInTheDocument();
    expect(screen.getByText('本组含需重启 API 才生效的项')).toBeInTheDocument();
    expect(screen.getByText('启用长连接')).toBeInTheDocument();
  });

  it('无 requiresRestart 字段时不渲染重启告警', () => {
    renderCard(
      createGroup([baseField({ key: 'AIBOT_DAILY_REPORT_CHATID', label: '经营日报推送目标' })]),
    );
    expect(screen.queryByText('需重启 API')).not.toBeInTheDocument();
    expect(screen.queryByText('本组含需重启 API 才生效的项')).not.toBeInTheDocument();
  });
});
