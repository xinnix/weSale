/**
 * 小程序端 AI 生成内容显著标识文案（微信审核「AI 生成内容标识不清晰」整改）。
 * - 每个文案均含「人工智能（AI）生成」与「仅供参考」；配合 AiContentNotice 徽章「AI生成」。
 * - 服务端 assistant 接口未下发 aiGenerated/disclaimer 字段，统一用本文件常量；
 *   若未来接口下发字段，消费方优先服务端文案、回落本常量。
 */

/** 显著标识徽章文案（字面含「AI生成」） */
export const AI_CONTENT_BADGE = 'AI生成'

/** 小如（AI 助手）对话面板常驻标识（沿用原助手页内联合规文案） */
export const AI_ASSISTANT_DISCLAIMER = '内容由人工智能（AI）生成，仅供参考，请注意甄别'
