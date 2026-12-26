<script setup lang="ts">
import type { ArticleListItem } from '@/api/article'
import type { MallProduct, MallRecommendProduct } from '@/api/mall'
import type { ServiceSummary } from '@/api/serviceDesk'
import { onPullDownRefresh, onShow } from '@dcloudio/uni-app'
import { computed, onMounted, ref } from 'vue'
import { articleApi } from '@/api/article'
import { formatPrice, productApi } from '@/api/mall'
import { serviceDeskApi } from '@/api/serviceDesk'
import AiServiceDeskCard from '@/components/AiServiceDeskCard.vue'
import ArticleBannerCarousel from '@/components/ArticleBannerCarousel.vue'
import NewsPopup from '@/components/NewsPopup.vue'
import {
  markArticlePopupDismissed,
  pickBannerArticles,
  pickNormalArticles,
  pickPopupArticle,
} from '@/utils/article-display'

definePage({
  type: 'home',
  layout: 'default',
  style: {
    enablePullDownRefresh: true,
    backgroundColor: '#F6F5F8',
  },
})

const statusBarHeight = ref(0)
const isLoggedIn = ref(false)
const serviceSummary = ref<ServiceSummary | null>(null)
const serviceSummaryLoading = ref(false)
/** 区块加载失败标记：失败显示可重试错误行，而不是让区块凭空消失 */
const articlesError = ref(false)
const productsError = ref(false)
const articles = ref<ArticleListItem[]>([])
const recommendProducts = ref<MallRecommendProduct[]>([])
const userInfo = ref<{ nickname?: string; avatar?: string; username?: string }>({})

/** 头图轮播：仅展示类型 BANNER 的资讯（置顶优先，最多 5 条） */
const bannerArticles = computed(() => pickBannerArticles(articles.value))
/** 精选内容列表：仅普通资讯（BANNER 进头图位、POPUP 走弹窗，不重复进列表） */
const normalArticles = computed(() => pickNormalArticles(articles.value))
const pinnedArticle = computed(() => normalArticles.value[0])
const listArticles = computed(() => normalArticles.value.slice(1))
/** 本次进入首页待展示的资讯弹窗（displayType=POPUP 且今天未关闭过） */
const articlePopup = ref<ArticleListItem | null>(null)
/** 昵称优先；微信静默注册的 wx_ 前缀 username 不直接展示；超 8 字截断 */
const displayName = computed(() => {
  const n = userInfo.value.nickname?.trim()
  if (n) return n.length > 8 ? `${n.slice(0, 8)}…` : n
  const u = userInfo.value.username
  if (u && !u.startsWith('wx_')) return u.length > 8 ? `${u.slice(0, 8)}…` : u
  return '如故会员'
})

/** 品牌带问候（时段语 + 称谓）：onShow 重算，跨时段回首页时刷新 */
const greeting = ref('')
function computeGreeting() {
  const h = new Date().getHours()
  if (h < 12) return '早上好'
  if (h < 18) return '下午好'
  return '晚上好'
}

onMounted(() => {
  const systemInfo = uni.getSystemInfoSync()
  statusBarHeight.value = systemInfo.statusBarHeight || 0
})

onShow(() => {
  const token = uni.getStorageSync('token')
  isLoggedIn.value = !!token
  greeting.value = computeGreeting()

  if (token) {
    const stored = uni.getStorageSync('userInfo')
    if (stored) userInfo.value = stored
    loadServiceSummary()
  } else {
    userInfo.value = {}
    serviceSummary.value = null
  }

  loadArticles({ withPopup: true })
  loadRecommendProducts()
})

onPullDownRefresh(async () => {
  const tasks: Promise<void>[] = [loadArticles(), loadRecommendProducts()]
  if (isLoggedIn.value) tasks.push(loadServiceSummary())
  await Promise.all(tasks)
  uni.stopPullDownRefresh()
})

/** 首页「今日为你」摘要（失败静默，卡片显示占位态） */
async function loadServiceSummary() {
  serviceSummaryLoading.value = true
  try {
    const res = await serviceDeskApi.getSummary()
    serviceSummary.value = res.data
  } catch {
    serviceSummary.value = null
  } finally {
    serviceSummaryLoading.value = false
  }
}

/**
 * 拉公开资讯列表。withPopup=true（每次 onShow 进首页）时重新选弹窗文章；
 * 下拉刷新/失败重试不重新选，避免同一页面停留期间重复弹出（关闭后 articlePopup 保持 null）。
 */
async function loadArticles(options: { withPopup?: boolean } = {}) {
  try {
    const res = await articleApi.list(20)
    articles.value = res.data || []
    articlesError.value = false
    if (options.withPopup) articlePopup.value = pickPopupArticle(articles.value)
  } catch (error) {
    console.error('加载资讯失败:', error)
    articles.value = []
    articlesError.value = true
    if (options.withPopup) articlePopup.value = null
  }
}

async function loadRecommendProducts() {
  try {
    const res = await productApi.listRecommendations()
    recommendProducts.value = res.data || []
    productsError.value = false
  } catch (error) {
    console.error('加载推荐商品失败:', error)
    recommendProducts.value = []
    productsError.value = true
  }
}

function formatDate(dateStr?: string) {
  if (!dateStr) return ''
  return dateStr.slice(0, 10).replace(/-/g, '.')
}

function goToLogin() {
  uni.navigateTo({ url: '/pages/login' })
}

function goToServiceFeed() {
  uni.navigateTo({ url: '/pages/service-feed/index' })
}

function goToArticle(article: ArticleListItem) {
  uni.navigateTo({ url: `/pages/article/detail?id=${article.id}` })
}

/** 关闭资讯弹窗：记当天已关闭，本次及当天不再重复弹 */
function closeArticlePopup() {
  if (articlePopup.value) markArticlePopupDismissed(articlePopup.value.id)
  articlePopup.value = null
}

/** 资讯弹窗「查看详情」：先关闭弹窗再跳详情 */
function goToArticleFromPopup(id: string) {
  closeArticlePopup()
  uni.navigateTo({ url: `/pages/article/detail?id=${id}` })
}

function goToProduct(product: MallProduct) {
  uni.navigateTo({ url: `/pages/product/detail?slug=${product.slug}` })
}

function goToMall() {
  uni.switchTab({ url: '/pages/mall/index' })
}
</script>

<template>
  <view class="page-root">
    <!-- 品牌带（页面首行，随页滚动）：字标 + 副题 + 问候/登录或积分入口 + 等级进度 -->
    <view class="brand-band" :style="{ paddingTop: `${statusBarHeight + 12}px` }">
      <view class="brand-main">
        <text class="brand-wordmark">如故 Remo</text>
        <text class="brand-sub">你的会员服务中心</text>
      </view>

      <view class="brand-greet-row">
        <view class="brand-greet-block">
          <text class="brand-greet">
            {{ isLoggedIn ? `${greeting}，${displayName}` : '你好，新朋友' }}
          </text>
        </view>

        <view v-if="!isLoggedIn" class="brand-cta" @tap="goToLogin">
          <text class="brand-cta-text">立即登录</text>
        </view>
      </view>
    </view>

    <!-- 今日为你：Remo 服务台（问候 + 服务提醒 + 建议 chips + 问 Remo + 人工入口） -->
    <AiServiceDeskCard
      :is-logged-in="isLoggedIn"
      :summary="serviceSummary"
      :loading="serviceSummaryLoading"
      @open-feed="goToServiceFeed"
    />

    <!-- 头图轮播：展示类型 BANNER 的资讯（置顶优先，最多 5 条）；失败可重试行由下方资讯区块统一承接 -->
    <ArticleBannerCarousel
      v-if="!articlesError && bannerArticles.length > 0"
      :articles="bannerArticles"
      @select="goToArticle"
    />

    <!-- 视频号直播卡：直播中/预告两态；未配置 sph id、接口不可用（100008 等）时整体不渲染 -->
    <ChannelsLiveCard />

    <!-- 今日好物：处方化推荐（无边框图卡，理由优先、缺失回落卖点） -->
    <view v-if="productsError" class="section-error" @tap="loadRecommendProducts">
      <text class="section-error-text">今日推荐加载失败</text>
      <text class="section-error-retry">点击重试 ›</text>
    </view>
    <template v-else-if="recommendProducts.length > 0">
      <view class="section-row">
        <text class="section-title">今日好物</text>
        <view class="section-more" @tap="goToMall">
          <text class="more-text">全部好物</text>
          <text class="more-arrow">›</text>
        </view>
      </view>
      <scroll-view class="goods-scroll" scroll-x :show-scrollbar="false">
        <view class="goods-track">
          <view
            v-for="product in recommendProducts"
            :key="product.id"
            class="good"
            @tap="goToProduct(product)"
          >
            <view class="good-img">
              <image
                class="good-img-el"
                :src="product.coverImage || '/static/logo-mark.png'"
                mode="aspectFill"
              />
            </view>
            <text class="good-name">{{ product.name }}</text>
            <text
              v-if="product.reason?.text || product.shortDescription"
              class="good-reason"
              :class="{ 'good-reason--why': !!product.reason?.text }"
            >
              {{ product.reason?.text ? `◦ ${product.reason.text}` : product.shortDescription }}
            </text>
            <view class="good-price-row">
              <text class="good-price">¥{{ formatPrice(product.priceFen) }}</text>
              <text
                v-if="product.originalPriceFen && product.originalPriceFen > product.priceFen"
                class="good-price-original"
              >
                ¥{{ formatPrice(product.originalPriceFen) }}
              </text>
            </view>
          </view>
        </view>
      </scroll-view>
    </template>

    <!-- 精选内容：失败显示可重试错误行，不让区块凭空消失 -->
    <view v-if="articlesError" class="section-error section-error-last" @tap="loadArticles()">
      <text class="section-error-text">精选内容加载失败</text>
      <text class="section-error-retry">点击重试 ›</text>
    </view>
    <template v-else-if="normalArticles.length > 0">
      <view class="section-row">
        <text class="section-title">精选内容</text>
      </view>

      <!-- 置顶大卡：通栏封面 + 分类标签 + 衬线标题 -->
      <view v-if="pinnedArticle" class="article-hero" @tap="goToArticle(pinnedArticle)">
        <image
          class="hero-cover"
          :src="pinnedArticle.coverImage || '/static/logo-mark.png'"
          mode="aspectFill"
        />
        <view class="hero-body">
          <view class="hero-tag-row">
            <view v-if="pinnedArticle.category" class="category-tag">
              <text class="category-tag-text">{{ pinnedArticle.category }}</text>
            </view>
            <text v-if="pinnedArticle.isPinned" class="pin-badge">置顶</text>
          </view>
          <text class="hero-title">{{ pinnedArticle.title }}</text>
          <text v-if="pinnedArticle.summary" class="hero-summary">
            {{ pinnedArticle.summary }}
          </text>
          <text class="hero-meta">{{ formatDate(pinnedArticle.publishedAt) }}</text>
        </view>
      </view>

      <!-- 文章行卡列表 -->
      <view class="article-list">
        <view
          v-for="article in listArticles"
          :key="article.id"
          class="article-row"
          @tap="goToArticle(article)"
        >
          <image
            class="row-cover"
            :src="article.coverImage || '/static/logo-mark.png'"
            mode="aspectFill"
          />
          <view class="row-main">
            <text class="row-title">{{ article.title }}</text>
            <view class="row-meta-block">
              <text v-if="article.summary" class="row-summary">{{ article.summary }}</text>
              <view class="row-meta-row">
                <text v-if="article.category" class="row-meta">{{ article.category }}</text>
                <text class="row-meta">{{ formatDate(article.publishedAt) }}</text>
                <text v-if="article.viewCount" class="row-meta">{{ article.viewCount }} 阅读</text>
              </view>
            </view>
          </view>
        </view>
      </view>
    </template>

    <!-- 资讯弹窗（展示类型 POPUP）：今天未关闭过的首条；下拉刷新不重复弹 -->
    <NewsPopup
      v-if="articlePopup"
      :article="articlePopup"
      @close="closeArticlePopup"
      @go-to-detail="goToArticleFromPopup"
    />
  </view>
</template>

<style lang="scss" scoped>
.page-root {
  min-height: 100vh;
  background-color: #f6f5f8;
  padding-bottom: calc(env(safe-area-inset-bottom) + 64rpx);
}

/* 品牌带：字标区 + 问候/CTA 同行（首行随页滚动，不 sticky） */
.brand-band {
  display: flex;
  flex-direction: column;
  margin: 0 32rpx;
}

.brand-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

/* 字标：演示同款衬线字标（系统栈，不引字体文件） */
.brand-wordmark {
  font-family: 'Noto Serif SC', Georgia, 'Songti SC', 'STSong', serif;
  font-size: 44rpx;
  font-weight: 400;
  line-height: 1.15;
  letter-spacing: 2rpx;
  color: #2a2a2e;
}

.brand-sub {
  margin-top: 8rpx;
  font-size: 23rpx;
  letter-spacing: 1rpx;
  color: #8a8a92;
}

/* 问候与 CTA 同行：问候占满按钮左侧剩余宽，按钮固定不缩 */
.brand-greet-row {
  display: flex;
  align-items: center;
  gap: 24rpx;
  margin: 26rpx 0 0;
}

.brand-greet-block {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 14rpx;
}

/* 问候：衬线 400 不加粗，超长省略 */
.brand-greet {
  min-width: 0;
  font-family: 'Noto Serif SC', Georgia, 'Songti SC', 'STSong', serif;
  font-size: 36rpx;
  font-weight: 400;
  line-height: 1.3;
  letter-spacing: 1rpx;
  color: #2a2a2e;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

/* 黑色 pill CTA（演示 bb-cta） */
.brand-cta {
  flex-shrink: 0;
  height: 64rpx;
  padding: 0 28rpx;
  border-radius: 999rpx;
  background: #1c1c22;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.2s ease;
}
.brand-cta:active {
  transform: scale(0.97);
}
.brand-cta-text {
  font-size: 24rpx;
  font-weight: 500;
  color: #ffffff;
  letter-spacing: 2rpx;
}

/* 分区标题行（演示 sec-row：标题 + 右侧「全部好物 ›」） */
.section-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 44rpx 32rpx 20rpx;
}
.section-title {
  font-size: 32rpx;
  font-weight: 500;
  color: #2a2a2e;
  letter-spacing: 1rpx;
}
.section-more {
  display: flex;
  align-items: center;
  gap: 4rpx;
  transition: opacity 0.2s ease;
}
.section-more:active {
  opacity: 0.6;
}
.more-text {
  font-size: 24rpx;
  color: #8a8a92;
}
.more-arrow {
  font-size: 28rpx;
  color: #8a8a92;
}

/* 今日好物：横向无边框图卡（图片 + 名称 + 理由 + 价格） */
.goods-scroll {
  width: 100%;
  white-space: nowrap;
}
.goods-track {
  display: inline-flex;
  gap: 20rpx;
  padding: 0 32rpx;
}
.good {
  width: 300rpx;
  flex-shrink: 0;
  white-space: normal;
  transition: opacity 0.2s ease;
}
.good:active {
  opacity: 0.8;
}
.good-img {
  width: 300rpx;
  height: 300rpx;
  border-radius: 24rpx;
  overflow: hidden;
  background: #ece9f2;
}
.good-img-el {
  width: 100%;
  height: 100%;
}
.good-name {
  display: -webkit-box;
  margin-top: 16rpx;
  font-size: 26rpx;
  font-weight: 500;
  line-height: 1.35;
  color: #2a2a2e;
  overflow: hidden;
  text-overflow: ellipsis;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.good-reason {
  display: -webkit-box;
  margin-top: 6rpx;
  font-size: 22rpx;
  line-height: 1.4;
  color: #8a8a92;
  overflow: hidden;
  text-overflow: ellipsis;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
}
/* 选品理由命中：品牌紫 + ◦ 前缀（演示 why） */
.good-reason--why {
  color: #6e47b0;
}
.good-price-row {
  margin-top: 8rpx;
  display: flex;
  align-items: baseline;
  gap: 8rpx;
}
.good-price {
  font-size: 28rpx;
  font-weight: 500;
  color: #2a2a2e;
}
.good-price-original {
  font-size: 20rpx;
  color: #b6b2bc;
  text-decoration: line-through;
}

/* 精选内容：白卡 + 淡紫发丝线 + 轻投影（演示 hero-art / row-art） */
.article-hero {
  margin: 0 32rpx;
  background: #ffffff;
  border: 1rpx solid rgba(210, 194, 232, 0.4);
  border-radius: 24rpx;
  overflow: hidden;
  box-shadow: 0 16rpx 40rpx rgba(79, 61, 120, 0.07);
  transition: opacity 0.2s ease;
}
.article-hero:active {
  opacity: 0.88;
}
.hero-cover {
  width: 100%;
  height: 300rpx;
  background: #ece9f2;
}
.hero-body {
  padding: 26rpx 28rpx 28rpx;
  display: flex;
  flex-direction: column;
}
.hero-tag-row {
  display: flex;
  align-items: center;
  gap: 12rpx;
}
.category-tag {
  background: #efe8f7;
  border-radius: 12rpx;
  padding: 0 16rpx;
  line-height: 36rpx;
}
.category-tag-text {
  font-size: 22rpx;
  font-weight: 500;
  color: #6e47b0;
}
.pin-badge {
  font-size: 22rpx;
  font-weight: 500;
  color: #6e47b0;
}
.hero-title {
  display: -webkit-box;
  margin-top: 14rpx;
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
.hero-summary {
  display: -webkit-box;
  margin-top: 8rpx;
  font-size: 24rpx;
  line-height: 1.5;
  color: #8a8a92;
  overflow: hidden;
  text-overflow: ellipsis;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.hero-meta {
  margin-top: 14rpx;
  font-size: 22rpx;
  color: #5c5c64;
}

.article-list {
  margin: 20rpx 32rpx 0;
  display: flex;
  flex-direction: column;
  gap: 20rpx;
}
.article-row {
  display: flex;
  gap: 24rpx;
  background: #ffffff;
  border: 1rpx solid rgba(210, 194, 232, 0.4);
  border-radius: 24rpx;
  padding: 24rpx;
  box-shadow: 0 16rpx 40rpx rgba(79, 61, 120, 0.05);
  transition: opacity 0.2s ease;
}
.article-row:active {
  opacity: 0.88;
}
.row-cover {
  width: 144rpx;
  height: 144rpx;
  border-radius: 16rpx;
  background: #ece9f2;
  flex-shrink: 0;
}
.row-main {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}
.row-title {
  display: -webkit-box;
  font-family: 'Noto Serif SC', Georgia, 'Songti SC', 'STSong', serif;
  font-size: 30rpx;
  font-weight: 400;
  line-height: 1.45;
  color: #2a2a2e;
  overflow: hidden;
  text-overflow: ellipsis;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.row-meta-block {
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}
.row-summary {
  display: -webkit-box;
  font-size: 22rpx;
  color: #8a8a92;
  overflow: hidden;
  text-overflow: ellipsis;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
}
.row-meta-row {
  display: flex;
  align-items: center;
  gap: 16rpx;
}
.row-meta {
  font-size: 22rpx;
  color: #5c5c64;
}

/* 区块加载失败错误行：白卡 + 淡紫发丝线，整行可点重试 */
.section-error {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  margin: 40rpx 32rpx 0;
  padding: 24rpx;
  background: #ffffff;
  border: 1rpx solid rgba(210, 194, 232, 0.4);
  border-radius: 24rpx;
  transition: opacity 0.2s ease;
}
.section-error:active {
  opacity: 0.6;
}
.section-error-last {
  margin-bottom: 32rpx;
}
.section-error-text {
  font-size: 24rpx;
  color: #5c5c64;
}
.section-error-retry {
  font-size: 24rpx;
  font-weight: 500;
  color: #6e47b0;
}
</style>
