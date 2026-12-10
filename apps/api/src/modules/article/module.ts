import { Module } from '@nestjs/common';
import { ArticleService } from './services/article.service';
import { ArticleCommentsService } from './services/article-comments.service';
import { ArticleSummaryService } from './services/article-summary.service';
import { ArticleController } from './rest/article.controller';
import { ConversationModule } from '../conversation/conversation.module';
import { AgentResolverService } from '../../shared/services/agent-resolver.service';
import { LlmClientService } from '../../shared/services/llm-client.service';

/**
 * 资讯内容域（公开列表/详情 + 顾客评论互动 + AI 总结懒生成）。
 * 依赖：ConversationModule（KfComplianceService 已导出，评论违禁词共用词表）；
 * AgentResolverService/LlmClientService 上游不导出，按 content/assistant 先例自行 re-provide
 * （LlmTraceService 由全局 LlmTraceModule 注入 LlmClientService，AI 总结埋点随之生效）。
 */
@Module({
  imports: [ConversationModule],
  controllers: [ArticleController],
  providers: [
    ArticleService,
    ArticleCommentsService,
    ArticleSummaryService,
    AgentResolverService,
    LlmClientService,
  ],
  exports: [ArticleService, ArticleSummaryService],
})
export class ArticleModule {}
