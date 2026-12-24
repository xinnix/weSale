import { MessageOutlined, SoundOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { StandardTabbedPage } from '../../../shared/components';
import { NotifyRecordListPage } from './NotifyRecordListPage';
import { WecomEventListPage, WecomMessageListPage } from '../../wecom';

/**
 * 消息与通知日志聚合页（/notify/records）：
 * 聚合员工企微应用通知推送记录、企微回调事件记录与企微收发消息记录 3 个 Tab。
 */
export function NotifyLogsHubPage() {
  return (
    <StandardTabbedPage
      title="消息与通知日志"
      subtitle="追踪员工企微应用消息投递状态并支持单条重试，排查企业微信回调事件与原始消息"
      tabs={[
        {
          key: 'notify',
          label: '通知推送记录',
          icon: <SoundOutlined />,
          permission: 'notify:read',
          children: <NotifyRecordListPage />,
        },
        {
          key: 'events',
          label: '企微事件记录',
          icon: <ThunderboltOutlined />,
          permission: 'event:read',
          children: <WecomEventListPage />,
        },
        {
          key: 'messages',
          label: '企微消息记录',
          icon: <MessageOutlined />,
          permission: 'event:read',
          children: <WecomMessageListPage />,
        },
      ]}
    />
  );
}
