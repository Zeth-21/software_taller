import { z } from 'zod';
import { UuidSchema } from './common.js';

export const OrderPendingApprovalEventSchema = z.object({
  type: z.literal('ORDER_PENDING_APPROVAL'),
  orderId: UuidSchema,
  orderCode: z.string(),
  customerEmail: z.string().email(),
  customerName: z.string(),
  vehiclePlate: z.string(),
  quoteTotal: z.number().nonnegative(),
  diagnosisNotes: z.string(),
  occurredAt: z.string().datetime(),
});

export const OrderReadyForDeliveryEventSchema = z.object({
  type: z.literal('ORDER_READY_FOR_DELIVERY'),
  orderId: UuidSchema,
  orderCode: z.string(),
  customerEmail: z.string().email(),
  customerName: z.string(),
  vehiclePlate: z.string(),
  quoteTotal: z.number().nonnegative(),
  occurredAt: z.string().datetime(),
});

export const LowStockAlertEventSchema = z.object({
  type: z.literal('LOW_STOCK_ALERT'),
  partId: UuidSchema,
  sku: z.string(),
  partName: z.string(),
  stockCurrent: z.number().int().nonnegative(),
  stockMin: z.number().int().nonnegative(),
  occurredAt: z.string().datetime(),
});

export const NotificationQueueEventSchema = z.discriminatedUnion('type', [
  OrderPendingApprovalEventSchema,
  OrderReadyForDeliveryEventSchema,
  LowStockAlertEventSchema,
]);

export type NotificationQueueEvent = z.infer<typeof NotificationQueueEventSchema>;
