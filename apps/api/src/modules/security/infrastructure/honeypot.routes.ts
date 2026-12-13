import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import {
  HoneypotSummarySchema,
  ProblemDetailsSchema,
  UnbanIpResponseSchema,
} from '@sgit/contracts';
import type { Context, MiddlewareHandler } from 'hono';
import { type AppVariables, requireRoles } from '../../../shared/middleware/auth.js';
import { RBAC } from '../../staff/domain/rbac.js';
import type { HoneypotService } from '../application/honeypot.service.js';
import { extractClientIp } from '../domain/honeypot-policy.js';

const ROOT_SCANNER_DECOYS = [
  '/.env',
  '/.git/config',
  '/wp-admin',
  '/wp-admin/*',
  '/wp-login.php',
  '/phpmyadmin',
  '/phpmyadmin/*',
] as const;

const API_DECOYS = ['/api/v1/admin/export-db', '/api/v1/debug/secrets'] as const;

async function handleDecoyRequest(
  c: Context<{ Variables: AppVariables }>,
  honeypotService: HoneypotService,
  isApiDecoy: boolean,
): Promise<Response> {
  const ip = extractClientIp((name) => c.req.header(name));
  const userAgent = c.req.header('user-agent') ?? 'unknown';
  const loadTestHeader = c.req.header('x-load-test-key');
  const requestId = c.get('requestId');

  await honeypotService.recordTrigger({
    ip,
    layer: 'LAYER_2_DECOY_ROUTE',
    severity: 'HIGH',
    method: c.req.method,
    path: c.req.path,
    userAgent,
    detail: `Acceso a ruta señuelo ${c.req.path}`,
    requestId,
    loadTestHeader,
  });

  if (isApiDecoy) {
    return c.json(
      {
        type: '/errors/honeypot-triggered',
        title: 'Forbidden',
        status: 403,
        detail: 'Acceso denegado a recurso protegido.',
        instance: c.req.path,
        ...(requestId ? { requestId } : {}),
      },
      403,
      { 'Content-Type': 'application/problem+json' },
    );
  }

  return c.text('404 Not Found', 404);
}

export function registerHoneypotDecoyRoutes(
  app: OpenAPIHono<{ Variables: AppVariables }>,
  honeypotService: HoneypotService,
): void {
  for (const path of ROOT_SCANNER_DECOYS) {
    app.all(path, (c) => handleDecoyRequest(c, honeypotService, false));
  }

  for (const path of API_DECOYS) {
    app.all(path, (c) => handleDecoyRequest(c, honeypotService, true));
  }
}

export function createSecurityAdminRoutes(
  honeypotService: HoneypotService,
  authMiddleware: MiddlewareHandler<{ Variables: AppVariables }>,
): OpenAPIHono<{ Variables: AppVariables }> {
  const router = new OpenAPIHono<{ Variables: AppVariables }>();
  router.use('/security/*', authMiddleware);

  const summaryRoute = createRoute({
    method: 'get',
    path: '/security/honeypot/summary',
    tags: ['Security'],
    middleware: [requireRoles(RBAC.ADMIN_ONLY)] as const,
    responses: {
      200: {
        description: 'Telemetría y bloqueos activos del sistema Honeypot',
        content: { 'application/json': { schema: HoneypotSummarySchema } },
      },
      403: {
        description: 'Solo permitido para rol ADMIN',
        content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      },
    },
  });

  router.openapi(summaryRoute, async (c) => {
    const summary = await honeypotService.getSummary();
    return c.json(summary, 200);
  });

  const unbanRoute = createRoute({
    method: 'delete',
    path: '/security/honeypot/bans/{ip}',
    tags: ['Security'],
    middleware: [requireRoles(RBAC.ADMIN_ONLY)] as const,
    request: {
      params: z.object({
        ip: z.string().min(1).max(128),
      }),
    },
    responses: {
      200: {
        description: 'IP desbloqueada del sistema Honeypot',
        content: { 'application/json': { schema: UnbanIpResponseSchema } },
      },
      403: {
        description: 'Solo permitido para rol ADMIN',
        content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      },
    },
  });

  router.openapi(unbanRoute, async (c) => {
    const { ip } = c.req.valid('param');
    const decodedIp = decodeURIComponent(ip);
    const result = await honeypotService.unbanIp(decodedIp);
    return c.json(result, 200);
  });

  return router;
}
