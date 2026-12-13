import { z } from 'zod';
import { RoadsideStatusSchema, UuidSchema } from './common.js';
import { WorkOrderSummarySchema } from './orders.js';

export const RoadsideRequestSchema = z.object({
  id: UuidSchema,
  customerId: UuidSchema,
  vehicleId: UuidSchema,
  technicianId: UuidSchema.nullable(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  addressRef: z.string(),
  status: RoadsideStatusSchema,
  workOrderId: UuidSchema.nullable(),
  createdAt: z.string().datetime(),
});
export type RoadsideRequest = z.infer<typeof RoadsideRequestSchema>;

export const CreateRoadsideRequestSchema = z.object({
  customerId: UuidSchema,
  vehicleId: UuidSchema,
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  addressRef: z.string().trim().min(5).max(500),
  /** Campo trampa invisible anti-bot (Capa 1 Honeypot). Humanos lo dejan vacío. */
  website: z.string().max(200).optional(),
});
export type CreateRoadsideRequest = z.infer<typeof CreateRoadsideRequestSchema>;

export const AssignRoadsideTechnicianRequestSchema = z.object({
  technicianId: UuidSchema.optional(),
});
export type AssignRoadsideTechnicianRequest = z.infer<typeof AssignRoadsideTechnicianRequestSchema>;

export const UpdateRoadsideStatusRequestSchema = z.object({
  status: z.enum(['EN_CAMINO', 'TRASLADADO_A_TALLER']),
  problemDescription: z.string().trim().min(5).max(2000).optional(),
});
export type UpdateRoadsideStatusRequest = z.infer<typeof UpdateRoadsideStatusRequestSchema>;

export const UpdateRoadsideStatusResponseSchema = z.object({
  roadside: RoadsideRequestSchema,
  workOrder: WorkOrderSummarySchema.nullable(),
});
export type UpdateRoadsideStatusResponse = z.infer<typeof UpdateRoadsideStatusResponseSchema>;

export const ListRoadsideQuerySchema = z.object({
  status: RoadsideStatusSchema.optional(),
});
export type ListRoadsideQuery = z.infer<typeof ListRoadsideQuerySchema>;
