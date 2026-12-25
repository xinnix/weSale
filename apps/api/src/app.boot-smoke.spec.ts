// 启动冒烟：Nest 全图 DI 装配回归防线
//
// compile() 只完成整图 DI 解析 + 构造器执行，不跑生命周期钩子（onModuleInit 等），
// 因此不需要真实 DB/Redis/外网；本仓各服务的外部连接均集中在 onModuleInit 或方法内
// 懒初始化，构造期唯一硬性 env 是 PrismaService 的 DATABASE_URL（缺失直接 throw）。
// 无需 overrideProvider 打桩：没有任何 provider 在构造期发起外部连接或读取凭据文件。
import { beforeAll, describe, expect, it } from 'vitest';
import { Test } from '@nestjs/testing';
import { AppModule } from './app.module';
import { SettingsService } from './modules/settings/settings.service';
import { SettingsModule } from './modules/settings/settings.module';
import { EmployeeService } from './modules/employee/services/employee.service';

describe('AppModule 启动冒烟（全图 DI 装配）', () => {
  beforeAll(() => {
    // PrismaService 构造期强制要求 DATABASE_URL（缺失 throw），CI 无 .env；
    // 注入假连接串即可：pg Pool 构造不发起真实连接，compile() 也不跑 onModuleInit，
    // 不会真正连库。不改 .env 模板，仅进程内注入。
    process.env.DATABASE_URL ??= 'postgresql://smoke:smoke@127.0.0.1:5432/smoke';
  });

  // 整图数百 provider 的编译远超 vitest 默认 5s；给足余量（CI 机更慢）
  it('编译 AppModule 整图：所有 provider 可解析、构造器可执行', { timeout: 120_000 }, async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    expect(moduleRef).toBeDefined();
  });

  // 回归防线：SettingsModule 已 @Global 导出 SettingsService，任何业务模块不得在
  // providers 重复声明（AibotModule 曾因此产生多份互不同步的缓存，
  // 保存平台参数只 reload 最后注册的那份，DI 注入方永远读旧值）。
  it(
    'SettingsService 全图唯一实例：与 SettingsModule strict 导出及业务注入为同一对象',
    { timeout: 120_000 },
    async () => {
      const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
      expect(moduleRef.get(SettingsService, { each: true })).toHaveLength(1);
      const strict = moduleRef.select(SettingsModule).get(SettingsService, { strict: true });
      expect(moduleRef.get(SettingsService)).toBe(strict);
      expect(
        (moduleRef.get(EmployeeService) as unknown as { settings: SettingsService }).settings,
      ).toBe(strict);
    },
  );
});
