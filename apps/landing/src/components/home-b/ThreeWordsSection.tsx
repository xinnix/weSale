import Reveal from '@/components/Reveal';

/**
 * B 组 02 · 对外只讲三个词，每个词回答老板的一个疑问。
 * 顺序固定：简单（我要做什么）→ 自动（谁来干）→ 智能（凭什么做得好）。
 */
const WORDS = [
  {
    word: '简单',
    question: '我要做什么？',
    answer: '你要做的少。',
    items: [
      { title: '接', body: '把微信接进来：客服、企微、小程序，授权配好。' },
      { title: '教', body: '产品资料、历史聊天记录导进去，它学会你的产品和口气，1 天上线。' },
      { title: '点头', body: '该发给客户的话，你的人看一眼、点发送。' },
    ],
    foot: '之后每天：看一眼日报，点一下发送，问一句想问的。',
  },
  {
    word: '自动',
    question: '谁来干？',
    answer: '它已经做了。',
    items: [
      { title: '接', body: '夜里、高峰、节假日，咨询进来就有人答。' },
      { title: '答', body: '查订单、问用法、催发货，按你的知识库回答，带出处。' },
      { title: '跟', body: '该回访的客户到点提醒，待办和话术送到销售手里。' },
      { title: '写', body: '话术、朋友圈、小红书卡片，写好供你挑。' },
      { title: '算', body: '日报每天到，想问什么问一句。' },
    ],
    foot: '大部分事，在你看到之前就处理完了。',
  },
  {
    word: '智能',
    question: '它凭什么做得好？',
    answer: '它越做越像你。',
    items: [
      { title: '记得每一位客户', body: '偏好、禁忌、周期、上次聊了什么——换渠道，不换档案。' },
      { title: '懂你的生意', body: '只按你的产品知识和政策回答，答不了的转给人。' },
      { title: '用你的口气说话', body: '导入历史聊天记录，它学会你的说话口气，像自家老员工。' },
    ],
    foot: '用得越久，越懂你的客户。',
  },
];

export default function ThreeWordsSection() {
  return (
    <section id="three-words" className="border-y border-canvas-border bg-canvas-deep py-24">
      <div className="mx-auto max-w-7xl px-6 lg:px-12">
        <Reveal className="mb-14 max-w-3xl">
          <span className="font-mono text-xs font-medium uppercase tracking-widest text-accent">
            02 / 为什么能这么轻松
          </span>
          <h2 className="mt-2 mb-4 text-3xl font-semibold leading-snug text-ink sm:text-4xl">
            简单，自动，智能。
          </h2>
          <p className="text-base leading-relaxed text-ink-soft">
            三个词，回答你的三个疑问。剩下的说法，都是这三件事的细节。
          </p>
        </Reveal>

        <Reveal stagger className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {WORDS.map((w) => (
            <div
              key={w.word}
              className="flex flex-col rounded-xl border border-canvas-border bg-canvas-card p-7 shadow-card"
            >
              <span className="font-mono text-xs tracking-wider text-ink-muted">{w.question}</span>
              <h3 className="mt-2 text-3xl font-semibold leading-snug text-ink">{w.word}</h3>
              <p className="mt-1 text-base font-medium text-accent">{w.answer}</p>
              <ul className="mt-6 mb-6 space-y-4">
                {w.items.map((it) => (
                  <li key={it.title} className="text-sm leading-relaxed text-ink-soft">
                    <span className="mr-2 font-medium text-ink">{it.title}</span>
                    {it.body}
                  </li>
                ))}
              </ul>
              <p className="mt-auto border-t border-canvas-border pt-4 text-sm leading-relaxed text-ink-soft">
                {w.foot}
              </p>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
