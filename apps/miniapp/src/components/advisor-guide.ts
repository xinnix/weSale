/**
 * 专属顾问卡纯逻辑（信息结构对齐顾客端「专属美容师」卡）
 *
 * 两态：已分配顾问 → 可见顾问卡（头像/姓名/职务/专属标记）；
 * 未分配 → 引导卡（先在线咨询兜底）。weSale 的顾问由后端分配并保持粘性，
 * 顾客不选门店也不选人，因此不引入门店/活码字段，只复用信息层级与文案节奏。
 */
import type { AdvisorView } from '@wesale/shared'

export type AdvisorGuideState = 'advisor' | 'empty'

export function resolveAdvisorGuideState(
  advisor: AdvisorView['advisor'] | null | undefined,
): AdvisorGuideState {
  return advisor ? 'advisor' : 'empty'
}

/** 头像兜底字：取名首字，空名回落「顾」 */
export function advisorInitial(name?: string | null): string {
  return name?.trim().slice(0, 1) || '顾'
}

/** 已分配顾问的副行（同美容师卡「你的专属美容师，企微保持联系」） */
export const ADVISOR_GUIDE_SUB = '你的专属顾问，企微保持联系'

/** 未分配态引导文案（weSale 无选人能力，引导到在线咨询） */
export const ADVISOR_GUIDE_EMPTY_HEADLINE = '选一位专属顾问，随时为你解答'
export const ADVISOR_GUIDE_EMPTY_SUB = '暂未匹配到顾问，先在线咨询也一样'
export const ADVISOR_GUIDE_EMPTY_ACTION = '去在线咨询'
