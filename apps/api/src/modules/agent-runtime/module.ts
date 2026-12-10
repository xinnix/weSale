import { Module } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AgentResolverService } from '../../shared/services/agent-resolver.service';
import { LlmClientService } from '../../shared/services/llm-client.service';
import { PointsModule } from '../points/module';
import { SidebarModule } from '../sidebar/module';
import { TaskModule } from '../task/module';
import { PointsService } from '../points/services/points.service';
import { SidebarProfileService } from '../sidebar/services/sidebar-profile.service';
import { CopilotTaskService } from '../task/services/copilot-task.service';
import { AgentChatController } from './rest/agent-chat.controller';
import { BossAgentService } from './services/boss-agent.service';
import { ToolRegistryService } from './services/tool-registry.service';
import { createSalesTools } from './tools/sales.tools';
import { createProductTools } from './tools/product.tools';
import { createUserTools } from './tools/user.tools';
import { createCustomerTools } from './tools/customer.tools';
import { createCopilotTaskTools } from './tools/task.tools';

/**
 * Agent 运行时域：业务工具注册表（MCP 形状）+ 老板经营洞察 Agent + 统一工具循环内核。
 * 工具以只读查询为主，另有跟进任务写操作（urge_task/reschedule_task，反哺 item 25；
 * 身份解析与归属判定在 CopilotTaskService，工具层不做第二套判定）。
 * BossAgent/Aibot 经 runToolLoop 消费注册表（OpenAI tools 协议）。
 */
export const AGENT_RUNTIME_TOOLS_SETUP = 'AGENT_RUNTIME_TOOLS_SETUP';

@Module({
  imports: [PointsModule, SidebarModule, TaskModule],
  controllers: [AgentChatController],
  providers: [
    ToolRegistryService,
    BossAgentService,
    AgentResolverService,
    LlmClientService,
    {
      provide: AGENT_RUNTIME_TOOLS_SETUP,
      inject: [
        ToolRegistryService,
        PrismaService,
        PointsService,
        SidebarProfileService,
        CopilotTaskService,
      ],
      useFactory: (
        registry: ToolRegistryService,
        prisma: PrismaService,
        pointsService: PointsService,
        sidebarProfileService: SidebarProfileService,
        copilotTaskService: CopilotTaskService,
      ) => {
        registry.register([
          ...createSalesTools(prisma),
          ...createProductTools(prisma),
          ...createUserTools(prisma, pointsService),
          ...createCustomerTools(prisma, sidebarProfileService),
          ...createCopilotTaskTools(prisma, copilotTaskService),
        ]);
        return true;
      },
    },
  ],
  exports: [ToolRegistryService],
})
export class AgentRuntimeModule {}
