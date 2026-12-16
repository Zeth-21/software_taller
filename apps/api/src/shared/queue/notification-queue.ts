import type { NotificationQueueEvent } from '@sgit/contracts';
import type { QueueBinding } from '../../env.js';
import type { CachePort } from '../cache/redis-cache.js';
import { logJson } from '../logging/logger.js';

export const RETRY_QUEUE_KEY = 'queue:notifications:retry';
export const DLQ_QUEUE_KEY = 'queue:notifications:dlq';
const RETRY_QUEUE_TTL_SECONDS = 604800; // 7 días
const DLQ_QUEUE_TTL_SECONDS = 2592000; // 30 días
const MAX_QUEUE_JOBS = 200;

export interface QueuedRetryJob {
  id: string;
  event: NotificationQueueEvent;
  attempts: number;
  lastError: string;
  createdAt: string;
  nextRetryAt: string;
}

export interface RetryProcessingReport {
  processed: number;
  retried: number;
  movedToDlq: number;
  remaining: number;
}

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

/**
 * Cola persistente 100% GRATIS (Plan Free) respaldada por Upstash Redis:
 * - Ejecuta el envío inmediato en segundo plano vía `ctx.waitUntil()`.
 * - Si el proveedor (Resend) falla, persiste el trabajo en `queue:notifications:retry`.
 * - Un Cron Trigger gratuito de Cloudflare (`scheduled()`) reintenta con backoff exponencial
 *   y mueve a Dead Letter Queue (`queue:notifications:dlq`) tras superar `maxRetries`.
 */
export class ResilientWaitUntilQueue implements NotificationQueuePort {
  constructor(
    private readonly waitUntil: (promise: Promise<unknown>) => void,
    private readonly handler: (event: NotificationQueueEvent) => Promise<void>,
    private readonly cache: CachePort,
    private readonly maxRetries = 3,
  ) {}

  public async enqueue(event: NotificationQueueEvent): Promise<void> {
    logJson('info', 'notification_scheduled_resilient', { eventType: event.type });
    this.waitUntil(
      this.handler(event).catch(async (err: unknown) => {
        const errorMsg = err instanceof Error ? err.message : String(err);
        logJson('warn', 'notification_failed_persisting_for_retry', {
          eventType: event.type,
          error: errorMsg,
        });

        const now = new Date();
        const job: QueuedRetryJob = {
          id: crypto.randomUUID(),
          event,
          attempts: 1,
          lastError: errorMsg,
          createdAt: now.toISOString(),
          nextRetryAt: new Date(now.getTime() + 5 * 60 * 1000).toISOString(),
        };

        if (job.attempts >= this.maxRetries) {
          const dlq = (await this.cache.get<QueuedRetryJob[]>(DLQ_QUEUE_KEY)) ?? [];
          await this.cache.set(
            DLQ_QUEUE_KEY,
            [job, ...dlq].slice(0, MAX_QUEUE_JOBS),
            DLQ_QUEUE_TTL_SECONDS,
          );
          return;
        }

        const existing = (await this.cache.get<QueuedRetryJob[]>(RETRY_QUEUE_KEY)) ?? [];
        await this.cache.set(
          RETRY_QUEUE_KEY,
          [job, ...existing].slice(0, MAX_QUEUE_JOBS),
          RETRY_QUEUE_TTL_SECONDS,
        );
      }),
    );
  }
}

export async function processPendingNotificationRetries(
  cache: CachePort,
  handler: (event: NotificationQueueEvent) => Promise<void>,
  maxRetries = 3,
  nowMs = Date.now(),
): Promise<RetryProcessingReport> {
  const pending = (await cache.get<QueuedRetryJob[]>(RETRY_QUEUE_KEY)) ?? [];
  if (pending.length === 0) {
    return { processed: 0, retried: 0, movedToDlq: 0, remaining: 0 };
  }

  let processed = 0;
  let retried = 0;
  let movedToDlq = 0;
  const remainingJobs: QueuedRetryJob[] = [];
  const newDlqJobs: QueuedRetryJob[] = [];

  for (const job of pending) {
    if (Date.parse(job.nextRetryAt) > nowMs) {
      remainingJobs.push(job);
      continue;
    }

    try {
      await handler(job.event);
      processed += 1;
      logJson('info', 'queue_retry_succeeded', {
        jobId: job.id,
        eventType: job.event.type,
        attempts: job.attempts + 1,
      });
    } catch (err: unknown) {
      const nextAttempts = job.attempts + 1;
      const errorMsg = err instanceof Error ? err.message : String(err);

      if (nextAttempts >= maxRetries) {
        movedToDlq += 1;
        newDlqJobs.push({
          ...job,
          attempts: nextAttempts,
          lastError: errorMsg,
        });
        logJson('error', 'queue_job_moved_to_dlq', {
          jobId: job.id,
          eventType: job.event.type,
          attempts: nextAttempts,
          error: errorMsg,
        });
      } else {
        retried += 1;
        const backoffMinutes = 5 * 2 ** (nextAttempts - 1);
        remainingJobs.push({
          ...job,
          attempts: nextAttempts,
          lastError: errorMsg,
          nextRetryAt: new Date(nowMs + backoffMinutes * 60 * 1000).toISOString(),
        });
        logJson('warn', 'queue_retry_rescheduled', {
          jobId: job.id,
          eventType: job.event.type,
          attempts: nextAttempts,
          backoffMinutes,
        });
      }
    }
  }

  if (remainingJobs.length === 0) {
    await cache.del(RETRY_QUEUE_KEY);
  } else {
    await cache.set(RETRY_QUEUE_KEY, remainingJobs.slice(0, MAX_QUEUE_JOBS), RETRY_QUEUE_TTL_SECONDS);
  }

  if (newDlqJobs.length > 0) {
    const existingDlq = (await cache.get<QueuedRetryJob[]>(DLQ_QUEUE_KEY)) ?? [];
    await cache.set(
      DLQ_QUEUE_KEY,
      [...newDlqJobs, ...existingDlq].slice(0, MAX_QUEUE_JOBS),
      DLQ_QUEUE_TTL_SECONDS,
    );
  }

  return {
    processed,
    retried,
    movedToDlq,
    remaining: remainingJobs.length,
  };
}
