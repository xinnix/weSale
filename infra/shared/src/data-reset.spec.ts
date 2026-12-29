import { describe, expect, it } from 'vitest';
import {
  DATA_RESET_GROUPS,
  DATA_RESET_PRESET_TEST_TABLES,
  DATA_RESET_TABLE_GROUP,
  computeDataResetClosure,
  isDataResetEnabled,
  type DataResetForeignKeyEdge,
} from './data-reset.js';

describe('数据重置表分类自洽性', () => {
  it('预设测试业务表 = test 分组的全部表', () => {
    const testGroup = DATA_RESET_GROUPS.find((g) => g.key === 'test');
    expect(testGroup).toBeDefined();
    expect(DATA_RESET_PRESET_TEST_TABLES).toEqual(testGroup!.tables.map((t) => t.name));
    expect(DATA_RESET_PRESET_TEST_TABLES.length).toBeGreaterThan(30);
    for (const name of DATA_RESET_PRESET_TEST_TABLES) {
      expect(DATA_RESET_TABLE_GROUP[name]).toBe('test');
    }
  });
});

describe('computeDataResetClosure 闭包计算', () => {
  const edges: DataResetForeignKeyEdge[] = [
    { child: 'order_items', parent: 'orders' },
    { child: 'points_notices', parent: 'points_ledgers' },
    { child: 'coupon_templates', parent: 'products' },
    { child: 'orders', parent: 'products' },
    { child: 'wecom_messages', parent: 'wecom_configs' },
  ];

  it('沿外键反向递归到不动点', () => {
    const closure = computeDataResetClosure(['orders'], edges);
    expect(closure.requiredTables).toEqual(['orders', 'order_items']);
    expect(closure.missingTables).toEqual(['order_items']);
  });

  it('闭包触及硬保护表时列出硬保护表', () => {
    const closure = computeDataResetClosure(['admins'], edges);
    expect(closure.hardProtectedTables).toEqual(['admins']);
  });

  it('闭包含未勾选普通表时列出缺失表，不做静默连带', () => {
    const closure = computeDataResetClosure(['products'], edges);
    expect(closure.missingTables).toEqual(['orders', 'order_items', 'coupon_templates']);
    expect(closure.hardProtectedTables).toEqual([]);
  });

  it('已勾选完整闭包时 missing 为空', () => {
    const closure = computeDataResetClosure(['points_ledgers', 'points_notices'], edges);
    expect(closure.missingTables).toEqual([]);
    expect(closure.requiredTables).toEqual(['points_ledgers', 'points_notices']);
  });

  it('闭包含目录外未知表时单独报告（防止 schema 漂移漏删）', () => {
    const closure = computeDataResetClosure(
      ['orders'],
      [
        { child: 'orders', parent: 'orders' },
        { child: 'secret_new_table', parent: 'orders' },
      ],
    );
    expect(closure.unknownTables).toEqual(['secret_new_table']);
  });
});

describe('isDataResetEnabled', () => {
  it('仅 DATA_RESET_ENABLED=true 时开启（默认关闭）', () => {
    expect(isDataResetEnabled('true')).toBe(true);
    expect(isDataResetEnabled(undefined)).toBe(false);
    expect(isDataResetEnabled('')).toBe(false);
    expect(isDataResetEnabled('TRUE')).toBe(false);
    expect(isDataResetEnabled('1')).toBe(false);
    expect(isDataResetEnabled('false')).toBe(false);
  });
});
