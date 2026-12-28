import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../../../test/render';

const authState = vi.hoisted(() => ({
  user: { roles: [] as { slug: string }[], permissions: [] as string[] },
}));

vi.mock('../../../shared/auth', () => ({
  useAuth: () => ({ user: authState.user }),
}));

vi.mock('./ProductListPage', () => ({
  ProductListPage: () => <div>商品列表内容</div>,
}));
vi.mock('./ProductCategoryListPage', () => ({
  ProductCategoryListPage: () => <div>分类管理内容</div>,
}));
vi.mock('./InventoryListPage', () => ({
  InventoryListPage: () => <div>库存管理内容</div>,
}));

import { ProductsHubPage } from './ProductsHubPage';

describe('ProductsHubPage 库存管理 Tab', () => {
  it('无 inventory:read 权限时不显示库存管理 Tab', () => {
    authState.user = { roles: [], permissions: ['product:read'] };
    renderWithProviders(<ProductsHubPage />, { route: '/products' });

    expect(screen.getByRole('tab', { name: /商品列表/ })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /库存管理/ })).not.toBeInTheDocument();
    expect(screen.getByText('商品列表内容')).toBeInTheDocument();
  });

  it('有 inventory:read 权限可见并可经 URL ?tab=inventory 直达库存管理', () => {
    authState.user = { roles: [], permissions: ['inventory:read'] };
    renderWithProviders(<ProductsHubPage />, { route: '/products?tab=inventory' });

    expect(screen.getByRole('tab', { name: /库存管理/ })).toBeInTheDocument();
    expect(screen.getByText('库存管理内容')).toBeInTheDocument();
  });

  it('super_admin 可见全部 3 个 Tab', () => {
    authState.user = { roles: [{ slug: 'super_admin' }], permissions: [] };
    renderWithProviders(<ProductsHubPage />, { route: '/products' });

    for (const name of ['商品列表', '分类管理', '库存管理']) {
      expect(screen.getByRole('tab', { name: new RegExp(name) })).toBeInTheDocument();
    }
  });
});
