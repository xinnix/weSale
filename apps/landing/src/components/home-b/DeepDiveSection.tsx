import ArchitectureSection from '@/components/ArchitectureSection';
import AssuranceSection from '@/components/AssuranceSection';
import HighlightsSection from '@/components/HighlightsSection';
import JourneySection from '@/components/JourneySection';
import ParadigmSection from '@/components/ParadigmSection';

/**
 * B 组 05 · 想看得更深：原首页的五个体系类章节整体下折叠层，默认收起。
 * 这几节讲的是「我们怎么做」（新旧范式、架构、能力、旅程、度量），是老板视角主线之后的深度内容；
 * 组件原样复用，不另写一份。
 */
export default function DeepDiveSection() {
  return (
    <section id="deep-dive" className="border-t border-accent-line/35 bg-canvas">
      <details className="group">
        <summary className="mx-auto flex max-w-7xl cursor-pointer list-none items-center justify-between gap-6 rounded-xl px-6 py-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 lg:px-12 [&::-webkit-details-marker]:hidden">
          <div>
            <span className="font-mono text-xs font-medium uppercase tracking-widest text-accent">
              05 / 想看得更深
            </span>
            <p className="mt-1.5 font-serif text-lg font-medium leading-snug text-ink sm:text-xl">
              怎么做到的：新旧范式、系统架构、八个能力、关系旅程与边界
            </p>
          </div>
          <span
            aria-hidden
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-accent-line/70 bg-white text-ink-soft transition-all duration-200 group-open:rotate-180 group-open:border-accent group-open:text-accent"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M6 9.5l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </summary>
        {/* 展开后各章节按原样全宽排布，不套容器，免得双层限宽 */}
        <div className="border-t border-canvas-border">
          <ParadigmSection />
          <ArchitectureSection />
          <HighlightsSection />
          <JourneySection />
          <AssuranceSection />
        </div>
      </details>
    </section>
  );
}
