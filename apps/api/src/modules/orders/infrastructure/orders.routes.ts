import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import {
  ApproveQuoteRequestSchema,
  AssignOrderTechnicianRequestSchema,
  AttachOrderPhotoRequestSchema,
  CreateCustomerRequestSchema,
  CreateVehicleRequestSchema,
  CreateWorkOrderRequestSchema,
  CustomerSchema,
  ListOrdersQuerySchema,
  OrderPartAllocationSchema,
  PaginatedWorkOrdersSchema,
  PresignPhotoRequestSchema,
  PresignPhotoResponseSchema,
  ProblemDetailsSchema,
  SubmitDiagnosisRequestSchema,
  TransitionOrderStatusRequestSchema,
  UuidSchema,
  VehicleSchema,
  WorkOrderDetailSchema,
  WorkOrderTrackingSchema,
} from '@sgit/contracts';
import type { MiddlewareHandler } from 'hono';
import { Errors } from '../../../shared/errors/problem-details.js';
import { type AppVariables, requireRoles } from '../../../shared/middleware/auth.js';
import { RBAC } from '../../staff/domain/rbac.js';
import type { OrdersService } from '../application/orders.service.js';

export function createOrdersRoutes(
  ordersService: OrdersService,
  authMiddleware: MiddlewareHandler<{ Variables: AppVariables }>,
): OpenAPIHono<{ Variables: AppVariables }> {
  const router = new OpenAPIHono<{ Variables: AppVariables }>();

  // Ruta pública de consulta por código (sin auth)
  const trackOrderRoute = createRoute({
    method: 'get',
    path: '/orders/track/{code}',
    tags: ['Orders'],
    request: { params: z.object({ code: z.string().min(4) }) },
    responses: {
      200: {
        description: 'Estado resumido de orden',
        content: { 'application/json': { schema: WorkOrderTrackingSchema } },
      },
      404: {
        description: 'Orden no encontrada',
        content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      },
    },
  });

  router.openapi(trackOrderRoute, async (c) => {
    const { code } = c.req.valid('param');
    const tracking = await ordersService.trackOrderByCode(code);
    c.header('Cache-Control', 'public, max-age=15, s-maxage=30, stale-while-revalidate=60');
    return c.json(tracking, 200);
  });

  // Rutas protegidas
  router.use('/customers', authMiddleware);
  router.use('/customers/*', authMiddleware);
  router.use('/vehicles', authMiddleware);
  router.use('/vehicles/*', authMiddleware);
  router.use('/orders', authMiddleware);
  router.use('/orders/*', async (c, next) => {
    if (c.req.path.includes('/orders/track/')) return next();
    return authMiddleware(c, next);
  });

  const listCustomersRoute = createRoute({
    method: 'get',
    path: '/customers',
    tags: ['Customers'],
    middleware: [requireRoles(RBAC.ALL_AUTHENTICATED)] as const,
    request: { query: z.object({ q: z.string().optional() }) },
    responses: {
      200: {
        description: 'Lista de clientes',
        content: { 'application/json': { schema: z.object({ data: z.array(CustomerSchema) }) } },
      },
    },
  });

  router.openapi(listCustomersRoute, async (c) => {
    const authUser = c.get('authUser');
    if (!authUser) throw Errors.unauthorized();
    const { q } = c.req.valid('query');
    const data = await ordersService.listCustomers(q, { id: authUser.sub, role: authUser.role });
    return c.json({ data }, 200);
  });

  const createCustomerRoute = createRoute({
    method: 'post',
    path: '/customers',
    tags: ['Customers'],
    middleware: [requireRoles(RBAC.STAFF_OPS)] as const,
    request: {
      body: { content: { 'application/json': { schema: CreateCustomerRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Cliente creado',
        content: { 'application/json': { schema: CustomerSchema } },
      },
    },
  });

  router.openapi(createCustomerRoute, async (c) => {
    const body = c.req.valid('json');
    const created = await ordersService.createCustomer(body);
    return c.json(created, 201);
  });

  const listVehiclesRoute = createRoute({
    method: 'get',
    path: '/vehicles',
    tags: ['Customers'],
    middleware: [requireRoles(RBAC.ALL_AUTHENTICATED)] as const,
    request: {
      query: z.object({
        plate: z.string().optional(),
        customerId: UuidSchema.optional(),
      }),
    },
    responses: {
      200: {
        description: 'Lista de vehículos',
        content: { 'application/json': { schema: z.object({ data: z.array(VehicleSchema) }) } },
      },
    },
  });

  router.openapi(listVehiclesRoute, async (c) => {
    const authUser = c.get('authUser');
    if (!authUser) throw Errors.unauthorized();
    const query = c.req.valid('query');
    const data = await ordersService.listVehicles(query, { id: authUser.sub, role: authUser.role });
    return c.json({ data }, 200);
  });

  const createVehicleRoute = createRoute({
    method: 'post',
    path: '/vehicles',
    tags: ['Customers'],
    middleware: [requireRoles(RBAC.STAFF_OPS)] as const,
    request: {
      body: { content: { 'application/json': { schema: CreateVehicleRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Vehículo creado',
        content: { 'application/json': { schema: VehicleSchema } },
      },
    },
  });

  router.openapi(createVehicleRoute, async (c) => {
    const body = c.req.valid('json');
    const created = await ordersService.createVehicle(body);
    return c.json(created, 201);
  });

  const listOrdersRoute = createRoute({
    method: 'get',
    path: '/orders',
    tags: ['Orders'],
    middleware: [requireRoles(RBAC.ALL_AUTHENTICATED)] as const,
    request: { query: ListOrdersQuerySchema },
    responses: {
      200: {
        description: 'Tablero Kanban paginado',
        content: { 'application/json': { schema: PaginatedWorkOrdersSchema } },
      },
    },
  });

  router.openapi(listOrdersRoute, async (c) => {
    const authUser = c.get('authUser');
    if (!authUser) throw Errors.unauthorized();
    const query = c.req.valid('query');
    const result = await ordersService.listKanbanOrders(query, {
      id: authUser.sub,
      role: authUser.role,
    });
    return c.json(result, 200);
  });

  const createOrderRoute = createRoute({
    method: 'post',
    path: '/orders',
    tags: ['Orders'],
    middleware: [requireRoles(RBAC.STAFF_OPS)] as const,
    request: {
      body: { content: { 'application/json': { schema: CreateWorkOrderRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Orden creada en RECEPCION',
        content: { 'application/json': { schema: WorkOrderDetailSchema } },
      },
    },
  });

  router.openapi(createOrderRoute, async (c) => {
    const authUser = c.get('authUser');
    if (!authUser) throw Errors.unauthorized();
    const body = c.req.valid('json');
    const created = await ordersService.createOrder(body, authUser.sub);
    return c.json(created, 201);
  });

  const getOrderRoute = createRoute({
    method: 'get',
    path: '/orders/{id}',
    tags: ['Orders'],
    middleware: [requireRoles(RBAC.ALL_AUTHENTICATED)] as const,
    request: { params: z.object({ id: UuidSchema }) },
    responses: {
      200: {
        description: 'Detalle completo de orden',
        content: { 'application/json': { schema: WorkOrderDetailSchema } },
      },
    },
  });

  router.openapi(getOrderRoute, async (c) => {
    const authUser = c.get('authUser');
    if (!authUser) throw Errors.unauthorized();
    const { id } = c.req.valid('param');
    const detail = await ordersService.getOrderDetail(id, {
      id: authUser.sub,
      role: authUser.role,
    });
    return c.json(detail, 200);
  });

  const assignTechRoute = createRoute({
    method: 'patch',
    path: '/orders/{id}/assign',
    tags: ['Orders'],
    middleware: [requireRoles(RBAC.STAFF_OPS)] as const,
    request: {
      params: z.object({ id: UuidSchema }),
      body: { content: { 'application/json': { schema: AssignOrderTechnicianRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Técnico asignado',
        content: { 'application/json': { schema: WorkOrderDetailSchema } },
      },
    },
  });

  router.openapi(assignTechRoute, async (c) => {
    const { id } = c.req.valid('param');
    const { technicianId } = c.req.valid('json');
    const updated = await ordersService.assignTechnician(id, technicianId);
    return c.json(updated, 200);
  });

  const diagnosisRoute = createRoute({
    method: 'post',
    path: '/orders/{id}/diagnosis',
    tags: ['Orders'],
    middleware: [requireRoles(RBAC.WORKSHOP_TEAM)] as const,
    request: {
      params: z.object({ id: UuidSchema }),
      body: { content: { 'application/json': { schema: SubmitDiagnosisRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Diagnóstico y cotización registrados',
        content: { 'application/json': { schema: WorkOrderDetailSchema } },
      },
    },
  });

  router.openapi(diagnosisRoute, async (c) => {
    const authUser = c.get('authUser');
    if (!authUser) throw Errors.unauthorized();
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    const updated = await ordersService.submitDiagnosisQuote(id, body, {
      id: authUser.sub,
      role: authUser.role,
    });
    return c.json(updated, 200);
  });

  const approveRoute = createRoute({
    method: 'post',
    path: '/orders/{id}/approve',
    tags: ['Orders'],
    middleware: [requireRoles(['ADMIN', 'RECEPCION', 'CLIENTE'])] as const,
    request: {
      params: z.object({ id: UuidSchema }),
      body: { content: { 'application/json': { schema: ApproveQuoteRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Cotización aprobada y orden en EN_REPARACION',
        content: { 'application/json': { schema: WorkOrderDetailSchema } },
      },
      409: {
        description: 'Stock insuficiente',
        content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      },
    },
  });

  router.openapi(approveRoute, async (c) => {
    const authUser = c.get('authUser');
    if (!authUser) throw Errors.unauthorized();
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    const updated = await ordersService.approveQuote(id, body, {
      id: authUser.sub,
      role: authUser.role,
    });
    return c.json(updated, 200);
  });

  const addPartRoute = createRoute({
    method: 'post',
    path: '/orders/{id}/parts',
    tags: ['Orders'],
    middleware: [requireRoles(['ADMIN', 'TECNICO'])] as const,
    request: {
      params: z.object({ id: UuidSchema }),
      body: { content: { 'application/json': { schema: OrderPartAllocationSchema } } },
    },
    responses: {
      201: {
        description: 'Repuesto asignado y descontado atómicamente',
        content: { 'application/json': { schema: WorkOrderDetailSchema } },
      },
      409: {
        description: 'Stock insuficiente',
        content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      },
    },
  });

  router.openapi(addPartRoute, async (c) => {
    const authUser = c.get('authUser');
    if (!authUser) throw Errors.unauthorized();
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    const updated = await ordersService.addPartToOrder(id, body, {
      id: authUser.sub,
      role: authUser.role,
    });
    return c.json(updated, 201);
  });

  const transitionStatusRoute = createRoute({
    method: 'patch',
    path: '/orders/{id}/status',
    tags: ['Orders'],
    middleware: [requireRoles(RBAC.ALL_AUTHENTICATED)] as const,
    request: {
      params: z.object({ id: UuidSchema }),
      body: { content: { 'application/json': { schema: TransitionOrderStatusRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Estado actualizado',
        content: { 'application/json': { schema: WorkOrderDetailSchema } },
      },
    },
  });

  router.openapi(transitionStatusRoute, async (c) => {
    const authUser = c.get('authUser');
    if (!authUser) throw Errors.unauthorized();
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    const updated = await ordersService.transitionStatus(id, body, {
      id: authUser.sub,
      role: authUser.role,
    });
    return c.json(updated, 200);
  });

  const presignPhotoRoute = createRoute({
    method: 'post',
    path: '/orders/{id}/photos/presign',
    tags: ['Orders'],
    middleware: [requireRoles(RBAC.WORKSHOP_TEAM)] as const,
    request: {
      params: z.object({ id: UuidSchema }),
      body: { content: { 'application/json': { schema: PresignPhotoRequestSchema } } },
    },
    responses: {
      200: {
        description: 'URL firmada R2',
        content: { 'application/json': { schema: PresignPhotoResponseSchema } },
      },
    },
  });

  router.openapi(presignPhotoRoute, async (c) => {
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    const res = await ordersService.presignPhoto(id, body);
    return c.json(res, 200);
  });

  const attachPhotoRoute = createRoute({
    method: 'post',
    path: '/orders/{id}/photos',
    tags: ['Orders'],
    middleware: [requireRoles(RBAC.WORKSHOP_TEAM)] as const,
    request: {
      params: z.object({ id: UuidSchema }),
      body: { content: { 'application/json': { schema: AttachOrderPhotoRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Foto adjuntada',
        content: { 'application/json': { schema: WorkOrderDetailSchema } },
      },
    },
  });

  router.openapi(attachPhotoRoute, async (c) => {
    const { id } = c.req.valid('param');
    const { key } = c.req.valid('json');
    const updated = await ordersService.attachPhoto(id, key);
    return c.json(updated, 201);
  });

  return router;
}
