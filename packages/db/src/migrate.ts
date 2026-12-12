import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { createDbClient } from './client.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

async function runMigrations(): Promise<void> {
  const connectionString =
    process.env.DATABASE_URL ??
    'postgresql://sgit:sgit_dev_password@localhost:5432/sgit_autoservicio';

  const handle = createDbClient(connectionString, { max: 1, prepare: false });
  try {
    const migrationsFolder = resolve(__dirname, '../drizzle');
    console.log(`[db:migrate] Aplicando migraciones desde ${migrationsFolder}...`);
    await migrate(handle.db, { migrationsFolder });
    console.log('[db:migrate] Migraciones aplicadas exitosamente.');
  } finally {
    await handle.close();
  }
}

runMigrations().catch((err: unknown) => {
  console.error('[db:migrate] Error al aplicar migraciones:', err);
  process.exit(1);
});
