/**
 * Фабрика экземпляра Fastify-приложения.
 * Зачем: собирает воедино CORS, rate-limit, OpenAPI/Swagger, JWT/RBAC, сервис уведомлений и маршруты API,
 * позволяя одинаково запускать сервер в продакшене и в автотестах.
 */
import fastifyCors from '@fastify/cors';
import fastifyRateLimit from '@fastify/rate-limit';
import fastifySwagger from '@fastify/swagger';
import fastifySwaggerUi from '@fastify/swagger-ui';
import { sql } from 'drizzle-orm';
import Fastify, { type FastifyInstance } from 'fastify';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
} from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppEnv } from './config/env.js';
import type { AppDb } from './db/index.js';
import { registerAuthPlugin } from './plugins/auth.js';
import { registerErrorHandlers } from './plugins/error-handler.js';
import { registerAdminRoutes } from './routes/admin.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerStudentRoutes } from './routes/student.js';
import { registerTeacherRoutes } from './routes/teacher.js';
import {
  NotificationService,
  type NotificationChannel,
} from './services/notifications.js';

export interface BuildAppOptions {
  db: AppDb;
  env: AppEnv;
  extraNotificationChannels?: NotificationChannel[];
}

export function isCorsOriginAllowed(
  origin: string,
  allowedOrigins: readonly string[],
): boolean {
  if (allowedOrigins.includes(origin)) {
    return true;
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    return false;
  }

  for (const entry of allowedOrigins) {
    if (!entry.includes('*')) {
      continue;
    }

    const hasScheme = entry.includes('://');
    const [schemePart, hostPattern = ''] = hasScheme
      ? (entry.split('://') as [string, string])
      : ['https', entry];

    if (!hostPattern.startsWith('*.')) {
      continue;
    }

    const baseDomain = hostPattern.slice(2).toLowerCase();
    if (!baseDomain || parsedOrigin.protocol !== `${schemePart.toLowerCase()}:`) {
      continue;
    }

    if (parsedOrigin.port !== '') {
      continue;
    }

    const hostname = parsedOrigin.hostname.toLowerCase();
    if (
      hostname.endsWith(`.${baseDomain}`) &&
      hostname.length > baseDomain.length + 1
    ) {
      return true;
    }
  }

  return false;
}

export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const { db, env, extraNotificationChannels = [] } = options;

  const app = Fastify({
    logger: {
      level: env.NODE_ENV === 'test' ? 'silent' : 'info',
      redact: {
        paths: [
          'req.headers.authorization',
          'req.headers.cookie',
          'res.headers["set-cookie"]',
          '*.password',
          '*.passwordHash',
          '*.accessToken',
          '*.refreshToken',
        ],
        censor: '[REDACTED]',
      },
    },
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  registerErrorHandlers(app);

  await app.register(fastifyCors, {
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      if (isCorsOriginAllowed(origin, env.CORS_ORIGINS)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  await app.register(fastifyRateLimit, {
    global: false,
    errorResponseBuilder: () => ({
      statusCode: 429,
      error: 'Слишком много запросов',
      message: 'Превышено допустимое число попыток входа. Повторите попытку через минуту.',
    }),
  });

  await app.register(fastifySwagger, {
    openapi: {
      openapi: '3.0.3',
      info: {
        title: 'Учебный дневник: ДЗ и расписание — REST API (УЭТК СГУ)',
        description:
          'Единый REST API информационной системы проверки домашнего задания для УЭТК ФГБОУ ВО «СГУ».',
        version: '1.0.0',
      },
      servers: [
        {
          url: `http://localhost:${env.PORT}`,
          description: 'Локальный сервер разработки',
        },
      ],
      tags: [
        { name: 'Система', description: 'Проверка состояния сервера' },
        { name: 'Авторизация', description: 'Вход, обновление JWT-токенов, профиль и смена пароля' },
        { name: 'Студент', description: 'Кабинет студента: сводка, ДЗ, расписание, уведомления' },
        { name: 'Преподаватель', description: 'Выдача и проверка ДЗ, управление расписанием' },
        { name: 'Администратор', description: 'Управление группами, предметами и учётными записями' },
      ],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
            description: 'Укажите JWT accessToken в формате: Bearer <token>',
          },
        },
      },
    },
    transform: jsonSchemaTransform,
  });

  await app.register(fastifySwaggerUi, {
    routePrefix: '/docs',
    uiConfig: {
      docExpansion: 'list',
      deepLinking: true,
    },
  });

  app.get(
    '/docs/openapi.yaml',
    { schema: { hide: true } },
    async (_request, reply) => {
      const yamlSpec = app.swagger({ yaml: true });
      return reply.type('application/yaml; charset=utf-8').send(yamlSpec);
    },
  );

  await registerAuthPlugin(app, { db, env });

  const notificationService = new NotificationService(db, extraNotificationChannels);

  app.get(
    '/api/v1/health',
    {
      schema: {
        tags: ['Система'],
        summary: 'Проверка работоспособности API и подключения к PostgreSQL',
        response: {
          200: z.object({
            status: z.literal('ok'),
            database: z.literal('connected'),
            timestamp: z.string(),
          }),
        },
      },
    },
    async (_request, reply) => {
      await db.execute(sql`SELECT 1`);
      return reply.status(200).send({
        status: 'ok',
        database: 'connected',
        timestamp: new Date().toISOString(),
      });
    },
  );

  registerAuthRoutes(app, { db, env });
  registerStudentRoutes(app, { db });
  registerTeacherRoutes(app, { db, notificationService });
  registerAdminRoutes(app, { db });

  return app;
}
