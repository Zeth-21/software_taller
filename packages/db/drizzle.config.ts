import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgresql://sgit:sgit_dev_password@localhost:5432/sgit_autoservicio',
  },
  verbose: true,
  strict: true,
});
