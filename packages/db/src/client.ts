import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.js';

export type Database = PostgresJsDatabase<typeof schema>;

export interface DbClientHandle {
  db: Database;
  close: () => Promise<void>;
}

/**
 * Crea un cliente Drizzle PostgreSQL compatible con Cloudflare Workers + Hyperdrive,
 * Neon PgBouncer y PostgreSQL local.
 * En Workers/Hyperdrive se recomienda `prepare: false` y `max: 5` por isolate.
 */
export function createDbClient(
  connectionString: string,
  options?: { max?: number; prepare?: boolean },
): DbClientHandle {
  const client = postgres(connectionString, {
    max: options?.max ?? 5,
    prepare: options?.prepare ?? false,
    idle_timeout: 20,
    connect_timeout: 10,
  });

  const db = drizzle(client, { schema });

  return {
    db,
    close: async () => {
      await client.end({ timeout: 5 });
    },
  };
}
