import { swaggerUI } from '@hono/swagger-ui';
import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { HealthResponseSchema } from '@sgit/contracts';
import { cors } from 'hono/cors';
import type { AiBinding } from './env.js';
import { AssistantService } from './modules/assistant/application/assistant.service.js';
import { createAssistantRoutes } from './modules/assistant/infrastructure/assistant.routes.js';
import { InventoryService } from './modules/inventory/application/inventory.service.js';
import type { InventoryRepositoryPort } from './modules/inventory/application/ports.js';
import { createInventoryRoutes } from './modules/inventory/infrastructure/inventory.routes.js';
import { OrdersService } from './modules/orders/application/orders.service.js';
import type { OrderRepositoryPort } from './modules/orders/application/ports.js';
import { createOrdersRoutes } from './modules/orders/infrastructure/orders.routes.js';
import type { RoadsideRepositoryPort } from './modules/roadside/application/ports.js';
import { RoadsideService } from './modules/roadside/application/roadside.service.js';
import { createRoadsideRoutes } from './modules/roadside/infrastructure/roadside.routes.js';
import { HoneypotService } from './modules/security/application/honeypot.service.js';
import { createHoneypotGuardMiddleware } from './modules/security/infrastructure/honeypot.middleware.js';
import { createRateLimitMiddleware } from './modules/security/infrastructure/rate-limit.middleware.js';
import {
  createSecurityAdminRoutes,
  registerHoneypotDecoyRoutes,
} from './modules/security/infrastructure/honeypot.routes.js';
import type {
  KpiRepositoryPort,
  StaffRepositoryPort,
  TechnicianAvailabilityPort,
} from './modules/staff/application/ports.js';
import { StaffService } from './modules/staff/application/staff.service.js';
import { createStaffRoutes } from './modules/staff/infrastructure/staff.routes.js';
import type { CachePort } from './shared/cache/redis-cache.js';
import { type AppVariables, createAuthMiddleware } from './shared/middleware/auth.js';
import { problemDetailsErrorHandler } from './shared/middleware/error-handler.js';
import { createIdempotencyMiddleware } from './shared/middleware/idempotency.js';
import { requestContextMiddleware } from './shared/middleware/request-context.js';
import type { NotificationQueuePort } from './shared/queue/notification-queue.js';
import type { ObjectStoragePort } from './shared/storage/r2-presigner.js';

export interface AppDependencies {
  jwtSecret: string;
  corsOrigin?: string;
  loadTestKey?: string;
  enableApiDocs?: boolean;
  readinessCheck?: () => Promise<{ db: boolean; cache: boolean }>;
  cache: CachePort;
  queue: NotificationQueuePort;
  storage: ObjectStoragePort;
  staffRepo: StaffRepositoryPort;
  techAvailability: TechnicianAvailabilityPort;
  kpiRepo: KpiRepositoryPort;
  inventoryRepo: InventoryRepositoryPort;
  ordersRepo: OrderRepositoryPort;
  roadsideRepo: RoadsideRepositoryPort;
  ai?: AiBinding;
}

export function createApp(deps: AppDependencies): OpenAPIHono<{ Variables: AppVariables }> {
  const app = new OpenAPIHono<{ Variables: AppVariables }>({
    defaultHook: (result, c) => {
      if (!result.success) {
        const requestId = (c.get('requestId') as string | undefined) ?? undefined;
        return c.json(
          {
            type: '/errors/validation-error',
            title: 'Validation Error',
            status: 400,
            detail: 'Error de validación en los parámetros o cuerpo de la solicitud',
            instance: c.req.path,
            ...(requestId ? { requestId } : {}),
            errors: result.error.issues.map((i) => ({
              path: i.path.join('.'),
              message: i.message,
            })),
          },
          400,
          { 'Content-Type': 'application/problem+json' },
        );
      }
      return undefined;
    },
  });

  const rawCorsOrigin = deps.corsOrigin?.trim();
  const allowedOrigins =
    !rawCorsOrigin || rawCorsOrigin === '*'
      ? '*'
      : rawCorsOrigin
          .split(',')
          .map((o) => o.trim())
          .filter(Boolean);

  app.use('*', requestContextMiddleware);
  app.use(
    '*',
    cors({
      origin: allowedOrigins,
      allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowHeaders: [
        'Content-Type',
        'Authorization',
        'X-Request-Id',
        'X-Load-Test-Key',
        'Idempotency-Key',
      ],
      maxAge: 86400,
    }),
  );

  app.onError(problemDetailsErrorHandler);

  // Defensa activa Honeypot (Capa 1, 2 y 3) + Rate Limiting distribuido + Idempotencia
  const honeypotService = new HoneypotService(deps.cache, deps.loadTestKey);
  app.use('*', createHoneypotGuardMiddleware(honeypotService));
  app.use('*', createRateLimitMiddleware(deps.cache, honeypotService));
  app.use('*', createIdempotencyMiddleware(deps.cache));

  // Healthcheck
  const healthRoute = createRoute({
    method: 'get',
    path: '/health',
    tags: ['Health'],
    responses: {
      200: {
        description: 'Servicio operativo',
        content: { 'application/json': { schema: HealthResponseSchema } },
      },
    },
  });
  app.openapi(healthRoute, (c) =>
    c.json({ status: 'ok' as const, timestamp: new Date().toISOString() }, 200),
  );

  // Readiness probe real (verifica conectividad a PostgreSQL y caché Redis)
  app.get('/health/ready', async (c) => {
    const timestamp = new Date().toISOString();
    if (!deps.readinessCheck) {
      return c.json({ status: 'ok', checks: { db: true, cache: true }, timestamp }, 200);
    }
    try {
      const checks = await deps.readinessCheck();
      if (!checks.db) {
        return c.json({ status: 'degraded', checks, timestamp }, 503);
      }
      return c.json({ status: 'ok', checks, timestamp }, 200);
    } catch {
      return c.json({ status: 'error', checks: { db: false, cache: false }, timestamp }, 503);
    }
  });

  // OpenAPI 3.0 JSON & Swagger UI (controlable en producción comercial vía ENABLE_API_DOCS)
  if (deps.enableApiDocs !== false) {
    app.doc('/openapi.json', {
      openapi: '3.0.3',
      info: {
        title: 'SGIT "AutoServicio Total" API',
        version: '1.0.0',
        description: 'API REST Stateless (Monolito Modular Hexagonal en Cloudflare Workers)',
      },
    });
    app.get('/docs', swaggerUI({ url: '/openapi.json' }));
  }

  // Servicios de aplicación (inyección de puertos hexagonales)
  const staffService = new StaffService(
    deps.staffRepo,
    deps.kpiRepo,
    deps.cache,
    deps.jwtSecret,
  );
  const inventoryService = new InventoryService(deps.inventoryRepo, deps.cache, deps.queue);
  const ordersService = new OrdersService(
    deps.ordersRepo,
    inventoryService,
    deps.techAvailability,
    deps.storage,
    deps.cache,
    deps.queue,
  );
  const roadsideService = new RoadsideService(
    deps.roadsideRepo,
    deps.techAvailability,
    ordersService,
  );
  const assistantService = new AssistantService(
    ordersService,
    inventoryService,
    roadsideService,
    staffService,
    deps.ai,
  );

  const authMiddleware = createAuthMiddleware(deps.jwtSecret, deps.cache);

  // Capa 2: Rutas señuelo anti-escáneres y auto-ban en Redis
  registerHoneypotDecoyRoutes(app, honeypotService);

  const apiV1 = new OpenAPIHono<{ Variables: AppVariables }>();
  apiV1.route('/', createStaffRoutes(staffService, authMiddleware, honeypotService));
  apiV1.route('/', createInventoryRoutes(inventoryService, authMiddleware));
  apiV1.route('/', createOrdersRoutes(ordersService, authMiddleware));
  apiV1.route('/', createRoadsideRoutes(roadsideService, authMiddleware, honeypotService));
  apiV1.route('/', createAssistantRoutes(assistantService, authMiddleware));
  apiV1.route('/', createSecurityAdminRoutes(honeypotService, authMiddleware));

  app.route('/api/v1', apiV1);

  return app;
}
