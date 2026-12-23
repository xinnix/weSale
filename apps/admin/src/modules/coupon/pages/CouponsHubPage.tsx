import { AuditOutlined, CreditCardOutlined } from '@ant-design/icons';
import { StandardTabbedPage } from '../../../shared/components';
import { CouponTemplateListPage } from './CouponTemplateListPage';
import { CouponRecordListPage } from './CouponRecordListPage';

/**
 * 兑换卡中心聚合页（/coupon-templates）：
 * 聚合兑换卡模板管理与发卡记录。
 */
export function CouponsHubPage() {
  return (
    <StandardTabbedPage
      title="兑换卡中心"
      subtitle="统一管理兑换卡模板配置，追踪发放、领取与核销流水"
      tabs={[
        {
          key: 'templates',
          label: '兑换卡模板',
          icon: <CreditCardOutlined />,
          permission: 'coupon:read',
          children: <CouponTemplateListPage />,
        },
        {
          key: 'records',
          label: '发卡记录',
          icon: <AuditOutlined />,
          permission: 'coupon:read',
          children: <CouponRecordListPage />,
        },
      ]}
    />
  );
}
