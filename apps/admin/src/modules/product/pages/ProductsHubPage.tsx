import { ShoppingOutlined, TagsOutlined } from '@ant-design/icons';
import { StandardTabbedPage } from '../../../shared/components';
import { ProductListPage } from './ProductListPage';
import { ProductCategoryListPage } from './ProductCategoryListPage';

/**
 * 商品管理聚合页（/products）：
 * 聚合商城商品列表与商品分类管理 2 个 Tab。
 */
export function ProductsHubPage() {
  return (
    <StandardTabbedPage
      title="商品管理"
      subtitle="维护商城商品与商品分类"
      tabs={[
        {
          key: 'products',
          label: '商品列表',
          icon: <ShoppingOutlined />,
          permission: 'product:read',
          children: <ProductListPage />,
        },
        {
          key: 'categories',
          label: '分类管理',
          icon: <TagsOutlined />,
          permission: 'productCategory:read',
          children: <ProductCategoryListPage />,
        },
      ]}
    />
  );
}
