/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      fontFamily: {
        // 衬线字标与展示标题：对齐小程序顾客端（apps/miniapp/src/uni.scss & App.vue），
        // 系统衬线回退栈，零外部字体请求、零 FOUT。
        serif: [
          '"Noto Serif SC"',
          'Georgia',
          '"Songti SC"',
          '"STSong"',
          '"Source Han Serif SC"',
          'serif',
        ],
        // 正文与控件：系统无衬线栈，保持中文可读性与零 FOUT。
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Text"',
          '"PingFang SC"',
          '"MiSans"',
          '"HarmonyOS Sans SC"',
          '"Microsoft YaHei"',
          '"Helvetica Neue"',
          'sans-serif',
        ],
        // 等宽：仅用于编号、公式、时间刻度、参数与可复算账目。
        mono: ['ui-monospace', '"SF Mono"', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      colors: {
        // 对齐小程序顾客端设计系统（apps/miniapp/src/uni.scss & App.vue）：
        // 冷灰紫底 #F6F5F8 × 玻璃纸白 × 品牌紫 #6E47B0 × 青柠 #B7C85A × 墨黑 CTA #1C1C22
        canvas: {
          DEFAULT: '#FFFFFF',
          deep: '#F6F5F8',
          subtle: '#EFEBF5',
          card: '#FFFFFF',
          tint: '#EFE8F7',
          border: '#E6E6EC',
        },
        ink: {
          DEFAULT: '#2A2A2E',
          soft: '#5C5C64',
          muted: '#6F6F78',
        },
        cta: {
          DEFAULT: '#1C1C22',
          hover: '#2F2F38',
        },
        accent: {
          DEFAULT: '#6E47B0',
          light: '#57368E',
          bright: '#8B64C4',
          tint: '#EFE8F7',
          line: '#D2C2E8',
        },
        lime: {
          DEFAULT: '#B7C85A',
          soft: '#E8EDC8',
          mist: '#EEF2D3',
          deep: '#6B7A2A',
          ink: '#4D5817',
        },
        signal: {
          DEFAULT: '#0F7B52',
          soft: '#E8EDC8',
          mint: '#E8F5EF',
        },
      },
      boxShadow: {
        // 紫灰环境光：与小程序 .glass-card（rgba(79, 61, 120, 0.07)）同源
        glass: '0 1px 2px rgba(79, 61, 120, 0.04), 0 10px 28px -8px rgba(79, 61, 120, 0.08)',
        card: '0 1px 2px rgba(79, 61, 120, 0.04), 0 8px 24px -8px rgba(79, 61, 120, 0.09)',
        'card-lg': '0 2px 6px rgba(79, 61, 120, 0.05), 0 22px 46px -12px rgba(79, 61, 120, 0.15)',
      },
    },
  },
  plugins: [],
};
