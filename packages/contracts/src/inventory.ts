import { z } from 'zod';
import { MovementTypeSchema, UuidSchema } from './common.js';

export const PartSchema = z.object({
  id: UuidSchema,
  sku: z.string(),
  name: z.string(),
  brand: z.string(),
  stockCurrent: z.number().int().nonnegative(),
  stockMin: z.number().int().nonnegative(),
  unitPrice: z.number().nonnegative(),
  supplier: z.string(),
  updatedAt: z.string().datetime(),
});
export type Part = z.infer<typeof PartSchema>;

export const CreatePartRequestSchema = z.object({
  sku: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2).max(160),
  brand: z.string().trim().min(1).max(80),
  stockCurrent: z.number().int().min(0),
  stockMin: z.number().int().min(0),
  unitPrice: z.number().min(0),
  supplier: z.string().trim().min(2).max(120),
});
export type CreatePartRequest = z.infer<typeof CreatePartRequestSchema>;

export const UpdatePartRequestSchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    brand: z.string().trim().min(1).max(80).optional(),
    stockMin: z.number().int().min(0).optional(),
    unitPrice: z.number().min(0).optional(),
    supplier: z.string().trim().min(2).max(120).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Debe especificar al menos un campo a actualizar',
  });
export type UpdatePartRequest = z.infer<typeof UpdatePartRequestSchema>;

export const ListPartsQuerySchema = z.object({
  q: z.string().trim().optional(),
  lowStockOnly: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
export type ListPartsQuery = z.infer<typeof ListPartsQuerySchema>;

export const InventoryMovementSchema = z.object({
  id: UuidSchema,
  partId: UuidSchema,
  orderId: UuidSchema.nullable(),
  type: MovementTypeSchema,
  quantity: z.number().int().positive(),
  reason: z.string(),
  createdBy: UuidSchema,
  createdAt: z.string().datetime(),
});
export type InventoryMovement = z.infer<typeof InventoryMovementSchema>;

export const CreateInventoryMovementRequestSchema = z.object({
  type: MovementTypeSchema,
  quantity: z.number().int().positive(),
  reason: z.string().trim().min(3).max(500),
  orderId: UuidSchema.nullable().optional(),
});
export type CreateInventoryMovementRequest = z.infer<typeof CreateInventoryMovementRequestSchema>;
