/**
 * 资讯 API：文章公开只读 + AI 总结（复用 article 模块 REST 端点）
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

export const articleApi = {
  list: (limit = 20) => http.get<ArticleListItem[]>(API_ENDPOINTS.articles, { limit }),
  getById: (id: string) => http.get<ArticleDetail>(API_ENDPOINTS.articleDetail(id)),
  /** AI 总结懒生成（可选登录 + 限流；失败 503 不缓存） */
  getSummary: (id: string) => http.post<ArticleAiSummary>(API_ENDPOINTS.articleSummary(id)),
}
