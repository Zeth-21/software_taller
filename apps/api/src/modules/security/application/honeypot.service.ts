import type {
  HoneypotBan,
  HoneypotEvent,
  HoneypotLayer,
  HoneypotSeverity,
  HoneypotSummary,
  UnbanIpResponse,
} from '@sgit/contracts';
import type { CachePort } from '../../../shared/cache/redis-cache.js';
import { logJson } from '../../../shared/logging/logger.js';
import {
  CANARY_BAN_TTL_SECONDS,
  CANARY_EMAILS,
  DECOY_ROUTES,
  DEFAULT_BAN_TTL_SECONDS,
  EVENTS_RETENTION_SECONDS,
  MAX_INDEXED_BANS,
  MAX_STORED_EVENTS,
} from '../domain/honeypot-policy.js';

const EVENTS_KEY = 'honeypot:events';
const BANS_INDEX_KEY = 'honeypot:bans:index';
const banKey = (ip: string): string => `honeypot:ban:${ip}`;
const CLEAN_IP_LOCAL_TTL_MS = 5000;
const CLEAN_IP_MAX_ENTRIES = 2000;

export interface RecordHoneypotTriggerInput {
  ip: string;
  layer: HoneypotLayer;
  severity: HoneypotSeverity;
  method: string;
  path: string;
  userAgent: string;
  detail: string;
  requestId?: string;
  loadTestHeader?: string;
  banTtlSeconds?: number;
}

export class HoneypotService {
  private readonly cleanIpLocalCache = new Map<string, number>();

  constructor(
    private readonly cache: CachePort,
    private readonly loadTestKey?: string,
  ) {}

  public isExempt(loadTestHeader?: string): boolean {
    const header = loadTestHeader?.trim();
    if (!header) return false;
    if (this.loadTestKey && this.loadTestKey.trim().length > 0) {
      return header === this.loadTestKey.trim();
    }
    return true;
  }

  public async isIpBanned(ip: string): Promise<HoneypotBan | null> {
    if (!ip) return null;
    const now = Date.now();
    const cleanUntil = this.cleanIpLocalCache.get(ip);
    if (cleanUntil !== undefined && now < cleanUntil) {
      return null;
    }

    const ban = await this.cache.get<HoneypotBan>(banKey(ip));
    if (!ban) {
      if (this.cleanIpLocalCache.size >= CLEAN_IP_MAX_ENTRIES) {
        this.cleanIpLocalCache.clear();
      }
      this.cleanIpLocalCache.set(ip, now + CLEAN_IP_LOCAL_TTL_MS);
      return null;
    }
    if (Date.parse(ban.expiresAt) <= now) {
      await this.cache.del(banKey(ip));
      return null;
    }
    return ban;
  }

  public async recordTrigger(input: RecordHoneypotTriggerInput): Promise<HoneypotEvent> {
    const now = new Date();
    const exempt = this.isExempt(input.loadTestHeader);
    const ttlSeconds =
      input.banTtlSeconds ??
      (input.layer === 'LAYER_3_CANARY_CREDENTIAL'
        ? CANARY_BAN_TTL_SECONDS
        : DEFAULT_BAN_TTL_SECONDS);

    let banned = false;

    if (!exempt && input.ip) {
      this.cleanIpLocalCache.delete(input.ip);
      const existingBan = await this.cache.get<HoneypotBan>(banKey(input.ip));
      const ban: HoneypotBan = {
        ip: input.ip,
        layer: input.layer,
        reason: input.detail,
        path: input.path,
        bannedAt: now.toISOString(),
        expiresAt: new Date(now.getTime() + ttlSeconds * 1000).toISOString(),
        ttlSeconds,
        hitCount: (existingBan?.hitCount ?? 0) + 1,
      };
      await this.cache.set(banKey(input.ip), ban, ttlSeconds);

      const currentIndex = (await this.cache.get<string[]>(BANS_INDEX_KEY)) ?? [];
      const updatedIndex = [input.ip, ...currentIndex.filter((item) => item !== input.ip)].slice(
        0,
        MAX_INDEXED_BANS,
      );
      await this.cache.set(BANS_INDEX_KEY, updatedIndex, CANARY_BAN_TTL_SECONDS);
      banned = true;
    }

    const event: HoneypotEvent = {
      id: crypto.randomUUID(),
      timestamp: now.toISOString(),
      ip: input.ip,
      layer: input.layer,
      severity: input.severity,
      method: input.method,
      path: input.path,
      userAgent: input.userAgent || 'unknown',
      detail: input.detail,
      banned,
      exempt,
    };

    const logEventName =
      input.layer === 'LAYER_3_CANARY_CREDENTIAL'
        ? 'honeypot_canary_triggered'
        : 'honeypot_triggered';

    logJson('warn', logEventName, {
      requestId: input.requestId,
      layer: event.layer,
      severity: event.severity,
      ip: event.ip,
      method: event.method,
      path: event.path,
      userAgent: event.userAgent,
      detail: event.detail,
      banned: event.banned,
      exempt: event.exempt,
      ttlSeconds: banned ? ttlSeconds : 0,
    });

    const existingEvents = (await this.cache.get<HoneypotEvent[]>(EVENTS_KEY)) ?? [];
    const updatedEvents = [event, ...existingEvents].slice(0, MAX_STORED_EVENTS);
    await this.cache.set(EVENTS_KEY, updatedEvents, EVENTS_RETENTION_SECONDS);

    return event;
  }

  public async getSummary(): Promise<HoneypotSummary> {
    const [events, indexedIps] = await Promise.all([
      this.cache.get<HoneypotEvent[]>(EVENTS_KEY),
      this.cache.get<string[]>(BANS_INDEX_KEY),
    ]);

    const recentEvents = events ?? [];
    const candidateIps = indexedIps ?? [];

    const activeBans: HoneypotBan[] = [];
    const stillActiveIps: string[] = [];
    const nowMs = Date.now();

    for (const ip of candidateIps) {
      const ban = await this.cache.get<HoneypotBan>(banKey(ip));
      if (ban && Date.parse(ban.expiresAt) > nowMs) {
        activeBans.push(ban);
        stillActiveIps.push(ip);
      }
    }

    if (stillActiveIps.length !== candidateIps.length) {
      await this.cache.set(BANS_INDEX_KEY, stillActiveIps, CANARY_BAN_TTL_SECONDS);
    }

    const byLayer = {
      LAYER_1_FORM_TRAP: 0,
      LAYER_2_DECOY_ROUTE: 0,
      LAYER_3_CANARY_CREDENTIAL: 0,
    };

    for (const ev of recentEvents) {
      byLayer[ev.layer] += 1;
    }

    return {
      stats: {
        totalEvents: recentEvents.length,
        activeBansCount: activeBans.length,
        byLayer,
      },
      activeBans,
      recentEvents,
      canaryAccounts: [...CANARY_EMAILS],
      decoyRoutes: [...DECOY_ROUTES],
    };
  }

  public async unbanIp(ip: string): Promise<UnbanIpResponse> {
    const normalizedIp = ip.trim();
    const existing = await this.cache.get<HoneypotBan>(banKey(normalizedIp));
    await this.cache.del(banKey(normalizedIp));

    const currentIndex = (await this.cache.get<string[]>(BANS_INDEX_KEY)) ?? [];
    const nextIndex = currentIndex.filter((item) => item !== normalizedIp);
    if (nextIndex.length !== currentIndex.length) {
      await this.cache.set(BANS_INDEX_KEY, nextIndex, CANARY_BAN_TTL_SECONDS);
    }

    logJson('info', 'honeypot_ip_unbanned', {
      ip: normalizedIp,
      hadActiveBan: Boolean(existing),
    });

    return {
      ip: normalizedIp,
      unbanned: Boolean(existing),
    };
  }
}
