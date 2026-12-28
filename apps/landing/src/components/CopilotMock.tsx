'use client';

import { useState } from 'react';
import { MenuBook, Meditation } from '@/components/icons';

function PsyBar({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div>
      <div className="mb-1 flex flex-wrap justify-between gap-x-2 text-ink-muted">
        <span className="whitespace-nowrap">{label}</span>
        <span className="whitespace-nowrap font-mono tabular-nums text-ink">
          {value.toFixed(2)}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-canvas-deep">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${value * 100}%` }} />
      </div>
    </div>
  );
}

const ASSETS = [
  { label: '过往托付', value: '6 笔订单' },
  { label: '累计共鸣', value: '¥2,460' },
  { label: '暖心积分', value: '278 分' },
];

const PSY = [
  { label: '关切焦虑', value: 0.72, tone: 'bg-accent' },
  { label: '价值敏感', value: 0.35, tone: 'bg-accent-bright/60' },
  { label: '品牌信赖', value: 0.81, tone: 'bg-lime' },
];

const STRATEGIES = [
  {
    key: '甲',
    title: '阶段抚慰 · 释怀焦虑',
    gist: '细致讲清从 2 段到 3 段的营养过渡，先安抚换段时的敏感担忧',
  },
  {
    key: '乙',
    title: '善意礼遇 · 抵扣方案',
    gist: '结合现有 278 积分换算为实际权益，不喧哗地减轻顾虑',
  },
  {
    key: '丙',
    title: '适时提醒 · 余量衔接',
    gist: '依据每日用量推算开罐周期，恰于余量告罄前温和递补',
  },
];

/** 「确认发送」按钮：终态动作使用墨黑 pill（对齐侧边栏 Copilot 设计规范），发送后转信号绿 */
function ConfirmButton() {
  const [sent, setSent] = useState(false);

  return (
    <button
      onClick={() => {
        setSent(true);
        setTimeout(() => setSent(false), 1800);
      }}
      className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-medium transition-all active:scale-[0.97] ${
        sent ? 'bg-signal text-canvas' : 'bg-cta text-canvas hover:bg-cta-hover'
      }`}
    >
      {sent ? '心意已达' : '确认发送'}
    </button>
  );
}

/**
 * 企微侧边栏「智能副驾」的示意面板（对齐 apps/sidebar & apps/miniapp 视觉体系）。
 * 数据与真实能力一一对应：画像/积分/渠道归因、意图与心理状态、3 策略话术、发送人工确认红线。
 */
export default function CopilotMock() {
  return (
    <div className="glass-card w-full rounded-[26px] p-6 shadow-card-lg sm:p-8">
      {/* 面板头 */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-canvas-border pb-4">
        <div className="flex items-center gap-2 text-ink">
          <MenuBook className="h-5 w-5 text-accent" />
          <span className="font-serif text-sm font-medium">智能副驾 · 顾客心境侧边栏</span>
        </div>
        <div className="chip-lilac font-mono">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
          <span>智能副驾守护中</span>
        </div>
      </div>

      {/* 顾客心相横幅 */}
      <div className="mb-5 rounded-[20px] border border-accent-line/45 bg-canvas-deep p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-accent-line/70 bg-accent-tint font-serif font-medium text-accent">
              林
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-serif text-base font-medium text-ink">林女士</span>
                <span className="font-mono text-xs text-ink-muted">来源：包裹心意卡 A03</span>
              </div>
              <span className="text-xs text-ink-muted">常购高端奶粉 · 重视细微品质</span>
            </div>
          </div>
          <span className="chip-lime">深厚信任</span>
        </div>

        <div className="grid grid-cols-3 gap-2 border-t border-canvas-border pt-3 text-center">
          {ASSETS.map((a) => (
            <div key={a.label} className="p-2">
              <span className="block text-xs text-ink-muted">{a.label}</span>
              <span
                className={`text-sm font-semibold tabular-nums ${
                  a.label === '暖心积分' ? 'font-mono text-signal' : 'text-ink'
                }`}
              >
                {a.value}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* 当下意图与心境雷达：浅紫 AI 洞察卡 */}
      <div className="lilac-card mb-5 rounded-[20px] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
          <span className="font-medium text-ink">当下心境体察：考虑转段 (2 段 → 3 段)</span>
          <span className="whitespace-nowrap font-mono tabular-nums text-accent">共鸣度 98.4%</span>
        </div>
        <div className="grid grid-cols-3 gap-3 rounded-xl bg-white/90 p-3 text-xs">
          {PSY.map((p) => (
            <PsyBar key={p.label} label={p.label} value={p.value} tone={p.tone} />
          ))}
        </div>
      </div>

      {/* 三重心意构思 */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between px-1 text-xs text-ink-muted">
          <span>三重心意构思 · 逐条斟酌</span>
          <span className="font-medium text-accent">顾问审阅后发出</span>
        </div>

        {STRATEGIES.map((s) => (
          <div
            key={s.key}
            className="flex items-center justify-between gap-4 rounded-[18px] border border-accent-line/45 bg-canvas-deep p-3.5 transition-colors hover:border-accent/50"
          >
            <div className="flex min-w-0 flex-col">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-accent">{s.key} /</span>
                <span className="whitespace-nowrap text-xs font-medium text-ink">{s.title}</span>
              </div>
              <p className="mt-0.5 truncate text-xs text-ink-muted">{s.gist}</p>
            </div>
            <ConfirmButton />
          </div>
        ))}
      </div>

      {/* 安静的脚注 */}
      <div className="mt-5 flex items-center justify-center gap-2 border-t border-canvas-border pt-3 text-center text-xs text-ink-muted">
        <Meditation className="h-4 w-4 shrink-0 text-signal" />
        <span>AI 不替你发消息 · 每一次触达皆为人心的慎重投射</span>
      </div>
    </div>
  );
}
