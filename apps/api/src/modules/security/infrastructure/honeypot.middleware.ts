import type { MiddlewareHandler } from 'hono';
import { AppError } from '../../../shared/errors/problem-details.js';
import { logJson } from '../../../shared/logging/logger.js';
import type { AppVariables } from '../../../shared/middleware/auth.js';
import type { HoneypotService } from '../application/honeypot.service.js';
import { extractClientIp } from '../domain/honeypot-policy.js';

export function createHoneypotGuardMiddleware(
  honeypotService: HoneypotService,
): MiddlewareHandler<{ Variables: AppVariables }> {
  return async (c, next) => {
    if (c.req.method === 'OPTIONS' || c.req.path === '/health') {
      await next();
      return;
    }

    const loadTestHeader = c.req.header('x-load-test-key');
    if (honeypotService.isExempt(loadTestHeader)) {
      await next();
      return;
    }

    const ip = extractClientIp((name) => c.req.header(name));
    const ban = await honeypotService.isIpBanned(ip);

    if (ban) {
      const requestId = c.get('requestId');
      logJson('warn', 'honeypot_banned_request_blocked', {
        requestId,
        ip,
        method: c.req.method,
        path: c.req.path,
        banLayer: ban.layer,
        expiresAt: ban.expiresAt,
      });

      throw new AppError({
        type: '/errors/ip-banned',
        title: 'Access Temporarily Restricted',
        status: 403,
        detail: 'Tu dirección IP ha sido bloqueada temporalmente por actividad sospechosa.',
      });
    }

    await next();
  };
}
