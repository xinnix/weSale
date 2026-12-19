/**
 * 品牌标：紫色系圆形底 + 紫渐变四角星（参考 2026-12-18 用户提供的图形）。
 * 四角星 = 「灵光一现 / 记忆被点亮」，Remo = Re·memory。
 * 星形用双向渐变 + 高光叠层做出立体感；圆底为浅紫渐变托住星形。
 * 与 landing `apps/landing/src/components/LogoMark.tsx` 同源（admin 未启用 Tailwind，故用 size prop 定尺寸）。
 */
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 96 96"
      width={size}
      height={size}
      role="img"
      aria-label="如故 Remo"
      style={{ flexShrink: 0 }}
    >
      <defs>
        <linearGradient id="remo-mark-disc" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0" stopColor="#F7F2FE" />
          <stop offset="1" stopColor="#E3D6F7" />
        </linearGradient>
        <radialGradient id="remo-mark-sheen" cx="0.32" cy="0.26" r="0.9">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.65" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="remo-mark-star" x1="0.18" y1="0.05" x2="0.82" y2="0.95">
          <stop offset="0" stopColor="#A585DC" />
          <stop offset="0.48" stopColor="#6E47B0" />
          <stop offset="1" stopColor="#452775" />
        </linearGradient>
        <linearGradient id="remo-mark-star-light" x1="0.1" y1="0" x2="0.75" y2="0.8">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.5" />
          <stop offset="0.55" stopColor="#FFFFFF" stopOpacity="0.08" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <filter id="remo-mark-shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2.5" stdDeviation="3" floodColor="#3F2A66" floodOpacity="0.28" />
        </filter>
      </defs>
      <circle cx="48" cy="48" r="48" fill="url(#remo-mark-disc)" />
      <circle cx="48" cy="48" r="48" fill="url(#remo-mark-sheen)" />
      <path
        d="M48 13 C50.6 32.2 63.8 45.4 83 48 C63.8 50.6 50.6 63.8 48 83 C45.4 63.8 32.2 50.6 13 48 C32.2 45.4 45.4 32.2 48 13 Z"
        fill="url(#remo-mark-star)"
        filter="url(#remo-mark-shadow)"
      />
      <path
        d="M48 13 C50.6 32.2 63.8 45.4 83 48 C63.8 50.6 50.6 63.8 48 83 C45.4 63.8 32.2 50.6 13 48 C32.2 45.4 45.4 32.2 48 13 Z"
        fill="url(#remo-mark-star-light)"
      />
    </svg>
  );
}
