/**
 * Применение SQL-миграций Drizzle для PostgreSQL или встроенного PGlite.
 * Зачем: гарантирует единую актуальную структуру 7 таблиц при любом режиме работы БД.
 */
import { migrate as migratePg } from 'drizzle-orm/node-postgres/migrator';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { getEnv } from '../config/env.js';
import {
  createDatabaseConnection,
  type DatabaseConnection,
  type NodeAppDb,
  type PgliteAppDb,
} from './index.js';

export async function applyMigrations(connection: DatabaseConnection): Promise<void> {
  const migrationsFolder = path.resolve(import.meta.dirname, '../../drizzle');
  if (connection.driver === 'pglite') {
    await migratePglite(connection.db as unknown as PgliteAppDb, { migrationsFolder });
  } else {
    await migratePg(connection.db as unknown as NodeAppDb, { migrationsFolder });
  }
}

async function runCliMigrations(): Promise<void> {
  const env = getEnv();
  const connection = await createDatabaseConnection({
    databaseMode: env.DATABASE_MODE,
    databaseUrl: env.DATABASE_URL,
    pgliteDataDir: env.PGLITE_DATA_DIR,
  });

  try {
    await applyMigrations(connection);
    console.info(`Миграции базы данных (${connection.driver}) успешно применены.`);
  } finally {
    await connection.close();
  }
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  runCliMigrations().catch((error: unknown) => {
    console.error(
      'Ошибка при применении миграций:',
      error instanceof Error ? error.message : error,
    );
    process.exit(1);
  });
}
