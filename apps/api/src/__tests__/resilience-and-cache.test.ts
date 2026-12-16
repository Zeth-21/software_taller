import type { NotificationQueueEvent } from '@sgit/contracts';
import { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';
import { HoneypotService } from '../modules/security/application/honeypot.service.js';
import { createRateLimitMiddleware } from '../modules/security/infrastructure/rate-limit.middleware.js';
import {
  type CachePort,
  InMemoryCache,
  MultiLevelCache,
} from '../shared/cache/redis-cache.js';
import { problemDetailsErrorHandler } from '../shared/middleware/error-handler.js';
import type { AppVariables } from '../shared/middleware/auth.js';
import {
  DLQ_QUEUE_KEY,
  processPendingNotificationRetries,
  type QueuedRetryJob,
  ResilientWaitUntilQueue,
  RETRY_QUEUE_KEY,
} from '../shared/queue/notification-queue.js';

describe('MultiLevelCache (L1 Isolate + L2 Redis)', () => {
  it('sirve lecturas repetidas desde L1 sin golpear L2 e invalida ambas capas al borrar', async () => {
    const l1 = new InMemoryCache();
    const l2Inner = new InMemoryCache();
    const l2GetSpy = vi.spyOn(l2Inner, 'get');
    const l2: CachePort = l2Inner;

    const multi = new MultiLevelCache(l1, l2, 8, 100);
    await l2Inner.set('reports:kpis:2026', { total: 42 }, 60);

    // Primera lectura: miss en L1 -> hit en L2 -> promueve a L1
    const first = await multi.get<{ total: number }>('reports:kpis:2026');
    expect(first).toEqual({ total: 42 });
    expect(l2GetSpy).toHaveBeenCalledTimes(1);

    // Segunda lectura: hit en L1 -> 0 llamadas adicionales a L2
    const second = await multi.get<{ total: number }>('reports:kpis:2026');
    expect(second).toEqual({ total: 42 });
    expect(l2GetSpy).toHaveBeenCalledTimes(1);

    // Invalidación borra L1 y L2
    await multi.del('reports:kpis:2026');
    expect(await multi.get('reports:kpis:2026')).toBeNull();
    expect(await l2Inner.get('reports:kpis:2026')).toBeNull();
  });
});

describe('Rate Limiting Distribuido (Plan Free)', () => {
  it('bloquea con 429 al exceder el límite y respeta la exención X-Load-Test-Key', async () => {
    const cache = new InMemoryCache();
    const honeypot = new HoneypotService(cache, 'k6-key');
    const app = new Hono<{ Variables: AppVariables }>();
    app.onError(problemDetailsErrorHandler);
    app.use(
      '*',
      createRateLimitMiddleware(cache, honeypot, [
        {
          bucket: 'test-login',
          method: 'POST',
          pathPrefix: '/api/v1/auth/login',
          limit: 2,
          windowSeconds: 60,
        },
      ]),
    );
    app.post('/api/v1/auth/login', (c) => c.json({ ok: true }, 200));

    const r1 = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'CF-Connecting-IP': '198.51.100.80' },
    });
    expect(r1.status).toBe(200);
    expect(r1.headers.get('X-RateLimit-Remaining')).toBe('1');

    const r2 = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'CF-Connecting-IP': '198.51.100.80' },
    });
    expect(r2.status).toBe(200);
    expect(r2.headers.get('X-RateLimit-Remaining')).toBe('0');

    // Tercer intento en la misma ventana -> 429 Too Many Requests
    const r3 = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'CF-Connecting-IP': '198.51.100.80' },
    });
    expect(r3.status).toBe(429);
    expect(r3.headers.get('Retry-After')).toBeTruthy();

    // Con X-Load-Test-Key válido -> pasa sin bloqueo
    const rExempt = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'CF-Connecting-IP': '198.51.100.80', 'X-Load-Test-Key': 'k6-key' },
    });
    expect(rExempt.status).toBe(200);
  });
});

describe('ResilientWaitUntilQueue + Reintentos + DLQ (Plan Free)', () => {
  const sampleEvent: NotificationQueueEvent = {
    type: 'LOW_STOCK_ALERT',
    partId: '66666666-6666-4666-8666-666666666666',
    sku: 'FLT-001',
    partName: 'Filtro Aceite',
    stockCurrent: 1,
    stockMin: 2,
    occurredAt: new Date().toISOString(),
  };

  it('persiste fallos en cola de reintentos y mueve a DLQ al agotar intentos', async () => {
    const cache = new InMemoryCache();
    const scheduled: Promise<unknown>[] = [];

    const queue = new ResilientWaitUntilQueue(
      (p) => {
        scheduled.push(p);
      },
      async () => {
        throw new Error('Resend 503');
      },
      cache,
      3,
    );

    await queue.enqueue(sampleEvent);
    await Promise.all(scheduled);

    const retryJobs = await cache.get<QueuedRetryJob[]>(RETRY_QUEUE_KEY);
    expect(retryJobs).toHaveLength(1);
    expect(retryJobs?.[0]?.attempts).toBe(1);

    // Simular ejecución del Cron Trigger 10 minutos después (intento #2 -> falla y reprograma)
    const futureMs = Date.now() + 10 * 60 * 1000;
    const rep1 = await processPendingNotificationRetries(
      cache,
      async () => {
        throw new Error('Resend 503 again');
      },
      3,
      futureMs,
    );
    expect(rep1.retried).toBe(1);
    expect(rep1.movedToDlq).toBe(0);

    // Simular ejecución del Cron Trigger 60 minutos después (intento #3 -> mueve a DLQ)
    const farFutureMs = futureMs + 60 * 60 * 1000;
    const rep2 = await processPendingNotificationRetries(
      cache,
      async () => {
        throw new Error('Resend permanently down');
      },
      3,
      farFutureMs,
    );
    expect(rep2.movedToDlq).toBe(1);
    expect(rep2.remaining).toBe(0);

    const dlqJobs = await cache.get<QueuedRetryJob[]>(DLQ_QUEUE_KEY);
    expect(dlqJobs).toHaveLength(1);
    expect(dlqJobs?.[0]?.attempts).toBe(3);
  });
});
