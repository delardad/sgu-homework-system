/**
 * Фабрика подключения к базе данных (PostgreSQL 16 или локальный PGlite на диске).
 * Зачем: позволяет работать через Docker/PostgreSQL в продакшене и без Docker на Windows в режиме pglite/auto.
 */
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle as drizzlePglite, type PgliteDatabase } from 'drizzle-orm/pglite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import * as schema from './schema.js';

export type AppDb = PgDatabase<PgQueryResultHKT, typeof schema>;
export type NodeAppDb = NodePgDatabase<typeof schema>;
export type PgliteAppDb = PgliteDatabase<typeof schema>;

export interface DatabaseConnectionOptions {
  databaseMode: 'auto' | 'postgres' | 'pglite';
  databaseUrl: string;
  pgliteDataDir: string;
}

export interface DatabaseConnection {
  db: AppDb;
  driver: 'postgres' | 'pglite';
  dataDir?: string;
  close: () => Promise<void>;
}

function resolvePgliteDir(pgliteDataDir: string): string {
  if (path.isAbsolute(pgliteDataDir)) {
    return pgliteDataDir;
  }
  const backendRoot = path.resolve(import.meta.dirname, '../..');
  return path.resolve(backendRoot, pgliteDataDir);
}

async function openPgliteConnection(pgliteDataDir: string): Promise<DatabaseConnection> {
  const resolvedDir = resolvePgliteDir(pgliteDataDir);
  mkdirSync(resolvedDir, { recursive: true });
  const client = new PGlite(resolvedDir);
  await client.waitReady;
  const db = drizzlePglite(client, { schema }) as unknown as AppDb;

  return {
    db,
    driver: 'pglite',
    dataDir: resolvedDir,
    close: async () => {
      await client.close();
    },
  };
}

export async function createDatabaseConnection(
  options: DatabaseConnectionOptions,
): Promise<DatabaseConnection> {
  if (options.databaseMode === 'pglite') {
    return openPgliteConnection(options.pgliteDataDir);
  }

  const pool = new Pool({
    connectionString: options.databaseUrl,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: options.databaseMode === 'auto' ? 1500 : 5000,
  });

  if (options.databaseMode === 'postgres') {
    const db = drizzlePg(pool, { schema }) as unknown as AppDb;
    return {
      db,
      driver: 'postgres',
      close: async () => {
        await pool.end();
      },
    };
  }

  try {
    await pool.query('SELECT 1');
    const db = drizzlePg(pool, { schema }) as unknown as AppDb;
    return {
      db,
      driver: 'postgres',
      close: async () => {
        await pool.end();
      },
    };
  } catch {
    await pool.end().catch(() => undefined);
    console.info(
      '[БД] Сервер PostgreSQL на порту 5432 недоступен. Автопереключение на локальное хранилище PGlite.',
    );
    return openPgliteConnection(options.pgliteDataDir);
  }
}
