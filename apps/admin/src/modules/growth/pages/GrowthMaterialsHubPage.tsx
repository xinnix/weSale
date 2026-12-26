import { LinkOutlined, MessageOutlined, QrcodeOutlined, TagOutlined } from '@ant-design/icons';
import { StandardTabbedPage } from '../../../shared/components';
import { AcquisitionLinkListPage } from '../acquisition-link';
import { LiveCodeListPage } from '../live-code';
import { WelcomeSettingsPage } from '../welcome-settings';
import { QrMaterialPage } from './QrMaterialPage';

/**
 * 获客码与物料聚合页（/live-codes）：
 * 聚合企微活码、加好友欢迎语、带参小程序物料码与企微获客助手获客链接。
 */
export function GrowthMaterialsHubPage() {
  return (
    <StandardTabbedPage
      title="获客码与物料"
      subtitle="配置企微获客活码、加好友欢迎语与获客链接，按活动生成带参小程序码物料"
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
        {
          key: 'acquisition',
          label: '获客链接',
          icon: <LinkOutlined />,
          permission: 'acquisitionlink:read',
          children: <AcquisitionLinkListPage />,
        },
      ]}
    />
  );
}
