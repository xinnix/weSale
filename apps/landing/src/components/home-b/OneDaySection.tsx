import Reveal from '@/components/Reveal';

/**
 * B 组 01 · 同一天，两种过法：老板的一天逐时刻前后对照。
 * 每个时刻写清两件事——它已经做了什么、人只做了什么。人的动作永远是一个小动作。
 * 「有了它」的内容只写产品现有能力（见 docs/product/business-overview.md）。
 */
const MOMENTS = [
  {
    time: '23:12',
    label: '夜里',
    before: '有人问「哺乳期能用这个精华吗」，没人回。明早回「在的」，她已经在别家下过单。',
    after: '它接了、答了，用你的产品知识和你的口气；该人出面的，连同交接卡转给你的人。',
    action: '在睡',
  },
  {
    time: '08:30',
    label: '睁眼',
    before: '几十条没回的消息，一条条翻，越翻越心慌。',
    after: '企微里一条日报已经到了：成交几单，哪几条等你的人。',
    action: '看一眼',
  },
  {
    time: '10:00',
    label: '高峰',
    before: '你放下手头的事顶班，第三遍回答「什么时候发货」。',
    after: '它在答：发货、成分、优惠、订单到哪了。客户不用等，你不用顶。',
    action: '做你的事',
  },
  {
    time: '15:00',
    label: '下午',
    before: '隐约记得有客户该回访，想不起是谁，翻聊天记录翻了半小时。',
    after: '复购窗口到了，待办和话术已经送到你的销售手里；客户那边，小程序也提醒了她。',
    action: '点一下',
  },
  {
    time: '19:00',
    label: '傍晚',
    before: '想知道今天卖得怎样，运营说明天拉表。',
    after: '「今天卖得怎么样」——问一句，答案自己来。',
    action: '问一句',
  },
  {
    time: '23:00',
    label: '睡前',
    before: '手机还在响。回，睡不好；不回，怕丢单。',
    after: '还是有人在问，有人在接。',
    action: '睡了',
  },
];

const RELIEF = [
  { role: '经营者 · 你', claim: '不用盯着', body: '早上看一眼日报，想知道什么，问一句。' },
  { role: '销售', claim: '不用想破头', body: '开口之前就认识这位客户，话术现成，点一下就发。' },
  { role: '顾客', claim: '不用重复自己', body: '这家店记得她，到点有人想起她。' },
];

const COLS = 'grid grid-cols-[120px_minmax(0,1fr)_minmax(0,1.25fr)_136px] gap-x-8';

export default function OneDaySection() {
  return (
    <section id="one-day" className="scroll-mt-24 py-24">
      <div className="mx-auto max-w-7xl px-6 lg:px-12">
        <Reveal className="mb-14 max-w-3xl">
          <span className="font-mono text-xs font-medium uppercase tracking-widest text-accent">
            01 / 同一天，两种过法
          </span>
          <h2 className="mt-2 mb-4 text-3xl font-semibold leading-snug text-ink sm:text-4xl">
            没有它，事事在你身上；
            <br />
            有了它，<span className="text-accent">大部分已经处理好了</span>。
          </h2>
          <p className="text-base leading-relaxed text-ink-soft">
            拿老板的一天过一遍。每个时刻先看「没有它」，再看「有了它」——它已经做了什么，你只做了什么。
          </p>
        </Reveal>

        {/* 桌面：四栏对照表 */}
        <Reveal className="hidden lg:block">
          <div
            className={`${COLS} border-b border-canvas-border pb-4 font-mono text-xs uppercase tracking-widest text-ink-muted`}
          >
            <span>时刻</span>
            <span>没有它</span>
            <span className="text-accent">有了它 · 它已经做了</span>
            <span className="text-right">你只做了</span>
          </div>
          {MOMENTS.map((m) => (
            <div key={m.time} className={`${COLS} items-center border-b border-canvas-border py-7`}>
              <div>
                <div className="font-mono text-2xl font-medium text-ink">{m.time}</div>
                <div className="mt-1 text-sm text-ink-muted">{m.label}</div>
              </div>
              <p className="text-base leading-relaxed text-ink-muted">{m.before}</p>
              <div className="relative pl-5">
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-0 w-0.5 rounded-full bg-accent/60"
                />
                <p className="text-base leading-relaxed text-ink-soft">{m.after}</p>
              </div>
              <div className="text-right">
                <span className="inline-flex rounded-full bg-signal-soft px-3.5 py-1.5 text-sm font-medium text-signal">
                  {m.action}
                </span>
              </div>
            </div>
          ))}
        </Reveal>

        {/* 移动端：每个时刻一张卡，上下两段 */}
        <Reveal stagger className="lg:hidden">
          {MOMENTS.map((m) => (
            <div
              key={m.time}
              className="mb-4 rounded-xl border border-canvas-border bg-canvas-card p-5 shadow-card"
            >
              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <span className="font-mono text-xl font-medium text-ink">{m.time}</span>
                  <span className="ml-2 text-sm text-ink-muted">{m.label}</span>
                </div>
                <span className="shrink-0 rounded-full bg-signal-soft px-3 py-1 text-xs font-medium text-signal">
                  你只做了：{m.action}
                </span>
              </div>
              <p className="mt-4 rounded-lg border border-dashed border-ink/15 bg-canvas-deep p-4 text-sm leading-relaxed text-ink-muted">
                <span className="mr-2 font-mono text-xs tracking-wider">没有它</span>
                {m.before}
              </p>
              <p className="mt-3 rounded-lg border border-accent/25 bg-accent-tint p-4 text-sm leading-relaxed text-ink-soft">
                <span className="mr-2 font-mono text-xs tracking-wider text-accent">有了它</span>
                {m.after}
              </p>
            </div>
          ))}
        </Reveal>

        {/* 收束：情绪峰 + slogan + 三个角色各自轻松 */}
        <Reveal className="mt-12">
          <div className="rounded-2xl border border-accent/20 bg-canvas-card px-7 py-9 text-center shadow-card sm:px-10">
            <p className="text-2xl font-semibold leading-snug text-ink sm:text-3xl">
              还是这一天。<span className="text-accent">它还在，你可以不在。</span>
            </p>
            <p className="mt-3 font-mono text-xs tracking-widest text-ink-muted">
              询问有回音 · 关系有记忆 · 生意有答案
            </p>
            <div className="mt-8 grid grid-cols-1 gap-4 text-left sm:grid-cols-3">
              {RELIEF.map((r) => (
                <div
                  key={r.role}
                  className="border-t border-canvas-border pt-4 sm:border-t-0 sm:border-l sm:pl-5"
                >
                  <div className="font-mono text-xs tracking-wider text-ink-muted">{r.role}</div>
                  <div className="mt-1 text-lg font-medium text-ink">{r.claim}</div>
                  <p className="mt-1 text-sm leading-relaxed text-ink-soft">{r.body}</p>
                </div>
              ))}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
