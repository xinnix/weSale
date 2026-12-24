import { MessageOutlined, QrcodeOutlined, TagOutlined } from '@ant-design/icons';
import { StandardTabbedPage } from '../../../shared/components';
import { LiveCodeListPage } from '../live-code';
import { WelcomeSettingsPage } from '../welcome-settings';
import { QrMaterialPage } from './QrMaterialPage';

/**
 * 获客码与物料聚合页（/live-codes）：
 * 聚合企微活码、加好友欢迎语与带参小程序物料码生成。
 */
export function GrowthMaterialsHubPage() {
  return (
    <StandardTabbedPage
      title="获客码与物料"
      subtitle="配置企微获客活码与加好友欢迎语，按活动生成带参小程序码物料"
      tabs={[
        {
          key: 'wecom',
          label: '企微活码',
          icon: <QrcodeOutlined />,
          permission: 'livecode:read',
          children: <LiveCodeListPage />,
        },
        {
          key: 'welcome',
          label: '加好友欢迎语',
          icon: <MessageOutlined />,
          permission: 'livecode:read',
          children: <WelcomeSettingsPage />,
        },
        {
          key: 'material',
          label: '小程序物料',
          icon: <TagOutlined />,
          permission: 'material:read',
          children: <QrMaterialPage />,
        },
      ]}
    />
  );
}
