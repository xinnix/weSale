<script setup lang="ts">
import type { DeskChip, ServiceSummary } from '@/api/serviceDesk'
import { computed, ref } from 'vue'

const props = defineProps<{
  isLoggedIn: boolean
  summary: ServiceSummary | null
  loading?: boolean
}>()

const emit = defineEmits<{
  (e: 'openFeed'): void
}>()

/**
 * 收起状态持久化：用户明确关掉的卡片，下次进首页不再展开（getStorageSync 同步，setup 直读避免小程序端首帧闪展开态）。
 *  沿用旧卡 today_card_collapsed key，升级「今日为你」卡不丢用户已有收起偏好
 */
const COLLAPSE_KEY = 'today_card_collapsed'
const collapsed = ref(uni.getStorageSync(COLLAPSE_KEY) === '1')

function toggleCollapsed() {
  collapsed.value = !collapsed.value
  uni.setStorageSync(COLLAPSE_KEY, collapsed.value ? '1' : '0')
}

/**
 * 今日一句：优先服务端问候快照（真实周期/商品/待办拼装），
 * 未登录、加载中、接口失败统一回落到安静的通用句，不空屏也不伪造数据
 */
const todayLine = computed(() => {
  if (!props.isLoggedIn) return '今天，从照顾好自己开始'
  const text = props.summary?.greeting?.text?.trim()
  if (text) return text
  if (props.loading) return '正在为你准备今天的小事…'
  return '今天，从照顾好自己开始'
})

/** 服务提醒（最新 3 条，后端已倒序；空数组整区不渲染） */
const reminders = computed(() => props.summary?.reminders?.slice(0, 3) ?? [])

/** 建议 chips（服务端按提醒类型动态映射 + 兜底补位） */
const chips = computed<DeskChip[]>(() => props.summary?.chips ?? [])

/** tabBar 页路径（switchTab 与 navigateTo 分流） */
const TAB_PATHS = new Set([
  '/pages/index',
  '/pages/mall/index',
  '/pages/order/list',
  '/pages/profile/index',
])

function runChipAction(action: DeskChip['action']) {
  if (action.type === 'chat') {
    uni.navigateTo({ url: `/pages/assistant/index?q=${encodeURIComponent(action.q)}` })
  } else if (TAB_PATHS.has(action.url)) {
    uni.switchTab({ url: action.url })
  } else {
    uni.navigateTo({ url: action.url })
  }
}

/** 人工服务入口（原会员卡双格集成于此：AI 主入口之下的人工兜底） */
function goToStaff() {
  uni.navigateTo({ url: '/pages/staff/index' })
}

function goToCustomerService() {
  uni.navigateTo({ url: '/pages/service/index' })
}

/** 深入交流：进入对话独立页（会话带历史回放，可继续深聊） */
function goAssistant() {
  uni.navigateTo({ url: '/pages/assistant/index' })
}
</script>

<template>
  <view class="today-card" :class="{ collapsed }">
    <!-- 标题行：lime 圆底 ✦ + 「Remo · 今日为你」+ 展开开关（登录后才有可收起内容） -->
    <view
      class="today-head"
      :class="{ tappable: isLoggedIn }"
      @tap="isLoggedIn && toggleCollapsed()"
    >
      <view class="today-spark">
        <text class="today-spark-glyph">✦</text>
      </view>
      <text class="today-title">Remo · 今日为你</text>
      <view class="head-spacer" />
      <!-- 88rpx 透明热区包 44rpx 视觉圆，命中区达平台最小触控标准 -->
      <view v-if="isLoggedIn" class="collapse-hit" @tap.stop="toggleCollapsed">
        <view class="collapse-toggle" :class="{ down: collapsed }">
          <view class="toggle-arrow" />
        </view>
      </view>
    </view>

    <template v-if="!collapsed">
      <!-- 今日一句：全卡唯一衬线主角 -->
      <text class="today-line">{{ todayLine }}</text>

      <!-- 服务提醒：弱于衬线主句的小字行（券临期/复测/物流等真实提醒） -->
      <view v-if="isLoggedIn && reminders.length" class="reminder-list">
        <view v-for="item in reminders" :key="item.id" class="reminder-row" @tap="emit('openFeed')">
          <view class="reminder-dot" :class="{ unread: !item.readAt }" />
          <text class="reminder-text">{{ item.title }}</text>
          <text class="reminder-arrow">›</text>
        </view>
        <view class="feed-link" @tap="emit('openFeed')">
          <text>全部服务动态</text>
          <text class="feed-arrow">›</text>
        </view>
      </view>

      <!-- 建议 chips：提醒驱动的可点击建议（chat 带初始问题进对话页 / path 直达） -->
      <view v-if="isLoggedIn && chips.length" class="chip-row">
        <view v-for="chip in chips" :key="chip.id" class="chip" @tap="runChipAction(chip.action)">
          <text class="chip-text">{{ chip.label }}</text>
        </view>
      </view>

      <!-- AI 主入口：演示式白色问询条 + 黑色「问一问」pill（登录后展示） -->
      <view v-if="isLoggedIn" class="ai-dock" @tap="goAssistant">
        <text class="dock-spark">✦</text>
        <text class="dock-prompt">护肤、订单、积分，都可以问我</text>
        <view class="dock-ask">
          <text class="dock-ask-text">问一问</text>
        </view>
      </view>

      <!-- 人工服务双入口：AI 之下的人工兜底，发丝线与主入口隔开（登录后展示） -->
      <view v-if="isLoggedIn" class="human-sec">
        <view class="human-item" @tap="goToStaff">
          <view class="human-icon">
            <text class="human-icon-text">顾问</text>
          </view>
          <view class="human-text">
            <text class="human-title">专属顾问</text>
            <text class="human-sub">一对一 · 懂你所需</text>
          </view>
        </view>
        <view class="human-divider" />
        <view class="human-item" @tap="goToCustomerService">
          <view class="human-icon">
            <text class="human-icon-text">咨询</text>
          </view>
          <view class="human-text">
            <text class="human-title">在线咨询</text>
            <text class="human-sub">有问必答 · 随时待命</text>
          </view>
        </view>
      </view>
    </template>
  </view>
</template>

<style scoped>
/* 今日为你主卡：演示同款白卡 + 淡紫发丝线 + 24px 圆角 + 轻投影 */
.today-card {
  margin: 24rpx 32rpx 0;
  background: #ffffff;
  border: 1rpx solid rgba(210, 194, 232, 0.45);
  border-radius: 48rpx;
  padding: 32rpx;
  box-shadow: 0 16rpx 40rpx rgba(79, 61, 120, 0.07);
  color: #2a2a2e;
}
.today-card.collapsed {
  padding: 26rpx 32rpx;
}
.today-head {
  display: flex;
  align-items: center;
  gap: 16rpx;
}
.today-head.tappable {
  transition: opacity 0.2s ease;
}
.today-head.tappable:active {
  opacity: 0.85;
}
/* lime 浅底圆 + 深橄榄 ✦（演示 spark 视觉锤） */
.today-spark {
  width: 48rpx;
  height: 48rpx;
  border-radius: 50%;
  background: #eef2d3;
  color: #55611c;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.today-spark-glyph {
  font-size: 24rpx;
  line-height: 1;
}
.today-title {
  font-size: 28rpx;
  font-weight: 500;
  color: #2a2a2e;
  letter-spacing: 1rpx;
  white-space: nowrap;
}
.head-spacer {
  flex: 1;
}
.collapse-hit {
  width: 88rpx;
  height: 88rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: -22rpx -20rpx -22rpx 0;
}
.collapse-toggle {
  width: 44rpx;
  height: 44rpx;
  border-radius: 50%;
  background: rgba(110, 71, 176, 0.07);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.2s ease;
}
.collapse-hit:active .collapse-toggle {
  background: rgba(110, 71, 176, 0.14);
}
/* 展开态箭头朝上（点击收起），收起态翻转朝下（点击展开） */
.toggle-arrow {
  width: 14rpx;
  height: 14rpx;
  border-left: 3rpx solid rgba(42, 42, 46, 0.6);
  border-top: 3rpx solid rgba(42, 42, 46, 0.6);
  transform: rotate(45deg);
  margin-top: 4rpx;
  transition: transform 0.2s ease;
}
.collapse-toggle.down .toggle-arrow {
  transform: rotate(225deg);
  margin-top: 0;
  margin-bottom: 4rpx;
}
/* 今日一句：衬线主角（演示 19px/1.5 衬线），长句两行截断 */
.today-line {
  display: -webkit-box;
  margin-top: 24rpx;
  font-family: 'Noto Serif SC', Georgia, 'Songti SC', 'STSong', serif;
  font-size: 38rpx;
  font-weight: 400;
  line-height: 1.5;
  color: #2a2a2e;
  letter-spacing: 0.5rpx;
  overflow: hidden;
  text-overflow: ellipsis;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  animation: today-line-in 0.25s ease;
}
@keyframes today-line-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
/* 服务提醒：灰阶小字行，明显弱于衬线主句 */
.reminder-list {
  margin-top: 16rpx;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}
.reminder-row {
  display: flex;
  align-items: center;
  gap: 12rpx;
  transition: opacity 0.2s ease;
}
.reminder-row:active {
  opacity: 0.6;
}
.reminder-dot {
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  background: rgba(138, 138, 146, 0.5);
  flex-shrink: 0;
}
.reminder-dot.unread {
  background: #b7c85a;
}
.reminder-text {
  flex: 1;
  min-width: 0;
  font-size: 24rpx;
  color: #5c5c64;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.reminder-arrow {
  font-size: 26rpx;
  color: #8a8a92;
  flex-shrink: 0;
}
.feed-link {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4rpx;
  font-size: 22rpx;
  color: #8a8a92;
  transition: opacity 0.2s ease;
}
.feed-link:active {
  opacity: 0.6;
}
.feed-arrow {
  font-size: 26rpx;
}
/* 建议 chips：淡紫胶囊（演示 tchip） */
.chip-row {
  margin-top: 20rpx;
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx;
}
.chip {
  height: 56rpx;
  padding: 0 22rpx;
  border-radius: 999rpx;
  background: rgba(239, 232, 247, 0.7);
  border: 1rpx solid rgba(210, 194, 232, 0.5);
  display: flex;
  align-items: center;
  transition: opacity 0.2s ease;
}
.chip:active {
  opacity: 0.7;
}
.chip-text {
  font-size: 24rpx;
  font-weight: 500;
  color: #2a2a2e;
}
/* AI 主入口：白色问询条（同演示 ai-dock）+ 黑色问一问 pill */
.ai-dock {
  margin-top: 26rpx;
  padding: 10rpx 10rpx 10rpx 16rpx;
  border-radius: 999rpx;
  background: #ffffff;
  border: 1rpx solid rgba(210, 194, 232, 0.4);
  display: flex;
  align-items: center;
  gap: 12rpx;
  transition: opacity 0.2s ease;
}
.ai-dock:active {
  opacity: 0.85;
}
.dock-spark {
  font-size: 24rpx;
  color: #6e47b0;
  flex-shrink: 0;
}
.dock-prompt {
  flex: 1;
  min-width: 0;
  font-size: 24rpx;
  color: #8a8a92;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dock-ask {
  flex-shrink: 0;
  height: 60rpx;
  padding: 0 28rpx;
  border-radius: 999rpx;
  background: #1c1c22;
  display: flex;
  align-items: center;
  justify-content: center;
}
.dock-ask-text {
  font-size: 24rpx;
  font-weight: 500;
  color: #ffffff;
  letter-spacing: 1rpx;
}
/* 人工服务双入口：发丝线之下的小行，次级材质 */
.human-sec {
  margin-top: 24rpx;
  padding-top: 22rpx;
  border-top: 1rpx solid rgba(210, 194, 232, 0.45);
  display: flex;
  align-items: stretch;
}
.human-item {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 4rpx 8rpx;
  transition: opacity 0.2s ease;
}
.human-item:active {
  opacity: 0.8;
}
.human-divider {
  width: 1rpx;
  background: rgba(210, 194, 232, 0.45);
  margin: 4rpx 12rpx;
}
.human-icon {
  width: 60rpx;
  height: 60rpx;
  border-radius: 16rpx;
  background: #efe8f7;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.human-icon-text {
  font-size: 20rpx;
  font-weight: 600;
  color: #6e47b0;
}
.human-text {
  display: flex;
  flex-direction: column;
  gap: 2rpx;
  overflow: hidden;
}
.human-title {
  font-size: 26rpx;
  font-weight: 500;
  color: #2a2a2e;
}
.human-sub {
  font-size: 20rpx;
  color: #8a8a92;
  white-space: nowrap;
}
</style>
