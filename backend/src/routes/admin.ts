/**
 * Маршруты API администратора (/api/v1/admin/*).
 * Зачем: управление учебными группами, предметами и учётными записями (включая автогенерацию временных паролей).
 */
import {
  adminUsersQuerySchema,
  apiErrorSchema,
  createGroupRequestSchema,
  createSubjectRequestSchema,
  createUserRequestSchema,
  createUserResponseSchema,
  groupDtoSchema,
  idParamSchema,
  importStudentsRequestSchema,
  importStudentsResponseSchema,
  messageResponseSchema,
  subjectDtoSchema,
  userPublicDtoSchema,
} from '@sgu-homework/shared';
import bcrypt from 'bcryptjs';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import type { AppDb } from '../db/index.js';
import { toGroupDto, toSubjectDto, toUserPublicDto } from '../db/mappers.js';
import { groups, homeworks, scheduleItems, subjects, users } from '../db/schema.js';
import { AppHttpError } from '../plugins/error-handler.js';

const BCRYPT_ROUNDS = 10;

function generateTemporaryPassword(length: number = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const special = '!@#$%';
  const all = upper + lower + digits + special;

  const chars = [
    upper[randomInt(upper.length)]!,
    lower[randomInt(lower.length)]!,
    digits[randomInt(digits.length)]!,
    special[randomInt(special.length)]!,
  ];

  for (let i = chars.length; i < length; i += 1) {
    chars.push(all[randomInt(all.length)]!);
  }

  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    const tmp = chars[i]!;
    chars[i] = chars[j]!;
    chars[j] = tmp;
  }

  return chars.join('');
}

export function registerAdminRoutes(
  app: FastifyInstance,
  deps: { db: AppDb },
): void {
  const { db } = deps;
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const adminGuard = [app.authenticate, app.requireRole('admin')];

  // Возвращает список всех учебных групп колледжа.
  typedApp.get(
    '/api/v1/admin/groups',
    {
      preHandler: adminGuard,
      schema: {
        tags: ['Администратор'],
        summary: 'Список всех учебных групп',
        security: [{ bearerAuth: [] }],
        response: {
          200: z.array(groupDtoSchema),
          401: apiErrorSchema,
          403: apiErrorSchema,
        },
      },
    },
    async (_request, reply) => {
      const curatorUsers = alias(users, 'curator');
      const rows = await db
        .select({
          group: groups,
          curatorName: curatorUsers.fullName,
        })
        .from(groups)
        .leftJoin(curatorUsers, eq(groups.curatorId, curatorUsers.id))
        .orderBy(asc(groups.course), asc(groups.name));
      return reply
        .status(200)
        .send(rows.map((row) => toGroupDto(row.group, row.curatorName ?? null)));
    },
  );

  // Создаёт новую учебную группу (с проверкой уникальности названия и опциональным куратором).
  typedApp.post(
    '/api/v1/admin/groups',
    {
      preHandler: adminGuard,
      schema: {
        tags: ['Администратор'],
        summary: 'Создание учебной группы',
        security: [{ bearerAuth: [] }],
        body: createGroupRequestSchema,
        response: {
          201: groupDtoSchema,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
          409: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const { name, course, curatorId } = request.body;

      const [existing] = await db
        .select({ id: groups.id })
        .from(groups)
        .where(eq(groups.name, name))
        .limit(1);

      if (existing) {
        throw new AppHttpError(
          409,
          'Конфликт данных',
          'Учебная группа с таким названием уже существует',
        );
      }

      let curatorName: string | null = null;
      if (curatorId != null) {
        const [curatorRow] = await db
          .select({ id: users.id, fullName: users.fullName, role: users.role })
          .from(users)
          .where(eq(users.id, curatorId))
          .limit(1);

        if (!curatorRow) {
          throw new AppHttpError(404, 'Не найдено', 'Указанный куратор не найден');
        }
        if (curatorRow.role === 'student') {
          throw new AppHttpError(
            400,
            'Некорректный куратор',
            'Куратором группы может быть только преподаватель или администратор',
          );
        }
        curatorName = curatorRow.fullName;
      }

      const [created] = await db
        .insert(groups)
        .values({ name, course, curatorId: curatorId ?? null })
        .returning();

      return reply.status(201).send(toGroupDto(created!, curatorName));
    },
  );

  // Возвращает список всех учебных предметов с указанием преподавателя.
  typedApp.get(
    '/api/v1/admin/subjects',
    {
      preHandler: adminGuard,
      schema: {
        tags: ['Администратор'],
        summary: 'Список всех учебных предметов',
        security: [{ bearerAuth: [] }],
        response: {
          200: z.array(subjectDtoSchema),
          401: apiErrorSchema,
          403: apiErrorSchema,
        },
      },
    },
    async (_request, reply) => {
      const rows = await db
        .select({
          subject: subjects,
          teacherName: users.fullName,
        })
        .from(subjects)
        .innerJoin(users, eq(subjects.teacherId, users.id))
        .orderBy(asc(subjects.name));

      return reply
        .status(200)
        .send(rows.map((item) => toSubjectDto(item.subject, item.teacherName)));
    },
  );

  // Создаёт новый предмет и закрепляет его за преподавателем.
  typedApp.post(
    '/api/v1/admin/subjects',
    {
      preHandler: adminGuard,
      schema: {
        tags: ['Администратор'],
        summary: 'Создание учебного предмета с закреплением преподавателя',
        security: [{ bearerAuth: [] }],
        body: createSubjectRequestSchema,
        response: {
          201: subjectDtoSchema,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const { name, teacherId } = request.body;

      const [teacherRow] = await db
        .select({
          id: users.id,
          fullName: users.fullName,
          role: users.role,
        })
        .from(users)
        .where(eq(users.id, teacherId))
        .limit(1);

      if (!teacherRow) {
        throw new AppHttpError(404, 'Не найдено', 'Преподаватель не найден');
      }

      if (teacherRow.role === 'student') {
        throw new AppHttpError(
          400,
          'Некорректный преподаватель',
          'Нельзя назначить студента преподавателем предмета',
        );
      }

      const [created] = await db
        .insert(subjects)
        .values({ name, teacherId })
        .returning();

      return reply.status(201).send(toSubjectDto(created!, teacherRow.fullName));
    },
  );

  // Список пользователей системы (без passwordHash) с фильтрацией по роли и группе.
  typedApp.get(
    '/api/v1/admin/users',
    {
      preHandler: adminGuard,
      schema: {
        tags: ['Администратор'],
        summary: 'Список учётных записей пользователей',
        security: [{ bearerAuth: [] }],
        querystring: adminUsersQuerySchema,
        response: {
          200: z.array(userPublicDtoSchema),
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const { role, groupId } = request.query;

      const conditions = [];
      if (role !== undefined) {
        conditions.push(eq(users.role, role));
      }
      if (groupId !== undefined) {
        conditions.push(eq(users.groupId, groupId));
      }

      const curatorUsers = alias(users, 'curator');
      const rows = await db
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
          createdAt: users.createdAt,
        })
        .from(users)
        .leftJoin(groups, eq(users.groupId, groups.id))
        .leftJoin(curatorUsers, eq(groups.curatorId, curatorUsers.id))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(asc(users.role), asc(users.fullName));

      return reply.status(200).send(rows.map(toUserPublicDto));
    },
  );

  // Регистрирует нового пользователя; если пароль не задан, генерирует криптостойкий временный пароль.
  typedApp.post(
    '/api/v1/admin/users',
    {
      preHandler: adminGuard,
      schema: {
        tags: ['Администратор'],
        summary: 'Создание учётной записи (с генерацией временного пароля при необходимости)',
        security: [{ bearerAuth: [] }],
        body: createUserRequestSchema,
        response: {
          201: createUserResponseSchema,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
          409: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const { login, fullName, role, groupId, password } = request.body;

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

      let groupName: string | null = null;
      let curatorName: string | null = null;
      if (role === 'student' && groupId != null) {
        const curatorUsers = alias(users, 'curator');
        const [group] = await db
          .select({
            id: groups.id,
            name: groups.name,
            curatorName: curatorUsers.fullName,
          })
          .from(groups)
          .leftJoin(curatorUsers, eq(groups.curatorId, curatorUsers.id))
          .where(eq(groups.id, groupId))
          .limit(1);
        if (!group) {
          throw new AppHttpError(404, 'Не найдено', 'Учебная группа не найдена');
        }
        groupName = group.name;
        curatorName = group.curatorName ?? null;
      }

      const generatedPassword = password ? null : generateTemporaryPassword();
      const rawPassword = password ?? generatedPassword!;
      const passwordHash = await bcrypt.hash(rawPassword, BCRYPT_ROUNDS);

      const [created] = await db
        .insert(users)
        .values({
          login,
          passwordHash,
          fullName,
          role,
          groupId: role === 'student' ? (groupId ?? null) : null,
          consentAcceptedAt: null,
        })
        .returning();

      return reply.status(201).send({
        user: toUserPublicDto({
          id: created!.id,
          login: created!.login,
          fullName: created!.fullName,
          role: created!.role,
          groupId: created!.groupId,
          groupName,
          curatorName,
          approvalStatus: created!.approvalStatus,
          consentAcceptedAt: created!.consentAcceptedAt,
          createdAt: created!.createdAt,
        }),
        generatedPassword,
      });
    },
  );

  // Удаляет учётную запись (с защитой от самоудаления и удаления преподавателя с активными связями).
  typedApp.delete(
    '/api/v1/admin/users/:id',
    {
      preHandler: adminGuard,
      schema: {
        tags: ['Администратор'],
        summary: 'Удаление учётной записи пользователя',
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        response: {
          200: messageResponseSchema,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
          409: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const actor = request.currentUser!;
      const { id } = request.params;

      if (id === actor.id) {
        throw new AppHttpError(
          400,
          'Недопустимая операция',
          'Нельзя удалить собственную учётную запись администратора',
        );
      }

      const [target] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, id))
        .limit(1);

      if (!target) {
        throw new AppHttpError(404, 'Не найдено', 'Пользователь не найден');
      }

      const [assignedSubject] = await db
        .select({ id: subjects.id })
        .from(subjects)
        .where(eq(subjects.teacherId, id))
        .limit(1);
      const [assignedSchedule] = await db
        .select({ id: scheduleItems.id })
        .from(scheduleItems)
        .where(eq(scheduleItems.teacherId, id))
        .limit(1);
      const [assignedHomework] = await db
        .select({ id: homeworks.id })
        .from(homeworks)
        .where(eq(homeworks.teacherId, id))
        .limit(1);

      if (assignedSubject || assignedSchedule || assignedHomework) {
        throw new AppHttpError(
          409,
          'Конфликт данных',
          'Невозможно удалить преподавателя, за которым закреплены предметы, расписание или домашние задания',
        );
      }

      await db.delete(users).where(eq(users.id, id));
      return reply.status(200).send({
        message: 'Пользователь успешно удалён',
      });
    },
  );

  // Массовый импорт студентов из CSV-списка (ФИО;Логин;Группа) с генерацией одноразовых паролей.
  typedApp.post(
    '/api/v1/admin/users/import',
    {
      preHandler: adminGuard,
      schema: {
        tags: ['Администратор'],
        summary: 'Массовый импорт студентов из CSV-таблицы с генерацией паролей',
        security: [{ bearerAuth: [] }],
        body: importStudentsRequestSchema,
        response: {
          201: importStudentsResponseSchema,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          409: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const { rows } = request.body;

      const seenLogins = new Set<string>();
      for (const row of rows) {
        const normalizedLogin = row.login.trim();
        if (seenLogins.has(normalizedLogin)) {
          throw new AppHttpError(
            400,
            'Дубликат логина в файле',
            `Логин «${normalizedLogin}» повторяется в списке импорта несколько раз`,
          );
        }
        seenLogins.add(normalizedLogin);
      }

      const allGroups = await db.select().from(groups);
      const groupByLowerName = new Map(
        allGroups.map((group) => [group.name.trim().toLowerCase(), group]),
      );

      const resolvedRows = rows.map((row) => {
        const group = groupByLowerName.get(row.groupName.trim().toLowerCase());
        if (!group) {
          throw new AppHttpError(
            400,
            'Группа не найдена',
            `Учебная группа «${row.groupName}» не найдена. Сначала создайте её в справочнике групп.`,
          );
        }
        return {
          fullName: row.fullName.trim(),
          login: row.login.trim(),
          group,
        };
      });

      const requestedLogins = resolvedRows.map((item) => item.login);
      const existingUsers = await db
        .select({ login: users.login })
        .from(users)
        .where(inArray(users.login, requestedLogins));

      if (existingUsers.length > 0) {
        const conflicting = existingUsers.map((item) => item.login).join(', ');
        throw new AppHttpError(
          409,
          'Логин уже занят',
          `Следующие логины уже существуют в системе: ${conflicting}`,
        );
      }

      const prepared = await Promise.all(
        resolvedRows.map(async (item) => {
          const generatedPassword = generateTemporaryPassword();
          const passwordHash = await bcrypt.hash(generatedPassword, BCRYPT_ROUNDS);
          return {
            insertValues: {
              login: item.login,
              passwordHash,
              fullName: item.fullName,
              role: 'student' as const,
              groupId: item.group.id,
              consentAcceptedAt: null,
            },
            groupName: item.group.name,
            generatedPassword,
          };
        }),
      );

      const inserted = await db
        .insert(users)
        .values(prepared.map((item) => item.insertValues))
        .returning({
          id: users.id,
          fullName: users.fullName,
          login: users.login,
        });

      const students = inserted.map((userRow, index) => ({
        id: userRow.id,
        fullName: userRow.fullName,
        login: userRow.login,
        groupName: prepared[index]!.groupName,
        generatedPassword: prepared[index]!.generatedPassword,
      }));

      return reply.status(201).send({
        createdCount: students.length,
        students,
      });
    },
  );
}
