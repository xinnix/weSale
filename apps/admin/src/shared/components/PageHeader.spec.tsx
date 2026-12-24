import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { Tag } from 'antd';
import { renderWithProviders } from '../../test/render';
import { PageHeader } from './PageHeader';

describe('PageHeader', () => {
  it('渲染标题、徽标、副标题与右侧操作区', () => {
    renderWithProviders(
      <PageHeader
        title="门店管理"
        badge={<Tag>自营</Tag>}
        subtitle="管理全部门店信息"
        extra={<button type="button">新建门店</button>}
      />,
    );

    expect(screen.getByRole('heading', { name: '门店管理' })).toBeInTheDocument();
    expect(screen.getByText('自营')).toBeInTheDocument();
    expect(screen.getByText('管理全部门店信息')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '新建门店' })).toBeInTheDocument();
  });

  it('未传入副标题与操作区时仅渲染标题行', () => {
    renderWithProviders(<PageHeader title="商品管理" />);

    expect(screen.getByRole('heading', { name: '商品管理' })).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
