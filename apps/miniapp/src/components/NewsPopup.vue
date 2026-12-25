<script setup lang="ts">
import { computed } from 'vue'

/**
 * 首页资讯弹窗：展示类型 POPUP 的资讯在首页弹出。
 * - 每日频控由父级 article-display 纯函数负责（关闭后记当天已关闭，跨天恢复）
 * - 遮罩/右上 ✕/「关闭」均 emit close；「查看详情」emit goToDetail 由父级关闭并跳转
 */
interface Props {
  article: {
    id: string
    title: string
    summary?: string
    coverImage?: string
    category?: string
    publishedAt?: string
  }
}

const props = defineProps<Props>()
const emit = defineEmits<{
  close: []
  goToDetail: [id: string]
}>()

const hasCover = computed(() => !!props.article.coverImage)

function handleClose() {
  emit('close')
}

function handleViewDetail() {
  emit('goToDetail', props.article.id)
}
</script>

<template>
  <view class="news-mask" @tap="handleClose">
    <view class="news-wrapper" @tap.stop>
      <view class="news-container">
        <!-- 封面图（有则 aspectFill 展示）；无封面用品牌淡紫渐变兜底 -->
        <view class="news-visual">
          <image v-if="hasCover" class="news-cover" :src="article.coverImage" mode="aspectFill" />
          <view v-else class="news-visual-fallback">
            <text class="news-visual-wordmark">如故 Remo · 资讯</text>
          </view>
          <view class="news-close" @tap="handleClose">
            <text class="news-close-icon">✕</text>
          </view>
        </view>

        <view class="news-body">
          <view v-if="article.category" class="news-category">
            <text class="news-category-text">{{ article.category }}</text>
          </view>
          <text class="news-title">{{ article.title }}</text>
          <text v-if="article.summary" class="news-summary">{{ article.summary }}</text>

          <view class="news-actions">
            <view class="news-btn-primary" @tap="handleViewDetail">
              <text class="news-btn-primary-text">查看详情</text>
            </view>
            <view class="news-btn-secondary" @tap="handleClose">
              <text class="news-btn-secondary-text">关闭</text>
            </view>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
/* 遮罩：居中浮层，并让出刘海/底部安全区 */
.news-mask {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.6);
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: env(safe-area-inset-top) 0 env(safe-area-inset-bottom);
  box-sizing: border-box;
}

.news-wrapper {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  padding: 0 32rpx;
  box-sizing: border-box;
}

.news-container {
  width: 600rpx;
  max-width: 86vw;
  max-height: 100%;
  background: #ffffff;
  border-radius: 24rpx;
  overflow: hidden;
  position: relative;
  box-shadow: 0 16rpx 40rpx rgba(42, 42, 46, 0.18);
  animation: news-fade-in 0.25s ease;
}

@keyframes news-fade-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.news-visual {
  position: relative;
  width: 100%;
  height: 300rpx;
  background: #efe8f7;
}

.news-cover {
  width: 100%;
  height: 100%;
  display: block;
}

/* 无封面兜底：品牌淡紫渐变 + 衬线字标 */
.news-visual-fallback {
  width: 100%;
  height: 100%;
  background: linear-gradient(135deg, #efe8f7 0%, #d9ccee 100%);
  display: flex;
  align-items: center;
  justify-content: center;
}
.news-visual-wordmark {
  font-family: 'Noto Serif SC', Georgia, 'Songti SC', 'STSong', serif;
  font-size: 32rpx;
  letter-spacing: 2rpx;
  color: #6e47b0;
}

.news-close {
  position: absolute;
  top: 20rpx;
  right: 20rpx;
  width: 52rpx;
  height: 52rpx;
  border-radius: 50%;
  background: rgba(28, 28, 34, 0.42);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10;
}
.news-close:active {
  opacity: 0.7;
}
.news-close-icon {
  color: #ffffff;
  font-size: 26rpx;
  font-weight: 600;
  line-height: 1;
}

.news-body {
  padding: 28rpx 32rpx 32rpx;
  display: flex;
  flex-direction: column;
}

.news-category {
  align-self: flex-start;
  background: #efe8f7;
  border-radius: 12rpx;
  padding: 0 16rpx;
  line-height: 36rpx;
  margin-bottom: 14rpx;
}
.news-category-text {
  font-size: 22rpx;
  font-weight: 500;
  color: #6e47b0;
}

.news-title {
  display: -webkit-box;
  font-family: 'Noto Serif SC', Georgia, 'Songti SC', 'STSong', serif;
  font-size: 34rpx;
  font-weight: 400;
  line-height: 1.45;
  letter-spacing: 0.5rpx;
  color: #2a2a2e;
  overflow: hidden;
  text-overflow: ellipsis;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.news-summary {
  display: -webkit-box;
  margin-top: 12rpx;
  font-size: 24rpx;
  line-height: 1.6;
  color: #8a8a92;
  overflow: hidden;
  text-overflow: ellipsis;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.news-actions {
  display: flex;
  gap: 16rpx;
  margin-top: 28rpx;
}

.news-btn-primary {
  flex: 1;
  height: 80rpx;
  border-radius: 999rpx;
  background: #1c1c22;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.2s ease;
}
.news-btn-primary:active {
  transform: scale(0.97);
}
.news-btn-primary-text {
  font-size: 28rpx;
  font-weight: 500;
  color: #ffffff;
  letter-spacing: 1rpx;
}

.news-btn-secondary {
  width: 168rpx;
  height: 80rpx;
  border-radius: 999rpx;
  background: #f6f5f8;
  display: flex;
  align-items: center;
  justify-content: center;
}
.news-btn-secondary:active {
  opacity: 0.7;
}
.news-btn-secondary-text {
  font-size: 28rpx;
  color: #5c5c64;
}
</style>
