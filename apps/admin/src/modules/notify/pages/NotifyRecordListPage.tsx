import { useState } from 'react';
import {
  App as AntApp,
  Button,
  Form,
  Input,
  Modal,
  Popconfirm,
  Space,
  Tag,
  Typography,
} from 'antd';
import type { ColumnType } from 'antd/es/table';
import { StandardListPage } from '../../../shared/components/StandardListPage';
import { PermissionGuard } from '../../../shared/components/PermissionGuard';
import { useIsEmbedded } from '../../../shared/components';
import { getTrpcClient } from '../../../shared/trpc/trpcClient';
import type { LooseValue } from '../../../types/api';

interface NotificationRecord {
  id: string;
  bizType: string;
  channel: string;
  recipientType: string;
  recipientId: string;
  wecomUserid: string | null;
  title: string;
  body: string;
  linkAppid: string | null;
  linkPage: string | null;
  status: 'PENDING' | 'SENT' | 'SKIPPED' | 'FAILED' | 'READ';
  /** 卡片被拒后降级纯文本已发送（error 带 FALLBACK_TEXT 前缀），重试可重发卡片 */
  degradedToText?: boolean;
  retryCount: number;
  error: string | null;
  sentAt: string | null;
  createdAt: string;
  [key: string]: unknown;
}

const STATUS_META: Record<NotificationRecord['status'], { color: string; label: string }> = {
  PENDING: { color: 'processing', label: '待发送' },
  SENT: { color: 'success', label: '已发送' },
  SKIPPED: { color: 'default', label: '已跳过' },
  FAILED: { color: 'error', label: '失败' },
  READ: { color: 'blue', label: '已读' },
};

const BIZ_TYPE_OPTIONS = [
  { value: 'STAFF.CONTENT_TASK_ASSIGNED', label: '内容任务派发通知' },
  { value: 'STAFF.KF_ESCALATION', label: '客服升级通知' },
  { value: 'ACQUISITION.QUOTA_ALERT', label: '获客助手额度告警' },
  { value: 'ACQUISITION.LINK_ALERT', label: '获客链接告警' },
];

function fmtTime(v: string | null): string {
  if (!v) return '—';
  return new Date(v).toLocaleString('zh-CN');
}

function errorSummary(v: string | null): string {
  if (!v) return '—';
  return v.length > 80 ? `${v.slice(0, 80)}…` : v;
}

/**
 * 通知推送记录（2026-12-22 通知中心 P0）：
 * 列员工外发通知的投递记录（状态/企微 userid/错误），FAILED/SKIPPED 支持单条重试；
 * 顶部「测试发送」给指定企微成员发一条测试卡片（真机验证卡片形态，不落库）。
 */
export function NotifyRecordListPage() {
  const embedded = useIsEmbedded();
  const { message } = AntApp.useApp();
  const [reloading, setReloading] = useState(0);
  const [retrying, setRetrying] = useState<string | null>(null);
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testForm] = Form.useForm();

  const retry = async (record: NotificationRecord) => {
    setRetrying(record.id);
    try {
      const res = (await (getTrpcClient() as LooseValue).notify.retry.mutate({
        id: record.id,
      })) as NotificationRecord;
      const meta = STATUS_META[res.status];
      if (res.status === 'SENT' && !res.degradedToText) {
        void message.success('已重新发送成功');
      } else if (res.status === 'SENT') {
        void message.warning(`已重新发送，但仍降级为纯文本${res.error ? `（${res.error}）` : ''}`);
      } else {
        void message.warning(
          `重试结果：${meta?.label ?? res.status}${res.error ? `（${res.error}）` : ''}`,
        );
      }
      setReloading((n) => n + 1);
    } catch (e) {
      void message.error(e instanceof Error ? e.message : '重试失败');
    } finally {
      setRetrying(null);
    }
  };

  const submitTestSend = async () => {
    let values: LooseValue;
    try {
      values = await testForm.validateFields();
    } catch {
      return;
    }
    setTesting(true);
    try {
      const res = (await (getTrpcClient() as LooseValue).notify.testSend.mutate({
        wecomUserid: values.wecomUserid,
        title: values.title || undefined,
        body: values.body || undefined,
        url: values.url || undefined,
      })) as { status: string; error?: string };
      if (res.status === 'SENT') {
        void message.success('测试通知已发送');
        setTestModalOpen(false);
        testForm.resetFields();
      } else {
        void message.warning(`发送结果：${res.status}${res.error ? `（${res.error}）` : ''}`);
      }
    } catch (e) {
      void message.error(e instanceof Error ? e.message : '测试发送失败');
    } finally {
      setTesting(false);
    }
  };

  const columns: ColumnType<NotificationRecord>[] = [
    {
      title: '时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 160,
      render: fmtTime,
    },
    {
      title: '通知类型',
      dataIndex: 'bizType',
      key: 'bizType',
      width: 210,
      render: (v: string) => <Typography.Text code>{v}</Typography.Text>,
    },
    {
      title: '接收人',
      key: 'recipient',
      width: 180,
      render: (_: unknown, record) => (
        <div style={{ fontSize: 12 }}>
          <div>
            {record.recipientType} · {record.recipientId}
          </div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {record.wecomUserid ?? '无企微 userid'}
          </Typography.Text>
        </div>
      ),
    },
    {
      title: '内容',
      key: 'content',
      ellipsis: true,
      render: (_: unknown, record) => (
        <div>
          <div>{record.title}</div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {record.body}
          </Typography.Text>
        </div>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (v: NotificationRecord['status'], record) => (
        <div>
          <Tag color={record.degradedToText ? 'warning' : STATUS_META[v]?.color}>
            {record.degradedToText ? '已发送（降级文本）' : (STATUS_META[v]?.label ?? v)}
          </Tag>
          {record.retryCount > 0 && (
            <div style={{ fontSize: 11, color: '#999' }}>重试 {record.retryCount} 次</div>
          )}
        </div>
      ),
    },
    {
      title: '错误',
      dataIndex: 'error',
      key: 'error',
      width: 180,
      ellipsis: true,
      render: errorSummary,
    },
    {
      title: '发送时间',
      dataIndex: 'sentAt',
      key: 'sentAt',
      width: 160,
      render: fmtTime,
    },
  ];

  return (
    <>
      <StandardListPage<NotificationRecord>
        key={reloading}
        resource="notify"
        title="通知推送记录"
        columns={columns}
        hideCreateButton
        meta={{ method: 'list' }}
        searchFields={[{ field: 'wecomUserid', placeholder: '企微 userid' }]}
        filterFields={[
          {
            field: 'status',
            type: 'select',
            placeholder: '状态',
            width: 110,
            options: (Object.keys(STATUS_META) as NotificationRecord['status'][]).map((key) => ({
              value: key,
              label: STATUS_META[key].label,
            })),
          },
          {
            field: 'bizType',
            type: 'select',
            placeholder: '通知类型',
            width: 180,
            options: BIZ_TYPE_OPTIONS,
          },
        ]}
        renderHeader={() => (
          <div
            style={{
              marginBottom: 16,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: embedded ? 'center' : 'flex-start',
              gap: 12,
            }}
          >
            <div>
              {!embedded && (
                <Typography.Title level={4} style={{ margin: 0 }}>
                  通知推送记录
                </Typography.Title>
              )}
              <Typography.Text type="secondary">
                员工企微应用消息投递记录；失败/跳过/降级文本的记录可单条重试，发送失败的记录每 5
                分钟自动重试（最多 3 次）。
              </Typography.Text>
            </div>
            <PermissionGuard permission="notify:update">
              <Button onClick={() => setTestModalOpen(true)}>测试发送</Button>
            </PermissionGuard>
          </div>
        )}
        renderRowActions={(record) =>
          record.status === 'FAILED' ||
          record.status === 'SKIPPED' ||
          (record.status === 'SENT' && record.degradedToText) ? (
            <PermissionGuard permission="notify:update">
              <Popconfirm title="确定重新发送这条通知？" onConfirm={() => void retry(record)}>
                <Button type="link" size="small" loading={retrying === record.id}>
                  重试
                </Button>
              </Popconfirm>
            </PermissionGuard>
          ) : null
        }
      />
      <Modal
        title="测试发送通知"
        open={testModalOpen}
        onOk={() => void submitTestSend()}
        onCancel={() => setTestModalOpen(false)}
        confirmLoading={testing}
        destroyOnHidden
      >
        <Form form={testForm} layout="vertical">
          <Form.Item
            name="wecomUserid"
            label="企微成员 UserID"
            rules={[{ required: true, message: '请输入企微成员 UserID' }]}
          >
            <Input placeholder="如 zhangxl" maxLength={64} />
          </Form.Item>
          <Form.Item name="title" label="标题（可选）">
            <Input placeholder="通知测试" maxLength={100} />
          </Form.Item>
          <Form.Item name="body" label="正文（可选）">
            <Input.TextArea rows={2} placeholder="这是一条通知测试消息，点击查看" maxLength={500} />
          </Form.Item>
          <Form.Item name="url" label="跳转 URL（可选，留空用侧边栏 H5 地址；无则发纯文本）">
            <Input placeholder="https://..." maxLength={500} />
          </Form.Item>
        </Form>
        <Space direction="vertical" size={0}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            测试发送不落通知记录，仅用于真机验证卡片渲染与跳转。
          </Typography.Text>
        </Space>
      </Modal>
    </>
  );
}
