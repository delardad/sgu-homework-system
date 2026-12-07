import { buildApp } from './app.js';
import { getEnv } from './config/env.js';
import { createDatabaseConnection } from './db/index.js';
import { applyMigrations } from './db/migrate.js';
import { seedDatabase } from './db/seed.js';

async function start(): Promise<void> {
  const env = getEnv();
  const dbConnection = await createDatabaseConnection({
    databaseMode: env.DATABASE_MODE,
    databaseUrl: env.DATABASE_URL,
    pgliteDataDir: env.PGLITE_DATA_DIR,
  });

  await applyMigrations(dbConnection);
  if (env.NODE_ENV !== 'production' || env.ALLOW_DEMO_SEED) {
    await seedDatabase(dbConnection.db);
  }

  const app = await buildApp({ db: dbConnection.db, env });

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'Остановка сервера...');
    try {
      await app.close();
      await dbConnection.close();
      process.exit(0);
    } catch (error) {
      app.log.error(
        { error: error instanceof Error ? error.message : String(error) },
        'Ошибка при завершении работы сервера',
      );
      process.exit(1);
    }
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ host: env.HOST, port: env.PORT });
  app.log.info(
    `Сервер API запущен на http://${env.HOST}:${env.PORT} (БД: ${dbConnection.driver})`,
  );
  app.log.info(`Документация Swagger: http://localhost:${env.PORT}/docs`);
}

start().catch((error: unknown) => {
  console.error(
    'Критическая ошибка запуска сервера:',
    error instanceof Error ? error.message : error,
  );
  process.exit(1);
});
