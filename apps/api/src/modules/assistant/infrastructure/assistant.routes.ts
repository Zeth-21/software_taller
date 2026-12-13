import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import {
  AdminCopilotRequestSchema,
  AdminCopilotResponseSchema,
  PublicChatRequestSchema,
  PublicChatResponseSchema,
} from '@sgit/contracts';
import type { MiddlewareHandler } from 'hono';
import { Errors } from '../../../shared/errors/problem-details.js';
import { type AppVariables, requireRoles } from '../../../shared/middleware/auth.js';
import { RBAC } from '../../staff/domain/rbac.js';
import type { AssistantService } from '../application/assistant.service.js';

export function createAssistantRoutes(
  assistantService: AssistantService,
  authMiddleware: MiddlewareHandler<{ Variables: AppVariables }>,
): OpenAPIHono<{ Variables: AppVariables }> {
  const router = new OpenAPIHono<{ Variables: AppVariables }>();

  // Chatbot público de texto para clientes (Landing Page)
  const publicChatRoute = createRoute({
    method: 'post',
    path: '/assistant/chat',
    tags: ['Assistant'],
    request: {
      body: { content: { 'application/json': { schema: PublicChatRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Respuesta del asistente público CarFix Pro',
        content: { 'application/json': { schema: PublicChatResponseSchema } },
      },
    },
  });

  router.openapi(publicChatRoute, async (c) => {
    const body = c.req.valid('json');
    const result = await assistantService.publicChat(body);
    return c.json(result, 200);
  });

  // Copiloto interno por voz/texto protegido por JWT + RBAC
  router.use('/assistant/copilot', authMiddleware);
  const copilotRoute = createRoute({
    method: 'post',
    path: '/assistant/copilot',
    tags: ['Assistant'],
    middleware: [requireRoles(RBAC.ALL_AUTHENTICATED)] as const,
    request: {
      body: { content: { 'application/json': { schema: AdminCopilotRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Respuesta y acción ejecutada por el Copiloto Operativo',
        content: { 'application/json': { schema: AdminCopilotResponseSchema } },
      },
    },
  });

  router.openapi(copilotRoute, async (c) => {
    const authUser = c.get('authUser');
    if (!authUser) throw Errors.unauthorized();
    const body = c.req.valid('json');
    const result = await assistantService.adminCopilot(body, {
      id: authUser.sub,
      role: authUser.role,
      fullName: authUser.fullName,
    });
    return c.json(result, 200);
  });

  return router;
}
