import type { UserRole } from '@sgit/contracts';

export function hasAnyRole(userRole: UserRole, allowed: readonly UserRole[]): boolean {
  return allowed.includes(userRole);
}

export const RBAC = {
  ADMIN_ONLY: ['ADMIN'] as const,
  STAFF_OPS: ['ADMIN', 'RECEPCION'] as const,
  WORKSHOP_TEAM: ['ADMIN', 'RECEPCION', 'TECNICO'] as const,
  ALL_AUTHENTICATED: ['ADMIN', 'RECEPCION', 'TECNICO', 'CLIENTE'] as const,
} as const;
