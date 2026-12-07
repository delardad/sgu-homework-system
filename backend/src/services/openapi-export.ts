import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { buildApp } from '../app.js';
import type { AppEnv } from '../config/env.js';
import type { AppDb } from '../db/index.js';

async function exportOpenApiYaml(): Promise<void> {
  const dummyEnv: AppEnv = {
    NODE_ENV: 'test',
    HOST: '0.0.0.0',
    PORT: 4000,
    DATABASE_MODE: 'pglite',
    DATABASE_URL: 'postgresql://localhost:5432/sgu_homework_db',
    PGLITE_DATA_DIR: '.data/pglite',
    JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
    JWT_ACCESS_EXPIRES_IN: '15m',
    JWT_REFRESH_EXPIRES_IN: '7d',
    CORS_ORIGINS: ['http://localhost:3000', 'http://localhost:5173'],
    RATE_LIMIT_LOGIN_MAX: 10,
    RATE_LIMIT_LOGIN_WINDOW_MS: 60000,
  };

  const dummyDb = {} as AppDb;
  const app = await buildApp({ db: dummyDb, env: dummyEnv });
  await app.ready();

  const yamlContent = app.swagger({ yaml: true });
  const outputPath = path.resolve(import.meta.dirname, '../../../docs/openapi.yaml');
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, yamlContent, 'utf8');
  await app.close();

  console.info(`Спецификация OpenAPI сохранена: ${outputPath}`);
}

exportOpenApiYaml().catch((error: unknown) => {
  console.error(
    'Ошибка экспорта OpenAPI YAML:',
    error instanceof Error ? error.message : error,
  );
  process.exit(1);
});
