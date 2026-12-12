import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import {
  CreateInventoryMovementRequestSchema,
  CreatePartRequestSchema,
  InventoryMovementSchema,
  ListPartsQuerySchema,
  PartSchema,
  ProblemDetailsSchema,
  UpdatePartRequestSchema,
  UuidSchema,
} from '@sgit/contracts';
import type { MiddlewareHandler } from 'hono';
import { Errors } from '../../../shared/errors/problem-details.js';
import { type AppVariables, requireRoles } from '../../../shared/middleware/auth.js';
import { RBAC } from '../../staff/domain/rbac.js';
import type { InventoryService } from '../application/inventory.service.js';

export function createInventoryRoutes(
  inventoryService: InventoryService,
  authMiddleware: MiddlewareHandler<{ Variables: AppVariables }>,
): OpenAPIHono<{ Variables: AppVariables }> {
  const router = new OpenAPIHono<{ Variables: AppVariables }>();
  router.use('/inventory/*', authMiddleware);

  const listPartsRoute = createRoute({
    method: 'get',
    path: '/inventory/parts',
    tags: ['Inventory'],
    middleware: [requireRoles(RBAC.WORKSHOP_TEAM)] as const,
    request: { query: ListPartsQuerySchema },
    responses: {
      200: {
        description: 'Catálogo de repuestos',
        content: { 'application/json': { schema: z.object({ data: z.array(PartSchema) }) } },
      },
    },
  });

  router.openapi(listPartsRoute, async (c) => {
    const query = c.req.valid('query');
    const data = await inventoryService.listParts(query);
    return c.json({ data }, 200);
  });

  const createPartRoute = createRoute({
    method: 'post',
    path: '/inventory/parts',
    tags: ['Inventory'],
    middleware: [requireRoles(RBAC.ADMIN_ONLY)] as const,
    request: {
      body: { content: { 'application/json': { schema: CreatePartRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Repuesto creado',
        content: { 'application/json': { schema: PartSchema } },
      },
      409: {
        description: 'SKU duplicado',
        content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      },
    },
  });

  router.openapi(createPartRoute, async (c) => {
    const body = c.req.valid('json');
    const created = await inventoryService.createPart(body);
    return c.json(created, 201);
  });

  const getPartRoute = createRoute({
    method: 'get',
    path: '/inventory/parts/{id}',
    tags: ['Inventory'],
    middleware: [requireRoles(RBAC.WORKSHOP_TEAM)] as const,
    request: { params: z.object({ id: UuidSchema }) },
    responses: {
      200: {
        description: 'Detalle del repuesto',
        content: { 'application/json': { schema: PartSchema } },
      },
    },
  });

  router.openapi(getPartRoute, async (c) => {
    const { id } = c.req.valid('param');
    const part = await inventoryService.getPart(id);
    return c.json(part, 200);
  });

  const updatePartRoute = createRoute({
    method: 'patch',
    path: '/inventory/parts/{id}',
    tags: ['Inventory'],
    middleware: [requireRoles(RBAC.ADMIN_ONLY)] as const,
    request: {
      params: z.object({ id: UuidSchema }),
      body: { content: { 'application/json': { schema: UpdatePartRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Repuesto actualizado',
        content: { 'application/json': { schema: PartSchema } },
      },
    },
  });

  router.openapi(updatePartRoute, async (c) => {
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    const updated = await inventoryService.updatePart(id, body);
    return c.json(updated, 200);
  });

  const deletePartRoute = createRoute({
    method: 'delete',
    path: '/inventory/parts/{id}',
    tags: ['Inventory'],
    middleware: [requireRoles(RBAC.ADMIN_ONLY)] as const,
    request: { params: z.object({ id: UuidSchema }) },
    responses: {
      204: { description: 'Repuesto eliminado' },
      409: {
        description: 'Repuesto en uso',
        content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      },
    },
  });

  router.openapi(deletePartRoute, async (c) => {
    const { id } = c.req.valid('param');
    await inventoryService.deletePart(id);
    return c.body(null, 204);
  });

  const listMovementsRoute = createRoute({
    method: 'get',
    path: '/inventory/parts/{id}/movements',
    tags: ['Inventory'],
    middleware: [requireRoles(RBAC.WORKSHOP_TEAM)] as const,
    request: { params: z.object({ id: UuidSchema }) },
    responses: {
      200: {
        description: 'Historial de movimientos',
        content: {
          'application/json': { schema: z.object({ data: z.array(InventoryMovementSchema) }) },
        },
      },
    },
  });

  router.openapi(listMovementsRoute, async (c) => {
    const { id } = c.req.valid('param');
    const data = await inventoryService.listMovements(id);
    return c.json({ data }, 200);
  });

  const createMovementRoute = createRoute({
    method: 'post',
    path: '/inventory/parts/{id}/movements',
    tags: ['Inventory'],
    middleware: [requireRoles(RBAC.STAFF_OPS)] as const,
    request: {
      params: z.object({ id: UuidSchema }),
      body: { content: { 'application/json': { schema: CreateInventoryMovementRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Movimiento aplicado',
        content: {
          'application/json': {
            schema: z.object({ part: PartSchema, movement: InventoryMovementSchema }),
          },
        },
      },
      409: {
        description: 'Stock insuficiente',
        content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      },
    },
  });

  router.openapi(createMovementRoute, async (c) => {
    const authUser = c.get('authUser');
    if (!authUser) throw Errors.unauthorized();
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    // Según matriz RBAC (04-staff.md): RECEPCION solo puede registrar ingresos IN
    if (authUser.role === 'RECEPCION' && body.type !== 'IN') {
      throw Errors.forbidden('El rol RECEPCION solo puede registrar movimientos de ingreso (IN)');
    }
    const result = await inventoryService.registerMovement(id, body, authUser.sub);
    return c.json(result, 201);
  });

  return router;
}
