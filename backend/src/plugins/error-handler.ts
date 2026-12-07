/**
 * Глобальный обработчик ошибок Fastify.
 * Зачем: преобразует ошибки валидации Zod, JWT, rate-limit и коды PostgreSQL в единый JSON-формат на русском языке (168-ФЗ).
 */
import type { ApiErrorDto, ApiValidationDetail } from '@sgu-homework/shared';
import type { FastifyInstance } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import { ZodError } from 'zod';

export class AppHttpError extends Error {
  readonly statusCode: number;
  readonly error: string;
  readonly details?: ApiValidationDetail[];

  constructor(
    statusCode: number,
    error: string,
    message: string,
    details?: ApiValidationDetail[],
  ) {
    super(message);
    this.name = 'AppHttpError';
    this.statusCode = statusCode;
    this.error = error;
    this.details = details;
  }
}

interface PostgresErrorLike {
  code?: string;
  constraint?: string;
}

function getPostgresError(err: unknown): PostgresErrorLike | null {
  if (typeof err !== 'object' || err === null) {
    return null;
  }
  const obj = err as Record<string, unknown>;
  if (typeof obj.code === 'string') {
    return {
      code: obj.code,
      constraint: typeof obj.constraint === 'string' ? obj.constraint : undefined,
    };
  }
  if (typeof obj.cause === 'object' && obj.cause !== null) {
    return getPostgresError(obj.cause);
  }
  return null;
}

function toRussianValidationMessage(rawMessage: string | undefined): string {
  if (!rawMessage) {
    return 'Некорректное значение поля';
  }
  if (/[А-Яа-яЁё]/.test(rawMessage)) {
    return rawMessage;
  }
  return 'Некорректный формат или тип переданных данных';
}

function mapZodIssues(issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>): ApiValidationDetail[] {
  return issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.map(String).join('.') : 'body',
    message: toRussianValidationMessage(issue.message),
  }));
}

export function registerErrorHandlers(app: FastifyInstance): void {
  app.setNotFoundHandler((_request, reply) => {
    const payload: ApiErrorDto = {
      statusCode: 404,
      error: 'Не найдено',
      message: 'Запрашиваемый маршрут не найден',
    };
    return reply.status(404).send(payload);
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppHttpError) {
      const payload: ApiErrorDto = {
        statusCode: error.statusCode,
        error: error.error,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      };
      return reply.status(error.statusCode).send(payload);
    }

    if (hasZodFastifySchemaValidationErrors(error)) {
      const details: ApiValidationDetail[] = error.validation.map((item) => {
        const zodCause = (item as { params?: { issue?: { path?: PropertyKey[]; message?: string } } })
          .params?.issue;
        const field =
          zodCause?.path && zodCause.path.length > 0
            ? zodCause.path.map(String).join('.')
            : item.instancePath.replace(/^\//, '').replace(/\//g, '.') || 'body';
        return {
          field,
          message: toRussianValidationMessage(zodCause?.message || item.message),
        };
      });

      const payload: ApiErrorDto = {
        statusCode: 400,
        error: 'Ошибка валидации',
        message: details[0]?.message ?? 'Проверьте правильность заполнения полей',
        details,
      };
      return reply.status(400).send(payload);
    }

    if (error instanceof ZodError) {
      const details = mapZodIssues(error.issues);
      const payload: ApiErrorDto = {
        statusCode: 400,
        error: 'Ошибка валидации',
        message: details[0]?.message ?? 'Проверьте правильность заполнения полей',
        details,
      };
      return reply.status(400).send(payload);
    }

    const fastifyErr = error as { statusCode?: number; code?: string };

    if (fastifyErr.statusCode === 429) {
      const payload: ApiErrorDto = {
        statusCode: 429,
        error: 'Слишком много запросов',
        message: 'Превышено допустимое число попыток входа. Повторите попытку через минуту.',
      };
      return reply.status(429).send(payload);
    }

    if (
      fastifyErr.statusCode === 401 ||
      (typeof fastifyErr.code === 'string' && fastifyErr.code.startsWith('FST_JWT_'))
    ) {
      const payload: ApiErrorDto = {
        statusCode: 401,
        error: 'Не авторизован',
        message: 'Необходимо выполнить вход в систему',
      };
      return reply.status(401).send(payload);
    }

    if (fastifyErr.statusCode === 400 || fastifyErr.code === 'FST_ERR_CTP_INVALID_JSON_BODY') {
      const payload: ApiErrorDto = {
        statusCode: 400,
        error: 'Некорректный запрос',
        message: 'Проверьте формат передаваемых данных (ожидается корректный JSON)',
      };
      return reply.status(400).send(payload);
    }

    const pgError = getPostgresError(error);
    if (pgError) {
      if (pgError.code === '23505') {
        const payload: ApiErrorDto = {
          statusCode: 409,
          error: 'Конфликт данных',
          message: 'Запись с такими параметрами уже существует в базе данных',
        };
        return reply.status(409).send(payload);
      }
      if (pgError.code === '23503') {
        const payload: ApiErrorDto = {
          statusCode: 400,
          error: 'Нарушение целостности данных',
          message: 'Указана несуществующая связанная сущность или запись используется в других таблицах',
        };
        return reply.status(400).send(payload);
      }
      if (pgError.code === '23514') {
        const payload: ApiErrorDto = {
          statusCode: 400,
          error: 'Ошибка ограничений данных',
          message: 'Переданные значения выходят за допустимые пределы',
        };
        return reply.status(400).send(payload);
      }
    }

    request.log.error(
      { errName: error instanceof Error ? error.name : 'UnknownError' },
      'Необработанная ошибка сервера',
    );

    const payload: ApiErrorDto = {
      statusCode: 500,
      error: 'Внутренняя ошибка сервера',
      message: 'Произошла внутренняя ошибка сервера. Повторите попытку позже.',
    };
    return reply.status(500).send(payload);
  });
}
