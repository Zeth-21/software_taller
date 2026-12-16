import type { NotificationQueueEvent } from '@sgit/contracts';
import { createDbClient } from '@sgit/db';
import { createApp } from './app.js';
import type { WorkerEnv } from './env.js';
import { DrizzleInventoryRepository } from './modules/inventory/infrastructure/drizzle-inventory.repo.js';
import { DrizzleOrdersRepository } from './modules/orders/infrastructure/drizzle-orders.repo.js';
import { DrizzleRoadsideRepository } from './modules/roadside/infrastructure/drizzle-roadside.repo.js';
import { DrizzleKpiRepository } from './modules/staff/infrastructure/drizzle-kpi.repo.js';
import { DrizzleStaffRepository } from './modules/staff/infrastructure/drizzle-staff.repo.js';
import { createCache } from './shared/cache/redis-cache.js';
import { logJson } from './shared/logging/logger.js';
import { processNotificationEvent } from './shared/queue/email-consumer.js';
import {
  CloudflareNotificationQueue,
  processPendingNotificationRetries,
  ResilientWaitUntilQueue,
} from './shared/queue/notification-queue.js';
import { CloudflareR2Presigner } from './shared/storage/r2-presigner.js';

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
    const primaryUrl = env.HYPERDRIVE?.connectionString ?? env.DATABASE_URL;
    if (!primaryUrl) {
      return new Response(
        JSON.stringify({
          type: '/errors/configuration-error',
          title: 'Configuration Error',
          status: 500,
          detail: 'HYPERDRIVE o DATABASE_URL no configurado',
        }),
        { status: 500, headers: { 'Content-Type': 'application/problem+json' } },
      );
    }

    const readUrl =
      env.HYPERDRIVE_READ?.connectionString ?? env.DATABASE_READ_REPLICA_URL ?? primaryUrl;

    const primaryHandle = createDbClient(primaryUrl, { max: 5, prepare: false });
    const readHandle =
      readUrl === primaryUrl ? primaryHandle : createDbClient(readUrl, { max: 5, prepare: false });

    const staffRepo = new DrizzleStaffRepository(primaryHandle.db);
    const kpiRepo = new DrizzleKpiRepository(readHandle.db);
    const inventoryRepo = new DrizzleInventoryRepository(primaryHandle.db);
    const ordersRepo = new DrizzleOrdersRepository(primaryHandle.db);
    const roadsideRepo = new DrizzleRoadsideRepository(primaryHandle.db);

    const cache = createCache(env.UPSTASH_REDIS_REST_URL, env.UPSTASH_REDIS_REST_TOKEN);
    const queue = env.NOTIFICATIONS_QUEUE
      ? new CloudflareNotificationQueue(env.NOTIFICATIONS_QUEUE)
      : new ResilientWaitUntilQueue(
          (promise) => ctx.waitUntil(promise),
          (event) => processNotificationEvent(event, env),
          cache,
        );
    const storage = new CloudflareR2Presigner({
      accountId: env.R2_ACCOUNT_ID,
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
      bucketName: env.R2_BUCKET_NAME ?? 'sgit-assets-dev',
      publicBaseUrl: env.R2_PUBLIC_BASE_URL ?? 'https://assets.autoserviciototal.local',
    });

    const app = createApp({
      jwtSecret: env.JWT_SECRET ?? 'dev-super-secret-change-in-production-min-32-chars',
      corsOrigin: env.CORS_ORIGIN,
      loadTestKey: env.LOAD_TEST_KEY,
      cache,
      queue,
      storage,
      staffRepo,
      techAvailability: staffRepo,
      kpiRepo,
      inventoryRepo,
      ordersRepo,
      roadsideRepo,
      ai: env.AI,
    });

    try {
      return await app.fetch(request, env, ctx);
    } finally {
      ctx.waitUntil(
        Promise.all([
          primaryHandle.close(),
          readHandle !== primaryHandle ? readHandle.close() : Promise.resolve(),
        ]),
      );
    }
  },

  async queue(batch: MessageBatch<NotificationQueueEvent>, env: WorkerEnv): Promise<void> {
    for (const message of batch.messages) {
      try {
        await processNotificationEvent(message.body, env);
        message.ack();
      } catch (err) {
        logJson('error', 'queue_message_failed', {
          messageId: message.id,
          error: err instanceof Error ? err.message : String(err),
        });
        message.retry();
      }
    }
  },

  async scheduled(_controller: ScheduledController, env: WorkerEnv, ctx: ExecutionContext): Promise<void> {
    const cache = createCache(env.UPSTASH_REDIS_REST_URL, env.UPSTASH_REDIS_REST_TOKEN);
    ctx.waitUntil(
      processPendingNotificationRetries(cache, (event) => processNotificationEvent(event, env)).then(
        (report) => {
          if (report.processed > 0 || report.retried > 0 || report.movedToDlq > 0) {
            logJson('info', 'cron_retry_queue_completed', { ...report });
          }
        },
      ),
    );
  },
};
