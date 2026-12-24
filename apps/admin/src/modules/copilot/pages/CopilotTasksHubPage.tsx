import { useState } from 'react';
import { Segmented, Space, Typography } from 'antd';
import { FieldTimeOutlined, ScheduleOutlined } from '@ant-design/icons';
import { useSearchParams } from 'react-router-dom';
import { isSuperAdminUser } from '@wesale/shared';
import { StandardTabbedPage } from '../../../shared/components';
import { useAuth } from '../../../shared/auth';
import { CopilotTaskListPage } from '../tasks';
import { CopilotTaskRuleListPage } from '../task-rules/CopilotTaskRuleListPage';
import { ServiceScenariosPage } from '../../service-scenarios';

function TaskRulesTabContent() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const isSuper = isSuperAdminUser(user);
  const owned = user?.permissions ?? [];
  const canTaskRules = isSuper || owned.includes('copilottaskrule:read');
  const canScenarios = isSuper || owned.includes('serviceScenario:read');
  const initialView =
    searchParams.get('view') === 'scenarios' && canScenarios
      ? 'scenarios'
      : canTaskRules
        ? 'taskRules'
        : 'scenarios';
  const [subView, setSubView] = useState<'taskRules' | 'scenarios'>(initialView);

  return (
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      {canTaskRules && canScenarios && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Segmented
            value={subView}
            onChange={(v) => setSubView(v as 'taskRules' | 'scenarios')}
            options={[
              { label: '任务规则', value: 'taskRules' },
              { label: '服务场景与提醒文案', value: 'scenarios' },
            ]}
          />
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            统一维护自动派单触发规则与客户服务提醒文案模板
          </Typography.Text>
        </div>
      )}
      {subView === 'taskRules' && canTaskRules ? (
        <CopilotTaskRuleListPage />
      ) : (
        <ServiceScenariosPage />
      )}
    </Space>
  );
}

/**
 * 销售任务与场景聚合页（/copilot-tasks）：
 * 聚合销售任务 / 任务规则与服务场景 2 个 Tab。
 */
export function CopilotTasksHubPage() {
  return (
    <StandardTabbedPage
      title="销售任务与场景"
      subtitle="跟踪顾问复购与回访销售任务，并配置自动派单任务规则与服务提醒场景"
      tabs={[
        {
          key: 'tasks',
          label: '销售任务',
          icon: <FieldTimeOutlined />,
          permission: 'copilottask:read',
          children: <CopilotTaskListPage />,
        },
        {
          key: 'rules',
          label: '任务规则与服务场景',
          icon: <ScheduleOutlined />,
          permission: ['copilottaskrule:read', 'serviceScenario:read'],
          children: <TaskRulesTabContent />,
        },
      ]}
    />
  );
}
