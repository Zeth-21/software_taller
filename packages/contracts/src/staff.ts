import { z } from 'zod';
import { UserRoleSchema, UuidSchema, WorkOrderStatusSchema } from './common.js';

export const UserSchema = z.object({
  id: UuidSchema,
  email: z.string().email(),
  fullName: z.string().min(2),
  role: UserRoleSchema,
  isActive: z.boolean(),
  createdAt: z.string().datetime(),
});
export type User = z.infer<typeof UserSchema>;

export const LoginRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8),
  /** Campo trampa invisible anti-bot (Capa 1 Honeypot). Humanos lo dejan vacío. */
  website: z.string().max(200).optional(),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const StrongPasswordSchema = z
  .string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .regex(/[A-Z]/, 'Debe incluir al menos una letra mayúscula')
  .regex(/[a-z]/, 'Debe incluir al menos una letra minúscula')
  .regex(/\d/, 'Debe incluir al menos un número')
  .regex(/[^A-Za-z0-9]/, 'Debe incluir al menos un carácter especial (ej. !@#$%)');

export const RegisterClientRequestSchema = z.object({
  fullName: z.string().trim().min(2, 'Ingresa tu nombre completo').max(120),
  documentNumber: z
    .string()
    .trim()
    .regex(/^\d{8}$/, 'El DNI debe tener exactamente 8 dígitos numéricos'),
  phone: z
    .string()
    .trim()
    .regex(/^9\d{8}$/, 'El celular debe tener 9 dígitos y empezar con 9'),
  email: z.string().trim().toLowerCase().email('Ingresa un correo electrónico válido'),
  password: StrongPasswordSchema,
  /** Campo trampa invisible anti-bot (Capa 1 Honeypot). Humanos lo dejan vacío. */
  website: z.string().max(200).optional(),
});
export type RegisterClientRequest = z.infer<typeof RegisterClientRequestSchema>;

export const LoginResponseSchema = z.object({
  accessToken: z.string(),
  tokenType: z.literal('Bearer'),
  expiresIn: z.number().int().positive(),
  user: UserSchema,
});
export type LoginResponse = z.infer<typeof LoginResponseSchema>;

export const CreateUserRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: StrongPasswordSchema,
  fullName: z.string().trim().min(2).max(120),
  role: UserRoleSchema,
});
export type CreateUserRequest = z.infer<typeof CreateUserRequestSchema>;

export const UpdateUserRequestSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    role: UserRoleSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Debe especificar al menos un campo a actualizar',
  });
export type UpdateUserRequest = z.infer<typeof UpdateUserRequestSchema>;

export const ListUsersQuerySchema = z.object({
  role: UserRoleSchema.optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
export type ListUsersQuery = z.infer<typeof ListUsersQuerySchema>;

export const KpiQuerySchema = z.object({
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato esperado YYYY-MM-DD')
    .optional(),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato esperado YYYY-MM-DD')
    .optional(),
});
export type KpiQuery = z.infer<typeof KpiQuerySchema>;

export const OperationalKpisSchema = z.object({
  period: z.object({
    from: z.string(),
    to: z.string(),
  }),
  ordersByStatus: z.record(WorkOrderStatusSchema, z.number().int().nonnegative()),
  summary: z.object({
    totalOrders: z.number().int().nonnegative(),
    deliveredOrders: z.number().int().nonnegative(),
    cancelledOrders: z.number().int().nonnegative(),
    avgRepairHours: z.number().nonnegative(),
    approvedRevenue: z.number().nonnegative(),
  }),
  lowStockCount: z.number().int().nonnegative(),
  topConsumedParts: z.array(
    z.object({
      partId: UuidSchema,
      sku: z.string(),
      name: z.string(),
      totalOut: z.number().int().nonnegative(),
    }),
  ),
  technicianProductivity: z.array(
    z.object({
      technicianId: UuidSchema,
      fullName: z.string(),
      deliveredCount: z.number().int().nonnegative(),
      activeCount: z.number().int().nonnegative(),
      avgRepairHours: z.number().nonnegative(),
    }),
  ),
});
export type OperationalKpis = z.infer<typeof OperationalKpisSchema>;
