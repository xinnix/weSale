import { ArrowRight } from '@/components/icons';
import Reveal from '@/components/Reveal';
import { INDUSTRIES } from '@/lib/industries';
import { RECALL_RATES, computeRoi, formatThousand } from '@/lib/roi';

/**
 * B 组 04 · 账：佐证而不是主线，一屏带过。
 * 数字不写死——用 /benefits 测算器同一套算式与行业预设现算（见 lib/roi.ts 的口径红线）。
 */
const preset = INDUSTRIES.find((i) => i.key === 'beauty') ?? INDUSTRIES[0];
const d = preset.defaults;
const roi = computeRoi({ ...d, recallTier: preset.recallTierDefault });
const recallPerHundred = Math.round(RECALL_RATES[preset.recallTierDefault] * 100);

export default function LedgerSection() {
  return (
    <section id="ledger" className="border-y border-canvas-border bg-canvas-deep py-24">
      <div className="mx-auto max-w-7xl px-6 lg:px-12">
        <Reveal className="mb-14 max-w-3xl">
          <span className="font-mono text-xs font-medium uppercase tracking-widest text-accent">
            04 / 轻松之外，账也更好看
          </span>
          <h2 className="mt-2 mb-4 text-3xl font-semibold leading-snug text-ink sm:text-4xl">
            收益不讲故事，摊成一本账。
          </h2>
          <p className="text-base leading-relaxed text-ink-soft">
            机制测算，默认取最保守的一档。省的和挣的分列，不加总。
          </p>
        </Reveal>

        <Reveal stagger className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="flex flex-col rounded-xl border border-canvas-border bg-canvas-card p-7 shadow-card">
            <span className="font-mono text-xs tracking-widest text-ink-muted">省的账</span>
            <h3 className="mt-2 text-xl font-medium leading-snug text-ink">
              {d.agents} 个客服的咨询量，{roi.headcountAfter} 人接住
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-ink-soft">
              咨询高峰和夜里不用加人，也不用丢单。
            </p>
            <p className="mt-auto border-t border-canvas-border pt-5">
              <span className="text-3xl font-semibold text-ink">
                ¥{formatThousand(roi.laborSavingAnnual)}
              </span>
              <span className="ml-2 text-sm text-ink-muted">/ 年 · 人力费用节省</span>
            </p>
          </div>
          <div className="flex flex-col rounded-xl border border-canvas-border bg-canvas-card p-7 shadow-card">
            <span className="font-mono text-xs tracking-widest text-ink-muted">挣的账</span>
            <h3 className="mt-2 text-xl font-medium leading-snug text-ink">
              一百位老客，只算 {recallPerHundred} 位多下一单
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-ink-soft">
              漏接的咨询接住了；该复购的客户，到点有人想起她。
            </p>
            <p className="mt-auto border-t border-canvas-border pt-5">
              <span className="text-3xl font-semibold text-ink">
                ¥{formatThousand(roi.recoveredRevenueAnnual)}
              </span>
              <span className="ml-2 text-sm text-ink-muted">/ 年 · 回捞营业额，不是利润</span>
            </p>
          </div>
        </Reveal>

        <Reveal className="mt-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <p className="max-w-2xl text-xs leading-relaxed text-ink-muted">
            按一家{preset.label}
            腰部店铺的典型参数测算：{d.agents} 位客服 · 月薪 ¥{formatThousand(d.salary)} · 月{' '}
            {formatThousand(d.inquiries)} 次咨询 · 客单 ¥{d.aov} · 月 {formatThousand(d.orders)}{' '}
            单。 不是收益承诺——你的店不同，换你的数字再算一遍。
          </p>
          <a
            href="/benefits"
            className="inline-flex shrink-0 items-center gap-2 rounded-full border border-canvas-border bg-canvas px-6 py-3 text-sm font-medium tracking-wide text-ink-soft transition-all hover:border-accent hover:text-accent"
          >
            <span>换你的数字，再算一遍</span>
            <ArrowRight className="h-4 w-4" />
          </a>
        </Reveal>
      </div>
    </section>
  );
}
