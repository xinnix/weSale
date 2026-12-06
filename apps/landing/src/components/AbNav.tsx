'use client';

export type NavItem = { href: string; label: string };

/** 首页 B 组（老板的一天）的章节；顶部导航与页脚共用同一套 */
export const HOME_SECTION_NAV_B: NavItem[] = [
  { href: '/#one-day', label: '同一天' },
  { href: '/#three-words', label: '三个词' },
  { href: '/#boundary', label: '敢放手' },
  { href: '/#ledger', label: '算笔账' },
];

type Props = {
  /** A 组（原首页）的章节链接 */
  a: NavItem[];
  /** B 组（老板的一天）的章节链接 */
  b: NavItem[];
  className: string;
  /** 移动端抽屉用：点任一链接后收起抽屉 */
  onNavigate?: () => void;
};

/**
 * 随首页 A/B 分组切换的章节链接。
 *
 * 二级页是静态页，服务端不知道访客分组，所以两套链接都渲染进 HTML：
 * layout 里的内联脚本在首屏前把分组 cookie 写到 <html data-ab-home>，
 * globals.css 据此显隐（默认露出 A 组，不跑脚本的爬虫也只看到 A 组）。
 * 外层用 display: contents，让链接直接参与父级的 flex 排布。
 */
export function AbNavLinks({ a, b, className, onNavigate }: Props) {
  const groups: [string, NavItem[]][] = [
    ['a', a],
    ['b', b],
  ];
  return (
    <>
      {groups.map(([group, items]) => (
        <span key={group} data-ab-nav={group} className="contents">
          {items.map((item) => (
            <a key={item.href} href={item.href} onClick={onNavigate} className={className}>
              {item.label}
            </a>
          ))}
        </span>
      ))}
    </>
  );
}
