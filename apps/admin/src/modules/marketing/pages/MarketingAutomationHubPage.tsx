import { FieldTimeOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { StandardTabbedPage } from '../../../shared/components';
import { MarketingStrategyListPage } from './MarketingStrategyListPage';
import { MarketingRunListPage } from './MarketingRunListPage';

/**
 * 营销自动化聚合页（/marketing-strategies）：
 * 聚合营销策略 / 营销记录 2 个 Tab。
 */
export function MarketingAutomationHubPage() {
  return (
    <StandardTabbedPage
      title="营销自动化"
      subtitle="配置事件驱动营销策略，追踪策略自动触发与执行记录"
      tabs={[
        {
          key: 'strategies',
          label: '营销策略',
          icon: <ThunderboltOutlined />,
          permission: 'marketingStrategy:read',
          children: <MarketingStrategyListPage />,
        },
        {
          key: 'runs',
          label: '营销记录',
          icon: <FieldTimeOutlined />,
          permission: 'marketingRun:read',
          children: <MarketingRunListPage />,
        },
      ]}
    />
  );
}
