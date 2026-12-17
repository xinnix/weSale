import { describe, expect, it } from 'vitest'
import {
  ADVISOR_GUIDE_EMPTY_HEADLINE,
  ADVISOR_GUIDE_SUB,
  advisorInitial,
  resolveAdvisorGuideState,
} from './advisor-guide'

/**
 * 专属顾问卡纯逻辑：两态判定 + 头像首字兜底
 * 对应顾客端「专属美容师」卡的 staff/add/none 三态，weSale 无门店活码，收敛为两态。
 */

const ADVISOR = { id: 'e1', name: '汪洋', title: '资深顾问' }

describe('resolveAdvisorGuideState', () => {
  it('已分配顾问 → 顾问卡', () => {
    expect(resolveAdvisorGuideState(ADVISOR)).toBe('advisor')
  })

  it('未分配 / 空值 → 引导卡', () => {
    expect(resolveAdvisorGuideState(null)).toBe('empty')
    expect(resolveAdvisorGuideState(undefined)).toBe('empty')
  })
})

describe('advisorInitial', () => {
  it('取姓名首字', () => {
    expect(advisorInitial('汪洋')).toBe('汪')
  })

  it('空名 / 纯空白回落「顾」', () => {
    expect(advisorInitial('')).toBe('顾')
    expect(advisorInitial('   ')).toBe('顾')
    expect(advisorInitial(null)).toBe('顾')
  })
})

describe('文案常量', () => {
  it('副行与未分配引导标题保持对齐美容师卡节奏', () => {
    expect(ADVISOR_GUIDE_SUB).toBe('你的专属顾问，企微保持联系')
    expect(ADVISOR_GUIDE_EMPTY_HEADLINE).toBe('选一位专属顾问，随时为你解答')
  })
})
