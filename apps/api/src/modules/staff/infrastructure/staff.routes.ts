import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import {
  CreateUserRequestSchema,
  KpiQuerySchema,
  ListUsersQuerySchema,
  LoginRequestSchema,
  LoginResponseSchema,
  OperationalKpisSchema,
  ProblemDetailsSchema,
  RegisterClientRequestSchema,
  UpdateUserRequestSchema,
  UserSchema,
  UuidSchema,
} from '@sgit/contracts';
import type { MiddlewareHandler } from 'hono';
import { Errors } from '../../../shared/errors/problem-details.js';
import { type AppVariables, requireRoles } from '../../../shared/middleware/auth.js';
import type { StaffService } from '../application/staff.service.js';
import { RBAC } from '../domain/rbac.js';

export function createStaffRoutes(
  staffService: StaffService,
  authMiddleware: MiddlewareHandler<{ Variables: AppVariables }>,
): OpenAPIHono<{ Variables: AppVariables }> {
  const router = new OpenAPIHono<{ Variables: AppVariables }>();

  const loginRoute = createRoute({
    method: 'post',
    path: '/auth/login',
    tags: ['Auth'],
    request: {
      body: { content: { 'application/json': { schema: LoginRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Autenticación exitosa',
        content: { 'application/json': { schema: LoginResponseSchema } },
      },
      401: {
        description: 'Credenciales inválidas',
        content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      },
    },
  });

  router.openapi(loginRoute, async (c) => {
    const body = c.req.valid('json');
    const result = await staffService.login(body);
    return c.json(result, 200);
  });

  const registerRoute = createRoute({
    method: 'post',
    path: '/auth/register',
    tags: ['Auth'],
    request: {
      body: { content: { 'application/json': { schema: RegisterClientRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Cliente registrado y autenticado',
        content: { 'application/json': { schema: LoginResponseSchema } },
      },
      409: {
        description: 'Correo o documento duplicado',
        content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
      },
    },
  });

  router.openapi(registerRoute, async (c) => {
    const body = c.req.valid('json');
    const result = await staffService.registerClient(body);
    return c.json(result, 201);
  });

  router.use('/auth/me', authMiddleware);
  const meRoute = createRoute({
    method: 'get',
    path: '/auth/me',
    tags: ['Auth'],
    responses: {
      200: {
        description: 'Perfil autenticado',
        content: { 'application/json': { schema: UserSchema } },
      },
    },
  });

  router.openapi(meRoute, async (c) => {
    const authUser = c.get('authUser');
    if (!authUser) throw Errors.unauthorized();
    const profile = await staffService.getProfile(authUser.sub);
    return c.json(profile, 200);
  });

  router.use('/staff/*', authMiddleware);
  router.use('/reports/*', authMiddleware);

  const listUsersRoute = createRoute({
    method: 'get',
    path: '/staff/users',
    tags: ['Staff'],
    middleware: [requireRoles(RBAC.STAFF_OPS)] as const,
    request: { query: ListUsersQuerySchema },
    responses: {
      200: {
        description: 'Lista de usuarios',
        content: { 'application/json': { schema: z.object({ data: z.array(UserSchema) }) } },
      },
    },
  });

  router.openapi(listUsersRoute, async (c) => {
    const authUser = c.get('authUser');
    const query = c.req.valid('query');
    // RECEPCION solo puede consultar técnicos
    const effectiveQuery =
      authUser?.role === 'RECEPCION' ? { ...query, role: 'TECNICO' as const } : query;
    const data = await staffService.listUsers(effectiveQuery);
    return c.json({ data }, 200);
  });

  const createUserRoute = createRoute({
    method: 'post',
    path: '/staff/users',
    tags: ['Staff'],
    middleware: [requireRoles(RBAC.ADMIN_ONLY)] as const,
    request: {
      body: { content: { 'application/json': { schema: CreateUserRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Usuario creado',
        content: { 'application/json': { schema: UserSchema } },
      },
    },
  });

  router.openapi(createUserRoute, async (c) => {
    const body = c.req.valid('json');
    const created = await staffService.createUser(body);
    return c.json(created, 201);
  });

  const updateUserRoute = createRoute({
    method: 'patch',
    path: '/staff/users/{id}',
    tags: ['Staff'],
    middleware: [requireRoles(RBAC.ADMIN_ONLY)] as const,
    request: {
      params: z.object({ id: UuidSchema }),
      body: { content: { 'application/json': { schema: UpdateUserRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Usuario actualizado',
        content: { 'application/json': { schema: UserSchema } },
      },
    },
  });

  router.openapi(updateUserRoute, async (c) => {
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    const updated = await staffService.updateUser(id, body);
    return c.json(updated, 200);
  });

  const kpisRoute = createRoute({
    method: 'get',
    path: '/reports/kpis',
    tags: ['Reports'],
    middleware: [requireRoles(RBAC.STAFF_OPS)] as const,
    request: { query: KpiQuerySchema },
    responses: {
      200: {
        description: 'KPIs operativos del taller',
        content: { 'application/json': { schema: OperationalKpisSchema } },
      },
    },
  });

  router.openapi(kpisRoute, async (c) => {
    const query = c.req.valid('query');
    const kpis = await staffService.getOperationalKpis(query);
    return c.json(kpis, 200);
  });

  return router;
}
