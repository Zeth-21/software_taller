import type { MiddlewareHandler } from 'hono';
import type { CachePort } from '../cache/redis-cache.js';

interface CachedIdempotentResponse {
  status: number;
  contentType: string;
  body: string;
}

const IDEMPOTENT_POST_PATTERNS = [
  /^\/api\/v1\/orders$/,
  /^\/api\/v1\/roadside$/,
  /^\/api\/v1\/orders\/[^/]+\/approve$/,
];

const IDEMPOTENCY_TTL_SECONDS = 300; // 5 minutos

/**
 * Middleware de Idempotencia (cabecera opcional `Idempotency-Key`) para endpoints POST críticos.
 * Evita duplicados ante doble clic o reintentos en redes móviles inestables (3G/4G).
 */
export function createIdempotencyMiddleware(cache: CachePort): MiddlewareHandler {
  return async (c, next) => {
    if (c.req.method !== 'POST') {
      await next();
      return;
    }

    const rawKey = c.req.header('idempotency-key')?.trim();
    if (!rawKey || rawKey.length < 8 || rawKey.length > 128) {
      await next();
      return;
    }

    const path = c.req.path;
    if (!IDEMPOTENT_POST_PATTERNS.some((re) => re.test(path))) {
      await next();
      return;
    }

    const cacheKey = `idempotency:${path}:${rawKey}`;
    const cached = await cache.get<CachedIdempotentResponse>(cacheKey);
    if (cached) {
      return new Response(cached.body, {
        status: cached.status,
        headers: {
          'Content-Type': cached.contentType,
          'X-Idempotent-Replay': 'true',
        },
      });
    }

    await next();

    if (c.res.status >= 200 && c.res.status < 300) {
      const cloned = c.res.clone();
      const body = await cloned.text();
      const contentType = cloned.headers.get('content-type') ?? 'application/json';
      await cache.set<CachedIdempotentResponse>(
        cacheKey,
        { status: cloned.status, contentType, body },
        IDEMPOTENCY_TTL_SECONDS,
      );
    }
  };
}
