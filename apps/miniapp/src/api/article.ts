/**
 * 资讯 API：文章公开只读 + 评论互动 + AI 总结（复用 article 模块 REST 端点）
 */
import { API_ENDPOINTS } from '@/config/api'
import { http } from '@/utils/http'

export interface ArticleListItem {
  id: string
  title: string
  summary?: string
  coverImage?: string
  category?: string
  isPinned: boolean
  publishedAt?: string
  viewCount?: number
}

export interface ArticleDetail extends ArticleListItem {
  content: string
  /** AI 总结缓存（三要点 + takeaway）；null = 未生成，调 summary 懒生成 */
  aiSummary?: ArticleAiSummary | null
}

/** AI 总结缓存结构（articles.aiSummary）；免责条由前端渲染 */
export interface ArticleAiSummary {
  points: string[]
  takeaway: string
  generatedAt: string
  model?: string
}

/** 评论作者类型：顾客/官方回复（金标展示） */
export type ArticleCommentAuthorType = 'USER' | 'ADMIN_OFFICIAL'

export interface ArticleComment {
  id: string
  authorType: ArticleCommentAuthorType
  authorName: string
  content: string
  likesCount: number
  createdAt: string
  /** 仅「我」刚发出的评论返回，公开列表无此字段 */
  myLiked?: boolean
}

export interface ArticleCommentPage {
  data: ArticleComment[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export const articleApi = {
  list: (limit = 20) => http.get<ArticleListItem[]>(API_ENDPOINTS.articles, { limit }),
  getById: (id: string) => http.get<ArticleDetail>(API_ENDPOINTS.articleDetail(id)),
  /** 公开评论列表（未登录可读） */
  getComments: (id: string, page = 1, pageSize = 20) =>
    http.get<ArticleComment[]>(API_ENDPOINTS.articleComments(id), { page, pageSize }),
  /** 顾客评论（需登录；违禁词命中 422，message 带命中词提示） */
  addComment: (id: string, content: string) =>
    http.post<ArticleComment>(API_ENDPOINTS.articleComments(id), { content }),
  /** 顾客点赞开关（需登录；已赞再调 = 取消） */
  toggleCommentLike: (commentId: string) =>
    http.post<{ liked: boolean; likesCount: number }>(API_ENDPOINTS.articleCommentLike(commentId)),
  /** AI 总结懒生成（可选登录 + 限流；失败 503 不缓存） */
  getSummary: (id: string) => http.post<ArticleAiSummary>(API_ENDPOINTS.articleSummary(id)),
}
