<script setup lang="ts">
import { onShow } from '@dcloudio/uni-app'
import { computed, ref } from 'vue'
import { authApi } from '@/api/auth'
import { pointsApi } from '@/api/points'
import { APP_VERSION, formatVersionDetail, formatVersionLine } from '@/config/version'

definePage({
  style: {
    navigationStyle: 'custom',
    backgroundColor: '#F6F5F8',
  },
})

const isLoggedIn = ref(false)
const pointsBalance = ref<number | null>(null)
const totalPaidFen = ref<number | null>(null)
const levelName = ref('')
const nextLevelName = ref('')
const levelMinFen = ref(0)
const nextLevelMinFen = ref(0)
const cycleGrowthFen = ref(0)
const userInfo = ref<{
  username?: string
  email?: string
  nickname?: string
  phone?: string
  avatar?: string
}>({})

/** 昵称优先；微信静默注册的 wx_ 前缀 username 不直接展示；超 8 字截断（与首页一致） */
const displayName = computed(() => {
  if (!isLoggedIn.value) return '未登录'
  const n = userInfo.value.nickname?.trim()
  if (n) return n.length > 8 ? `${n.slice(0, 8)}…` : n
  const u = userInfo.value.username
  if (u && !u.startsWith('wx_')) return u.length > 8 ? `${u.slice(0, 8)}…` : u
  return '如故会员'
})

/** 金额格式化：分 → 元，千分位，整数省小数（¥1,260） */
function formatYuan(fen: number): string {
  const [int, dec] = (fen / 100).toFixed(2).split('.')
  const withComma = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return dec === '00' ? withComma : `${withComma}.${dec}`
}

/** 会员卡主体：状态行 + 进度 + 元信息 */
const memberCard = computed(() => {
  if (!isLoggedIn.value || !levelName.value) return null
  const paid = formatYuan(totalPaidFen.value ?? 0)
  if (!nextLevelName.value) {
    return {
      percent: 100,
      statusText: `已达${levelName.value}，礼遇持续累积`,
      metaText: `累计实付 ¥${paid} · ${levelName.value}已达成`,
    }
  }
  const span = nextLevelMinFen.value - levelMinFen.value
  const done = cycleGrowthFen.value - levelMinFen.value
  const percent = span > 0 ? Math.min(100, Math.max(3, Math.round((done / span) * 100))) : 100
  const gap = Math.max(0, nextLevelMinFen.value - cycleGrowthFen.value)
  return {
    percent,
    statusText: `距${nextLevelName.value}还差 ¥${formatYuan(gap)}`,
    metaText: `累计实付 ¥${paid} · ${nextLevelName.value}门槛 ¥${formatYuan(nextLevelMinFen.value)}`,
  }
})

/** 卡面主题：等级名启发式（金 → 金调，默认银紫调） */
const cardTheme = computed(() => (levelName.value.includes('金') ? 'gold' : 'silver'))

onShow(async () => {
  const token = uni.getStorageSync('token')
  isLoggedIn.value = !!token

  if (!token) {
    userInfo.value = {}
    pointsBalance.value = null
    totalPaidFen.value = null
    levelName.value = ''
    nextLevelName.value = ''
    cycleGrowthFen.value = 0
    return
  }

  const storedUserInfo = uni.getStorageSync('userInfo')
  if (storedUserInfo) {
    userInfo.value = { ...storedUserInfo }
  }

  // 刷新用户信息
  try {
    const res = await authApi.getProfile()
    if (res.data) {
      userInfo.value = { ...res.data }
      uni.setStorageSync('userInfo', res.data)
    }
  } catch (error) {
    console.error('刷新用户信息失败:', error)
  }

  // 刷新积分余额与等级进度（失败静默，不阻塞页面）
  try {
    const summaryRes = await pointsApi.getSummary()
    const data = summaryRes.data
    pointsBalance.value = data?.pointsBalance ?? 0
    totalPaidFen.value = data?.totalPaidFen ?? 0
    levelName.value = data?.level?.name || ''
    levelMinFen.value = data?.level?.minPaidAmountFen ?? 0
    nextLevelName.value = data?.nextLevel?.name || ''
    nextLevelMinFen.value = data?.nextLevel?.minPaidAmountFen ?? 0
    cycleGrowthFen.value = data?.totalPaidFen ?? 0
  } catch {
    pointsBalance.value = null
    totalPaidFen.value = null
    levelName.value = ''
    nextLevelName.value = ''
  }
})

function goToLogin() {
  uni.navigateTo({ url: '/pages/login' })
}

function goToOrders() {
  uni.switchTab({ url: '/pages/order/list' })
}

function goToPoints() {
  uni.navigateTo({ url: '/pages/points/index' })
}

function goToLedger() {
  uni.navigateTo({ url: '/pages/points/ledger' })
}

function goToAddress() {
  uni.navigateTo({ url: '/pages/address/list' })
}

function goToSettings() {
  uni.navigateTo({ url: '/pages/service-settings/index' })
}

function goToServiceProfile() {
  uni.navigateTo({ url: '/pages/service-profile/index' })
}

function goToStaff() {
  uni.navigateTo({ url: '/pages/staff/index' })
}

function goToService() {
  uni.navigateTo({ url: '/pages/service/index' })
}

function goToEditProfile() {
  uni.navigateTo({ url: '/pages/profile/edit' })
}

const versionLine = formatVersionLine(APP_VERSION)

function showVersionDetail() {
  uni.showModal({
    title: '版本信息',
    content: formatVersionDetail(APP_VERSION),
    showCancel: false,
    confirmText: '知道了',
  })
}

function goToAgreement(type: 'user' | 'privacy') {
  const path = type === 'user' ? 'user-agreement' : 'privacy-policy'
  uni.navigateTo({ url: `/pages/agreement/${path}` })
}

function handleLogout() {
  uni.showModal({
    title: '退出登录',
    content: '确定要退出当前账号吗？',
    success: (res) => {
      if (res.confirm) {
        uni.removeStorageSync('token')
        uni.removeStorageSync('refreshToken')
        uni.removeStorageSync('userInfo')
        isLoggedIn.value = false
        userInfo.value = {}
        pointsBalance.value = null
        totalPaidFen.value = null
        levelName.value = ''
        nextLevelName.value = ''
        uni.showToast({ title: '已退出登录', icon: 'success' })
      }
    },
  })
}
</script>

<template>
  <view class="page-root">
    <AppNavBar />
    <!-- 会员卡：字标 + 等级徽章 + 名字 + 状态行 + 进度条 + 元信息，点击进入编辑资料 -->
    <view
      class="mem-card"
      :class="`theme-${cardTheme}`"
      @tap="isLoggedIn ? goToEditProfile() : goToLogin()"
    >
      <view class="mem-brand-row">
        <text class="mem-wordmark">如故 Remo</text>
        <view v-if="isLoggedIn && levelName" class="level-badge">
          <text class="level-badge-text">{{ levelName }}</text>
        </view>
      </view>
      <text class="mem-name">{{ displayName }}</text>
      <template v-if="memberCard">
        <text class="mem-status">{{ memberCard.statusText }}</text>
        <view class="mem-progress-track">
          <view class="mem-progress-fill" :style="{ width: `${memberCard.percent}%` }" />
        </view>
        <text class="mem-meta">{{ memberCard.metaText }}</text>
      </template>
      <text v-else-if="isLoggedIn" class="mem-status">会员礼遇持续累积</text>
      <template v-else>
        <text class="mem-status">赚积分 · 享礼遇 · 专属服务</text>
        <view class="mem-login-cta" @tap.stop="goToLogin">
          <text class="mem-login-cta-text">微信一键登录</text>
        </view>
      </template>
    </view>

    <!-- stats 行：积分 / 累计消费 / 会员等级 -->
    <view class="stats">
      <view class="stat" @tap="goToPoints">
        <text class="stat-num serif-display">{{
          pointsBalance !== null ? pointsBalance : '—'
        }}</text>
        <text class="stat-label">积分</text>
      </view>
      <view class="stat">
        <text class="stat-num serif-display">{{
          totalPaidFen !== null ? formatYuan(totalPaidFen) : '—'
        }}</text>
        <text class="stat-label">累计消费</text>
      </view>
      <view class="stat" @tap="goToServiceProfile">
        <text class="stat-num serif-display">{{ levelName || '—' }}</text>
        <text class="stat-label">会员等级</text>
      </view>
    </view>

    <!-- 双格快捷卡：服务档案（紫点）/ 偏好与授权（柠点） -->
    <view class="twocol">
      <view class="mini" @tap="goToServiceProfile">
        <view class="mini-dot purple" />
        <text class="mini-title">我的服务档案</text>
        <text class="mini-sub">历史服务与关怀记录</text>
        <text class="mini-link">查看档案 ›</text>
      </view>
      <view class="mini" @tap="goToSettings">
        <view class="mini-dot lime" />
        <text class="mini-title">偏好与授权</text>
        <text class="mini-sub">让 Remo 更懂你的偏好</text>
        <text class="mini-link">管理偏好 ›</text>
      </view>
    </view>

    <!-- 专属顾问入口：顾问卡版式（头像回退字 + 标题 + 副行 + 箭头） -->
    <view class="advisor-entry" @tap="goToStaff">
      <view class="advisor-avatar">
        <text class="advisor-avatar-letter">顾</text>
      </view>
      <view class="advisor-meta">
        <text class="advisor-title">专属顾问</text>
        <text class="advisor-sub">一对一 · 懂你所需</text>
      </view>
      <text class="advisor-link">查看 ›</text>
    </view>

    <!-- 订单入口 -->
    <view class="section-card">
      <view class="menu-item" @tap="goToPoints">
        <text class="menu-label">积分商城</text>
        <view class="menu-right">
          <text v-if="isLoggedIn && pointsBalance !== null" class="menu-value">{{
            pointsBalance
          }}</text>
          <view class="menu-arrow" />
        </view>
      </view>
      <view class="menu-item" @tap="goToLedger">
        <text class="menu-label">我的积分</text>
        <view class="menu-arrow" />
      </view>
      <view class="menu-item" @tap="goToOrders">
        <text class="menu-label">我的订单</text>
        <view class="menu-arrow" />
      </view>
    </view>

    <!-- 通用菜单 -->
    <view class="section-card">
      <view class="menu-item" @tap="goToService">
        <text class="menu-label">在线咨询</text>
        <view class="menu-arrow" />
      </view>
      <view class="menu-item" @tap="goToAddress">
        <text class="menu-label">收货地址</text>
        <view class="menu-arrow" />
      </view>
      <view class="menu-item" @tap="goToEditProfile">
        <text class="menu-label">编辑资料</text>
        <view class="menu-arrow" />
      </view>
      <view class="menu-item" @tap="goToAgreement('user')">
        <text class="menu-label">用户协议</text>
        <view class="menu-arrow" />
      </view>
      <view class="menu-item" @tap="goToAgreement('privacy')">
        <text class="menu-label">隐私政策</text>
        <view class="menu-arrow" />
      </view>
    </view>

    <!-- 退出登录 -->
    <view v-if="isLoggedIn" class="logout-btn" @tap="handleLogout">
      <text class="logout-text">退出登录</text>
    </view>

    <!-- 版本号：构建期自动注入，点击查看详情 -->
    <view class="version-row" @tap="showVersionDetail">
      <text class="version-text">{{ versionLine }}</text>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.page-root {
  min-height: 100vh;
  background-color: #f6f5f8;
  /* 底部留白避开常驻 AI Remo 悬浮球 */
  padding: 20rpx 32rpx calc(env(safe-area-inset-bottom) + 240rpx);
  box-sizing: border-box;
}

/* 会员卡：主题 CSS 变量 + 纵向布局，银紫 / 金两套卡面 */
.mem-card {
  --card-bg: linear-gradient(160deg, #f8f6fa, #e6e2ea 55%, #d2cdd6);
  --card-border: rgba(210, 194, 232, 0.55);
  --badge-border: rgba(210, 194, 232, 0.9);
  --badge-text: #6e47b0;
  --status-text: #6e47b0;
  --track-bg: rgba(110, 71, 176, 0.14);
  --fill-bg: linear-gradient(90deg, #b7a3e0, #6e47b0);
  --shadow: rgba(79, 61, 120, 0.08);

  background: var(--card-bg);
  border-radius: 44rpx;
  padding: 40rpx 36rpx 36rpx;
  margin-bottom: 24rpx;
  border: 1rpx solid var(--card-border);
  box-shadow: 0 16rpx 40rpx var(--shadow);

  &.theme-gold {
    --card-bg: linear-gradient(165deg, #f8f3e6, #eddfc0 55%, #dcc496);
    --card-border: rgba(214, 186, 134, 0.6);
    --badge-border: rgba(190, 156, 94, 0.5);
    --badge-text: #9a7a3c;
    --status-text: #8a6a2e;
    --track-bg: rgba(154, 122, 60, 0.18);
    --fill-bg: linear-gradient(90deg, #d9bd8a, #b08d4f);
    --shadow: rgba(146, 116, 60, 0.12);
  }
}

.mem-brand-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20rpx;
}

.mem-wordmark {
  font-family: Georgia, 'Noto Serif SC', 'Songti SC', 'STSong', serif;
  font-size: 22rpx;
  letter-spacing: 6rpx;
  color: rgba(42, 42, 46, 0.45);
}

.level-badge {
  background: rgba(255, 255, 255, 0.9);
  border: 1rpx solid var(--badge-border);
  border-radius: 999rpx;
  padding: 6rpx 20rpx;
}

.level-badge-text {
  font-size: 20rpx;
  color: var(--badge-text);
  font-weight: 600;
  letter-spacing: 1rpx;
}

.mem-name {
  display: block;
  font-family: Georgia, 'Noto Serif SC', 'Songti SC', 'STSong', serif;
  font-size: 44rpx;
  font-weight: 600;
  color: #2a2a2e;
  line-height: 1.3;
}

.mem-status {
  display: block;
  margin-top: 14rpx;
  font-size: 28rpx;
  font-weight: 600;
  color: var(--status-text);
}

.mem-login-cta {
  margin-top: 24rpx;
  height: 88rpx;
  background: #6e47b0;
  border-radius: 999rpx;
  display: flex;
  align-items: center;
  justify-content: center;

  &:active {
    opacity: 0.85;
  }
}

.mem-login-cta-text {
  font-size: 28rpx;
  font-weight: 700;
  color: #ffffff;
}

.mem-progress-track {
  margin-top: 18rpx;
  height: 12rpx;
  background: var(--track-bg);
  border-radius: 999rpx;
  overflow: hidden;
}

.mem-progress-fill {
  height: 100%;
  background: var(--fill-bg);
  border-radius: 999rpx;
  transition: width 0.3s ease;
}

.mem-meta {
  display: block;
  margin-top: 16rpx;
  font-size: 22rpx;
  color: rgba(42, 42, 46, 0.45);
}

.stats {
  display: flex;
  align-items: stretch;
  background: rgba(255, 255, 255, 0.92);
  border: 1rpx solid rgba(210, 194, 232, 0.4);
  border-radius: 40rpx;
  padding: 28rpx 0;
  margin-bottom: 24rpx;
}

.stat {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4rpx;

  & + .stat {
    border-left: 1rpx solid rgba(42, 42, 46, 0.06);
  }

  &:active {
    opacity: 0.7;
  }
}

.stat-num {
  font-size: 40rpx;
  font-weight: 700;
  color: #2a2a2e;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.stat-label {
  font-size: 22rpx;
  color: #8a8a92;
  letter-spacing: 1rpx;
}

.twocol {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20rpx;
  margin-bottom: 24rpx;
}

.mini {
  background: rgba(255, 255, 255, 0.92);
  border: 1rpx solid rgba(210, 194, 232, 0.4);
  border-radius: 36rpx;
  padding: 28rpx;
  display: flex;
  flex-direction: column;
  align-items: flex-start;

  &:active {
    opacity: 0.85;
  }
}

.mini-dot {
  width: 16rpx;
  height: 16rpx;
  border-radius: 50%;
  margin-bottom: 12rpx;

  &.purple {
    background: #6e47b0;
  }

  &.lime {
    background: #b7c85a;
  }
}

.mini-title {
  font-size: 26rpx;
  font-weight: 600;
  color: #2a2a2e;
}

.mini-sub {
  margin-top: 8rpx;
  font-size: 22rpx;
  color: #8a8a92;
  line-height: 1.5;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 1;
  overflow: hidden;
}

.mini-link {
  margin-top: 12rpx;
  font-size: 22rpx;
  font-weight: 600;
  color: #6e47b0;
}

.section-card {
  background: rgba(255, 255, 255, 0.92);
  border-radius: 40rpx;
  margin-bottom: 24rpx;
  padding: 0 32rpx;
  border: 1rpx solid rgba(210, 194, 232, 0.4);
}

/* 专属顾问入口：同美容师卡材质（白卡 + 发丝线 + 轻投影） */
.advisor-entry {
  display: flex;
  align-items: center;
  gap: 22rpx;
  margin-bottom: 24rpx;
  padding: 28rpx;
  background: rgba(255, 255, 255, 0.92);
  border: 1rpx solid rgba(210, 194, 232, 0.45);
  border-radius: 40rpx;
  box-shadow: 0 16rpx 40rpx rgba(79, 61, 120, 0.07);
  transition: opacity 0.2s ease;

  &:active {
    opacity: 0.85;
  }
}

.advisor-avatar {
  width: 84rpx;
  height: 84rpx;
  border-radius: 50%;
  background: #efe8f7;
  border: 2rpx solid rgba(210, 194, 232, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.advisor-avatar-letter {
  font-family: 'Noto Serif SC', Georgia, 'Songti SC', 'STSong', serif;
  font-size: 34rpx;
  font-weight: 700;
  color: #6e47b0;
}

.advisor-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}

.advisor-title {
  font-size: 30rpx;
  font-weight: 600;
  color: #2a2a2e;
}

.advisor-sub {
  font-size: 22rpx;
  color: #8a8a92;
}

.advisor-link {
  flex-shrink: 0;
  font-size: 22rpx;
  font-weight: 600;
  color: #6e47b0;
}

.menu-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 32rpx 0;
  border-bottom: 2rpx solid rgba(42, 42, 46, 0.05);

  &:last-child {
    border-bottom: none;
  }

  &:active {
    opacity: 0.7;
  }
}

.menu-label {
  font-size: 32rpx;
  color: #2a2a2e;
  font-weight: 600;
}

.menu-right {
  display: flex;
  align-items: center;
  gap: 16rpx;
}

.menu-value {
  font-family: Georgia, 'Noto Serif SC', 'Songti SC', 'STSong', serif;
  font-size: 28rpx;
  font-weight: 700;
  color: #6e47b0;
}

.menu-arrow {
  width: 16rpx;
  height: 16rpx;
  border-top: 4rpx solid #d8d5de;
  border-right: 4rpx solid #d8d5de;
  transform: rotate(45deg);
}

.logout-btn {
  margin-top: 48rpx;
  height: 96rpx;
  background: rgba(255, 255, 255, 0.92);
  border-radius: 40rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1rpx solid rgba(210, 194, 232, 0.4);

  &:active {
    opacity: 0.7;
  }
}

.logout-text {
  font-size: 28rpx;
  font-weight: 700;
  color: #e5484d;
}

.version-row {
  display: flex;
  justify-content: center;
  padding: 24rpx 0 8rpx;
  transition: opacity 0.2s ease;

  &:active {
    opacity: 0.6;
  }
}

.version-text {
  font-size: 20rpx;
  color: #8a8a92;
  line-height: 1.4;
  letter-spacing: 0.5rpx;
}
</style>
