import type { NotificationQueueEvent } from '@sgit/contracts';
import type { QueueBinding } from '../../env.js';
import { logJson } from '../logging/logger.js';

export interface NotificationQueuePort {
  enqueue(event: NotificationQueueEvent): Promise<void>;
}

export class CloudflareNotificationQueue implements NotificationQueuePort {
  constructor(private readonly queue: QueueBinding<NotificationQueueEvent>) {}

  public async enqueue(event: NotificationQueueEvent): Promise<void> {
    await this.queue.send(event);
    logJson('info', 'notification_enqueued', { eventType: event.type });
  }
}

export class InMemoryNotificationQueue implements NotificationQueuePort {
  public readonly events: NotificationQueueEvent[] = [];

  public async enqueue(event: NotificationQueueEvent): Promise<void> {
    this.events.push(event);
    logJson('info', 'notification_enqueued_memory', { eventType: event.type });
  }
}
