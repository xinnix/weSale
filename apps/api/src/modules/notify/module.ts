import { Global, Module } from '@nestjs/common';
import { WecomModule } from '../wecom/module';
import { NotifyService } from './notify.service';
import { NotificationListener } from './notification.listener';
import { WecomAppMessageSender } from './wecom-app-message.sender';

/**
 * 通知中心模块（2026-12-22 P0：员工企微应用消息推送，反哺自 meiliclub PR #99）。
 * - NotifyService：dispatch / handleEvent / retryOne / retryFailed（@Cron）/ testSend；
 * - WecomAppMessageSender：message/send（template_card / textcard / text）；
 * - NotificationListener：@OnEvent(EVENT_RECEIVED) 统一入口。
 * @Global 参照 EventModule / SettingsModule 先例：ContentTaskService、KfEscalationRouterService
 * 直接注入 NotifyService 零 import 成本，同时避开 WecomModule ↔ WechatKfModule 循环依赖链路。
 * 构造期不连外部（boot-smoke 全图编译安全）。
 */
@Global()
@Module({
  imports: [WecomModule],
  providers: [NotifyService, WecomAppMessageSender, NotificationListener],
  exports: [NotifyService],
})
export class NotifyModule {}
