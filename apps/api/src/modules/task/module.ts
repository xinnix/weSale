import { Module } from '@nestjs/common';
import { ServiceDeskModule } from '../service-desk/module';
import { CopilotTaskService } from './services/copilot-task.service';
import { CopilotTaskRulesService } from './services/copilot-task-rules.service';

/**
 * 生命周期任务域（F7 / mvp.md 步骤 5）
 * 纯领域逻辑：任务生成（统一事件流规则引擎）/ 待跟进查询 / 完成 / 过期扫描 / 催办改期。
 * 依赖 ServiceDeskModule（任务完成派生 C 端顾问服务动态，单向）——
 * 被 ProductModule（发货事件埋点）与 SidebarModule（侧边栏待跟进）共用，无循环依赖。
 * 规则引擎订阅 EVENT_RECEIVED（EventEmitter 全局总线），不经 AgentTrigger/LLM 管线。
 */
@Module({
  imports: [ServiceDeskModule],
  providers: [CopilotTaskService, CopilotTaskRulesService],
  exports: [CopilotTaskService, CopilotTaskRulesService],
})
export class TaskModule {}
