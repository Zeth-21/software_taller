import type { MiddlewareHandler } from 'hono';
import type { CachePort } from '../../../shared/cache/redis-cache.js';
import { AppError } from '../../../shared/errors/problem-details.js';
import { logJson } from '../../../shared/logging/logger.js';
import type { AppVariables } from '../../../shared/middleware/auth.js';
import type { HoneypotService } from '../application/honeypot.service.js';
import { extractClientIp } from '../domain/honeypot-policy.js';

export interface RateLimitRule {
  bucket: string;
  method: string;
  pathPrefix: string;
  limit: number;
  windowSeconds: number;
}

export const DEFAULT_RATE_LIMIT_RULES: readonly RateLimitRule[] = [
  {
    bucket: 'auth-login',
    method: 'POST',
    pathPrefix: '/api/v1/auth/login',
    limit: 20,
    windowSeconds: 60,
  },
  {
    bucket: 'auth-register',
    method: 'POST',
    pathPrefix: '/api/v1/auth/register',
    limit: 10,
    windowSeconds: 60,
  },
  {
    bucket: 'assistant-chat',
    method: 'POST',
    pathPrefix: '/api/v1/assistant/chat',
    limit: 30,
    windowSeconds: 60,
  },
  {
    bucket: 'orders-track',
    method: 'GET',
    pathPrefix: '/api/v1/orders/track/',
    limit: 60,
    windowSeconds: 60,
  },
] as const;

function matchRule(
  method: string,
  path: string,
  rules: readonly RateLimitRule[],
): RateLimitRule | undefined {
  return rules.find((rule) => rule.method === method && path.startsWith(rule.pathPrefix));
}

export function createRateLimitMiddleware(
  cache: CachePort,
  honeypotService: HoneypotService,
  rules: readonly RateLimitRule[] = DEFAULT_RATE_LIMIT_RULES,
): MiddlewareHandler<{ Variables: AppVariables }> {
  return async (c, next) => {
    const rule = matchRule(c.req.method, c.req.path, rules);
    if (!rule) {
      await next();
      return;
    }

    // Exento para pruebas de carga autorizadas con X-Load-Test-Key
    if (honeypotService.isExempt(c.req.header('x-load-test-key'))) {
      await next();
      return;
    }

    const ip = extractClientIp((name) => c.req.header(name));
    const nowSeconds = Math.floor(Date.now() / 1000);
    const windowId = Math.floor(nowSeconds / rule.windowSeconds);
    const resetEpoch = (windowId + 1) * rule.windowSeconds;
    const retryAfter = Math.max(1, resetEpoch - nowSeconds);

    const key = `ratelimit:${rule.bucket}:${ip}:${windowId}`;
    const currentCount = await cache.increment(key, rule.windowSeconds + 5);
    const remaining = Math.max(0, rule.limit - currentCount);

    c.header('X-RateLimit-Limit', String(rule.limit));
    c.header('X-RateLimit-Remaining', String(remaining));
    c.header('X-RateLimit-Reset', String(resetEpoch));

    if (currentCount > rule.limit) {
      c.header('Retry-After', String(retryAfter));
      logJson('warn', 'rate_limit_exceeded', {
        requestId: c.get('requestId'),
        bucket: rule.bucket,
        ip,
        path: c.req.path,
        count: currentCount,
        limit: rule.limit,
        retryAfter,
      });

      throw new AppError({
        type: '/errors/rate-limit-exceeded',
        title: 'Too Many Requests',
        status: 429,
        detail: `Has superado el límite de ${rule.limit} solicitudes por minuto. Intenta nuevamente en ${retryAfter}s.`,
      });
    }

    await next();
  };
}
