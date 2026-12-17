<script setup lang="ts">
import type { ArticleComment, ArticleDetail } from '@/api/article'
import { onLoad, onShareAppMessage } from '@dcloudio/uni-app'
import { computed, ref } from 'vue'
import { articleApi } from '@/api/article'

definePage({
  style: {
    backgroundColor: '#F6F5F8',
    navigationStyle: 'custom',
  },
})

const article = ref<ArticleDetail | null>(null)
const loading = ref(true)

/** rich-text 不约束图片宽度，渲染前注入自适应样式 */
const renderedContent = ref('')

/** AI 总结（懒生成）：详情带缓存直接展示；无缓存首开自动触发一次，失败可重试 */
const summary = ref<ArticleDetail['aiSummary']>(null)
const summaryLoading = ref(false)
const summaryFailed = ref(false)

/** 评论区：公开只读；登录顾客可评论/点赞，未登录引导登录 */
const comments = ref<ArticleComment[]>([])
const commentsTotal = ref(0)
const commentsPage = ref(0)
const commentsTotalPages = ref(1)
const commentsLoading = ref(false)
const commentInput = ref('')
const submitting = ref(false)
const likedCommentIds = ref<Set<string>>(new Set())
const isLoggedIn = ref(false)

onLoad(async (options) => {
  const id = options?.id as string | undefined
  isLoggedIn.value = !!uni.getStorageSync('token')
  if (!id) {
    loading.value = false
    uni.showToast({ title: '文章不存在或已下架', icon: 'none' })
    return
  }
  try {
    const res = await articleApi.getById(id)
    article.value = res.data || null
    renderedContent.value = (article.value?.content || '').replace(
      /<img/g,
      '<img style="max-width:100%;height:auto;"',
    )
    summary.value = article.value?.aiSummary ?? null
    if (article.value) {
      loadComments(article.value.id)
      // 懒生成：无缓存首开自动触发（后端限流 + 失败不缓存，重试由用户点按）
      if (!summary.value) void loadSummary(article.value.id)
    }
  } catch (error) {
    console.error('加载文章失败:', error)
    uni.showToast({ title: '文章不存在或已下架', icon: 'none' })
  } finally {
    loading.value = false
  }
})

onShareAppMessage(() => {
  return {
    title: article.value?.title || '如故 Remo',
    path: article.value ? `/pages/article/detail?id=${article.value.id}` : '/pages/index',
  }
})

async function loadSummary(id: string) {
  if (summaryLoading.value) return
  summaryLoading.value = true
  summaryFailed.value = false
  try {
    const res = await articleApi.getSummary(id)
    summary.value = res.data || null
    if (!summary.value) summaryFailed.value = true
  } catch (error) {
    // 503/限流：不阻塞正文，显示重试入口
    summaryFailed.value = true
    console.error('AI 总结生成失败:', error)
  } finally {
    summaryLoading.value = false
  }
}

async function loadComments(id: string, page = 1) {
  commentsLoading.value = true
  try {
    const res = await articleApi.getComments(id, page)
    const list = res.data || []
    comments.value = page === 1 ? list : [...comments.value, ...list]
    commentsTotal.value = res.total || 0
    commentsPage.value = res.page || page
    commentsTotalPages.value = res.totalPages || 1
    // 首页数据里补「我已赞」标（本人刚发的评论带 myLiked）
    list.forEach((c) => {
      if (c.myLiked) {
        const ids = new Set(likedCommentIds.value)
        ids.add(c.id)
        likedCommentIds.value = ids
      }
    })
  } catch (error) {
    console.error('加载评论失败:', error)
  } finally {
    commentsLoading.value = false
  }
}

function loadMoreComments() {
  if (!article.value || commentsPage.value >= commentsTotalPages.value) return
  loadComments(article.value.id, commentsPage.value + 1)
}

/** 登录守卫：未登录跳登录页 */
function requireLogin(): boolean {
  if (!uni.getStorageSync('token')) {
    uni.navigateTo({ url: '/pages/login' })
    return false
  }
  return true
}

async function submitComment() {
  const content = commentInput.value.trim()
  if (!content) return
  if (!requireLogin()) return
  if (!article.value || submitting.value) return
  submitting.value = true
  try {
    const res = await articleApi.addComment(article.value.id, content)
    comments.value = [...comments.value, res.data]
    commentsTotal.value += 1
    commentInput.value = ''
    uni.showToast({ title: '评论已发布', icon: 'success' })
  } catch (error: any) {
    // 违禁词命中 422：message 带命中词提示，直接展示
    uni.showToast({ title: error?.message || '评论发布失败', icon: 'none' })
  } finally {
    submitting.value = false
  }
}

async function toggleLike(comment: ArticleComment) {
  if (!requireLogin()) return
  try {
    const res = await articleApi.toggleCommentLike(comment.id)
    comment.likesCount = res.data.likesCount
    const ids = new Set(likedCommentIds.value)
    if (res.data.liked) ids.add(comment.id)
    else ids.delete(comment.id)
    likedCommentIds.value = ids
  } catch (error: any) {
    uni.showToast({ title: error?.message || '操作失败', icon: 'none' })
  }
}

const isLiked = (comment: ArticleComment) => likedCommentIds.value.has(comment.id)

function isOfficial(comment: ArticleComment) {
  return comment.authorType === 'ADMIN_OFFICIAL'
}

function formatDate(dateStr?: string) {
  if (!dateStr) return ''
  return dateStr.slice(0, 10).replace(/-/g, '.')
}

function formatTime(dateStr?: string) {
  return dateStr ? dateStr.slice(0, 16).replace('T', ' ') : ''
}

const hasMoreComments = computed(() => commentsPage.value < commentsTotalPages.value)
</script>

<template>
  <view class="page-root">
    <AppNavBar />
    <view v-if="loading" class="py-20 text-center">
      <text class="text-sm text-on-surface-variant"> 加载中... </text>
    </view>

    <view v-else-if="!article" class="py-20 text-center">
      <text class="text-sm text-on-surface-variant"> 文章不存在或已下架 </text>
    </view>

    <view v-else class="article-body">
      <!-- 标题与 meta -->
      <view class="article-head px-4 pt-5">
        <text class="article-title block">{{ article.title }}</text>
        <view class="mt-3 flex flex-wrap items-center gap-2">
          <view v-if="article.category" class="category-tag">
            <text class="category-tag-text">{{ article.category }}</text>
          </view>
          <text class="article-meta">{{ formatDate(article.publishedAt) }}</text>
          <text v-if="article.viewCount" class="article-meta">{{ article.viewCount }} 阅读</text>
        </view>
      </view>

      <!-- 封面图 -->
      <image
        v-if="article.coverImage"
        class="article-cover mt-4 w-full"
        :src="article.coverImage"
        mode="aspectFill"
      />

      <!-- 正文 -->
      <view class="px-4 pb-4 pt-4">
        <rich-text class="article-content" :nodes="renderedContent" />
      </view>

      <!-- AI 总结（懒生成：失败降级不阻塞正文） -->
      <view v-if="summary || summaryLoading || summaryFailed" class="summary-card">
        <view class="summary-header">
          <text class="summary-title">AI 总结</text>
          <text class="summary-badge">AI</text>
        </view>
        <view v-if="summaryLoading && !summary" class="summary-empty">
          <text class="summary-empty-text">总结生成中...</text>
        </view>
        <template v-else-if="summary">
          <view v-for="(point, i) in summary.points" :key="i" class="summary-point">
            <text class="summary-point-dot">{{ i + 1 }}</text>
            <text class="summary-point-text">{{ point }}</text>
          </view>
          <view class="summary-takeaway">
            <text class="summary-takeaway-text">{{ summary.takeaway }}</text>
          </view>
          <text class="summary-disclaimer">内容由 AI 生成，仅供参考</text>
        </template>
        <view v-else-if="summaryFailed" class="summary-empty" @tap="loadSummary(article.id)">
          <text class="summary-empty-text">总结暂不可用，以原文为准</text>
          <text class="summary-retry">点击重试</text>
        </view>
      </view>

      <!-- 评论区（M5-N2） -->
      <view class="comment-section">
        <view class="comment-header">
          <text class="comment-title">评论 ({{ commentsTotal }})</text>
        </view>

        <view v-if="comments.length === 0 && !commentsLoading" class="comment-empty">
          <text class="comment-empty-text">暂无评论，来说两句吧～</text>
        </view>

        <view v-for="comment in comments" :key="comment.id" class="comment-item">
          <view class="comment-avatar" :class="{ 'comment-avatar-official': isOfficial(comment) }">
            <text class="comment-avatar-text">{{ comment.authorName.slice(0, 1) }}</text>
          </view>
          <view class="comment-main">
            <view class="comment-author-row">
              <text
                class="comment-author"
                :class="{ 'comment-author-official': isOfficial(comment) }"
              >
                {{ comment.authorName }}
              </text>
              <text v-if="isOfficial(comment)" class="comment-official-tag">官方</text>
            </view>
            <text class="comment-content">{{ comment.content }}</text>
            <view class="comment-footer">
              <text class="comment-time">{{ formatTime(comment.createdAt) }}</text>
              <view class="comment-like" @tap="toggleLike(comment)">
                <text
                  class="comment-like-icon"
                  :class="{ 'comment-like-active': isLiked(comment) }"
                >
                  {{ isLiked(comment) ? '♥' : '♡' }}
                </text>
                <text class="comment-like-count">{{
                  comment.likesCount > 0 ? comment.likesCount : '有帮助'
                }}</text>
              </view>
            </view>
          </view>
        </view>

        <view v-if="hasMoreComments" class="comment-more" @tap="loadMoreComments">
          <text class="comment-more-text">{{
            commentsLoading ? '加载中...' : '查看更多评论'
          }}</text>
        </view>

        <!-- 未登录引导 / 登录评论输入框 -->
        <view class="comment-editor">
          <template v-if="isLoggedIn">
            <input
              v-model="commentInput"
              class="comment-input"
              placeholder-class="comment-input-placeholder"
              placeholder="说说你的想法…"
              :maxlength="500"
              confirm-type="send"
              @confirm="submitComment"
            />
            <button
              class="comment-send"
              :disabled="submitting || !commentInput.trim()"
              @tap="submitComment"
            >
              发送
            </button>
          </template>
          <template v-else>
            <view class="comment-login-guide" @tap="requireLogin">
              <text class="comment-login-text">登录后即可评论</text>
              <text class="comment-login-btn">去登录</text>
            </view>
          </template>
        </view>
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.page-root {
  min-height: 100vh;
  background-color: #ffffff;
}

.article-title {
  font-size: 36rpx;
  font-weight: 600;
  color: #2a2a2e;
  line-height: 1.4;
}

.category-tag {
  background: rgba(110, 71, 176, 0.1);
  border-radius: 8rpx;
  padding: 4rpx 12rpx;
}

.category-tag-text {
  font-size: 22rpx;
  color: #6e47b0;
  font-weight: 600;
}

.article-meta {
  font-size: 22rpx;
  color: #5c5c64;
}

.article-cover {
  height: 380rpx;
}

/* 正文基础排版（Quill 的 ql-* class 在 rich-text 中会丢，靠标签默认样式 + 容器设置） */
.article-content {
  font-size: 28rpx;
  line-height: 1.6;
  color: #2a2a2e;
  word-break: break-all;
}

/* ---------- AI 总结（lilac 语义卡：AI/服务） ---------- */
.summary-card {
  margin: 8rpx 24rpx 24rpx;
  background: linear-gradient(180deg, #f4f0f9, #efe8f7);
  border: 1rpx solid rgba(210, 194, 232, 0.6);
  border-radius: 24rpx;
  padding: 24rpx;
}

.summary-header {
  display: flex;
  align-items: center;
  gap: 12rpx;
  margin-bottom: 16rpx;
}

.summary-title {
  font-family: Georgia, 'Noto Serif SC', 'Songti SC', 'STSong', serif;
  font-size: 28rpx;
  font-weight: 700;
  color: #2a2a2e;
}

.summary-badge {
  font-size: 20rpx;
  color: #6e47b0;
  border: 1rpx solid rgba(110, 71, 176, 0.4);
  border-radius: 999rpx;
  padding: 0 12rpx;
}

.summary-point {
  display: flex;
  align-items: flex-start;
  gap: 12rpx;
  margin-bottom: 12rpx;
}

.summary-point-dot {
  flex-shrink: 0;
  width: 32rpx;
  height: 32rpx;
  line-height: 32rpx;
  text-align: center;
  border-radius: 50%;
  background: rgba(110, 71, 176, 0.12);
  color: #6e47b0;
  font-size: 20rpx;
  font-weight: 600;
}

.summary-point-text {
  flex: 1;
  font-size: 26rpx;
  line-height: 1.6;
  color: #2a2a2e;
}

.summary-takeaway {
  margin-top: 8rpx;
  padding: 16rpx 20rpx;
  background: rgba(255, 255, 255, 0.72);
  border-radius: 16rpx;
}

.summary-takeaway-text {
  font-size: 26rpx;
  line-height: 1.6;
  color: #5c5c64;
  font-weight: 500;
}

.summary-disclaimer {
  display: block;
  margin-top: 12rpx;
  font-size: 20rpx;
  color: #8a8a92;
}

.summary-empty {
  padding: 8rpx 0;
  display: flex;
  align-items: center;
  gap: 16rpx;
}

.summary-empty-text {
  font-size: 24rpx;
  color: #5c5c64;
}

.summary-retry {
  font-size: 24rpx;
  font-weight: 600;
  color: #6e47b0;
}

/* ---------- 评论区 ---------- */
.comment-section {
  background-color: #f6f5f8;
  padding: 24rpx 24rpx 48rpx;
}

.comment-header {
  margin-bottom: 20rpx;
}

.comment-title {
  font-size: 30rpx;
  font-weight: 600;
  color: #2a2a2e;
}

.comment-empty {
  padding: 40rpx 0;
  text-align: center;
}

.comment-empty-text {
  font-size: 24rpx;
  color: #9a9aa2;
}

.comment-item {
  display: flex;
  background: #ffffff;
  border-radius: 16rpx;
  padding: 24rpx;
  margin-bottom: 16rpx;
}

.comment-avatar {
  width: 64rpx;
  height: 64rpx;
  border-radius: 50%;
  background: rgba(110, 71, 176, 0.12);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.comment-avatar-official {
  background: rgba(202, 138, 4, 0.15);
}

.comment-avatar-text {
  font-size: 26rpx;
  color: #6e47b0;
  font-weight: 600;
}

.comment-avatar-official .comment-avatar-text {
  color: #ca8a04;
}

.comment-main {
  flex: 1;
  margin-left: 16rpx;
  min-width: 0;
}

.comment-author-row {
  display: flex;
  align-items: center;
  gap: 8rpx;
}

.comment-author {
  font-size: 26rpx;
  font-weight: 600;
  color: #2a2a2e;
}

.comment-author-official {
  color: #ca8a04;
}

.comment-official-tag {
  font-size: 20rpx;
  color: #ca8a04;
  border: 1rpx solid rgba(202, 138, 4, 0.5);
  border-radius: 6rpx;
  padding: 0 8rpx;
}

.comment-subline {
  display: block;
  font-size: 20rpx;
  color: #9a9aa2;
  margin-top: 2rpx;
}

.comment-content {
  display: block;
  font-size: 26rpx;
  color: #2a2a2e;
  line-height: 1.5;
  margin-top: 8rpx;
  word-break: break-all;
}

.comment-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 12rpx;
}

.comment-time {
  font-size: 20rpx;
  color: #9a9aa2;
}

.comment-like {
  display: flex;
  align-items: center;
  gap: 6rpx;
  padding: 4rpx 8rpx;
}

.comment-like-icon {
  font-size: 26rpx;
  color: #9a9aa2;
}

.comment-like-active {
  color: #6e47b0;
}

.comment-like-count {
  font-size: 22rpx;
  color: #9a9aa2;
}

.comment-more {
  padding: 16rpx 0;
  text-align: center;
}

.comment-more-text {
  font-size: 24rpx;
  color: #6e47b0;
}

.comment-editor {
  display: flex;
  align-items: center;
  gap: 16rpx;
  margin-top: 8rpx;
}

.comment-input {
  flex: 1;
  height: 72rpx;
  background: #ffffff;
  border-radius: 36rpx;
  padding: 0 28rpx;
  font-size: 26rpx;
  /* 显式声明文字色：darkmode 下微信原生 input 默认文字随系统变白，浅色底上不可见 */
  color: #2a2a2e;
}

.comment-input-placeholder {
  color: #9a9aa2;
}

.comment-send {
  height: 72rpx;
  line-height: 72rpx;
  padding: 0 32rpx;
  background: #6e47b0;
  color: #ffffff;
  font-size: 26rpx;
  border-radius: 36rpx;

  &[disabled] {
    background: rgba(110, 71, 176, 0.4);
    color: rgba(255, 255, 255, 0.7);
  }
}

.comment-login-guide {
  flex: 1;
  height: 72rpx;
  background: #ffffff;
  border-radius: 36rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 28rpx;
}

.comment-login-text {
  font-size: 24rpx;
  color: #9a9aa2;
}

.comment-login-btn {
  font-size: 24rpx;
  color: #6e47b0;
  font-weight: 600;
}
</style>
