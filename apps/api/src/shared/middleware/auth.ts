import type { UserRole } from '@sgit/contracts';
import type { MiddlewareHandler } from 'hono';
import { type AuthTokenPayload, JwtService } from '../../modules/staff/domain/jwt-service.js';
import { hasAnyRole } from '../../modules/staff/domain/rbac.js';
import type { CachePort } from '../cache/redis-cache.js';
import { Errors } from '../errors/problem-details.js';

export type AppVariables = {
  requestId: string;
  authUser?: AuthTokenPayload;
};

export function createAuthMiddleware(
  jwtSecret: string,
  cache?: CachePort,
): MiddlewareHandler<{
  Variables: AppVariables;
}> {
  const jwtService = new JwtService(jwtSecret);

  return async (c, next) => {
    const authHeader = c.req.header('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw Errors.unauthorized('Token Bearer requerido');
    }
    const token = authHeader.slice(7).trim();
    const payload = await jwtService.verify(token);
    if (!payload) {
      throw Errors.unauthorized('Token inválido o expirado');
    }
    if (cache) {
      const revoked = await cache.get<string>(`auth:revoked:${payload.sub}`);
      if (revoked) {
        throw Errors.unauthorized('Sesión revocada o cuenta desactivada');
      }
    }
    c.set('authUser', payload);
    await next();
  };
}

export function requireRoles(
  allowed: readonly UserRole[],
): MiddlewareHandler<{ Variables: AppVariables }> {
  return async (c, next) => {
    const user = c.get('authUser');
    if (!user) {
      throw Errors.unauthorized();
    }
    if (!hasAnyRole(user.role, allowed)) {
      throw Errors.forbidden(
        `El rol ${user.role} no tiene permisos para acceder a este recurso`,
      );
    }
    await next();
  };
}
