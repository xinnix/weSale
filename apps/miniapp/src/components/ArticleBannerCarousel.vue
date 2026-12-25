<script setup lang="ts">
import type { ArticleListItem } from '@/api/article'

/**
 * 资讯头图轮播（展示类型 BANNER）：首页顶部头图位，父级负责挑取与空态。
 */
interface Props {
  articles: ArticleListItem[]
}

defineProps<Props>()
const emit = defineEmits<{
  select: [article: ArticleListItem]
}>()
</script>

<template>
  <view class="banner-wrap">
    <swiper
      class="banner-swiper"
      indicator-dots
      indicator-color="rgba(255, 255, 255, 0.55)"
      indicator-active-color="#ffffff"
      autoplay
      :interval="4500"
      :duration="400"
      circular
    >
      <swiper-item v-for="article in articles" :key="article.id">
        <view class="banner-slide" @tap="emit('select', article)">
          <image
            class="banner-cover"
            :src="article.coverImage || '/static/logo-mark.png'"
            mode="aspectFill"
          />
          <view class="banner-overlay">
            <view v-if="article.category || article.isPinned" class="banner-tag-row">
              <view v-if="article.category" class="banner-tag">
                <text class="banner-tag-text">{{ article.category }}</text>
              </view>
              <text v-if="article.isPinned" class="banner-pin">置顶</text>
            </view>
            <text class="banner-title">{{ article.title }}</text>
          </view>
        </view>
      </swiper-item>
    </swiper>
  </view>
</template>

<style lang="scss" scoped>
/* 头图轮播：沿用精选内容白卡材质（淡紫发丝线 + 轻投影），大图 + 底部渐变压字 */
.banner-wrap {
  margin: 28rpx 32rpx 0;
  border-radius: 24rpx;
  overflow: hidden;
  border: 1rpx solid rgba(210, 194, 232, 0.4);
  box-shadow: 0 16rpx 40rpx rgba(79, 61, 120, 0.07);
  background: #ffffff;
}

.banner-swiper {
  height: 320rpx;
  background: #ece9f2;
}

.banner-slide {
  position: relative;
  width: 100%;
  height: 100%;
  transition: opacity 0.2s ease;
}
.banner-slide:active {
  opacity: 0.9;
}

.banner-cover {
  width: 100%;
  height: 100%;
  display: block;
  background: #ece9f2;
}

.banner-overlay {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 64rpx 28rpx 24rpx;
  background: linear-gradient(180deg, rgba(42, 42, 46, 0) 0%, rgba(42, 42, 46, 0.66) 100%);
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.banner-tag-row {
  display: flex;
  align-items: center;
  gap: 12rpx;
}

.banner-tag {
  background: rgba(239, 232, 247, 0.94);
  border-radius: 12rpx;
  padding: 0 16rpx;
  line-height: 36rpx;
}
.banner-tag-text {
  font-size: 22rpx;
  font-weight: 500;
  color: #6e47b0;
}
.banner-pin {
  font-size: 22rpx;
  font-weight: 500;
  color: #ffffff;
}

.banner-title {
  display: -webkit-box;
  font-family: 'Noto Serif SC', Georgia, 'Songti SC', 'STSong', serif;
  font-size: 32rpx;
  font-weight: 400;
  line-height: 1.45;
  letter-spacing: 0.5rpx;
  color: #ffffff;
  overflow: hidden;
  text-overflow: ellipsis;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
</style>
