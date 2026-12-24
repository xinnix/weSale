import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import type { Event } from '@wesale/database';
import { EVENT_RECEIVED } from '../event/services/event.service';
import { NotifyService } from './notify.service';

/**
 * 通知事件监听器：订阅统一事件流 EVENT_RECEIVED，把事件转给 NotifyService 处理。
 * P0 两条规则由业务派发点直接调用 dispatch（业务侧零事件依赖）；监听器作为后续
 * 事件驱动型通知规则的统一入口，整体吞异常，绝不炸回 emit 调用方。
 */
@Injectable()
export class NotificationListener {
  private readonly logger = new Logger(NotificationListener.name);

  constructor(private readonly notifyService: NotifyService) {}

  @OnEvent(EVENT_RECEIVED, { async: true })
  async onEventReceived(event: Event): Promise<void> {
    try {
      if (!event) return;
      await this.notifyService.handleEvent(event);
    } catch (err) {
      this.logger.warn(
        `通知事件处理失败 type=${event?.type} event=${event?.id}: ${(err as Error).message}`,
      );
    }
  }
}
