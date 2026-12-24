import { FileTextOutlined, MessageOutlined } from '@ant-design/icons';
import { StandardTabbedPage } from '../../../shared/components';
import { ArticleListPage } from './ArticleListPage';
import { ArticleCommentListPage } from './ArticleCommentListPage';

/**
 * 资讯管理聚合页（/articles）：
 * 聚合资讯文章 / 评论管理 2 个 Tab。
 */
export function ArticlesHubPage() {
  return (
    <StandardTabbedPage
      title="资讯管理"
      subtitle="发布与管理品牌资讯文章，审核小程序端用户互动评论"
      tabs={[
        {
          key: 'articles',
          label: '资讯文章',
          icon: <FileTextOutlined />,
          permission: 'article:read',
          children: <ArticleListPage />,
        },
        {
          key: 'comments',
          label: '评论管理',
          icon: <MessageOutlined />,
          permission: 'article:read',
          children: <ArticleCommentListPage />,
        },
      ]}
    />
  );
}
