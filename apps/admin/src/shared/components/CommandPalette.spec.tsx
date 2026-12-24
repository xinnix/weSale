import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { useLocation } from 'react-router-dom';
import { ADMIN_NAV, parseEnabledModules } from '@wesale/shared';
import { renderWithProviders } from '../../test/render';
import { CommandPalette } from './CommandPalette';
import { buildCommandPaletteEntries, filterCommandPaletteEntries } from './commandPaletteUtils';

const mockUserRef = vi.hoisted(() => ({
  current: {
    permissions: [] as string[],
    roles: [{ slug: 'super_admin' }] as Array<{ slug: string }>,
  },
}));

vi.mock('../auth', () => ({
  useAuth: () => ({ user: mockUserRef.current }),
}));

function LocationProbe() {
  const loc = useLocation();
  return (
    <div data-testid="current-url">
      {loc.pathname}
      {loc.search}
    </div>
  );
}

describe('commandPaletteUtils 纯函数', () => {
  it('空 query 返回全部入口，且索引包含页面与可见子 Tab', () => {
    const entries = buildCommandPaletteEntries(
      { permissions: [], roles: [{ slug: 'super_admin' }] },
      parseEnabledModules(),
    );
    expect(entries.length).toBeGreaterThan(ADMIN_NAV.length);
    expect(entries.some((e) => e.path === '/dashboard' && e.group === '工作台')).toBe(true);
    expect(entries.some((e) => e.path === '/points?tab=gifts' && e.isTab)).toBe(true);
    expect(filterCommandPaletteEntries(entries, '   ')).toEqual(entries);
    expect(filterCommandPaletteEntries(entries, '')).toEqual(entries);
  });

  it('按权限过滤非超管页面：仅有 order:read 时只可见订单管理等工作台入口', () => {
    const entries = buildCommandPaletteEntries(
      { permissions: ['order:read'], roles: [] },
      parseEnabledModules(),
    );
    expect(entries.some((e) => e.path === '/orders')).toBe(true);
    expect(entries.some((e) => e.path === '/roles')).toBe(false);
    expect(entries.some((e) => e.path === '/products')).toBe(false);
    // 登录即可见的工作台入口仍保留
    expect(entries.some((e) => e.path === '/dashboard')).toBe(true);
  });
});

describe('CommandPalette 索引构建与过滤', () => {
  it('模块开关关闭的模块即使对 super_admin 也不进入命令面板；开启后自动出现', () => {
    const superAdmin = { permissions: [], roles: [{ slug: 'super_admin' }] };

    const allOff = buildCommandPaletteEntries(superAdmin, parseEnabledModules('none'));
    expect(allOff.some((e) => e.path === '/pos')).toBe(false);
    expect(allOff.some((e) => e.path === '/external-orders')).toBe(false);
    expect(allOff.some((e) => e.path === '/content-tasks')).toBe(false);
    expect(allOff.some((e) => e.path === '/kf/style')).toBe(false);

    const posEnabled = buildCommandPaletteEntries(superAdmin, parseEnabledModules('pos'));
    expect(posEnabled.some((e) => e.path === '/pos')).toBe(true);
    expect(posEnabled.some((e) => e.path === '/external-orders')).toBe(false);
  });

  it('按权限过滤页面与子 Tab（如仅持 gift:read 时可见积分商城礼品，不可见会员等级）', () => {
    const entries = buildCommandPaletteEntries(
      { permissions: ['gift:read'], roles: [] },
      parseEnabledModules(),
    );
    expect(entries.some((e) => e.path === '/points')).toBe(true);
    expect(entries.some((e) => e.path === '/points?tab=gifts')).toBe(true);
    expect(entries.some((e) => e.path === '/points?tab=levels')).toBe(false);
    expect(entries.some((e) => e.path === '/roles')).toBe(false);
  });

  it('支持按中文菜单名、子 Tab 名、历史别名关键词模糊搜索', () => {
    const entries = buildCommandPaletteEntries(
      { permissions: [], roles: [{ slug: 'super_admin' }] },
      parseEnabledModules(),
    );

    expect(filterCommandPaletteEntries(entries, '会员等级').map((e) => e.path)).toContain(
      '/points?tab=levels',
    );
    expect(filterCommandPaletteEntries(entries, '营销记录').map((e) => e.path)).toContain(
      '/marketing-strategies?tab=runs',
    );
    expect(filterCommandPaletteEntries(entries, '企微消息').map((e) => e.path)).toContain(
      '/notify/records?tab=messages',
    );
    expect(filterCommandPaletteEntries(entries, '通知推送').map((e) => e.path)).toContain(
      '/notify/records?tab=notify',
    );
    expect(filterCommandPaletteEntries(entries, '加好友欢迎语').map((e) => e.path)).toContain(
      '/live-codes?tab=welcome',
    );
    expect(filterCommandPaletteEntries(entries, '系统体检').map((e) => e.path)).toContain(
      '/settings/overview',
    );
  });

  it('空格分词：每个词均需命中，大小写不敏感，无命中返回空数组', () => {
    const entries = buildCommandPaletteEntries(
      { permissions: [], roles: [{ slug: 'super_admin' }] },
      parseEnabledModules(),
    );

    expect(filterCommandPaletteEntries(entries, '积分 礼品').map((e) => e.path)).toContain(
      '/points?tab=gifts',
    );
    expect(filterCommandPaletteEntries(entries, 'POINTS GIFTS').map((e) => e.path)).toContain(
      '/points?tab=gifts',
    );
    expect(filterCommandPaletteEntries(entries, '积分 不存在的词')).toEqual([]);
  });
});

describe('CommandPalette 交互', () => {
  it('输入关键词后回车直达目标子 Tab 并关闭面板', () => {
    mockUserRef.current = {
      permissions: [],
      roles: [{ slug: 'super_admin' }],
    };
    const onClose = vi.fn();

    renderWithProviders(
      <>
        <CommandPalette open onClose={onClose} enabledModules={parseEnabledModules()} />
        <LocationProbe />
      </>,
      { route: '/dashboard' },
    );

    const input = screen.getByPlaceholderText(/搜索页面/);
    fireEvent.change(input, { target: { value: '小程序物料' } });
    expect(screen.getByText(/获客码与物料 · 小程序物料/)).toBeInTheDocument();

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('current-url')).toHaveTextContent('/live-codes?tab=material');
  });

  it('↑↓ 切换选中项后回车跳转到对应条目', () => {
    mockUserRef.current = {
      permissions: [],
      roles: [{ slug: 'super_admin' }],
    };
    const onClose = vi.fn();

    renderWithProviders(
      <>
        <CommandPalette open onClose={onClose} enabledModules={parseEnabledModules()} />
        <LocationProbe />
      </>,
      { route: '/dashboard' },
    );

    const input = screen.getByPlaceholderText(/搜索页面/);
    fireEvent.change(input, { target: { value: '订单' } });

    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(2);
    expect(options[0]).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(screen.getAllByRole('option')[1]).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(screen.getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('current-url')).toHaveTextContent('/external-orders');
  });

  it('无匹配结果时展示空态且回车不触发跳转', () => {
    const onClose = vi.fn();

    renderWithProviders(
      <>
        <CommandPalette open onClose={onClose} enabledModules={parseEnabledModules()} />
        <LocationProbe />
      </>,
      { route: '/dashboard' },
    );

    const input = screen.getByPlaceholderText(/搜索页面/);
    fireEvent.change(input, { target: { value: '绝对不存在的页面' } });

    expect(screen.getByText('未找到匹配的页面或子 Tab')).toBeInTheDocument();
    expect(screen.getByText('共 0 个入口')).toBeInTheDocument();

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId('current-url')).toHaveTextContent('/dashboard');
  });

  it('按 Esc 关闭面板并重置查询词', () => {
    const onClose = vi.fn();

    renderWithProviders(
      <CommandPalette open onClose={onClose} enabledModules={parseEnabledModules()} />,
      { route: '/dashboard' },
    );

    const input = screen.getByPlaceholderText(/搜索页面/);
    fireEvent.change(input, { target: { value: '订单管理' } });
    expect(screen.getByText('共 1 个入口')).toBeInTheDocument();

    fireEvent.keyDown(input, { key: 'Escape', keyCode: 27 });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(input).toHaveValue('');
  });

  it('点击条目跳转并关闭面板', () => {
    const onClose = vi.fn();

    renderWithProviders(
      <>
        <CommandPalette open onClose={onClose} enabledModules={parseEnabledModules()} />
        <LocationProbe />
      </>,
      { route: '/dashboard' },
    );

    const input = screen.getByPlaceholderText(/搜索页面/);
    fireEvent.change(input, { target: { value: '订单管理' } });
    fireEvent.click(screen.getByRole('option'));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('current-url')).toHaveTextContent('/orders');
  });
});
