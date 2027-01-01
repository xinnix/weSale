import * as bcrypt from 'bcryptjs';
import { PrismaClient, Prisma } from '@wesale/database';
import { ADMIN_NAV_PERMISSIONS, GRANT_PERMISSIONS, GRANT_PERMISSION_LABELS } from '@wesale/shared';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL environment variable is not set');
}

const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);

const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('🌱 Starting seed...');

  // ============================================
  // 1. Permissions
  // ============================================
  console.log('Creating permissions...');

  // 清理已废弃权限（2026-10-25 收口：menu:* 全域废弃 + Dify agent 脚手架遗留）
  //
  // 只清「没有角色在用」的僵尸权限；仍在用的（如 menu:kf 尚待迁移脚本处理）
  // 由 scripts/rbac-migrate-nav.ts 迁移完再删，避免这一步把线上角色权限清空。
  const ZOMBIE_RESOURCE_LIST = ['agent', 'landinglead', 'wecom', 'user'];
  const zombiePermissions = await prisma.permission.findMany({
    where: {
      OR: [
        { resource: { in: ZOMBIE_RESOURCE_LIST } },
        { resource: 'setting', action: { in: ['create', 'delete'] } },
        { resource: 'menu', action: 'agents' },
      ],
    },
    select: { id: true },
  });
  if (zombiePermissions.length > 0) {
    const ids = zombiePermissions.map((p) => p.id);
    await prisma.rolePermission.deleteMany({ where: { permissionId: { in: ids } } });
    await prisma.permission.deleteMany({ where: { id: { in: ids } } });
    console.log(`♻️  Removed ${ids.length} zombie permissions`);
  }

  // 权限种子单一真源：直接消费 @wesale/shared 的 ADMIN_NAV_PERMISSIONS ∪ GRANT_PERMISSIONS，
  // 与 apps/api AdminNavConsistencyService 的 declared 集合 100% 对齐，杜绝手工双写漂移。
  // 注：原 seed 中手写的 wecom_config:{create,read,update,delete} 为已废弃权限（后端 wecom.config
  // router 已移除、全仓无引用），不在 shared 清单中，不再新写入（存量脏数据由一致性校验告警清理）。
  const declaredPermissions = Array.from(new Set([...ADMIN_NAV_PERMISSIONS, ...GRANT_PERMISSIONS]));
  const permissions = await Promise.all(
    declaredPermissions.map((perm) => {
      const splitIdx = perm.lastIndexOf(':');
      const resource = perm.slice(0, splitIdx);
      const action = perm.slice(splitIdx + 1);
      return prisma.permission.upsert({
        where: { resource_action: { resource, action } },
        update: {},
        create: {
          resource,
          action,
          description: GRANT_PERMISSION_LABELS[perm] ?? perm,
        },
      });
    }),
  );

  console.log(`✅ Created ${permissions.length} permissions`);

  // 标签词表系统初始词（意图标签，受控词表冷启动；与 apps/api copilot-generate.service.ts
  // 的 INTENT_LABELS 保持同步——跨包不 import，字面量双写）。
  // 注意：必须在 permissions Promise.all 之外 seed——该数组的返回值会进角色分配循环，
  // 混入 TagDef 行会把 tagDef.id 当 permissionId 用，FK 直接炸。
  await Promise.all(
    (['使用咨询', '价格异议', '安全顾虑', '投诉'] as const).map((name) =>
      prisma.tagDef.upsert({
        where: { name },
        update: {},
        create: { name, status: 'ACTIVE', origin: 'MANUAL', note: '意图标签系统初始词' },
      }),
    ),
  );

  // ============================================
  // 1.5 AgentProfile 初始数据（统一 AI 配置；update: {} 不覆盖运营已改值）
  // ============================================
  console.log('Seeding agent profiles...');
  await prisma.agentProfile.upsert({
    where: { sceneKey: 'kf_reception' },
    update: {},
    create: { sceneKey: 'kf_reception', name: '客服接待人设', enabled: true },
  });
  await prisma.agentProfile.upsert({
    where: { sceneKey: 'copilot_copy' },
    update: {},
    create: { sceneKey: 'copilot_copy', name: '侧边栏话术生成', enabled: true },
  });
  await prisma.agentProfile.upsert({
    where: { sceneKey: 'contact_tags' },
    update: {},
    create: { sceneKey: 'contact_tags', name: '用户画像总结', enabled: true },
  });
  await prisma.agentProfile.upsert({
    where: { sceneKey: 'moment_post' },
    update: {},
    create: { sceneKey: 'moment_post', name: '朋友圈文案', enabled: true },
  });
  await prisma.agentProfile.upsert({
    where: { sceneKey: 'boss_insight' },
    update: {},
    create: { sceneKey: 'boss_insight', name: '经营洞察助手', enabled: true },
  });
  await prisma.agentProfile.upsert({
    where: { sceneKey: 'kf_intent' },
    update: {},
    create: {
      sceneKey: 'kf_intent',
      name: '客服意图分类',
      enabled: true,
      // 意图分类 = 机械短 JSON 输出，无需推理（thinking 只会拖慢首响）
      thinkingEnabled: false,
    },
  });
  await prisma.agentProfile.upsert({
    where: { sceneKey: 'kf_handoff' },
    update: {},
    create: {
      sceneKey: 'kf_handoff',
      name: '客服转接交接摘要',
      enabled: true,
      // 交接摘要 = 短文本抽取，无需推理
      thinkingEnabled: false,
    },
  });
  await prisma.agentProfile.upsert({
    where: { sceneKey: 'customer_profile' },
    update: {},
    create: {
      sceneKey: 'customer_profile',
      name: '客户画像',
      enabled: true,
      // 画像一段话摘要，显式关 thinking（deepseek thinking 吃满 maxTokens 致 content 空的既有坑）
      thinkingEnabled: false,
    },
  });
  await prisma.agentProfile.upsert({
    where: { sceneKey: 'kf_query_fix' },
    update: {},
    create: {
      sceneKey: 'kf_query_fix',
      name: '客服检索查询改写',
      enabled: true,
      // 查询改写 = 机械短输出，无需推理
      thinkingEnabled: false,
    },
  });
  // KF 入站图片理解（媒体管线 L3，docs/dev/kf-media-handling-plan.md §5.5）：
  // VLM 定向客服语境描述；出参纯文本描述，显式关 thinking（deepseek thinking 吃满 maxTokens 既有坑）
  await prisma.agentProfile.upsert({
    where: { sceneKey: 'kf_media_vision' },
    update: {},
    create: {
      sceneKey: 'kf_media_vision',
      name: '客服图片理解',
      enabled: true,
      thinkingEnabled: false,
    },
  });
  // 商城导购助手（S4）：预算收紧（同步 HTTP 等待，2 轮/20s），仅 3 只读工具白名单
  await prisma.agentProfile.upsert({
    where: { sceneKey: 'mall_assistant' },
    update: {},
    create: {
      sceneKey: 'mall_assistant',
      name: '商城导购助手',
      enabled: true,
      loopParams: { maxTurns: 2, totalTimeoutMs: 20000, turnTimeoutMs: 12000 },
      tools: { allow: ['query_my_orders', 'query_my_points', 'query_my_spending'] },
    },
  });
  // 语气风格提炼（style-training）：管理端消费，从导入的历史聊天提炼商家语气画像
  await prisma.agentProfile.upsert({
    where: { sceneKey: 'style_analysis' },
    update: {},
    create: {
      sceneKey: 'style_analysis',
      name: '语气风格提炼',
      enabled: true,
      // 结构化 JSON 出参，显式关 thinking（deepseek thinking 吃满 maxTokens 致 content 空的既有坑）
      thinkingEnabled: false,
    },
  });
  // 内容物料文案生成（F10 P2）：管理端消费，产出仅内容建议、分发由运营手动触发
  await prisma.agentProfile.upsert({
    where: { sceneKey: 'content_copy' },
    update: {},
    create: {
      sceneKey: 'content_copy',
      name: '内容物料文案',
      enabled: true,
      // 结构化 JSON 出参，显式关 thinking（deepseek thinking 吃满 maxTokens 致 content 空的既有坑）
      thinkingEnabled: false,
    },
  });
  // 记忆驱动选题（F10 P2）：聚合 ContactMemory 产出群体级关注点，仅私域通道（公域硬拒在服务层）
  await prisma.agentProfile.upsert({
    where: { sceneKey: 'content_topics' },
    update: {},
    create: {
      sceneKey: 'content_topics',
      name: '记忆驱动选题',
      enabled: true,
      // 结构化 JSON 出参，显式关 thinking（同上）
      thinkingEnabled: false,
    },
  });
  // 小红书卡片组生成（F10 P3）：六原型结构化文案（渲染合成在 admin 前端），公域物料禁客户记忆
  await prisma.agentProfile.upsert({
    where: { sceneKey: 'content_carousel' },
    update: {},
    create: {
      sceneKey: 'content_carousel',
      name: '小红书卡片组',
      enabled: true,
      // 大体积结构化 JSON 出参，显式关 thinking（同上）
      thinkingEnabled: false,
    },
  });
  // 自然语言客户分群编译（F11）：NL→筛选 DSL，LLM 只产配置不执行
  await prisma.agentProfile.upsert({
    where: { sceneKey: 'customer_segment' },
    update: {},
    create: {
      sceneKey: 'customer_segment',
      name: '客户分群编译',
      enabled: true,
      // 结构化 JSON 出参，显式关 thinking（同上）
      thinkingEnabled: false,
    },
  });
  // 营销策略 AI 决策（F13）：事件触发时判断是否发放，fail-closed 只产建议不触达
  await prisma.agentProfile.upsert({
    where: { sceneKey: 'marketing_decision' },
    update: {},
    create: {
      sceneKey: 'marketing_decision',
      name: '营销发放决策',
      enabled: true,
      // 结构化 JSON 出参，显式关 thinking（同上）
      thinkingEnabled: false,
    },
  });
  // 知识文档提炼（F5.1）：上传文档分段后逐段提炼 ENTITY/POLICY/RECO 条目
  await prisma.agentProfile.upsert({
    where: { sceneKey: 'knowledge_extract' },
    update: {},
    create: {
      sceneKey: 'knowledge_extract',
      name: '知识文档提炼',
      enabled: true,
      // 结构化 JSON 出参（每段 ≤5 条知识条目），显式关 thinking（同上）
      thinkingEnabled: false,
    },
  });
  // 文章 AI 总结（资讯互动）：顾客首开详情懒生成三要点+takeaway，articles.aiSummary 缓存
  await prisma.agentProfile.upsert({
    where: { sceneKey: 'article_digest' },
    update: {},
    create: {
      sceneKey: 'article_digest',
      name: '文章AI总结',
      enabled: true,
      // 结构化 JSON 出参（恰好 3 要点 + takeaway），显式关 thinking（同上）
      thinkingEnabled: false,
    },
  });
  console.log('✅ Seeded agent profiles (…, kf_query_fix, mall_assistant, style_analysis)');

  // 接待管线退役（2026-11-19 拍板）：清理历史遗留的场景配置与权限行（agent_pipelines 表由迁移 DROP）
  await prisma.agentProfile.deleteMany({ where: { sceneKey: 'pipeline_assistant' } });
  await prisma.permission.deleteMany({ where: { resource: 'agentpipeline' } });

  // ============================================
  // 1.7 内容风格模板出厂内置（F10 增强：小红书 CAROUSEL 生成前可选图文一体风格）
  //
  // 双源模式：slug 寻址 upsert + update:{} —— 出厂默认只写一次，
  // 运营在 Admin 改过的模板永不被 seed 回写；textConfig 契约见 shared
  // ContentStyleTextConfigInputSchema（seed 不依赖 shared 包，字段两处同步）。
  // visualTheme 对应 admin xhsCardsTemplate.ts 主题注册表的 CSS（CLASSIC_BLUE = 现状基线）。
  // ============================================
  console.log('Seeding content style templates...');
  await prisma.contentStyleTemplate.upsert({
    where: { slug: 'classic-blue-pro' },
    update: {},
    create: {
      slug: 'classic-blue-pro',
      name: '经典蓝 · 专业口吻',
      description: '现有默认风格基线：Apple 式蓝色卡片 + 资深顾问口吻',
      visualTheme: 'CLASSIC_BLUE',
      isBuiltin: true,
      textConfig: {
        tone: '专业、克制、有洞察力：像资深行业顾问向老板讲透一件事。多用短句与因果链，少感叹号；不堆网络热词，专业术语跟一句大白话解释。',
        audience: '中小企业老板与私域/销售团队负责人',
        lengthPolicy: 'standard',
        emojiDensity: 'low',
        structurePreference:
          '观点先行、论据跟随；每张卡片只讲一件事；正文小标题分节，结尾一句价值观收束加一个问句引评论。',
        bannedElements: ['网络流行梗', '夸张感叹号连用', '「家人们谁懂啊」式口语'],
      } as unknown as Prisma.InputJsonValue,
    },
  });
  await prisma.contentStyleTemplate.upsert({
    where: { slug: 'warm-magazine-seeding' },
    update: {},
    create: {
      slug: 'warm-magazine-seeding',
      name: '暖调杂志 · 种草口吻',
      description: '生活方式杂志感暖色卡片 + 闺蜜分享口吻',
      visualTheme: 'WARM_MAGAZINE',
      isBuiltin: true,
      textConfig: {
        tone: '温柔真诚的朋友口吻：像信任的闺蜜分享真实体验。多用第一人称视角与场景细节（周几、几点、什么天气），句子短、有呼吸感；允许适度轻感叹，但每个观点都要落到具体事实。',
        audience: '注重生活品质的 C 端消费者（美容/健康/家居类目为主）',
        lengthPolicy: 'standard',
        emojiDensity: 'medium',
        structurePreference:
          '场景切入（一个具体瞬间）→ 感受 → 转折（原来如此）→ 轻建议；卡片标题口语化；正文超短段落（1-2 句一段），结尾留一个开放式提问。',
        bannedElements: ['绝对化断言', '专业术语堆砌', '命令式催促（快抢/别犹豫）'],
      } as unknown as Prisma.InputJsonValue,
    },
  });
  await prisma.contentStyleTemplate.upsert({
    where: { slug: 'dark-contrast-review' },
    update: {},
    create: {
      slug: 'dark-contrast-review',
      name: '深色高对比 · 测评口吻',
      description: '深色高对比科技感卡片 + 冷静测评者口吻',
      visualTheme: 'DARK_CONTRAST',
      isBuiltin: true,
      textConfig: {
        tone: '冷静犀利的测评者口吻：先给结论再摆证据，像第三方横评博主。敢下判断、敢说局限（适合谁、不适合谁），用数据与对比说话；不堆形容词，每个评价都附一个可验证依据。',
        audience: '做购买决策前做功课的理性用户',
        lengthPolicy: 'concise',
        emojiDensity: 'none',
        structurePreference:
          '结论前置（首卡即给判断）→ 三条硬证据（优先用数字对撞页）→ 局限说明 → 适用人群圈定；正文条目化，一句一条；结尾给一句话决策建议。',
        bannedElements: ['模糊评价（还不错/挺好的）', '无出处的数据', '情绪化感叹'],
      } as unknown as Prisma.InputJsonValue,
    },
  });
  console.log('✅ Seeded content style templates (3 builtin)');

  // ============================================
  // 2. Roles
  // ============================================
  console.log('Creating roles...');

  const superAdminRole = await prisma.role.upsert({
    where: { slug: 'super_admin' },
    update: {},
    create: {
      name: '超级管理员',
      slug: 'super_admin',
      description: '系统超级管理员，拥有所有权限',
      level: 0,
      isSystem: true,
    },
  });

  const adminRole = await prisma.role.upsert({
    where: { slug: 'admin' },
    update: {},
    create: {
      name: '管理员',
      slug: 'admin',
      description: '系统管理员',
      level: 100,
      isSystem: true,
    },
  });

  const viewerRole = await prisma.role.upsert({
    where: { slug: 'viewer' },
    update: {},
    create: {
      name: '访客',
      slug: 'viewer',
      description: '只读权限管理员',
      level: 200,
      isSystem: true,
    },
  });

  console.log('✅ Created 3 roles');

  // ============================================
  // 3. Assign Permissions to Roles
  // ============================================
  console.log('Assigning permissions to roles...');

  // Super admin gets all permissions
  for (const permission of permissions) {
    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: {
          roleId: superAdminRole.id,
          permissionId: permission.id,
        },
      },
      update: {},
      create: {
        roleId: superAdminRole.id,
        permissionId: permission.id,
      },
    });
  }

  // Admin gets all except delete（数据重置 system:reset 为超管专属能力，不授予 admin）
  const adminPermissions = permissions.filter(
    (p) => !p.action.includes('delete') && !(p.resource === 'system' && p.action === 'reset'),
  );
  for (const permission of adminPermissions) {
    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: {
          roleId: adminRole.id,
          permissionId: permission.id,
        },
      },
      update: {},
      create: {
        roleId: adminRole.id,
        permissionId: permission.id,
      },
    });
  }

  // Viewer：全部只读权限（menu:* 已废弃，页面可见性由各资源 :read 决定）
  // 注意 setting:*:read 也给，否则访客看不到任何配置页（只读仍然可看）。
  const viewerPermissions = permissions.filter((p) => p.action === 'read');
  for (const permission of viewerPermissions) {
    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: {
          roleId: viewerRole.id,
          permissionId: permission.id,
        },
      },
      update: {},
      create: {
        roleId: viewerRole.id,
        permissionId: permission.id,
      },
    });
  }

  console.log('✅ Assigned permissions to roles');

  // ============================================
  // 4. Demo Admin Users
  // ============================================
  // 生产环境安全守卫：demo 账号使用弱密码，禁止静默创建。
  // 需要初始化管理员时显式设置 SEED_BOOTSTRAP_PASSWORD（可配 SEED_BOOTSTRAP_EMAIL）。
  const isProduction = process.env.NODE_ENV === 'production';
  const bootstrapEmail = process.env.SEED_BOOTSTRAP_EMAIL || 'superadmin@example.com';
  const bootstrapPassword = process.env.SEED_BOOTSTRAP_PASSWORD;

  if (isProduction && !bootstrapPassword) {
    console.log(
      '⏭️  [seed] NODE_ENV=production 且未设置 SEED_BOOTSTRAP_PASSWORD，跳过演示账号创建。' +
        '如需初始化管理员，请设置 SEED_BOOTSTRAP_EMAIL / SEED_BOOTSTRAP_PASSWORD 后重跑 seed。',
    );
  } else {
    console.log('Creating demo admin users...');

    const passwordHash = await bcrypt.hash(bootstrapPassword || 'password123', 10);

    await prisma.admin.upsert({
      where: { email: bootstrapEmail },
      update: {},
      create: {
        username: bootstrapEmail.split('@')[0],
        email: bootstrapEmail,
        passwordHash,
        firstName: 'Super',
        lastName: 'Admin',
        roles: {
          create: { roleId: superAdminRole.id },
        },
      },
    });

    if (bootstrapPassword) {
      console.log(`✅ Created bootstrap admin: ${bootstrapEmail}`);
    } else {
      await prisma.admin.upsert({
        where: { email: 'admin@example.com' },
        update: {},
        create: {
          username: 'admin',
          email: 'admin@example.com',
          passwordHash,
          firstName: 'Admin',
          lastName: 'User',
          roles: {
            create: { roleId: adminRole.id },
          },
        },
      });

      await prisma.admin.upsert({
        where: { email: 'viewer@example.com' },
        update: {},
        create: {
          username: 'viewer',
          email: 'viewer@example.com',
          passwordHash,
          firstName: 'Viewer',
          lastName: 'Admin',
          roles: {
            create: { roleId: viewerRole.id },
          },
        },
      });

      console.log('✅ Created 3 demo admin users');

      // ============================================
      // 5. Demo Miniapp Users
      // ============================================
      console.log('Creating demo miniapp users...');

      await prisma.user.upsert({
        where: { username: 'user' },
        update: {},
        create: {
          username: 'user',
          email: 'user@example.com',
          passwordHash,
          nickname: '测试用户',
          phone: '13800138000',
        },
      });

      await prisma.user.upsert({
        where: { username: 'user2' },
        update: {},
        create: {
          username: 'user2',
          email: 'user2@example.com',
          passwordHash,
          nickname: '测试用户2',
        },
      });

      console.log('✅ Created 2 demo miniapp users');

      // ============================================
      // 6. Demo MarketingStrategy（F13 出厂演示策略；update: {} 不覆盖运营已改值）
      // 说明：引擎总开关 MARKETING_ENGINE_ENABLED 缺省关闭，策略存在但零行为；
      // SUGGEST_COUPON 型策略依赖 ACTIVE 兑换卡模板（seed 无模板数据），由运营在
      // 管理端建好模板后配置（新好友破冰建议：频控 perUserCount=1/365d 防 friend_added 日桶重触发）。
      // ============================================
      console.log('Seeding demo marketing strategy...');
      await prisma.marketingStrategy.upsert({
        where: { id: 'seed-strategy-register-welcome' },
        update: {},
        create: {
          id: 'seed-strategy-register-welcome',
          name: '新人注册送积分',
          description: '小程序新用户注册（邮箱/微信首登）自动送 100 积分，静默入账无触达',
          triggerEventType: 'identity.user_registered',
          subjectType: 'USER',
          decisionMode: 'RULE',
          action: 'GRANT_POINTS',
          grantPointsAmount: 100,
          ruleParams: { mode: 'ALWAYS' },
          frequencyCap: { perUserCount: 1, perUserWindowDays: 365 },
          status: 'ENABLED',
        },
      });
      console.log('✅ Seeded demo marketing strategy (新人注册送积分)');

      console.log('');
      console.log('管理端测试账号 (password: password123):');
      console.log('  - superadmin@example.com (超级管理员)');
      console.log('  - admin@example.com (管理员)');
      console.log('  - viewer@example.com (访客)');
      console.log('');
      console.log('小程序测试账号 (password: password123):');
      console.log('  - user@example.com');
      console.log('  - user2@example.com');
    }
  }

  console.log('');
  console.log('🎉 Seed completed!');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
