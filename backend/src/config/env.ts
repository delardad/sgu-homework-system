/**
 * Загрузка и строгая валидация переменных окружения (.env) через Zod при запуске сервера.
 * Зачем: не даёт серверу запуститься с отсутствующими секретами JWT или некорректным DATABASE_URL.
 */
import { config as loadDotenv } from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

let dotenvLoaded = false;

export function loadEnvFiles(): void {
  if (dotenvLoaded) {
    return;
  }
  const rootEnvPath = path.resolve(import.meta.dirname, '../../../.env');
  const backendEnvPath = path.resolve(import.meta.dirname, '../../.env');
  loadDotenv({ path: rootEnvPath, quiet: true });
  loadDotenv({ path: backendEnvPath, quiet: true });
  dotenvLoaded = true;
}

const DEFAULT_CORS_ORIGINS =
  'http://localhost:3000,http://localhost:5173,https://localhost,http://localhost,capacitor://localhost,https://*.vercel.app';

const rawEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().trim().min(1).default('0.0.0.0'),
  PORT: z.coerce
    .number({ error: 'PORT должен быть числом' })
    .int('PORT должен быть целым числом')
    .min(1, 'PORT должен быть от 1')
    .max(65535, 'PORT должен быть до 65535')
    .default(4000),
  DATABASE_MODE: z.enum(['auto', 'postgres', 'pglite']).default('auto'),
  PGLITE_DATA_DIR: z.string().trim().min(1).default('.data/pglite'),
  DATABASE_URL: z
    .string({ error: 'Не задана переменная окружения DATABASE_URL' })
    .trim()
    .min(1, 'DATABASE_URL не может быть пустым')
    .refine(
      (value) => value.startsWith('postgres://') || value.startsWith('postgresql://'),
      'DATABASE_URL должен начинаться с postgres:// или postgresql://',
    )
    .optional(),
  ALLOW_DEMO_SEED: z.enum(['true', 'false']).default('false'),
  JWT_ACCESS_SECRET: z
    .string({ error: 'Не задана переменная окружения JWT_ACCESS_SECRET' })
    .min(32, 'JWT_ACCESS_SECRET должен содержать не менее 32 символов'),
  JWT_REFRESH_SECRET: z
    .string({ error: 'Не задана переменная окружения JWT_REFRESH_SECRET' })
    .min(32, 'JWT_REFRESH_SECRET должен содержать не менее 32 символов'),
  JWT_ACCESS_EXPIRES_IN: z.string().trim().min(1).default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().trim().min(1).default('7d'),
  CORS_ORIGINS: z.string().default(DEFAULT_CORS_ORIGINS),
  RATE_LIMIT_LOGIN_MAX: z.coerce
    .number({ error: 'RATE_LIMIT_LOGIN_MAX должен быть числом' })
    .int()
    .min(1)
    .max(1000)
    .default(10),
  RATE_LIMIT_LOGIN_WINDOW_MS: z.coerce
    .number({ error: 'RATE_LIMIT_LOGIN_WINDOW_MS должен быть числом' })
    .int()
    .min(1000)
    .default(60000),
});

export interface AppEnv {
  NODE_ENV: 'development' | 'test' | 'production';
  HOST: string;
  PORT: number;
  DATABASE_MODE: 'auto' | 'postgres' | 'pglite';
  PGLITE_DATA_DIR: string;
  DATABASE_URL: string;
  ALLOW_DEMO_SEED?: boolean;
  JWT_ACCESS_SECRET: string;
  JWT_REFRESH_SECRET: string;
  JWT_ACCESS_EXPIRES_IN: string;
  JWT_REFRESH_EXPIRES_IN: string;
  CORS_ORIGINS: string[];
  RATE_LIMIT_LOGIN_MAX: number;
  RATE_LIMIT_LOGIN_WINDOW_MS: number;
}

export function parseEnv(source: Record<string, string | undefined> = process.env): AppEnv {
  const result = rawEnvSchema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => ` - ${issue.path.join('.') || 'ENV'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Ошибка конфигурации переменных окружения:\n${details}`);
  }

  const parsed = result.data;
  if (parsed.DATABASE_MODE === 'postgres' && !parsed.DATABASE_URL) {
    throw new Error(
      'Ошибка конфигурации переменных окружения:\n - DATABASE_URL: обязателен в режиме DATABASE_MODE=postgres',
    );
  }
  if (parsed.DATABASE_MODE === 'auto' && !parsed.DATABASE_URL && parsed.NODE_ENV === 'production') {
    throw new Error(
      'Ошибка конфигурации переменных окружения:\n - DATABASE_URL: обязателен в среде production',
    );
  }

  if (parsed.JWT_ACCESS_SECRET === parsed.JWT_REFRESH_SECRET) {
    throw new Error(
      'Ошибка конфигурации переменных окружения:\n - JWT_REFRESH_SECRET: должен отличаться от JWT_ACCESS_SECRET',
    );
  }

  const corsOrigins = parsed.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  if (corsOrigins.length === 0) {
    throw new Error(
      'Ошибка конфигурации переменных окружения:\n - CORS_ORIGINS: укажите хотя бы один разрешённый источник',
    );
  }

  return {
    NODE_ENV: parsed.NODE_ENV,
    HOST: parsed.HOST,
    PORT: parsed.PORT,
    DATABASE_MODE: parsed.DATABASE_MODE,
    PGLITE_DATA_DIR: parsed.PGLITE_DATA_DIR,
    DATABASE_URL: parsed.DATABASE_URL ?? 'postgresql://localhost:5432/sgu_homework_db',
    ALLOW_DEMO_SEED: parsed.ALLOW_DEMO_SEED === 'true',
    JWT_ACCESS_SECRET: parsed.JWT_ACCESS_SECRET,
    JWT_REFRESH_SECRET: parsed.JWT_REFRESH_SECRET,
    JWT_ACCESS_EXPIRES_IN: parsed.JWT_ACCESS_EXPIRES_IN,
    JWT_REFRESH_EXPIRES_IN: parsed.JWT_REFRESH_EXPIRES_IN,
    CORS_ORIGINS: corsOrigins,
    RATE_LIMIT_LOGIN_MAX: parsed.RATE_LIMIT_LOGIN_MAX,
    RATE_LIMIT_LOGIN_WINDOW_MS: parsed.RATE_LIMIT_LOGIN_WINDOW_MS,
  };
}

export function getEnv(): AppEnv {
  loadEnvFiles();
  return parseEnv(process.env);
}
