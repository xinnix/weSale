<script setup lang="ts">
import type { ArticleDetail } from '@/api/article'
import { onLoad, onShareAppMessage } from '@dcloudio/uni-app'
import { ref } from 'vue'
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

onLoad(async (options) => {
  const id = options?.id as string | undefined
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

function formatDate(dateStr?: string) {
  if (!dateStr) return ''
  return dateStr.slice(0, 10).replace(/-/g, '.')
}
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
</style>
