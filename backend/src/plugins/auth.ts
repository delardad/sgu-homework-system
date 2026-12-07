/**
 * Плагин аутентификации (JWT access 15 мин + refresh 7 дней) и ролевой авторизации (RBAC).
 * Зачем: проверяет подпись токена, версию токена, статус одобрения, актуальность учётной записи в БД и права по ролям.
 */
import fastifyJwt from '@fastify/jwt';
import type { UserApprovalStatus, UserRole } from '@sgu-homework/shared';
import { eq } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { FastifyInstance, FastifyReply, FastifyRequest, preHandlerHookHandler } from 'fastify';
import type { AppEnv } from '../config/env.js';
import type { AppDb } from '../db/index.js';
import { groups, users } from '../db/schema.js';
import { AppHttpError } from './error-handler.js';

export interface JwtTokenPayload {
  sub: number;
  login: string;
  role: UserRole;
  groupId: number | null;
  tokenVersion: number;
  tokenType: 'access' | 'refresh';
}

export interface AuthenticatedUser {
  id: number;
  login: string;
  fullName: string;
  role: UserRole;
  groupId: number | null;
  groupName: string | null;
  curatorName: string | null;
  approvalStatus: UserApprovalStatus;
  consentAcceptedAt: Date | null;
  tokenVersion: number;
  createdAt: Date;
}

declare module 'fastify' {
  interface FastifyRequest {
    currentUser?: AuthenticatedUser;
  }

  interface FastifyInstance {
    authenticate: preHandlerHookHandler;
    requireRole: (...roles: UserRole[]) => preHandlerHookHandler;
    signAuthTokens: (user: {
      id: number;
      login: string;
      role: UserRole;
      groupId: number | null;
      tokenVersion: number;
    }) => { accessToken: string; refreshToken: string };
    verifyRefreshToken: (token: string) => Promise<JwtTokenPayload>;
  }
}

interface RefreshJwtNamespace {
  sign: (payload: object, options?: object) => string;
  verify: <T extends object>(token: string) => T;
}

export async function registerAuthPlugin(
  app: FastifyInstance,
  options: { db: AppDb; env: AppEnv },
): Promise<void> {
  const { db, env } = options;

  await app.register(fastifyJwt, {
    secret: env.JWT_ACCESS_SECRET,
    sign: {
      expiresIn: env.JWT_ACCESS_EXPIRES_IN,
    },
  });

  await app.register(fastifyJwt, {
    secret: env.JWT_REFRESH_SECRET,
    namespace: 'refresh',
    sign: {
      expiresIn: env.JWT_REFRESH_EXPIRES_IN,
    },
  });

  app.decorate(
    'signAuthTokens',
    (user: {
      id: number;
      login: string;
      role: UserRole;
      groupId: number | null;
      tokenVersion: number;
    }) => {
      const baseClaims = {
        sub: user.id,
        login: user.login,
        role: user.role,
        groupId: user.groupId,
        tokenVersion: user.tokenVersion,
      };
      const accessToken = app.jwt.sign({ ...baseClaims, tokenType: 'access' });
      const refreshNamespace = (app.jwt as unknown as { refresh: RefreshJwtNamespace }).refresh;
      const refreshToken = refreshNamespace.sign({ ...baseClaims, tokenType: 'refresh' });
      return { accessToken, refreshToken };
    },
  );

  app.decorate('verifyRefreshToken', async (token: string): Promise<JwtTokenPayload> => {
    try {
      const refreshNamespace = (app.jwt as unknown as { refresh: RefreshJwtNamespace }).refresh;
      const decoded = refreshNamespace.verify<JwtTokenPayload>(token);
      if (
        decoded.tokenType !== 'refresh' ||
        typeof decoded.sub !== 'number' ||
        typeof decoded.tokenVersion !== 'number'
      ) {
        throw new AppHttpError(401, 'Не авторизован', 'Недействительный токен обновления');
      }

      const [userRow] = await db
        .select({
          id: users.id,
          tokenVersion: users.tokenVersion,
          approvalStatus: users.approvalStatus,
        })
        .from(users)
        .where(eq(users.id, decoded.sub))
        .limit(1);

      if (!userRow || userRow.tokenVersion !== decoded.tokenVersion) {
        throw new AppHttpError(
          401,
          'Не авторизован',
          'Токен обновления отозван. Выполните вход в систему заново.',
        );
      }

      if (userRow.approvalStatus !== 'approved') {
        throw new AppHttpError(
          403,
          'Доступ запрещён',
          userRow.approvalStatus === 'pending'
            ? 'Ваша заявка на регистрацию находится на проверке у куратора'
            : 'Заявка на регистрацию отклонена администратором',
        );
      }

      return decoded;
    } catch (error) {
      if (error instanceof AppHttpError) {
        throw error;
      }
      throw new AppHttpError(
        401,
        'Не авторизован',
        'Срок действия токена обновления истёк или токен недействителен',
      );
    }
  });

  app.decorate(
    'authenticate',
    async (request: FastifyRequest, _reply: FastifyReply): Promise<void> => {
      let payload: JwtTokenPayload;
      try {
        payload = await request.jwtVerify<JwtTokenPayload>();
      } catch {
        throw new AppHttpError(
          401,
          'Не авторизован',
          'Требуется авторизация. Выполните вход в систему заново.',
        );
      }

      if (
        payload.tokenType !== 'access' ||
        typeof payload.sub !== 'number' ||
        typeof payload.tokenVersion !== 'number'
      ) {
        throw new AppHttpError(401, 'Не авторизован', 'Передан некорректный токен доступа');
      }

      const curatorUsers = alias(users, 'curator');
      const [row] = await db
        .select({
          id: users.id,
          login: users.login,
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
        .where(eq(users.id, payload.sub))
        .limit(1);

      if (!row) {
        throw new AppHttpError(
          401,
          'Не авторизован',
          'Учётная запись пользователя не найдена или была удалена',
        );
      }

      if (row.tokenVersion !== payload.tokenVersion) {
        throw new AppHttpError(
          401,
          'Не авторизован',
          'Сессия завершена или отозвана. Выполните вход в систему заново.',
        );
      }

      if (row.approvalStatus !== 'approved') {
        throw new AppHttpError(
          403,
          'Доступ запрещён',
          row.approvalStatus === 'pending'
            ? 'Ваша заявка на регистрацию находится на проверке у куратора'
            : 'Заявка на регистрацию отклонена администратором',
        );
      }

      request.currentUser = {
        ...row,
        curatorName: row.curatorName ?? null,
      };
    },
  );

  app.decorate('requireRole', (...roles: UserRole[]): preHandlerHookHandler => {
    return async (request: FastifyRequest, _reply: FastifyReply): Promise<void> => {
      const currentUser = request.currentUser;
      if (!currentUser) {
        throw new AppHttpError(401, 'Не авторизован', 'Требуется авторизация');
      }
      if (!roles.includes(currentUser.role)) {
        throw new AppHttpError(
          403,
          'Доступ запрещён',
          'У вас недостаточно прав для выполнения этого действия',
        );
      }
    };
  });
}
