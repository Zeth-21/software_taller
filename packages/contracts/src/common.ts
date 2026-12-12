import { z } from 'zod';

export const UuidSchema = z.string().uuid();

export const UserRoleSchema = z.enum(['ADMIN', 'RECEPCION', 'TECNICO', 'CLIENTE']);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const WorkOrderStatusSchema = z.enum([
  'RECEPCION',
  'DIAGNOSTICO',
  'PENDIENTE_APROBACION',
  'EN_REPARACION',
  'LISTO_PARA_ENTREGA',
  'ENTREGADO',
  'CANCELADA_SIN_REPARACION',
]);
export type WorkOrderStatus = z.infer<typeof WorkOrderStatusSchema>;

export const MovementTypeSchema = z.enum(['IN', 'OUT']);
export type MovementType = z.infer<typeof MovementTypeSchema>;

export const RoadsideStatusSchema = z.enum([
  'SOLICITADO',
  'ASIGNADO',
  'EN_CAMINO',
  'TRASLADADO_A_TALLER',
]);
export type RoadsideStatus = z.infer<typeof RoadsideStatusSchema>;

export const ProblemDetailsSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  detail: z.string().optional(),
  instance: z.string().optional(),
  requestId: z.string().optional(),
  errors: z
    .array(
      z.object({
        path: z.string(),
        message: z.string(),
      }),
    )
    .optional(),
});
export type ProblemDetails = z.infer<typeof ProblemDetailsSchema>;

export const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;

export const PaginationMetaSchema = z.object({
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
});
export type PaginationMeta = z.infer<typeof PaginationMetaSchema>;

export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  timestamp: z.string().datetime(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
