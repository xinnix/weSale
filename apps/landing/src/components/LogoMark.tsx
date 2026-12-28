/**
 * 品牌标：紫色四角星 + 柔和淡紫圆形底（与小程序顾客端 logo-mark.png 同源）。
 * 使用 640×640 高清原图，确保导航栏、页脚及高清屏下锐利无拉伸。
 */
export default function LogoMark({ className = 'h-10 w-10' }: { className?: string }) {
  return (
    <img
      src="/logo-mark.png"
      alt="如故 Remo"
      width={40}
      height={40}
      decoding="async"
      className={`shrink-0 select-none rounded-full object-contain ring-1 ring-accent-line/45 ${className}`}
    />
  );
}
