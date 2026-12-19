import type { MiddlewareHandler } from 'hono';
import { logJson } from '../logging/logger.js';

export const requestContextMiddleware: MiddlewareHandler = async (c, next) => {
  const requestId = c.req.header('x-request-id') ?? crypto.randomUUID();
  const start = Date.now();

  c.set('requestId', requestId);
  c.header('X-Request-Id', requestId);
  // OWASP Security Headers
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'no-referrer');
  c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');

  await next();

  const durationMs = Date.now() - start;
  logJson('info', 'http_request', {
    requestId,
    method: c.req.method,
    path: c.req.path,
    status: c.res.status,
    durationMs,
  });
};
