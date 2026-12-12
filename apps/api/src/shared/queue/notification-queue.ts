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

/**
 * Adaptador 100% gratuito para Cloudflare Workers (Plan Free):
 * Ejecuta el envío de correo en segundo plano mediante `ctx.waitUntil()` sin bloquear
 * la respuesta HTTP de la API. Cuando Cloudflare Queues está habilitado, se usa
 * `CloudflareNotificationQueue` automáticamente.
 */
export class WaitUntilNotificationQueue implements NotificationQueuePort {
  constructor(
    private readonly waitUntil: (promise: Promise<unknown>) => void,
    private readonly handler: (event: NotificationQueueEvent) => Promise<void>,
  ) {}

  public async enqueue(event: NotificationQueueEvent): Promise<void> {
    logJson('info', 'notification_scheduled_waituntil', { eventType: event.type });
    this.waitUntil(
      this.handler(event).catch((err: unknown) => {
        logJson('error', 'waituntil_notification_failed', {
          eventType: event.type,
          error: err instanceof Error ? err.message : String(err),
        });
      }),
    );
  }
}
