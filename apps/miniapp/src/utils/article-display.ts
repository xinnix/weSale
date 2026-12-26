/**
 * 资讯展示类型纯逻辑：头图轮播 / 普通列表 / 弹窗挑取与频控。
 * 展示类型三选一互斥：头图只进顶部头图位，弹窗只弹窗（不进列表），普通进列表。
 */
import type { ArticleDisplayType, ArticleListItem } from '@/api/article'

export const BANNER_LIMIT = 5

function typeOf(article: ArticleListItem): ArticleDisplayType {
  return article.displayType ?? 'NORMAL'
}

/** 顶部头图：仅 BANNER；置顶优先，最多 BANNER_LIMIT 条 */
export function pickBannerArticles(articles: ArticleListItem[]): ArticleListItem[] {
  const banners = articles.filter((a) => typeOf(a) === 'BANNER')
  const pinned = banners.filter((a) => a.isPinned)
  const normal = banners.filter((a) => !a.isPinned)
  return [...pinned, ...normal].slice(0, BANNER_LIMIT)
}

/** 资讯列表：仅 NORMAL（缺省 displayType 的旧数据按 NORMAL 处理） */
export function pickNormalArticles(articles: ArticleListItem[]): ArticleListItem[] {
  return articles.filter((a) => typeOf(a) === 'NORMAL')
}

/**
 * 弹窗当前文章：取第一条今天未被关闭过的 POPUP（按接口顺序；有效资讯由接口过滤）。
 * 允许多篇 POPUP 共存时按天依次展示：关闭一篇当天不再弹，同天可轮到下一篇。
 */
export function pickPopupArticle(articles: ArticleListItem[]): ArticleListItem | null {
  return articles.find((a) => typeOf(a) === 'POPUP' && !isArticlePopupDismissed(a.id)) ?? null
}

/** 本地日期紧凑串 yyyymmdd（弹窗频控跨天自然失效） */
function todayCompact(): string {
  const d = new Date()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}${month}${day}`
}

/** 弹窗频控 key：按文章 + 本地日期（跨天自然失效） */
export function articlePopupDismissedKey(articleId: string): string {
  return `article_popup_dismissed_${articleId}_${todayCompact()}`
}

/** 今天是否已关闭过该文章弹窗（storage 读失败按未关闭处理，宁可多弹一次） */
export function isArticlePopupDismissed(articleId: string): boolean {
  try {
    return uni.getStorageSync(articlePopupDismissedKey(articleId)) === true
  } catch {
    return false
  }
}

/** 记录今天已关闭该文章弹窗（storage 写失败静默） */
export function markArticlePopupDismissed(articleId: string): void {
  try {
    uni.setStorageSync(articlePopupDismissedKey(articleId), true)
  } catch {
    // 静默
  }
}
