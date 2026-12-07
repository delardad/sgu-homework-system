import { config as loadDotenv } from 'dotenv';
import { defineConfig } from 'drizzle-kit';
import path from 'node:path';

loadDotenv({ path: path.resolve(process.cwd(), '../.env'), quiet: true });
loadDotenv({ path: path.resolve(process.cwd(), '.env'), quiet: true });

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgresql://localhost:5432/sgu_homework_db',
  },
  verbose: true,
  strict: true,
});
