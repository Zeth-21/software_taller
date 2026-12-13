import { z } from 'zod';

export const HoneypotLayerSchema = z.enum([
  'LAYER_1_FORM_TRAP',
  'LAYER_2_DECOY_ROUTE',
  'LAYER_3_CANARY_CREDENTIAL',
]);
export type HoneypotLayer = z.infer<typeof HoneypotLayerSchema>;

export const HoneypotSeveritySchema = z.enum(['MEDIUM', 'HIGH', 'CRITICAL']);
export type HoneypotSeverity = z.infer<typeof HoneypotSeveritySchema>;

export const HoneypotEventSchema = z.object({
  id: z.string(),
  timestamp: z.string().datetime(),
  ip: z.string(),
  layer: HoneypotLayerSchema,
  severity: HoneypotSeveritySchema,
  method: z.string(),
  path: z.string(),
  userAgent: z.string(),
  detail: z.string(),
  banned: z.boolean(),
  exempt: z.boolean(),
});
export type HoneypotEvent = z.infer<typeof HoneypotEventSchema>;

export const HoneypotBanSchema = z.object({
  ip: z.string(),
  layer: HoneypotLayerSchema,
  reason: z.string(),
  path: z.string(),
  bannedAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  ttlSeconds: z.number().int().positive(),
  hitCount: z.number().int().positive(),
});
export type HoneypotBan = z.infer<typeof HoneypotBanSchema>;

export const HoneypotSummarySchema = z.object({
  stats: z.object({
    totalEvents: z.number().int().nonnegative(),
    activeBansCount: z.number().int().nonnegative(),
    byLayer: z.object({
      LAYER_1_FORM_TRAP: z.number().int().nonnegative(),
      LAYER_2_DECOY_ROUTE: z.number().int().nonnegative(),
      LAYER_3_CANARY_CREDENTIAL: z.number().int().nonnegative(),
    }),
  }),
  activeBans: z.array(HoneypotBanSchema),
  recentEvents: z.array(HoneypotEventSchema),
  canaryAccounts: z.array(z.string()),
  decoyRoutes: z.array(z.string()),
});
export type HoneypotSummary = z.infer<typeof HoneypotSummarySchema>;

export const UnbanIpResponseSchema = z.object({
  ip: z.string(),
  unbanned: z.boolean(),
});
export type UnbanIpResponse = z.infer<typeof UnbanIpResponseSchema>;
