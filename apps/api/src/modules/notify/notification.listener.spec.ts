import { describe, expect, it, vi } from 'vitest';
import { NotificationListener } from './notification.listener';

describe('NotificationListener', () => {
  it('EVENT_RECEIVED 事件转交 NotifyService.handleEvent', async () => {
    const handleEvent = vi.fn().mockResolvedValue(null);
    const listener = new NotificationListener({ handleEvent } as any);
    const event = { id: 'evt_1', type: 'lifecycle.friend_added', payload: {} } as any;

    await listener.onEventReceived(event);

    expect(handleEvent).toHaveBeenCalledWith(event);
  });

  it('handleEvent 抛错被吞（不影响 emit 主链路）', async () => {
    const handleEvent = vi.fn().mockRejectedValue(new Error('boom'));
    const listener = new NotificationListener({ handleEvent } as any);
    await expect(
      listener.onEventReceived({ id: 'evt_2', type: 'lifecycle.friend_added' } as any),
    ).resolves.toBeUndefined();
  });

  it('空事件忽略', async () => {
    const handleEvent = vi.fn();
    const listener = new NotificationListener({ handleEvent } as any);
    await expect(listener.onEventReceived(null as any)).resolves.toBeUndefined();
    expect(handleEvent).not.toHaveBeenCalled();
  });
});
