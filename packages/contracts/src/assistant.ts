import { z } from 'zod';
import { WorkOrderTrackingSchema } from './orders.js';

export const ChatMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().min(1).max(2000),
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const PublicChatRequestSchema = z.object({
  message: z.string().trim().min(1).max(1000),
  history: z.array(ChatMessageSchema).max(10).default([]),
});
export type PublicChatRequest = z.infer<typeof PublicChatRequestSchema>;

export const PublicChatResponseSchema = z.object({
  reply: z.string(),
  trackedOrder: WorkOrderTrackingSchema.nullable().default(null),
  suggestedAction: z.enum(['WHATSAPP', 'REGISTER']).nullable().default(null),
});
export type PublicChatResponse = z.infer<typeof PublicChatResponseSchema>;

export const AdminCopilotRequestSchema = z.object({
  message: z.string().trim().min(1).max(1000),
  history: z.array(ChatMessageSchema).max(10).default([]),
});
export type AdminCopilotRequest = z.infer<typeof AdminCopilotRequestSchema>;

export const AdminCopilotResponseSchema = z.object({
  reply: z.string(),
  actionExecuted: z.string().nullable().default(null),
  navigateTo: z.enum(['orders', 'inventory', 'roadside', 'dashboard']).nullable().default(null),
  refreshQueries: z.array(z.string()).default([]),
});
export type AdminCopilotResponse = z.infer<typeof AdminCopilotResponseSchema>;
