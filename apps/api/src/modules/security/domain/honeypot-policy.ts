export const DECOY_ROUTES = [
  '/.env',
  '/.git/config',
  '/wp-admin',
  '/wp-login.php',
  '/phpmyadmin',
  '/api/v1/admin/export-db',
  '/api/v1/debug/secrets',
] as const;

export const CANARY_EMAILS = [
  'root@carfixpro.pe',
  'superadmin@carfixpro.pe',
  'backup@carfixpro.pe',
  'sysadmin@autoservicio.pe',
  'dbadmin@carfixpro.pe',
] as const;

export const DEFAULT_BAN_TTL_SECONDS = 3600; // 1 hora (Capa 1 y Capa 2)
export const CANARY_BAN_TTL_SECONDS = 86400; // 24 horas (Capa 3 — Crítico)
export const EVENTS_RETENTION_SECONDS = 604800; // 7 días
export const MAX_STORED_EVENTS = 100;
export const MAX_INDEXED_BANS = 500;

const CANARY_EMAIL_SET = new Set<string>(CANARY_EMAILS);

export function isCanaryEmail(email: string): boolean {
  return CANARY_EMAIL_SET.has(email.trim().toLowerCase());
}

export function isHoneypotFieldTriggered(website?: string): boolean {
  return typeof website === 'string' && website.trim().length > 0;
}

export function extractClientIp(getHeader: (name: string) => string | undefined): string {
  const cfIp = getHeader('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;

  const forwarded = getHeader('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }

  const realIp = getHeader('x-real-ip')?.trim();
  if (realIp) return realIp;

  return 'unknown';
}
