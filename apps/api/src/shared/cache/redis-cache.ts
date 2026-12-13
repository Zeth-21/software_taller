import { Redis } from '@upstash/redis';
import { logJson } from '../logging/logger.js';

export interface CachePort {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds: number): Promise<void>;
  del(...keys: string[]): Promise<void>;
  delByPrefix(prefix: string): Promise<void>;
}

/**
 * Adaptador Upstash Redis (HTTP REST) 100% compatible con Cloudflare Workers.
 * Implementa patrón Cache-Aside con tolerancia a fallos (nunca rompe la API si Redis falla).
 */
export class UpstashRedisCache implements CachePort {
  private readonly redis: Redis;

  constructor(url: string, token: string) {
    this.redis = new Redis({ url, token });
  }

  public async get<T>(key: string): Promise<T | null> {
    try {
      const value = await this.redis.get<T>(key);
      return value ?? null;
    } catch (err) {
      logJson('warn', 'cache_get_failed', { key, error: String(err) });
      return null;
    }
  }

  public async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    try {
      await this.redis.set(key, value, { ex: ttlSeconds });
    } catch (err) {
      logJson('warn', 'cache_set_failed', { key, error: String(err) });
    }
  }

  public async del(...keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    try {
      await this.redis.del(...keys);
    } catch (err) {
      logJson('warn', 'cache_del_failed', { keys, error: String(err) });
    }
  }

  public async delByPrefix(prefix: string): Promise<void> {
    try {
      let cursor = '0';
      do {
        const [nextCursor, foundKeys] = await this.redis.scan(cursor, {
          match: `${prefix}*`,
          count: 100,
        });
        cursor = String(nextCursor);
        if (foundKeys.length > 0) {
          await this.redis.del(...foundKeys);
        }
      } while (cursor !== '0');
    } catch (err) {
      logJson('warn', 'cache_del_prefix_failed', { prefix, error: String(err) });
    }
  }
}

export class NoopCache implements CachePort {
  public async get<T>(_key: string): Promise<T | null> {
    return null;
  }
  public async set<T>(_key: string, _value: T, _ttlSeconds: number): Promise<void> {
    return;
  }
  public async del(..._keys: string[]): Promise<void> {
    return;
  }
  public async delByPrefix(_prefix: string): Promise<void> {
    return;
  }
}

interface MemoryEntry {
  value: unknown;
  expiresAt: number;
}

/**
 * Caché en memoria con soporte de TTL para pruebas automatizadas (Vitest)
 * y desarrollo local sin credenciales de Upstash Redis.
 */
export class InMemoryCache implements CachePort {
  private readonly store = new Map<string, MemoryEntry>();

  public async get<T>(key: string): Promise<T | null> {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() >= entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return structuredClone(entry.value) as T;
  }

  public async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    this.store.set(key, {
      value: structuredClone(value),
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  public async del(...keys: string[]): Promise<void> {
    for (const key of keys) {
      this.store.delete(key);
    }
  }

  public async delByPrefix(prefix: string): Promise<void> {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }
}

export function createCache(url?: string, token?: string): CachePort {
  if (url && token) {
    return new UpstashRedisCache(url, token);
  }
  return new NoopCache();
}
