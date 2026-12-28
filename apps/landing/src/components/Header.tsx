'use client';

import { useEffect, useState } from 'react';
import { useWechatKf } from '@/hooks/useWechatKf';
import LogoMark from '@/components/LogoMark';
import { AbNavLinks, HOME_SECTION_NAV_B } from '@/components/AbNav';

/** 首页内锚点分栏：思考/企业主页是独立页面，不与分栏混排 */
const SECTION_NAV = [
  { href: '/#personas', label: '看懂如故' },
  { href: '/#paradigm', label: '新范式' },
  { href: '/#architecture', label: '系统架构' },
  { href: '/#highlights', label: '核心亮点' },
  { href: '/#workflow', label: '运营全程' },
  { href: '/#boundaries', label: '衡量与边界' },
];

/** 独立页面导航：思考为内容专栏 */
const PAGE_NAV = [{ href: '/articles', label: '思考', accent: true }];

export default function Header() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showCta, setShowCta] = useState(false);
  const [atExperience, setAtExperience] = useState(false);
  const { inWechat, openKf } = useWechatKf();

  // 开抽屉时锁定 body 滚动
  useEffect(() => {
    document.body.style.overflow = drawerOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [drawerOpen]);

  // Esc 关闭
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  // 滚过首屏后显现「在线咨询」:桌面端全程可见的转化位
  useEffect(() => {
    const onScroll = () => setShowCta(window.scrollY > window.innerHeight * 0.85);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // 「在线咨询」进入转化终点区(#experience)后隐去，避免与区内 CTA 双主按钮
  useEffect(() => {
    const el = document.getElementById('experience');
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setAtExperience(entry.isIntersecting), {
      threshold: 0.15,
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const consult = () => {
    if (inWechat) {
      openKf();
      return;
    }
    document.getElementById('experience')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 border-b border-accent-line/40 bg-canvas-deep/90 backdrop-blur-xl transition-all">
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-6 lg:px-12">
        {/* 品牌铭牌：新 Logo + 小程序同款衬线字标 */}
        <a href="/" className="group flex items-center gap-3">
          <LogoMark className="h-10 w-10 transition-transform duration-200 group-hover:scale-105" />
          <div className="flex flex-col">
            <div className="flex items-baseline gap-2">
              <span className="font-serif text-[21px] font-medium leading-none tracking-[0.06em] text-ink">
                如故
              </span>
              <span
                className="font-serif text-[16px] italic leading-none tracking-wide text-accent"
                title="Remo = Re·memory，再次记起"
              >
                Remo
              </span>
            </div>
            <span className="mt-1 flex items-center gap-2 text-[11px] tracking-wider text-ink-muted">
              AI 原生私域运营系统
              {/* 词源：Remo = Re·memory，再次记起（大屏常显，窄屏避让） */}
              <span className="hidden items-center gap-2 xl:inline-flex">
                <span aria-hidden className="h-2.5 w-px bg-accent-line/70" />
                <span className="font-mono tracking-wider">
                  <span className="text-accent">Re</span>·memory，再次记起
                </span>
              </span>
            </span>
          </div>
        </a>

        <nav
          className="hidden items-center gap-6 text-sm tracking-wide text-ink-soft md:flex"
          aria-label="主导航"
        >
          {/* 章节分栏随访客分组切换：B 组访客看到的是老板的一天那几章 */}
          <AbNavLinks
            a={SECTION_NAV}
            b={HOME_SECTION_NAV_B}
            className="py-1.5 transition-colors hover:text-accent"
          />
          <span aria-hidden className="h-3.5 w-px bg-accent-line/60" />
          {PAGE_NAV.map((item) => (
            <a
              key={item.href}
              href={item.href}
              {...(item.href.startsWith('http')
                ? { target: '_blank', rel: 'noopener noreferrer' }
                : {})}
              className={
                item.accent
                  ? 'rounded-full border border-accent-line/60 bg-accent-tint/80 px-3.5 py-1 text-xs font-medium text-accent transition-colors hover:border-accent hover:bg-accent-tint'
                  : 'py-1.5 transition-colors hover:text-accent'
              }
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* 桌面端转化位：滚过首屏后显现的墨黑 pill 主 CTA（对齐小程序 brand-cta） */}
        <a
          href="#experience"
          onClick={(e) => {
            e.preventDefault();
            consult();
          }}
          className={`hidden h-10 items-center rounded-full px-5 text-sm font-medium tracking-wide transition-all duration-300 md:inline-flex ${
            showCta && !atExperience
              ? 'translate-y-0 bg-cta text-canvas shadow-card hover:bg-cta-hover active:scale-[0.98]'
              : 'pointer-events-none invisible -translate-y-1 opacity-0'
          }`}
        >
          在线咨询
        </a>

        {/* 移动端汉堡：md 以下唯一导航入口 */}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="打开导航"
          aria-expanded={drawerOpen}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-accent-line/55 bg-white/80 text-ink transition-colors hover:border-accent hover:text-accent md:hidden"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          >
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
      </div>

      {/* 移动端下拉抽屉：顶部落下，点遮罩/Esc/链接关闭 */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="导航菜单"
        >
          <div
            className="absolute inset-0 bg-cta/45 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="absolute inset-x-0 top-0 border-b border-accent-line/50 bg-canvas-deep shadow-card-lg">
            <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-6">
              <div className="flex items-center gap-3">
                <LogoMark className="h-10 w-10" />
                <div className="flex items-baseline gap-2">
                  <span className="font-serif text-[21px] font-medium tracking-[0.06em] text-ink">
                    如故
                  </span>
                  <span className="font-serif text-[16px] italic text-accent">Remo</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="关闭导航"
                className="flex h-11 w-11 items-center justify-center rounded-full border border-accent-line/55 bg-white/80 text-ink transition-colors hover:border-accent hover:text-accent"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            <nav className="flex flex-col px-6 pb-8 pt-2" aria-label="移动导航">
              <div className="glass-card overflow-hidden rounded-[22px] px-5 py-1">
                <AbNavLinks
                  a={SECTION_NAV}
                  b={HOME_SECTION_NAV_B}
                  className="border-b border-canvas-border py-3.5 text-base text-ink-soft transition-colors hover:text-accent"
                  onNavigate={() => setDrawerOpen(false)}
                />
                {PAGE_NAV.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className="block py-3.5 text-base font-medium text-accent transition-colors hover:text-accent-light"
                  >
                    {item.label}
                  </a>
                ))}
              </div>
              <a
                href="#experience"
                onClick={(e) => {
                  e.preventDefault();
                  setDrawerOpen(false);
                  consult();
                }}
                className="btn-cta mt-5 px-6 py-3.5"
              >
                在线咨询
              </a>
              <a
                href="/solutions"
                onClick={() => setDrawerOpen(false)}
                className="btn-secondary mt-2.5 px-6 py-3.5 text-accent"
              >
                查看行业案例
              </a>
            </nav>
          </div>
        </div>
      )}
    </header>
  );
}
