/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      fontFamily: {
        // 全站无衬线：系统字体栈优先（SF Pro / PingFang / MiSans），
        // 不加载任何外部字体（中国网络环境不可达），零 FOUT。
        sans: [
          'system-ui',
          '-apple-system',
          '"SF Pro Text"',
          'PingFang SC',
          '"MiSans"',
          '"HarmonyOS Sans SC"',
          'Microsoft YaHei',
          '"Helvetica Neue"',
          'Arial',
          'sans-serif',
        ],
        // 等宽只承担编号、公式、状态码等机器语汇，与系统字体形成质感对撞。
        mono: ['ui-monospace', '"SF Mono"', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      colors: {
        // 冷灰紫底 × 纸白 × 品牌紫 × 青柠——对齐小程序顾客端色板（apps/miniapp/src/uni.scss）
        canvas: {
          DEFAULT: '#FFFFFF',
          deep: '#F6F5F8',
          card: '#FFFFFF',
          border: '#E6E6EC',
        },
        ink: {
          DEFAULT: '#2A2A2E',
          soft: '#5C5C64',
          muted: '#8A8A92',
        },
        accent: {
          DEFAULT: '#6E47B0',
          light: '#57368E',
          tint: '#EFE8F7',
        },
        signal: {
          DEFAULT: '#22A06B',
          soft: '#E8EDC8',
        },
      },
      boxShadow: {
        // 紫灰环境光：与小程序玻璃卡同源，层次靠模糊不靠重色
        card: '0 1px 2px rgba(79, 61, 120, 0.04), 0 8px 24px -8px rgba(79, 61, 120, 0.1)',
        'card-lg': '0 2px 4px rgba(79, 61, 120, 0.05), 0 24px 48px -12px rgba(79, 61, 120, 0.16)',
      },
    },
  },
  plugins: [],
};
