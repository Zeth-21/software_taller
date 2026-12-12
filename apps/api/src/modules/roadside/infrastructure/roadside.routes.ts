import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import {
  AssignRoadsideTechnicianRequestSchema,
  CreateRoadsideRequestSchema,
  ListRoadsideQuerySchema,
  RoadsideRequestSchema,
  UpdateRoadsideStatusRequestSchema,
  UpdateRoadsideStatusResponseSchema,
  UuidSchema,
} from '@sgit/contracts';
import type { MiddlewareHandler } from 'hono';
import { Errors } from '../../../shared/errors/problem-details.js';
import { type AppVariables, requireRoles } from '../../../shared/middleware/auth.js';
import { RBAC } from '../../staff/domain/rbac.js';
import type { RoadsideService } from '../application/roadside.service.js';

export function createRoadsideRoutes(
  roadsideService: RoadsideService,
  authMiddleware: MiddlewareHandler<{ Variables: AppVariables }>,
): OpenAPIHono<{ Variables: AppVariables }> {
  const router = new OpenAPIHono<{ Variables: AppVariables }>();
  router.use('/roadside', authMiddleware);
  router.use('/roadside/*', authMiddleware);

  const listRoute = createRoute({
    method: 'get',
    path: '/roadside',
    tags: ['Roadside'],
    middleware: [requireRoles(RBAC.ALL_AUTHENTICATED)] as const,
    request: { query: ListRoadsideQuerySchema },
    responses: {
      200: {
        description: 'Lista de solicitudes de auxilio vial',
        content: {
          'application/json': { schema: z.object({ data: z.array(RoadsideRequestSchema) }) },
        },
      },
    },
  });

  router.openapi(listRoute, async (c) => {
    const authUser = c.get('authUser');
    if (!authUser) throw Errors.unauthorized();
    const query = c.req.valid('query');
    const data = await roadsideService.list(query, { id: authUser.sub, role: authUser.role });
    return c.json({ data }, 200);
  });

  const createRoadsideRoute = createRoute({
    method: 'post',
    path: '/roadside',
    tags: ['Roadside'],
    middleware: [requireRoles(['ADMIN', 'RECEPCION', 'CLIENTE'])] as const,
    request: {
      body: { content: { 'application/json': { schema: CreateRoadsideRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Solicitud de auxilio registrada',
        content: { 'application/json': { schema: RoadsideRequestSchema } },
      },
    },
  });

  router.openapi(createRoadsideRoute, async (c) => {
    const authUser = c.get('authUser');
    if (!authUser) throw Errors.unauthorized();
    const body = c.req.valid('json');
    const created = await roadsideService.create(body, { id: authUser.sub, role: authUser.role });
    return c.json(created, 201);
  });

  const assignRoute = createRoute({
    method: 'post',
    path: '/roadside/{id}/assign',
    tags: ['Roadside'],
    middleware: [requireRoles(RBAC.STAFF_OPS)] as const,
    request: {
      params: z.object({ id: UuidSchema }),
      body: {
        required: false,
        content: { 'application/json': { schema: AssignRoadsideTechnicianRequestSchema } },
      },
    },
    responses: {
      200: {
        description: 'Técnico asignado al auxilio vial',
        content: { 'application/json': { schema: RoadsideRequestSchema } },
      },
    },
  });

  router.openapi(assignRoute, async (c) => {
    const { id } = c.req.valid('param');
    const body = c.req.valid('json') ?? {};
    const updated = await roadsideService.assignTechnician(id, body);
    return c.json(updated, 200);
  });

  const statusRoute = createRoute({
    method: 'patch',
    path: '/roadside/{id}/status',
    tags: ['Roadside'],
    middleware: [requireRoles(RBAC.WORKSHOP_TEAM)] as const,
    request: {
      params: z.object({ id: UuidSchema }),
      body: { content: { 'application/json': { schema: UpdateRoadsideStatusRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Estado de auxilio actualizado',
        content: { 'application/json': { schema: UpdateRoadsideStatusResponseSchema } },
      },
    },
  });

  router.openapi(statusRoute, async (c) => {
    const authUser = c.get('authUser');
    if (!authUser) throw Errors.unauthorized();
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    const result = await roadsideService.updateStatus(id, body, {
      id: authUser.sub,
      role: authUser.role,
    });
    return c.json(result, 200);
  });

  return router;
}
