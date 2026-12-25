import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../../../test/render';

vi.mock('@refinedev/core', () => ({
  useTable: () => ({
    tableQuery: {
      data: {
        data: [
          {
            id: '1',
            title: '头图文章',
            category: '活动',
            displayType: 'BANNER',
            status: 'PUBLISHED',
            isPinned: false,
            viewCount: 10,
            publishedAt: '2026-12-01T00:00:00Z',
            sort: 0,
          },
          {
            id: '2',
            title: '弹窗文章',
            displayType: 'POPUP',
            status: 'PUBLISHED',
            isPinned: false,
            viewCount: 20,
            sort: 1,
          },
          {
            id: '3',
            title: '存量文章',
            status: 'DRAFT',
            isPinned: false,
            viewCount: 0,
            sort: 2,
          },
        ],
        total: 3,
      },
      isLoading: false,
      refetch: vi.fn(),
    },
    currentPage: 1,
    setCurrentPage: vi.fn(),
    pageSize: 10,
    setPageSize: vi.fn(),
    setFilters: vi.fn(),
  }),
  useCreate: () => ({ mutate: vi.fn() }),
  useUpdate: () => ({ mutate: vi.fn() }),
  useDelete: () => ({ mutate: vi.fn() }),
  useDeleteMany: () => ({ mutate: vi.fn() }),
  useList: () => ({ result: { data: [] } }),
}));

vi.mock('../../../shared/auth/AuthContext', () => ({
  useAuth: () => ({
    user: { roles: [{ slug: 'super_admin' }], permissions: [] },
  }),
}));

import { ArticleListPage } from './ArticleListPage';

describe('ArticleListPage 展示类型', () => {
  it('列表渲染展示类型列：头图/弹窗/缺省普通，并提供展示类型筛选项', () => {
    renderWithProviders(<ArticleListPage />);

    expect(screen.getAllByText('展示类型').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('头图文章')).toBeInTheDocument();
    expect(screen.getByText('头图')).toBeInTheDocument();
    expect(screen.getByText('弹窗')).toBeInTheDocument();
    expect(screen.getByText('存量文章')).toBeInTheDocument();
    expect(screen.getAllByText('普通').length).toBeGreaterThanOrEqual(1);
  });
});
