import Reveal from '@/components/Reveal';

/**
 * B 组 03 · 你敢放手的底气：说清「它做到哪，人从哪接」。
 * 轻松要可信，靠的是边界。四条都对应产品现有机制（vision 防走偏红线 / business-overview）。
 */
const BOUNDARIES = [
  {
    title: '发给客户的话，由你的员工点发送',
    body: '它写好，不代发。话术、商品卡、兑换卡，都由你的人确认了再出去。',
  },
  {
    title: '客人生气了、过敏了，先给人',
    body: '售后情绪不交给它。投诉、用后不适、负面评价，人工优先。',
  },
  {
    title: '它不替你承诺、不替你破价、不擅自发券',
    body: '说过的每句话带出处，做过的每个自动动作有记录，可查、可回滚。',
  },
  {
    title: '客户资料和聊天记录在你自己的实例里',
    body: '每家商家一套独立部署。你养的不是平台账号，是带得走的客户资产。',
  },
];

export default function BoundarySection() {
  return (
    <section id="boundary" className="py-24">
      <div className="mx-auto max-w-7xl px-6 lg:px-12">
        <Reveal className="mb-14 max-w-3xl">
          <span className="font-mono text-xs font-medium uppercase tracking-widest text-accent">
            03 / 你敢放手的底气
          </span>
          <h2 className="mt-2 mb-4 text-3xl font-semibold leading-snug text-ink sm:text-4xl">
            它把活干到最后一米，
            <br />
            最后一米<span className="text-accent">留给你的人</span>。
          </h2>
          <p className="text-base leading-relaxed text-ink-soft">
            只讲「全自动」，只会换来两种结果：不敢信，或者上线第一天失望。轻松之所以可信，是因为说清了边界。
          </p>
        </Reveal>

        <Reveal stagger className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {BOUNDARIES.map((b) => (
            <div
              key={b.title}
              className="rounded-xl border border-canvas-border bg-canvas-card p-7 shadow-card"
            >
              <span
                aria-hidden
                className="mb-5 flex h-9 w-9 items-center justify-center rounded-full bg-accent-tint text-accent"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <h3 className="text-xl font-medium leading-snug text-ink">{b.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-ink-soft">{b.body}</p>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
