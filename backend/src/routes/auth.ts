/**
 * Маршруты аутентификации (/api/v1/auth/*): группы, регистрация с премодерацией, вход, обновление токенов, выход, профиль и смена пароля.
 * Зачем: выдаёт JWT-пару с проверкой token_version, проверяет одобрение заявки, фиксирует согласие 152-ФЗ и защищает /login и /register от перебора.
 */
import {
  apiErrorSchema,
  changePasswordRequestSchema,
  changePasswordResponseSchema,
  loginRequestSchema,
  loginResponseSchema,
  messageResponseSchema,
  publicGroupOptionSchema,
  refreshRequestSchema,
  refreshResponseSchema,
  registerStudentRequestSchema,
  registerStudentResponseSchema,
  userPublicDtoSchema,
} from '@sgu-homework/shared';
import bcrypt from 'bcryptjs';
import { asc, eq, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppEnv } from '../config/env.js';
import type { AppDb } from '../db/index.js';
import { toUserPublicDto } from '../db/mappers.js';
import { groups, users } from '../db/schema.js';
import { AppHttpError } from '../plugins/error-handler.js';

const BCRYPT_ROUNDS = 10;

export function registerAuthRoutes(
  app: FastifyInstance,
  deps: { db: AppDb; env: AppEnv },
): void {
  const { db, env } = deps;
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  // Публичный справочник учебных групп (id и название) для выпадающего списка при регистрации студента.
  typedApp.get(
    '/api/v1/auth/groups',
    {
      schema: {
        tags: ['Авторизация'],
        summary: 'Список учебных групп для самостоятельной регистрации',
        response: {
          200: z.array(publicGroupOptionSchema),
        },
      },
    },
    async (_request, reply) => {
      const rows = await db
        .select({ id: groups.id, name: groups.name })
        .from(groups)
        .orderBy(asc(groups.name));

      return reply.status(200).send(rows);
    },
  );

  // Самостоятельная регистрация студента (с обязательным согласием 152-ФЗ) со статусом 'pending'.
  typedApp.post(
    '/api/v1/auth/register',
    {
      config: {
        rateLimit: {
          max: env.RATE_LIMIT_LOGIN_MAX,
          timeWindow: env.RATE_LIMIT_LOGIN_WINDOW_MS,
        },
      },
      schema: {
        tags: ['Авторизация'],
        summary: 'Самостоятельная регистрация студента с ожиданием одобрения куратора',
        body: registerStudentRequestSchema,
        response: {
          201: registerStudentResponseSchema,
          400: apiErrorSchema,
          404: apiErrorSchema,
          409: apiErrorSchema,
          429: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const { fullName, login, password, groupId } = request.body;

      const curatorUsers = alias(users, 'curator');
      const [groupRow] = await db
        .select({
          id: groups.id,
          name: groups.name,
          curatorName: curatorUsers.fullName,
        })
        .from(groups)
        .leftJoin(curatorUsers, eq(groups.curatorId, curatorUsers.id))
        .where(eq(groups.id, groupId))
        .limit(1);

      if (!groupRow) {
        throw new AppHttpError(404, 'Не найдено', 'Учебная группа не найдена');
      }

      const [existingLogin] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.login, login))
        .limit(1);

      if (existingLogin) {
        throw new AppHttpError(
          409,
          'Конфликт данных',
          'Пользователь с таким логином уже существует',
        );
      }

      const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
      const consentTime = new Date();

      const [created] = await db
        .insert(users)
        .values({
          login,
          passwordHash,
          fullName,
          role: 'student',
          groupId: groupRow.id,
          approvalStatus: 'pending',
          consentAcceptedAt: consentTime,
        })
        .returning();

      return reply.status(201).send({
        message: 'Заявка на регистрацию отправлена, ожидайте подтверждения куратора',
        user: toUserPublicDto({
          id: created!.id,
          login: created!.login,
          fullName: created!.fullName,
          role: created!.role,
          groupId: created!.groupId,
          groupName: groupRow.name,
          curatorName: groupRow.curatorName ?? null,
          approvalStatus: created!.approvalStatus,
          consentAcceptedAt: created!.consentAcceptedAt,
          createdAt: created!.createdAt,
        }),
      });
    },
  );

  // Маршрут входа: проверяет bcrypt-хеш, статус одобрения заявки, фиксирует согласие 152-ФЗ и защищён rate-limit.
  typedApp.post(
    '/api/v1/auth/login',
    {
      config: {
        rateLimit: {
          max: env.RATE_LIMIT_LOGIN_MAX,
          timeWindow: env.RATE_LIMIT_LOGIN_WINDOW_MS,
        },
      },
      schema: {
        tags: ['Авторизация'],
        summary: 'Вход в систему по логину и паролю',
        body: loginRequestSchema,
        response: {
          200: loginResponseSchema,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          429: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const { login, password, consentAccepted } = request.body;

      const curatorUsers = alias(users, 'curator');
      const [userRow] = await db
        .select({
          id: users.id,
          login: users.login,
          passwordHash: users.passwordHash,
          fullName: users.fullName,
          role: users.role,
          groupId: users.groupId,
          groupName: groups.name,
          curatorName: curatorUsers.fullName,
          approvalStatus: users.approvalStatus,
          consentAcceptedAt: users.consentAcceptedAt,
          tokenVersion: users.tokenVersion,
          createdAt: users.createdAt,
        })
        .from(users)
        .leftJoin(groups, eq(users.groupId, groups.id))
        .leftJoin(curatorUsers, eq(groups.curatorId, curatorUsers.id))
        .where(eq(users.login, login))
        .limit(1);

      if (!userRow) {
        throw new AppHttpError(401, 'Не авторизован', 'Неверный логин или пароль');
      }

      const passwordMatches = await bcrypt.compare(password, userRow.passwordHash);
      if (!passwordMatches) {
        throw new AppHttpError(401, 'Не авторизован', 'Неверный логин или пароль');
      }

      if (userRow.approvalStatus === 'pending') {
        throw new AppHttpError(
          403,
          'Заявка на рассмотрении',
          'Ваша заявка на регистрацию находится на проверке у куратора',
        );
      }

      if (userRow.approvalStatus === 'rejected') {
        throw new AppHttpError(
          403,
          'Заявка отклонена',
          'Заявка на регистрацию отклонена администратором',
        );
      }

      let consentAcceptedAt = userRow.consentAcceptedAt;
      if (consentAcceptedAt === null) {
        if (consentAccepted !== true) {
          throw new AppHttpError(
            400,
            'Требуется согласие',
            'Для первого входа необходимо принять согласие на обработку персональных данных',
          );
        }
        const now = new Date();
        await db
          .update(users)
          .set({ consentAcceptedAt: now })
          .where(eq(users.id, userRow.id));
        consentAcceptedAt = now;
      }

      const tokens = app.signAuthTokens({
        id: userRow.id,
        login: userRow.login,
        role: userRow.role,
        groupId: userRow.groupId,
        tokenVersion: userRow.tokenVersion,
      });

      return reply.status(200).send({
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        user: toUserPublicDto({
          id: userRow.id,
          login: userRow.login,
          fullName: userRow.fullName,
          role: userRow.role,
          groupId: userRow.groupId,
          groupName: userRow.groupName,
          curatorName: userRow.curatorName ?? null,
          approvalStatus: userRow.approvalStatus,
          consentAcceptedAt,
          createdAt: userRow.createdAt,
        }),
      });
    },
  );

  // Обновление истёкшего accessToken по действующему refreshToken без повторного ввода пароля.
  typedApp.post(
    '/api/v1/auth/refresh',
    {
      schema: {
        tags: ['Авторизация'],
        summary: 'Обновление access- и refresh-токенов',
        body: refreshRequestSchema,
        response: {
          200: refreshResponseSchema,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const { refreshToken } = request.body;
      const decoded = await app.verifyRefreshToken(refreshToken);

      const [userRow] = await db
        .select({
          id: users.id,
          login: users.login,
          role: users.role,
          groupId: users.groupId,
          tokenVersion: users.tokenVersion,
        })
        .from(users)
        .where(eq(users.id, decoded.sub))
        .limit(1);

      if (!userRow) {
        throw new AppHttpError(
          401,
          'Не авторизован',
          'Учётная запись пользователя не найдена или была удалена',
        );
      }

      const tokens = app.signAuthTokens(userRow);
      return reply.status(200).send(tokens);
    },
  );

  // Завершение сессии: увеличивает token_version в БД, делая старые access и refresh токены недействительными.
  typedApp.post(
    '/api/v1/auth/logout',
    {
      preHandler: [app.authenticate],
      schema: {
        tags: ['Авторизация'],
        summary: 'Выход из системы с отзывом активных токенов',
        security: [{ bearerAuth: [] }],
        response: {
          200: messageResponseSchema,
          401: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const currentUser = request.currentUser!;

      await db
        .update(users)
        .set({ tokenVersion: sql`${users.tokenVersion} + 1` })
        .where(eq(users.id, currentUser.id));

      return reply.status(200).send({
        message: 'Выход выполнен, токены сессии отозваны',
      });
    },
  );

  // Возвращает публичный профиль текущего авторизованного пользователя, группу и ФИО куратора.
  typedApp.get(
    '/api/v1/auth/me',
    {
      preHandler: [app.authenticate],
      schema: {
        tags: ['Авторизация'],
        summary: 'Получение профиля текущего пользователя',
        security: [{ bearerAuth: [] }],
        response: {
          200: userPublicDtoSchema,
          401: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      return reply.status(200).send(toUserPublicDto(request.currentUser!));
    },
  );

  // Безопасная смена пароля: проверяет текущий пароль, обновляет bcrypt-хеш и отзывает прежние токены.
  typedApp.post(
    '/api/v1/auth/change-password',
    {
      preHandler: [app.authenticate],
      schema: {
        tags: ['Авторизация'],
        summary: 'Смена пароля текущим пользователем',
        security: [{ bearerAuth: [] }],
        body: changePasswordRequestSchema,
        response: {
          200: changePasswordResponseSchema,
          400: apiErrorSchema,
          401: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const currentUser = request.currentUser!;
      const { currentPassword, newPassword } = request.body;

      const [userRow] = await db
        .select({ id: users.id, passwordHash: users.passwordHash })
        .from(users)
        .where(eq(users.id, currentUser.id))
        .limit(1);

      if (!userRow) {
        throw new AppHttpError(401, 'Не авторизован', 'Пользователь не найден');
      }

      const matches = await bcrypt.compare(currentPassword, userRow.passwordHash);
      if (!matches) {
        throw new AppHttpError(
          400,
          'Неверный пароль',
          'Текущий пароль указан неверно',
        );
      }

      const newHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
      const [updatedUser] = await db
        .update(users)
        .set({
          passwordHash: newHash,
          tokenVersion: sql`${users.tokenVersion} + 1`,
        })
        .where(eq(users.id, currentUser.id))
        .returning({
          id: users.id,
          login: users.login,
          role: users.role,
          groupId: users.groupId,
          tokenVersion: users.tokenVersion,
        });

      const tokens = app.signAuthTokens(updatedUser!);

      return reply.status(200).send({
        message: 'Пароль успешно изменён',
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      });
    },
  );
}
