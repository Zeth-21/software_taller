import { z } from 'zod';
import { PaginationMetaSchema, PaginationQuerySchema, UuidSchema, WorkOrderStatusSchema } from './common.js';

export const CustomerSchema = z.object({
  id: UuidSchema,
  userId: UuidSchema.nullable(),
  fullName: z.string(),
  phone: z.string(),
  email: z.string().email(),
  documentNumber: z.string(),
});
export type Customer = z.infer<typeof CustomerSchema>;

export const CreateCustomerRequestSchema = z.object({
  userId: UuidSchema.nullable().optional(),
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(6).max(30),
  email: z.string().trim().toLowerCase().email(),
  documentNumber: z.string().trim().min(6).max(30),
});
export type CreateCustomerRequest = z.infer<typeof CreateCustomerRequestSchema>;

export const VehicleSchema = z.object({
  id: UuidSchema,
  customerId: UuidSchema,
  plate: z.string(),
  brand: z.string(),
  model: z.string(),
  year: z.number().int(),
});
export type Vehicle = z.infer<typeof VehicleSchema>;

export const CreateVehicleRequestSchema = z.object({
  customerId: UuidSchema,
  plate: z
    .string()
    .trim()
    .min(4)
    .max(20)
    .transform((v) => v.toUpperCase().replace(/\s+/g, '')),
  brand: z.string().trim().min(2).max(60),
  model: z.string().trim().min(1).max(60),
  year: z.number().int().min(1950).max(2100),
});
export type CreateVehicleRequest = z.infer<typeof CreateVehicleRequestSchema>;

export const CreateWorkOrderRequestSchema = z.object({
  vehicleId: UuidSchema,
  technicianId: UuidSchema.nullable().optional(),
  problemDescription: z.string().trim().min(5).max(2000),
});
export type CreateWorkOrderRequest = z.infer<typeof CreateWorkOrderRequestSchema>;

export const AssignOrderTechnicianRequestSchema = z.object({
  technicianId: UuidSchema,
});
export type AssignOrderTechnicianRequest = z.infer<typeof AssignOrderTechnicianRequestSchema>;

export const SubmitDiagnosisRequestSchema = z.object({
  diagnosisNotes: z.string().trim().min(5).max(4000),
  quoteTotal: z.number().finite().min(0).max(999_999.99),
});
export type SubmitDiagnosisRequest = z.infer<typeof SubmitDiagnosisRequestSchema>;

export const OrderPartAllocationSchema = z.object({
  partId: UuidSchema,
  quantity: z.number().int().positive(),
});
export type OrderPartAllocation = z.infer<typeof OrderPartAllocationSchema>;

export const ApproveQuoteRequestSchema = z.object({
  parts: z.array(OrderPartAllocationSchema).max(50).default([]),
  notes: z.string().trim().max(500).optional(),
});
export type ApproveQuoteRequest = z.infer<typeof ApproveQuoteRequestSchema>;

export const TransitionOrderStatusRequestSchema = z.object({
  status: WorkOrderStatusSchema,
  notes: z.string().trim().max(1000).optional(),
});
export type TransitionOrderStatusRequest = z.infer<typeof TransitionOrderStatusRequestSchema>;

export const PresignPhotoRequestSchema = z.object({
  contentType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  fileSizeBytes: z.number().int().min(1).max(5 * 1024 * 1024),
});
export type PresignPhotoRequest = z.infer<typeof PresignPhotoRequestSchema>;

export const PresignPhotoResponseSchema = z.object({
  uploadUrl: z.string().url(),
  key: z.string(),
  publicUrl: z.string().url(),
  expiresInSeconds: z.number().int().positive(),
});
export type PresignPhotoResponse = z.infer<typeof PresignPhotoResponseSchema>;

export const AttachOrderPhotoRequestSchema = z.object({
  key: z.string().trim().min(5).max(500),
});
export type AttachOrderPhotoRequest = z.infer<typeof AttachOrderPhotoRequestSchema>;

export const ListOrdersQuerySchema = PaginationQuerySchema.extend({
  status: WorkOrderStatusSchema.optional(),
  technicianId: UuidSchema.optional(),
});
export type ListOrdersQuery = z.infer<typeof ListOrdersQuerySchema>;

export const WorkOrderSummarySchema = z.object({
  id: UuidSchema,
  code: z.string(),
  vehicleId: UuidSchema,
  vehiclePlate: z.string(),
  customerName: z.string(),
  technicianId: UuidSchema.nullable(),
  technicianName: z.string().nullable(),
  status: WorkOrderStatusSchema,
  problemDescription: z.string(),
  quoteTotal: z.number(),
  quoteApproved: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  closedAt: z.string().datetime().nullable(),
});
export type WorkOrderSummary = z.infer<typeof WorkOrderSummarySchema>;

export const OrderPartItemSchema = z.object({
  id: UuidSchema,
  partId: UuidSchema,
  sku: z.string(),
  name: z.string(),
  quantity: z.number().int().positive(),
  unitPriceSnapshot: z.number(),
});
export type OrderPartItem = z.infer<typeof OrderPartItemSchema>;

export const OrderStatusHistoryItemSchema = z.object({
  id: UuidSchema,
  previousStatus: WorkOrderStatusSchema.nullable(),
  newStatus: WorkOrderStatusSchema,
  changedBy: UuidSchema,
  notes: z.string().nullable(),
  changedAt: z.string().datetime(),
});
export type OrderStatusHistoryItem = z.infer<typeof OrderStatusHistoryItemSchema>;

export const WorkOrderDetailSchema = WorkOrderSummarySchema.extend({
  diagnosisNotes: z.string().nullable(),
  photos: z.array(z.string()),
  parts: z.array(OrderPartItemSchema),
  history: z.array(OrderStatusHistoryItemSchema),
});
export type WorkOrderDetail = z.infer<typeof WorkOrderDetailSchema>;

export const WorkOrderTrackingSchema = z.object({
  code: z.string(),
  plate: z.string(),
  status: WorkOrderStatusSchema,
  quoteTotal: z.number(),
  quoteApproved: z.boolean(),
  updatedAt: z.string().datetime(),
  history: z.array(
    z.object({
      newStatus: WorkOrderStatusSchema,
      changedAt: z.string().datetime(),
    }),
  ),
});
export type WorkOrderTracking = z.infer<typeof WorkOrderTrackingSchema>;

export const PaginatedWorkOrdersSchema = z.object({
  data: z.array(WorkOrderSummarySchema),
  meta: PaginationMetaSchema,
});
export type PaginatedWorkOrders = z.infer<typeof PaginatedWorkOrdersSchema>;
