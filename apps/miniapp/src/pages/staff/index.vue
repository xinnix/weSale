<script setup lang="ts">
import type { AdvisorDelivery, AdvisorView } from '@wesale/shared'
import { onShow } from '@dcloudio/uni-app'
import { advisorApi } from '@/api/advisor'
import AdvisorCell from '@/components/AdvisorCell.vue'
import AdvisorGuideCard from '@/components/AdvisorGuideCard.vue'

definePage({
  style: {
    backgroundColor: '#F6F5F8',
    // 「联系我」插件组件注册（仅 mp-weixin 生效；其他宿主环境由 AdvisorCell 内部
    // #ifdef 兜底二维码）。uni-app 中 usingComponents 属于 style 层级。
    usingComponents: {
      'contact-plugin-cell': 'plugin://contactPlugin/cell',
    },
  },
})

/**
 * 我的专属顾问（advisor-assignment-plan Phase A+B）
 *
 * 语义从「公共顾问列表」改为「分配给我的那一位」：后端按负载均衡分配并保持粘性，
 * 支持限次换人；投递走「联系我」插件（点击拉起加好友）或二维码兜底。
 * 契约见 shared AdvisorView。
 */
const loading = ref(true)
const rotating = ref(false)
const view = ref<AdvisorView | null>(null)

const advisor = computed(() => view.value?.advisor ?? null)
const assignment = computed(() => view.value?.assignment ?? null)
const delivery = computed<AdvisorDelivery | null>(() => view.value?.delivery ?? null)
const rotateRemaining = computed(() => assignment.value?.rotateRemaining ?? 0)

async function load() {
  loading.value = true
  try {
    const res = await advisorApi.get('STAFF_PAGE')
    view.value = res.data ?? null
  } catch (error) {
    console.error('加载专属顾问失败:', error)
    uni.showToast({ title: '加载失败', icon: 'none' })
  } finally {
    loading.value = false
  }
}

onShow(() => {
  load()
})

async function rotate() {
  if (rotating.value) return
  if (rotateRemaining.value <= 0) return
  const confirmed = await new Promise<boolean>((resolve) => {
    uni.showModal({
      title: '换一位顾问',
      content: `近 30 天还可更换 ${rotateRemaining.value} 次，确认换一位专属顾问吗？`,
      confirmText: '确认更换',
      success: (r) => resolve(Boolean(r.confirm)),
      fail: () => resolve(false),
    })
  })
  if (!confirmed) return

  rotating.value = true
  uni.showLoading({ title: '正在更换...' })
  try {
    const res = await advisorApi.rotate('STAFF_PAGE')
    view.value = res.data ?? view.value
    uni.showToast({ title: '已为您更换顾问', icon: 'none' })
  } catch (error: any) {
    // 后端错误码：ADVISOR_ROTATE_LIMIT / ADVISOR_POOL_EXHAUSTED / ADVISOR_ROTATE_DISABLED
    const message = error?.message || '更换失败，请稍后再试'
    uni.showToast({ title: message, icon: 'none' })
    // 配额类错误刷新一下视图，让按钮态与服务端一致
    if (String(error?.errorCode ?? '').startsWith('ADVISOR_ROTATE')) load()
  } finally {
    uni.hideLoading()
    rotating.value = false
  }
}

function goService() {
  uni.navigateTo({ url: '/pages/service/index' })
}
</script>

<template>
  <view class="page-root">
    <AppNavBar />
    <text class="mc-page-title">我的专属顾问</text>

    <view class="page-body">
      <!-- 已分配：头像/姓名/职务/专属标记 + 加企微 + 换人；未分配：匹配中或在线咨询引导 -->
      <AdvisorGuideCard
        :advisor="advisor"
        :sticky="assignment?.sticky ?? false"
        :loading="loading"
        @consult="goService"
      >
        <AdvisorCell :delivery="delivery" :employee-id="advisor?.id" @fallback="() => {}" />

        <view class="action-row">
          <text class="consult-link" @tap="goService">先在线咨询</text>
          <text
            class="rotate-btn"
            :class="{ disabled: rotateRemaining <= 0 || rotating }"
            @tap="rotate"
          >
            {{ rotateRemaining > 0 ? `换一位顾问（剩 ${rotateRemaining} 次）` : '暂不可更换顾问' }}
          </text>
        </view>
      </AdvisorGuideCard>

      <view v-if="advisor" class="page-hint">
        <text class="hint-text">
          您的专属顾问长期为您服务；遇到售后或专业问题也可直接咨询在线客服
        </text>
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.page-root {
  min-height: 100vh;
  background-color: #f6f5f8;
  padding: 24rpx 32rpx 60rpx;
  box-sizing: border-box;
}

.page-body {
  margin-top: 24rpx;
}

/* 动作行：发丝线上方并排两个次级入口 */
.action-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 20rpx;
}

.consult-link {
  font-size: 24rpx;
  font-weight: 600;
  color: #6e47b0;
  padding: 10rpx 0;
  transition: opacity 0.2s ease;

  &:active {
    opacity: 0.6;
  }
}

.rotate-btn {
  font-size: 24rpx;
  color: #8a8a92;
  padding: 10rpx 0;

  &.disabled {
    opacity: 0.45;
  }
}

.page-hint {
  padding: 32rpx 24rpx 0;
  text-align: center;
}

.hint-text {
  font-size: 24rpx;
  line-height: 1.7;
  color: #5c5c64;
}
</style>
