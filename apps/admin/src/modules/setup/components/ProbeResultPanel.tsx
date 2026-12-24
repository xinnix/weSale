import { Alert, Space, Tag, Typography } from 'antd';
import type { SetupProbeResult, SetupWizardView } from '@wesale/shared';
import { SETUP_WIZARD_COMPOSED } from '../../../shared/config/adminConfig';
import { formatDateTime, getProbeLabel } from '../constants';

interface Props {
  result: SetupProbeResult;
  /** 探针刚由用户主动触发（非缓存） */
  fresh?: boolean;
  /** 可选：组合后的向导（提供扩展错误提示/标签） */
  wizard?: SetupWizardView;
}

const DETAIL_LABELS: Record<string, string> = {
  appId: 'AppID',
  payMode: '支付模式',
  configured: '已配置',
  ok: '校验通过',
  rootDeptId: '根部门 ID',
  departmentCount: '部门数',
  sampleDepartments: '部门样例',
  configName: '配置名',
  host: '接入地址',
  count: '数量',
  models: '模型列表',
  configuredModel: '默认模型',
  model: '模型',
  reply: '回复样例',
};

const formatDetailValue = (v: unknown): string => {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? '是' : '否';
  if (Array.isArray(v)) return v.length > 0 ? v.slice(0, 10).join('、') : '—';
  return String(v);
};

/** 探针结果卡片：成功/失败 + 精准报错码与修复指引 + 通用明细 */
export const ProbeResultPanel = ({ result, fresh, wizard = SETUP_WIZARD_COMPOSED }: Props) => {
  const code = result.error?.code;
  const hint = result.error?.hint ?? wizard.getProbeErrorHint(code);
  const detail = result.detail ?? {};
  const genericEntries = Object.entries(detail).filter(([, v]) => v !== undefined);

  return (
    <Alert
      type={result.ok ? 'success' : 'error'}
      showIcon
      style={{ marginBottom: 10 }}
      message={
        <Space size={8} wrap>
          <Typography.Text strong>{getProbeLabel(result.probeKey, wizard)}</Typography.Text>
          <Tag color={result.ok ? 'success' : 'error'} style={{ marginInlineEnd: 0 }}>
            {result.ok ? '通过' : '失败'}
          </Tag>
          {fresh && (
            <Tag color="blue" style={{ marginInlineEnd: 0 }}>
              本次探测
            </Tag>
          )}
          <Typography.Text>{result.summary}</Typography.Text>
        </Space>
      }
      description={
        <div style={{ fontSize: 12 }}>
          <Typography.Text type="secondary">
            耗时 {result.durationMs}ms · {formatDateTime(result.checkedAt)}
            {result.cached ? ' · 命中缓存（5 分钟内且配置未变更）' : ''}
          </Typography.Text>

          {!result.ok && (code || hint) && (
            <div style={{ marginTop: 6 }}>
              {code && (
                <Tag color="red" style={{ marginInlineEnd: 6 }}>
                  {code}
                </Tag>
              )}
              {hint && <Typography.Text style={{ fontSize: 12 }}>修复指引：{hint}</Typography.Text>}
            </div>
          )}

          {genericEntries.length > 0 && (
            <div style={{ marginTop: 6 }}>
              {genericEntries.map(([k, v]) => (
                <span key={k} style={{ marginRight: 12 }}>
                  <Typography.Text type="secondary">{DETAIL_LABELS[k] ?? k}：</Typography.Text>
                  <Typography.Text>{formatDetailValue(v)}</Typography.Text>
                </span>
              ))}
            </div>
          )}
        </div>
      }
    />
  );
};
