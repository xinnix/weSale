import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { Tag } from 'antd';
import { renderWithProviders } from '../../../test/render';
import { StandardDetailPage } from './StandardDetailPage';

const mockUser = vi.hoisted(() => ({
  current: {
    roles: [{ slug: 'operator' }],
    permissions: ['contact:read', 'order:read'],
  },
}));

vi.mock('../../auth', () => ({
  useAuth: () => ({ user: mockUser.current }),
}));

describe('StandardDetailPage（标准详情页壳层）', () => {
  it('渲染顶部摘要卡片、指标条与权限过滤后的 Tabs', () => {
    renderWithProviders(
      <StandardDetailPage
        title="旗舰门店"
        subtitle="上海市徐汇区"
        status={<Tag color="green">营业中</Tag>}
        originBadge={<Tag color="purple">自营</Tag>}
        metrics={[
          { key: 'staff', label: '在职员工', value: '5 / 6', suffix: '人' },
          { key: 'orders', label: '关联订单', value: 128, suffix: '单' },
        ]}
        tabs={[
          { key: 'overview', label: '基础档案', children: <div>概览正文</div> },
          {
            key: 'orders',
            label: '关联订单',
            count: 128,
            permission: 'order:read',
            children: <div>订单正文</div>,
          },
          {
            key: 'secret',
            label: '受限分页',
            permission: 'admin:secret',
            children: <div>无权可见</div>,
          },
        ]}
      />,
      { route: '/stores/s1' },
    );

    expect(screen.getByRole('heading', { name: '旗舰门店' })).toBeInTheDocument();
    expect(screen.getByText('上海市徐汇区')).toBeInTheDocument();
    expect(screen.getByText('营业中')).toBeInTheDocument();
    expect(screen.getByText('自营')).toBeInTheDocument();
    expect(screen.getByText('在职员工')).toBeInTheDocument();
    expect(screen.getByText('5 / 6')).toBeInTheDocument();
    expect(screen.getByText('概览正文')).toBeInTheDocument();

    // 权限过滤：有 order:read 可见，无 admin:secret 被裁剪
    expect(screen.getByRole('tab', { name: /关联订单/ })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /受限分页/ })).not.toBeInTheDocument();

    // 切换 Tab 展示对应内容
    fireEvent.click(screen.getByRole('tab', { name: /关联订单/ }));
    expect(screen.getByText('订单正文')).toBeInTheDocument();
  });

  it('URL ?tab= 指向无权或无效 Tab 时自动回退首个可见 Tab', () => {
    renderWithProviders(
      <StandardDetailPage
        title="测试详情"
        tabs={[
          { key: 'overview', label: '概览', children: <div>首个可见内容</div> },
          { key: 'secret', label: '受限', permission: 'admin:only', children: <div>不可见</div> },
        ]}
      />,
      { route: '/orders/o1?tab=secret' },
    );

    expect(screen.getByText('首个可见内容')).toBeInTheDocument();
    expect(screen.queryByText('不可见')).not.toBeInTheDocument();
  });

  it('notFound=true 时展示空态与返回按钮', () => {
    renderWithProviders(
      <StandardDetailPage title="详情" notFound notFoundDescription="记录档案不存在" />,
    );

    expect(screen.getByText('记录档案不存在')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /返回列表/ })).toBeInTheDocument();
  });
});
