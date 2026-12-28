import { AbNavLinks, HOME_SECTION_NAV_B } from '@/components/AbNav';
import LogoMark from '@/components/LogoMark';

const FOOTER_NAV = [
  { href: '/#paradigm', label: '新范式' },
  { href: '/#architecture', label: '系统架构' },
  { href: '/#highlights', label: '核心亮点' },
  { href: '/#workflow', label: '运营全程' },
  { href: '/#boundaries', label: '衡量与边界' },
];

/** 独立页面与专栏：与首页锚点分栏分开排布 */
const FOOTER_PAGE_NAV = [
  { href: '/benefits', label: '商家的账' },
  { href: '/solutions', label: '行业方案' },
  { href: '/articles', label: '思考', accent: true },
  { href: '/decks/remo-product-deck.pdf', label: '产品讲解 PDF' },
  { href: '/#experience', label: '在线咨询', accent: true },
];

/** 法务链接在协议页上线前不露出（死链比缺失更伤合规叙事） */

export default function Footer() {
  return (
    <footer className="w-full border-t border-accent-line/45 bg-canvas-deep">
      <div className="mx-auto max-w-7xl px-6 py-16 pb-28 md:pb-16 lg:px-12">
        <div className="flex flex-col items-start justify-between gap-8 border-b border-accent-line/40 pb-10 md:flex-row md:items-center">
          <div className="flex items-start gap-3.5">
            <LogoMark className="mt-0.5 h-10 w-10" />
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-serif text-xl font-medium tracking-[0.06em] text-ink">
                  如故
                </span>
                <span className="font-serif text-base italic text-accent">Remo</span>
                <span className="chip-lilac py-0.5 font-mono text-[11px]">Humanist AI</span>
              </div>
              <p className="text-xs text-ink-soft sm:text-sm">
                记住每一个具体的你 — 让私域回归人与人之间朴素而真实的共鸣
              </p>
              <p className="font-mono text-xs tracking-wider text-ink-muted">
                Remo，取自 <span className="text-accent">Re</span>·memory ——
                再次记起；如同故人重逢，一切如故。
              </p>
            </div>
          </div>

          <nav
            className="flex flex-wrap items-center gap-x-4 gap-y-2.5 text-xs text-ink-soft sm:gap-x-5"
            aria-label="页脚导航"
          >
            {/* 章节链接随访客分组切换：B 组访客看到的是老板的一天那几章 */}
            <AbNavLinks
              a={FOOTER_NAV}
              b={HOME_SECTION_NAV_B}
              className="py-1 transition-colors hover:text-accent"
            />
            <span aria-hidden className="mx-1 hidden h-3 w-px bg-accent-line/60 sm:inline-block" />
            {FOOTER_PAGE_NAV.map((item) => (
              <a
                key={item.label}
                href={item.href}
                className={`py-1 transition-colors hover:text-accent ${
                  item.accent ? 'font-medium text-accent' : ''
                }`}
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>

        <div className="flex flex-col items-center justify-between gap-4 pt-8 font-mono text-xs text-ink-muted sm:flex-row">
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 sm:justify-start">
            <span>© {new Date().getFullYear()} 如故 Remo · 润物细无声</span>
            {/* ICP 备案：按工信部要求标注备案号并链接至备案系统 */}
            <a
              href="https://beian.miit.gov.cn/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center transition-colors hover:text-accent"
            >
              陕ICP备19014906号-3
            </a>
          </div>
          <div className="flex items-center gap-3">
            <span>严格遵循行业合规与数据安全隔离准则</span>
            <span className="h-1.5 w-1.5 rounded-full bg-lime" />
            <span>节点静谧运转</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
