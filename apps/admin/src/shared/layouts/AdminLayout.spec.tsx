import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { parseEnabledModules } from '@wesale/shared';
import { renderWithProviders } from '../../test/render';
import { AdminLayout } from './AdminLayout';

vi.mock('../auth', () => ({
  useAuth: () => ({
    user: {
      username: '测试超管',
      permissions: [],
      roles: [{ slug: 'super_admin' }],
    },
    logout: vi.fn(),
  }),
}));

describe('AdminLayout 壳层升级', () => {
  it('默认展示「商家工作台」、动态面包屑，且 weSale 底座默认开启全部通用模块', () => {
    renderWithProviders(
      <Routes>
        <Route path="/" element={<AdminLayout enabledModules={parseEnabledModules()} />}>
          <Route path="orders/:id" element={<div>订单详情内容</div>} />
        </Route>
      </Routes>,
      { route: '/orders/ord_1001' },
    );

    expect(screen.getByText('商家工作台')).toBeInTheDocument();

    // 动态面包屑：一级域 / 页面 / 详情上下文
    expect(screen.getAllByText('商品与交易').length).toBeGreaterThan(0);
    expect(screen.getAllByText('订单管理').length).toBeGreaterThan(0);
    expect(screen.getByText('订单详情')).toBeInTheDocument();

    // 默认开启可选模块：收银台与公域订单在当前展开的「商品与交易」组内均可见
    expect(screen.getByText('收银台')).toBeInTheDocument();
    expect(screen.getByText('公域订单')).toBeInTheDocument();
  });

  it('通过模块开关关闭 pos / externalOrder 时，即使 super_admin 也不在侧栏展示', () => {
    renderWithProviders(
      <Routes>
        <Route
          path="/"
          element={
            <AdminLayout enabledModules={parseEnabledModules(undefined, [], 'pos,externalOrder')} />
          }
        >
          <Route path="orders" element={<div>订单列表</div>} />
        </Route>
      </Routes>,
      { route: '/orders' },
    );

    expect(screen.queryByText('收银台')).not.toBeInTheDocument();
    expect(screen.queryByText('公域订单')).not.toBeInTheDocument();
    expect(screen.getAllByText('商品管理').length).toBeGreaterThan(0);
  });

  it('支持聚合页子 Tab 与 /settings 子路径动态面包屑', () => {
    const { unmount } = renderWithProviders(
      <Routes>
        <Route path="/" element={<AdminLayout enabledModules={parseEnabledModules()} />}>
          <Route path="points" element={<div>积分与等级</div>} />
        </Route>
      </Routes>,
      { route: '/points?tab=levels' },
    );

    expect(screen.getAllByText('客户与会员').length).toBeGreaterThan(0);
    expect(screen.getAllByText('积分与等级').length).toBeGreaterThan(0);
    expect(screen.getByText('会员等级')).toBeInTheDocument();
    unmount();

    renderWithProviders(
      <Routes>
        <Route path="/" element={<AdminLayout enabledModules={parseEnabledModules()} />}>
          <Route path="settings/ai" element={<div>AI 设置</div>} />
        </Route>
      </Routes>,
      { route: '/settings/ai' },
    );

    expect(screen.getAllByText('系统设置').length).toBeGreaterThan(0);
    expect(screen.getAllByText('平台参数').length).toBeGreaterThan(0);
    expect(screen.getByText('AI 参数与模型接入')).toBeInTheDocument();
  });

  it('支持注入组合后的 nav 覆盖菜单；带 from=setup 时显示返回初始化引导条', () => {
    renderWithProviders(
      <Routes>
        <Route
          path="/"
          element={
            <AdminLayout
              enabledModules={parseEnabledModules()}
              nav={[
                { key: '/dashboard', label: '工作台', icon: 'DashboardOutlined', permission: null },
                {
                  key: 'custom',
                  label: '行业扩展',
                  icon: 'RocketOutlined',
                  pages: [
                    {
                      key: '/custom-page',
                      label: '行业专属页',
                      icon: 'RocketOutlined',
                      permission: null,
                    },
                  ],
                },
              ]}
            />
          }
        >
          <Route path="custom-page" element={<div>行业页内容</div>} />
        </Route>
      </Routes>,
      { route: '/custom-page?from=setup' },
    );

    expect(screen.getAllByText('行业扩展').length).toBeGreaterThan(0);
    expect(screen.getAllByText('行业专属页').length).toBeGreaterThan(0);
    expect(screen.getByText('正在从初始化引导跳转处理')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '返回初始化引导' })).toBeInTheDocument();
    // 注入的 nav 生效后不再出现未注入的默认菜单项
    expect(screen.queryByText('经营分析')).not.toBeInTheDocument();
  });

  it('按 ⌘K 打开快速跳转命令面板', () => {
    renderWithProviders(
      <Routes>
        <Route path="/" element={<AdminLayout enabledModules={parseEnabledModules()} />}>
          <Route path="dashboard" element={<div>工作台内容</div>} />
        </Route>
      </Routes>,
      { route: '/dashboard' },
    );

    fireEvent.keyDown(window, { key: 'k', metaKey: true });
    expect(screen.getByPlaceholderText(/搜索页面/)).toBeInTheDocument();
  });
});
