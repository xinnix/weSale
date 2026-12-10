import { useCallback, useMemo, useState } from 'react';
import { App as AntApp, Button, Input, Modal, Space, Tag, Tooltip, Typography } from 'antd';
import type { ColumnType } from 'antd/es/table';
import dayjs from 'dayjs';
import { useInvalidate, useUpdate } from '@refinedev/core';
import { StandardListPage } from '../../../shared/components/StandardListPage';
import { getTrpcClient } from '../../../shared/trpc/trpcClient';
import {
  ArticleCommentAuthorTypeOptions,
  ArticleCommentStatusOptions,
} from '../../../shared/constants/enums';

/**
 * 评论管理（资讯互动，2026-12-10）：顾客评论 + 官方回复统一管理。
 * 列表走 article.comments 自定义过程（StandardListPage meta.method 契约），
 * 隐藏/恢复走 setCommentStatus（dataProvider update meta.method 同款），
 * 官方回复为独立过程（入参无 id），直调 tRPC 后手动 invalidate 列表。
 */

interface ArticleCommentRow {
  id: string;
  articleId: string;
  article?: { id: string; title: string } | null;
  authorType: 'USER' | 'ADMIN_OFFICIAL';
  authorName: string;
  content: string;
  status: 'VISIBLE' | 'HIDDEN';
  likesCount: number;
  createdAt: string;
  [key: string]: unknown;
}

const AUTHOR_TYPE_META: Record<string, { color: string; label: string }> = {
  USER: { color: 'blue', label: '顾客' },
  ADMIN_OFFICIAL: { color: 'gold', label: '官方' },
};

export function ArticleCommentListPage() {
  const { message: messageApi } = AntApp.useApp();
  const { mutate: updateComment } = useUpdate();
  const invalidate = useInvalidate();

  const [replyTarget, setReplyTarget] = useState<ArticleCommentRow | null>(null);
  const [replyContent, setReplyContent] = useState('');
  const [replySaving, setReplySaving] = useState(false);

  const refreshList = useCallback(() => {
    invalidate({ resource: 'article', invalidates: ['list'] });
  }, [invalidate]);

  const toggleStatus = useCallback(
    (row: ArticleCommentRow) => {
      const next = row.status === 'VISIBLE' ? 'HIDDEN' : 'VISIBLE';
      const label = next === 'HIDDEN' ? '隐藏' : '恢复显示';
      updateComment(
        {
          resource: 'article',
          id: row.id,
          meta: { method: 'setCommentStatus' },
          values: { status: next },
        },
        {
          onSuccess: () => {
            messageApi.success(`已${label}`);
            refreshList();
          },
          onError: (e) => messageApi.error(e instanceof Error ? e.message : `${label}失败`),
        },
      );
    },
    [updateComment, messageApi, refreshList],
  );

  const submitReply = useCallback(async () => {
    if (!replyContent.trim() || !replyTarget) return;
    setReplySaving(true);
    try {
      await getTrpcClient().article.officialReply.mutate({
        articleId: replyTarget.articleId,
        content: replyContent.trim(),
      });
      messageApi.success('官方回复已发布');
      setReplyTarget(null);
      setReplyContent('');
      refreshList();
    } catch (e) {
      messageApi.error(e instanceof Error ? e.message : '官方回复失败');
    } finally {
      setReplySaving(false);
    }
  }, [replyContent, replyTarget, messageApi, refreshList]);

  const columns: ColumnType<ArticleCommentRow>[] = useMemo(
    () => [
      {
        title: '文章',
        dataIndex: 'article',
        key: 'article',
        width: 180,
        ellipsis: true,
        render: (_: unknown, row) => row.article?.title || '-',
      },
      {
        title: '作者',
        dataIndex: 'authorName',
        key: 'authorName',
        width: 140,
        render: (_: unknown, row) => {
          const meta = AUTHOR_TYPE_META[row.authorType];
          return (
            <Space size={4}>
              <Tag color={meta?.color}>{meta?.label ?? row.authorType}</Tag>
              <span>{row.authorName}</span>
            </Space>
          );
        },
      },
      { title: '内容', dataIndex: 'content', key: 'content', ellipsis: true },
      {
        title: '状态',
        dataIndex: 'status',
        key: 'status',
        width: 90,
        render: (val: string) =>
          val === 'VISIBLE' ? <Tag color="success">显示中</Tag> : <Tag>已隐藏</Tag>,
      },
      { title: '点赞', dataIndex: 'likesCount', key: 'likesCount', width: 70 },
      {
        title: '时间',
        dataIndex: 'createdAt',
        key: 'createdAt',
        width: 150,
        render: (val: string) => (val ? dayjs(val).format('YYYY-MM-DD HH:mm') : '-'),
      },
    ],
    [],
  );

  return (
    <>
      <StandardListPage<ArticleCommentRow>
        resource="article"
        title="评论管理"
        meta={{ method: 'comments' }}
        columns={columns}
        searchFields={[{ field: 'search', placeholder: '搜内容/作者' }]}
        filterFields={[
          {
            field: 'articleId',
            type: 'select',
            resource: 'article',
            placeholder: '按文章筛选',
            width: 220,
          },
          {
            field: 'authorType',
            type: 'select',
            placeholder: '作者类型',
            options: [...ArticleCommentAuthorTypeOptions],
          },
          {
            field: 'status',
            type: 'select',
            placeholder: '状态',
            options: [...ArticleCommentStatusOptions],
          },
        ]}
        showDefaultRowActions={false}
        hideCreateButton
        renderRowActions={(row) => (
          <Space size="small">
            <Button size="small" type="link" onClick={() => toggleStatus(row)}>
              {row.status === 'VISIBLE' ? '隐藏' : '恢复'}
            </Button>
            {row.status === 'VISIBLE' && (
              <Tooltip title={`以「官方」身份回应本文（${row.article?.title ?? ''}）`}>
                <Button
                  size="small"
                  type="link"
                  onClick={() => {
                    setReplyTarget(row);
                    setReplyContent('');
                  }}
                >
                  官方回复
                </Button>
              </Tooltip>
            )}
          </Space>
        )}
      />
      <Modal
        title={replyTarget ? `官方回复（${replyTarget.article?.title ?? '该文章'}）` : '官方回复'}
        open={!!replyTarget}
        confirmLoading={replySaving}
        onOk={submitReply}
        onCancel={() => setReplyTarget(null)}
        okText="发布回复"
        okButtonProps={{ disabled: !replyContent.trim() }}
      >
        <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }}>
          以「官方」身份在评论区发布回复（金标标识展示），先发后审语义下发布即可见。
        </Typography.Paragraph>
        {replyTarget && (
          <Typography.Paragraph style={{ background: '#f5f5f5', padding: 8, borderRadius: 4 }}>
            回应：{replyTarget.authorName}：{replyTarget.content}
          </Typography.Paragraph>
        )}
        <Input.TextArea
          rows={4}
          maxLength={500}
          showCount
          placeholder="输入官方回复内容"
          value={replyContent}
          onChange={(e) => setReplyContent(e.target.value)}
        />
      </Modal>
    </>
  );
}
