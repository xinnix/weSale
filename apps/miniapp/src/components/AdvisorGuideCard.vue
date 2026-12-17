<script setup lang="ts">
import type { AdvisorView } from '@wesale/shared'
import {
  ADVISOR_GUIDE_EMPTY_ACTION,
  ADVISOR_GUIDE_EMPTY_HEADLINE,
  ADVISOR_GUIDE_EMPTY_SUB,
  ADVISOR_GUIDE_SUB,
  advisorInitial,
  resolveAdvisorGuideState,
} from './advisor-guide'

/**
 * 专属顾问信息卡（版式对齐顾客端「专属美容师」卡）
 *
 * - advisor 态：头像（无图用姓名首字衬线回退）/ 姓名 / 职务 pill / 副行 /
 *   右上「专属」pill / bio，默认插槽放加企微与换人动作。
 * - empty 态：加号头像 + 引导标题/副行 + 黑色 pill CTA（去在线咨询）。
 *   loading 时同一卡面显示匹配中，不闪空态。
 */
const props = withDefaults(
  defineProps<{
    advisor: AdvisorView['advisor']
    /** 分配为粘性时右上展示「专属」 */
    sticky?: boolean
    /** 匹配中（空态文案切换，不渲染 CTA） */
    loading?: boolean
    /** 卡头标题（核销成功卡等场景） */
    heading?: string
    /** 卡头副行说明 */
    subheading?: string
    /** 覆盖已分配态的副行 */
    sub?: string
  }>(),
  {
    sticky: false,
    loading: false,
    heading: '',
    subheading: '',
    sub: '',
  },
)

const emit = defineEmits<{ consult: [] }>()

const state = computed(() => resolveAdvisorGuideState(props.advisor))

const headline = computed(() => {
  if (state.value === 'advisor') return props.advisor!.name
  return props.loading ? '正在为你匹配专属顾问…' : ADVISOR_GUIDE_EMPTY_HEADLINE
})

const subline = computed(() => {
  if (state.value === 'advisor') return props.sub || ADVISOR_GUIDE_SUB
  return props.loading ? '请稍候，匹配完成后可添加企业微信' : ADVISOR_GUIDE_EMPTY_SUB
})
</script>

<template>
  <view class="advisor-card glass-card">
    <text v-if="heading" class="card-heading">{{ heading }}</text>
    <text v-if="subheading" class="card-subheading">{{ subheading }}</text>

    <view class="advisor-head">
      <image
        v-if="state === 'advisor' && advisor?.avatar"
        class="avatar"
        :src="advisor.avatar"
        mode="aspectFill"
      />
      <view v-else class="avatar avatar--fallback" :class="{ 'avatar--add': state === 'empty' }">
        <text class="avatar-letter" :class="{ 'avatar-plus': state === 'empty' }">
          {{ state === 'advisor' ? advisorInitial(advisor?.name) : '+' }}
        </text>
      </view>

      <view class="advisor-meta">
        <view class="advisor-name-row">
          <text class="advisor-name" :class="{ 'advisor-name--guide': state === 'empty' }">
            {{ headline }}
          </text>
          <text v-if="state === 'advisor' && advisor?.title" class="advisor-title">
            {{ advisor?.title }}
          </text>
        </view>
        <text class="advisor-sub">{{ subline }}</text>
      </view>

      <text v-if="state === 'advisor' && sticky" class="sticky-pill">专属</text>
    </view>

    <text v-if="state === 'advisor' && advisor?.bio" class="advisor-bio">
      {{ advisor?.bio }}
    </text>

    <view v-if="state === 'advisor'" class="advisor-slot">
      <slot />
    </view>

    <view v-else-if="!loading" class="guide-cta" @tap="emit('consult')">
      <text class="guide-cta-text">{{ ADVISOR_GUIDE_EMPTY_ACTION }}</text>
    </view>
  </view>
</template>

<style lang="scss" scoped>
/* 白卡 + 发丝线 + 40rpx 圆角沿用全局 .glass-card，仅补顾问卡内部节奏 */
.advisor-card {
  display: flex;
  flex-direction: column;
  gap: 24rpx;
  padding: 36rpx 32rpx 32rpx;
}

.card-heading {
  font-family: 'Noto Serif SC', Georgia, 'Songti SC', 'STSong', serif;
  font-size: 32rpx;
  font-weight: 700;
  line-height: 1.4;
  letter-spacing: 0.5rpx;
  color: #57368e;
}

.card-subheading {
  margin-top: -12rpx;
  font-size: 24rpx;
  line-height: 1.5;
  color: #8a8a92;
}

.advisor-head {
  display: flex;
  align-items: center;
  gap: 24rpx;
}

.avatar {
  width: 120rpx;
  height: 120rpx;
  border-radius: 50%;
  background: #efe8f7;
  border: 2rpx solid rgba(210, 194, 232, 0.8);
  flex-shrink: 0;
}

.avatar--fallback {
  display: flex;
  align-items: center;
  justify-content: center;
}

.avatar--add {
  background: #efe8f7;
}

.avatar-letter {
  font-family: 'Noto Serif SC', Georgia, 'Songti SC', 'STSong', serif;
  font-size: 44rpx;
  font-weight: 700;
  color: #6e47b0;
  line-height: 1;
}

.avatar-plus {
  font-size: 52rpx;
  font-weight: 400;
}

.advisor-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.advisor-name-row {
  display: flex;
  align-items: center;
  gap: 14rpx;
  min-width: 0;
}

.advisor-name {
  font-size: 36rpx;
  font-weight: 700;
  color: #2a2a2e;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 引导态标题较长：允许两行，避免 16 字标题被截断 */
.advisor-name--guide {
  font-size: 32rpx;
  line-height: 1.35;
  white-space: normal;
}

/* 职务 pill：lilac 底紫字（同首页员工职务材质） */
.advisor-title {
  flex-shrink: 0;
  font-size: 20rpx;
  font-weight: 600;
  color: #6e47b0;
  background: #efe8f7;
  border-radius: 999rpx;
  padding: 2rpx 14rpx;
  white-space: nowrap;
}

.advisor-sub {
  font-size: 24rpx;
  line-height: 1.4;
  color: #8a8a92;
}

.sticky-pill {
  flex-shrink: 0;
  font-size: 20rpx;
  font-weight: 600;
  color: #6e47b0;
  background: #efe8f7;
  border-radius: 999rpx;
  padding: 6rpx 18rpx;
  white-space: nowrap;
}

.advisor-bio {
  font-size: 26rpx;
  line-height: 1.6;
  color: #5c5c64;
}

/* 动作区：与信息区用发丝线隔开（加企微 / 换一位顾问） */
.advisor-slot {
  padding-top: 24rpx;
  border-top: 1rpx solid rgba(210, 194, 232, 0.45);
}

/* 未分配引导：黑色 pill CTA（对齐美容师卡「加门店美容师」） */
.guide-cta {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 88rpx;
  border-radius: 999rpx;
  background: #1c1c22;
  transition: opacity 0.2s ease;

  &:active {
    opacity: 0.8;
  }
}

.guide-cta-text {
  font-size: 28rpx;
  font-weight: 700;
  color: #ffffff;
}
</style>
