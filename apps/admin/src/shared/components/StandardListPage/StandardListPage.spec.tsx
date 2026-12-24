import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Tag } from 'antd';
import { renderWithProviders } from '../../../test/render';
import { EmbeddedContext } from '../EmbeddedContext';
import { StandardListPage } from './StandardListPage';

const mocks = vi.hoisted(() => ({
  setFilters: vi.fn(),
  setCurrentPage: vi.fn(),
}));

vi.mock('@refinedev/core', () => ({
  useTable: () => ({
    tableQuery: {
      data: {
        data: [
          { id: '1', name: '记录一' },
          { id: '2', name: '记录二' },
        ],
        total: 2,
      },
      isLoading: false,
      refetch: vi.fn(),
    },
    currentPage: 1,
    setCurrentPage: mocks.setCurrentPage,
    pageSize: 10,
    setPageSize: vi.fn(),
    setFilters: mocks.setFilters,
  }),
  useCreate: () => ({ mutate: vi.fn() }),
  useUpdate: () => ({ mutate: vi.fn() }),
  useDelete: () => ({ mutate: vi.fn() }),
  useDeleteMany: () => ({ mutate: vi.fn() }),
}));

vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({
    user: { roles: [{ slug: 'super_admin' }], permissions: [] },
  }),
}));

const COLUMNS = [{ title: '名称', dataIndex: 'name', key: 'name' }];

describe('StandardListPage', () => {
  it('未配置批量操作时，不渲染左侧行多选复选框（消除只读列表 checkbox 噪音）', () => {
    const { container } = renderWithProviders(
      <StandardListPage resource="log" title="企微日志" columns={COLUMNS} hideCreateButton />,
    );
    expect(screen.getByRole('heading', { name: '企微日志' })).toBeInTheDocument();
    expect(screen.getByText('记录一')).toBeInTheDocument();
    expect(container.querySelectorAll('input[type="checkbox"]')).toHaveLength(0);
  });

  it('显式开启 enableBatchDelete 时才渲染行多选复选框', () => {
    const { container } = renderWithProviders(
      <StandardListPage
        resource="item"
        title="可批量删除列表"
        columns={COLUMNS}
        enableBatchDelete
        permissions={{ delete: 'item:delete' }}
      />,
    );
    expect(container.querySelectorAll('input[type="checkbox"]').length).toBeGreaterThan(0);
  });

  it('embedded=true 或处于 EmbeddedContext 中时不渲染重复大标题', () => {
    renderWithProviders(
      <EmbeddedContext.Provider value={true}>
        <StandardListPage resource="log" title="嵌入子列表" columns={COLUMNS} hideCreateButton />
      </EmbeddedContext.Provider>,
    );
    expect(screen.queryByRole('heading', { name: '嵌入子列表' })).not.toBeInTheDocument();
    expect(screen.getByText('记录一')).toBeInTheDocument();
  });

  it('formLayoutMode="drawer" 时点击新建弹出右侧抽屉，且支持 headerBadge 渲染', () => {
    const DummyForm = ({ layoutMode }: { layoutMode?: string }) => (
      <div>抽屉表单内容-{layoutMode}</div>
    );
    renderWithProviders(
      <StandardListPage
        resource="store"
        title="门店管理"
        headerBadge={<Tag color="purple">自营</Tag>}
        columns={COLUMNS}
        formComponent={DummyForm}
        formLayoutMode="drawer"
        formWidth={640}
      />,
    );

    expect(screen.getByText('自营')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /新\s*建/ }));
    expect(screen.getByText('新建门店管理')).toBeInTheDocument();
    expect(screen.getByText('抽屉表单内容-drawer')).toBeInTheDocument();
  });

  it('drawer 模式未传 formWidth 时默认宽 640，显式传入 formWidth 时优先', () => {
    const DummyForm = () => <div>抽屉表单</div>;
    const { unmount } = renderWithProviders(
      <StandardListPage
        resource="store"
        title="门店管理"
        columns={COLUMNS}
        formComponent={DummyForm}
        formLayoutMode="drawer"
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /新\s*建/ }));
    const wrapper = document.querySelector('.ant-drawer-content-wrapper') as HTMLElement;
    expect(wrapper.style.width).toBe('640px');
    unmount();

    renderWithProviders(
      <StandardListPage
        resource="store"
        title="门店管理"
        columns={COLUMNS}
        formComponent={DummyForm}
        formLayoutMode="drawer"
        formWidth={720}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /新\s*建/ }));
    const overrideWrapper = document.querySelector('.ant-drawer-content-wrapper') as HTMLElement;
    expect(overrideWrapper.style.width).toBe('720px');
  });

  it('默认使用 Modal 承载表单，并通过 PageHeader 渲染 headerSubtitle 与 headerBadge', () => {
    const DummyForm = ({ layoutMode }: { layoutMode?: string }) => <div>表单内容-{layoutMode}</div>;
    renderWithProviders(
      <StandardListPage
        resource="product"
        title="商品管理"
        headerSubtitle="统一维护商品资料"
        headerBadge={<Tag>自营</Tag>}
        columns={COLUMNS}
        formComponent={DummyForm}
      />,
    );

    expect(screen.getByRole('heading', { name: '商品管理' })).toBeInTheDocument();
    expect(screen.getByText('统一维护商品资料')).toBeInTheDocument();
    expect(screen.getByText('自营')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /新\s*建/ }));
    expect(screen.getByText('新建商品管理')).toBeInTheDocument();
    expect(screen.getByText('表单内容-modal')).toBeInTheDocument();
    expect(document.querySelector('.ant-modal')).toBeInTheDocument();
    expect(document.querySelector('.ant-drawer')).not.toBeInTheDocument();
  });

  it('嵌入模式下 headerBadge 展示在紧凑操作行左侧，且不渲染重复大标题', () => {
    renderWithProviders(
      <EmbeddedContext.Provider value={true}>
        <StandardListPage
          resource="log"
          title="嵌入子列表"
          headerBadge={<Tag>来源：中台</Tag>}
          columns={COLUMNS}
        />
      </EmbeddedContext.Provider>,
    );

    expect(screen.queryByRole('heading', { name: '嵌入子列表' })).not.toBeInTheDocument();
    expect(screen.getByText('来源：中台')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /新\s*建/ })).toBeInTheDocument();
  });

  it('筛选栏支持重置：清空搜索、filterValues 回到 defaultFilters 且页码回 1', async () => {
    renderWithProviders(
      <StandardListPage
        resource="order"
        title="订单管理"
        columns={COLUMNS}
        searchFields={[{ field: 'keyword', placeholder: '搜索订单号' }]}
        filterFields={[
          {
            field: 'status',
            type: 'select',
            placeholder: '筛选状态',
            options: [{ value: 'PAID', label: '已支付' }],
          },
        ]}
        defaultFilters={{ status: 'PAID' }}
      />,
    );

    // 仅命中默认筛选时视为无活跃筛选，不展示重置按钮
    expect(screen.queryByRole('button', { name: /重\s*置/ })).not.toBeInTheDocument();
    mocks.setFilters.mockClear();
    mocks.setCurrentPage.mockClear();

    const input = screen.getByPlaceholderText('搜索订单号');
    fireEvent.change(input, { target: { value: 'A001' } });
    expect(input).toHaveValue('A001');

    // 等待防抖搜索生效：filters 叠加搜索字段与默认筛选
    await waitFor(() => {
      expect(mocks.setFilters).toHaveBeenLastCalledWith([
        { field: 'keyword', operator: 'contains', value: 'A001' },
        { field: 'status', operator: 'eq', value: 'PAID' },
      ]);
    });

    const resetButton = await screen.findByRole('button', { name: /重\s*置/ });
    fireEvent.click(resetButton);

    expect(input).toHaveValue('');
    expect(screen.queryByRole('button', { name: /重\s*置/ })).not.toBeInTheDocument();
    expect(mocks.setCurrentPage).toHaveBeenCalledWith(1);
    await waitFor(() => {
      expect(mocks.setFilters).toHaveBeenLastCalledWith([
        { field: 'status', operator: 'eq', value: 'PAID' },
      ]);
    });
  });
});
