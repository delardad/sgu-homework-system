/**
 * Маршруты API для преподавателя и администратора (/api/v1/teacher/*).
 * Зачем: управление ДЗ, проверка работ по 5-балльной шкале и ведение расписания с автоуведомлением студентов.
 */
import {
  apiErrorSchema,
  computeStudentHomeworkStatus,
  createHomeworkRequestSchema,
  createScheduleItemRequestSchema,
  gradeSubmissionRequestSchema,
  homeworkDtoSchema,
  homeworkSubmissionsResponseSchema,
  idParamSchema,
  messageResponseSchema,
  registrationDecisionRequestSchema,
  registrationDecisionResponseSchema,
  scheduleItemDtoSchema,
  type ScheduleWeekType,
  submissionDtoSchema,
  teacherHomeworkItemSchema,
  teacherHomeworksQuerySchema,
  teacherMetaResponseSchema,
  teacherRegistrationsResponseSchema,
  teacherScheduleQuerySchema,
  updateHomeworkRequestSchema,
  updateScheduleItemRequestSchema,
} from '@sgu-homework/shared';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppDb } from '../db/index.js';
import {
  toGroupDto,
  toHomeworkDto,
  toPendingRegistrationDto,
  toScheduleItemDto,
  toSubjectDto,
  toSubmissionDto,
  toUserPublicDto,
} from '../db/mappers.js';
import {
  groups,
  homeworks,
  notifications,
  scheduleItems,
  subjects,
  submissions,
  users,
} from '../db/schema.js';
import { AppHttpError } from '../plugins/error-handler.js';
import type { NotificationService } from '../services/notifications.js';

export function registerTeacherRoutes(
  app: FastifyInstance,
  deps: { db: AppDb; notificationService: NotificationService },
): void {
  const { db, notificationService } = deps;
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const teacherGuard = [app.authenticate, app.requireRole('teacher', 'admin')];

  async function findGroupOrThrow(groupId: number) {
    const [group] = await db
      .select()
      .from(groups)
      .where(eq(groups.id, groupId))
      .limit(1);
    if (!group) {
      throw new AppHttpError(404, 'Не найдено', 'Учебная группа не найдена');
    }
    return group;
  }

  async function findSubjectWithTeacherOrThrow(subjectId: number) {
    const [row] = await db
      .select({
        subject: subjects,
        teacherName: users.fullName,
      })
      .from(subjects)
      .innerJoin(users, eq(subjects.teacherId, users.id))
      .where(eq(subjects.id, subjectId))
      .limit(1);
    if (!row) {
      throw new AppHttpError(404, 'Не найдено', 'Предмет не найден');
    }
    return row;
  }

  async function assertNoScheduleConflict(params: {
    groupId: number;
    dayOfWeek: number;
    pairNumber: number;
    weekType: ScheduleWeekType;
    excludeId?: number;
  }) {
    const conditions = [
      eq(scheduleItems.groupId, params.groupId),
      eq(scheduleItems.dayOfWeek, params.dayOfWeek),
      eq(scheduleItems.pairNumber, params.pairNumber),
    ];
    if (params.weekType !== 'both') {
      conditions.push(inArray(scheduleItems.weekType, ['both', params.weekType]));
    }

    const conflicts = await db
      .select({ id: scheduleItems.id })
      .from(scheduleItems)
      .where(and(...conditions));

    if (conflicts.some((item) => item.id !== params.excludeId)) {
      throw new AppHttpError(
        409,
        'Конфликт расписания',
        'На выбранный день, неделю и номер пары у группы уже стоит занятие',
      );
    }
  }

  // Справочник доступных групп и предметов (преподавателю отдаются только его дисциплины).
  typedApp.get(
    '/api/v1/teacher/meta',
    {
      preHandler: teacherGuard,
      schema: {
        tags: ['Преподаватель'],
        summary: 'Справочник групп и предметов преподавателя',
        security: [{ bearerAuth: [] }],
        response: {
          200: teacherMetaResponseSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const actor = request.currentUser!;

      const curatorUsers = alias(users, 'curator');
      const allGroups = await db
        .select({
          group: groups,
          curatorName: curatorUsers.fullName,
        })
        .from(groups)
        .leftJoin(curatorUsers, eq(groups.curatorId, curatorUsers.id))
        .orderBy(asc(groups.name));

      const subjectQuery = db
        .select({
          subject: subjects,
          teacherName: users.fullName,
        })
        .from(subjects)
        .innerJoin(users, eq(subjects.teacherId, users.id));

      const subjectRows =
        actor.role === 'admin'
          ? await subjectQuery.orderBy(asc(subjects.name))
          : await subjectQuery
              .where(eq(subjects.teacherId, actor.id))
              .orderBy(asc(subjects.name));

      return reply.status(200).send({
        groups: allGroups.map((row) => toGroupDto(row.group, row.curatorName ?? null)),
        subjects: subjectRows.map((item) =>
          toSubjectDto(item.subject, item.teacherName),
        ),
      });
    },
  );

  // Список ДЗ преподавателя со счётчиками сдавших/проверенных/возвращённых работ.
  typedApp.get(
    '/api/v1/teacher/homeworks',
    {
      preHandler: teacherGuard,
      schema: {
        tags: ['Преподаватель'],
        summary: 'Список домашних заданий преподавателя со статистикой сдачи',
        security: [{ bearerAuth: [] }],
        querystring: teacherHomeworksQuerySchema,
        response: {
          200: z.array(teacherHomeworkItemSchema),
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const actor = request.currentUser!;
      const { groupId, subjectId } = request.query;

      const conditions = [];
      if (actor.role === 'teacher') {
        conditions.push(eq(homeworks.teacherId, actor.id));
      }
      if (groupId !== undefined) {
        conditions.push(eq(homeworks.groupId, groupId));
      }
      if (subjectId !== undefined) {
        conditions.push(eq(homeworks.subjectId, subjectId));
      }

      const hwRows = await db
        .select({
          row: homeworks,
          groupName: groups.name,
          subjectName: subjects.name,
          teacherName: users.fullName,
        })
        .from(homeworks)
        .innerJoin(groups, eq(homeworks.groupId, groups.id))
        .innerJoin(subjects, eq(homeworks.subjectId, subjects.id))
        .innerJoin(users, eq(homeworks.teacherId, users.id))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(homeworks.issuedAt), desc(homeworks.id));

      const groupIds = [...new Set(hwRows.map((item) => item.row.groupId))];
      const hwIds = hwRows.map((item) => item.row.id);

      const groupStudents =
        groupIds.length > 0
          ? await db
              .select({ id: users.id, groupId: users.groupId })
              .from(users)
              .where(
                and(
                  eq(users.role, 'student'),
                  eq(users.approvalStatus, 'approved'),
                  inArray(users.groupId, groupIds),
                ),
              )
          : [];

      const studentsCountByGroup = new Map<number, number>();
      for (const s of groupStudents) {
        if (s.groupId !== null) {
          studentsCountByGroup.set(
            s.groupId,
            (studentsCountByGroup.get(s.groupId) ?? 0) + 1,
          );
        }
      }

      const allSubmissions =
        hwIds.length > 0
          ? await db
              .select({
                homeworkId: submissions.homeworkId,
                status: submissions.status,
              })
              .from(submissions)
              .where(inArray(submissions.homeworkId, hwIds))
          : [];

      const countsByHwId = new Map<
        number,
        { submitted: number; graded: number; rejected: number }
      >();
      for (const sub of allSubmissions) {
        const entry = countsByHwId.get(sub.homeworkId) ?? {
          submitted: 0,
          graded: 0,
          rejected: 0,
        };
        entry[sub.status] += 1;
        countsByHwId.set(sub.homeworkId, entry);
      }

      return reply.status(200).send(
        hwRows.map((item) => {
          const counts = countsByHwId.get(item.row.id) ?? {
            submitted: 0,
            graded: 0,
            rejected: 0,
          };
          return {
            ...toHomeworkDto(item.row, {
              groupName: item.groupName,
              subjectName: item.subjectName,
              teacherName: item.teacherName,
            }),
            totalStudents: studentsCountByGroup.get(item.row.groupId) ?? 0,
            submittedCount: counts.submitted,
            gradedCount: counts.graded,
            rejectedCount: counts.rejected,
          };
        }),
      );
    },
  );

  // Создание нового ДЗ и автоматическая отправка уведомления всем студентам выбранной группы.
  typedApp.post(
    '/api/v1/teacher/homeworks',
    {
      preHandler: teacherGuard,
      schema: {
        tags: ['Преподаватель'],
        summary: 'Создание домашнего задания с автоматическими уведомлениями группе',
        security: [{ bearerAuth: [] }],
        body: createHomeworkRequestSchema,
        response: {
          201: homeworkDtoSchema,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const actor = request.currentUser!;
      const body = request.body;

      const group = await findGroupOrThrow(body.groupId);
      const subjectInfo = await findSubjectWithTeacherOrThrow(body.subjectId);

      if (actor.role === 'teacher' && subjectInfo.subject.teacherId !== actor.id) {
        throw new AppHttpError(
          403,
          'Доступ запрещён',
          'Вы можете выдавать домашние задания только по своим предметам',
        );
      }

      const dueAtDate = new Date(body.dueAt);
      const teacherId =
        actor.role === 'teacher' ? actor.id : subjectInfo.subject.teacherId;

      const [created] = await db
        .insert(homeworks)
        .values({
          groupId: group.id,
          subjectId: subjectInfo.subject.id,
          teacherId,
          title: body.title,
          description: body.description,
          attachmentNote: body.attachmentNote ?? null,
          dueAt: dueAtDate,
        })
        .returning();

      await notificationService.notifyNewHomework({
        groupId: group.id,
        subjectName: subjectInfo.subject.name,
        homeworkId: created!.id,
        title: created!.title,
        dueAt: created!.dueAt,
      });

      const teacherName =
        actor.role === 'teacher' ? actor.fullName : subjectInfo.teacherName;

      return reply.status(201).send(
        toHomeworkDto(created!, {
          groupName: group.name,
          subjectName: subjectInfo.subject.name,
          teacherName,
        }),
      );
    },
  );

  // Редактирование домашнего задания (с проверкой авторства преподавателя).
  typedApp.patch(
    '/api/v1/teacher/homeworks/:id',
    {
      preHandler: teacherGuard,
      schema: {
        tags: ['Преподаватель'],
        summary: 'Редактирование домашнего задания',
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        body: updateHomeworkRequestSchema,
        response: {
          200: homeworkDtoSchema,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const actor = request.currentUser!;
      const { id } = request.params;
      const body = request.body;

      const [existing] = await db
        .select()
        .from(homeworks)
        .where(eq(homeworks.id, id))
        .limit(1);

      if (!existing) {
        throw new AppHttpError(404, 'Не найдено', 'Домашнее задание не найдено');
      }

      if (actor.role === 'teacher' && existing.teacherId !== actor.id) {
        throw new AppHttpError(
          403,
          'Доступ запрещён',
          'Вы можете редактировать только свои домашние задания',
        );
      }

      const targetGroupId = body.groupId ?? existing.groupId;
      const targetSubjectId = body.subjectId ?? existing.subjectId;

      const group = await findGroupOrThrow(targetGroupId);
      const subjectInfo = await findSubjectWithTeacherOrThrow(targetSubjectId);

      if (actor.role === 'teacher' && subjectInfo.subject.teacherId !== actor.id) {
        throw new AppHttpError(
          403,
          'Доступ запрещён',
          'Вы можете назначать только свои предметы',
        );
      }

      const [updated] = await db
        .update(homeworks)
        .set({
          groupId: targetGroupId,
          subjectId: targetSubjectId,
          ...(body.title !== undefined ? { title: body.title } : {}),
          ...(body.description !== undefined ? { description: body.description } : {}),
          ...(body.attachmentNote !== undefined
            ? { attachmentNote: body.attachmentNote }
            : {}),
          ...(body.dueAt !== undefined ? { dueAt: new Date(body.dueAt) } : {}),
        })
        .where(eq(homeworks.id, id))
        .returning();

      const [teacherRow] = await db
        .select({ fullName: users.fullName })
        .from(users)
        .where(eq(users.id, updated!.teacherId))
        .limit(1);

      return reply.status(200).send(
        toHomeworkDto(updated!, {
          groupName: group.name,
          subjectName: subjectInfo.subject.name,
          teacherName: teacherRow?.fullName ?? null,
        }),
      );
    },
  );

  // Удаление домашнего задания (каскадно удаляет сдачи и обнуляет ссылки в уведомлениях).
  typedApp.delete(
    '/api/v1/teacher/homeworks/:id',
    {
      preHandler: teacherGuard,
      schema: {
        tags: ['Преподаватель'],
        summary: 'Удаление домашнего задания',
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        response: {
          200: messageResponseSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const actor = request.currentUser!;
      const { id } = request.params;

      const [existing] = await db
        .select()
        .from(homeworks)
        .where(eq(homeworks.id, id))
        .limit(1);

      if (!existing) {
        throw new AppHttpError(404, 'Не найдено', 'Домашнее задание не найдено');
      }

      if (actor.role === 'teacher' && existing.teacherId !== actor.id) {
        throw new AppHttpError(
          403,
          'Доступ запрещён',
          'Вы можете удалять только свои домашние задания',
        );
      }

      await db.transaction(async (tx) => {
        await tx.delete(notifications).where(eq(notifications.relatedHomeworkId, id));
        await tx.delete(homeworks).where(eq(homeworks.id, id));
      });
      return reply.status(200).send({
        message: 'Домашнее задание успешно удалено',
      });
    },
  );

  // Матрица всех студентов группы по конкретному ДЗ: кто не сдал, кто ждёт проверки и какие оценки выставлены.
  typedApp.get(
    '/api/v1/teacher/homeworks/:id/submissions',
    {
      preHandler: teacherGuard,
      schema: {
        tags: ['Преподаватель'],
        summary: 'Матрица студентов группы и их статусов сдачи по домашнему заданию',
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        response: {
          200: homeworkSubmissionsResponseSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const actor = request.currentUser!;
      const { id } = request.params;

      const [hwItem] = await db
        .select({
          row: homeworks,
          groupName: groups.name,
          subjectName: subjects.name,
          teacherName: users.fullName,
        })
        .from(homeworks)
        .innerJoin(groups, eq(homeworks.groupId, groups.id))
        .innerJoin(subjects, eq(homeworks.subjectId, subjects.id))
        .innerJoin(users, eq(homeworks.teacherId, users.id))
        .where(eq(homeworks.id, id))
        .limit(1);

      if (!hwItem) {
        throw new AppHttpError(404, 'Не найдено', 'Домашнее задание не найдено');
      }

      if (actor.role === 'teacher' && hwItem.row.teacherId !== actor.id) {
        throw new AppHttpError(
          403,
          'Доступ запрещён',
          'Вы можете просматривать работы только по своим домашним заданиям',
        );
      }

      const groupStudents = await db
        .select({
          id: users.id,
          fullName: users.fullName,
          login: users.login,
        })
        .from(users)
        .where(
          and(
            eq(users.role, 'student'),
            eq(users.groupId, hwItem.row.groupId),
            eq(users.approvalStatus, 'approved'),
          ),
        )
        .orderBy(asc(users.fullName));

      const hwSubmissions = await db
        .select()
        .from(submissions)
        .where(eq(submissions.homeworkId, id));

      const subByStudentId = new Map(hwSubmissions.map((s) => [s.studentId, s]));
      const now = new Date();

      return reply.status(200).send({
        homework: toHomeworkDto(hwItem.row, {
          groupName: hwItem.groupName,
          subjectName: hwItem.subjectName,
          teacherName: hwItem.teacherName,
        }),
        students: groupStudents.map((student) => {
          const sub = subByStudentId.get(student.id) ?? null;
          return {
            studentId: student.id,
            studentFullName: student.fullName,
            studentLogin: student.login,
            computedStatus: computeStudentHomeworkStatus(
              sub?.status ?? null,
              hwItem.row.dueAt,
              now,
            ),
            submission: sub ? toSubmissionDto(sub) : null,
          };
        }),
      });
    },
  );

  // Проверка работы студента: выставление оценки (2–5) или возврат на доработку с автоуведомлением.
  typedApp.patch(
    '/api/v1/teacher/submissions/:id/grade',
    {
      preHandler: teacherGuard,
      schema: {
        tags: ['Преподаватель'],
        summary: 'Выставление оценки (2–5) или возврат работы на доработку с уведомлением студенту',
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        body: gradeSubmissionRequestSchema,
        response: {
          200: submissionDtoSchema,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const actor = request.currentUser!;
      const { id } = request.params;
      const { status, grade5Scale, teacherComment } = request.body;

      const [row] = await db
        .select({
          submission: submissions,
          homework: homeworks,
          subjectName: subjects.name,
        })
        .from(submissions)
        .innerJoin(homeworks, eq(submissions.homeworkId, homeworks.id))
        .innerJoin(subjects, eq(homeworks.subjectId, subjects.id))
        .where(eq(submissions.id, id))
        .limit(1);

      if (!row) {
        throw new AppHttpError(404, 'Не найдено', 'Ответ студента не найден');
      }

      if (actor.role === 'teacher' && row.homework.teacherId !== actor.id) {
        throw new AppHttpError(
          403,
          'Доступ запрещён',
          'Вы можете проверять работы только по своим домашним заданиям',
        );
      }

      const now = new Date();
      const resolvedGrade = status === 'graded' ? (grade5Scale ?? null) : null;
      const resolvedComment = teacherComment ?? null;

      const [updated] = await db
        .update(submissions)
        .set({
          status,
          grade5Scale: resolvedGrade,
          teacherComment: resolvedComment,
          gradedAt: now,
        })
        .where(eq(submissions.id, id))
        .returning();

      await notificationService.notifySubmissionReviewed({
        studentId: row.submission.studentId,
        subjectName: row.subjectName,
        homeworkId: row.homework.id,
        homeworkTitle: row.homework.title,
        status,
        grade5Scale: resolvedGrade,
        teacherComment: resolvedComment,
      });

      return reply.status(200).send(toSubmissionDto(updated!));
    },
  );

  // Просмотр расписания занятий (с фильтрацией по группе и дню недели).
  typedApp.get(
    '/api/v1/teacher/schedule',
    {
      preHandler: teacherGuard,
      schema: {
        tags: ['Преподаватель'],
        summary: 'Просмотр расписания занятий (с фильтрацией по группе и дню недели)',
        security: [{ bearerAuth: [] }],
        querystring: teacherScheduleQuerySchema,
        response: {
          200: z.array(scheduleItemDtoSchema),
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const { groupId, dayOfWeek, weekType } = request.query;

      const conditions = [];
      if (groupId !== undefined) {
        conditions.push(eq(scheduleItems.groupId, groupId));
      }
      if (dayOfWeek !== undefined) {
        conditions.push(eq(scheduleItems.dayOfWeek, dayOfWeek));
      }
      if (weekType === 'upper' || weekType === 'lower') {
        conditions.push(inArray(scheduleItems.weekType, ['both', weekType]));
      } else if (weekType === 'both') {
        conditions.push(eq(scheduleItems.weekType, 'both'));
      }

      const rows = await db
        .select({
          row: scheduleItems,
          groupName: groups.name,
          subjectName: subjects.name,
          teacherName: users.fullName,
        })
        .from(scheduleItems)
        .innerJoin(groups, eq(scheduleItems.groupId, groups.id))
        .innerJoin(subjects, eq(scheduleItems.subjectId, subjects.id))
        .innerJoin(users, eq(scheduleItems.teacherId, users.id))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(
          asc(scheduleItems.groupId),
          asc(scheduleItems.dayOfWeek),
          asc(scheduleItems.pairNumber),
        );

      return reply.status(200).send(
        rows.map((item) =>
          toScheduleItemDto(item.row, {
            groupName: item.groupName,
            subjectName: item.subjectName,
            teacherName: item.teacherName,
          }),
        ),
      );
    },
  );

  // Добавление пары в расписание с проверкой конфликта слота и уведомлением студентов группы.
  typedApp.post(
    '/api/v1/teacher/schedule',
    {
      preHandler: teacherGuard,
      schema: {
        tags: ['Преподаватель'],
        summary: 'Добавление пары в расписание с уведомлением студентов группы',
        security: [{ bearerAuth: [] }],
        body: createScheduleItemRequestSchema,
        response: {
          201: scheduleItemDtoSchema,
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
      const body = request.body;

      const group = await findGroupOrThrow(body.groupId);
      const subjectInfo = await findSubjectWithTeacherOrThrow(body.subjectId);
      const effectiveTeacherId = body.teacherId ?? subjectInfo.subject.teacherId;

      const [teacherRow] = await db
        .select({
          id: users.id,
          fullName: users.fullName,
          role: users.role,
        })
        .from(users)
        .where(eq(users.id, effectiveTeacherId))
        .limit(1);

      if (!teacherRow || teacherRow.role === 'student') {
        throw new AppHttpError(
          400,
          'Некорректный преподаватель',
          'Указанный пользователь не является преподавателем или администратором',
        );
      }

      if (
        actor.role === 'teacher' &&
        (subjectInfo.subject.teacherId !== actor.id || effectiveTeacherId !== actor.id)
      ) {
        throw new AppHttpError(
          403,
          'Доступ запрещён',
          'Вы можете добавлять в расписание только свои занятия',
        );
      }

      const targetWeekType = body.weekType ?? 'both';
      await assertNoScheduleConflict({
        groupId: group.id,
        dayOfWeek: body.dayOfWeek,
        pairNumber: body.pairNumber,
        weekType: targetWeekType,
      });

      const [created] = await db
        .insert(scheduleItems)
        .values({
          groupId: group.id,
          subjectId: subjectInfo.subject.id,
          teacherId: effectiveTeacherId,
          dayOfWeek: body.dayOfWeek,
          weekType: targetWeekType,
          pairNumber: body.pairNumber,
          startTime: body.startTime,
          endTime: body.endTime,
          room: body.room,
        })
        .returning();

      await notificationService.notifyScheduleUpdated({
        groupId: group.id,
        groupName: group.name,
        subjectName: subjectInfo.subject.name,
        dayOfWeek: created!.dayOfWeek,
        pairNumber: created!.pairNumber,
        room: created!.room,
        action: 'created',
      });

      return reply.status(201).send(
        toScheduleItemDto(created!, {
          groupName: group.name,
          subjectName: subjectInfo.subject.name,
          teacherName: teacherRow.fullName,
        }),
      );
    },
  );

  // Изменение занятия в расписании с уведомлением студентов группы.
  typedApp.patch(
    '/api/v1/teacher/schedule/:id',
    {
      preHandler: teacherGuard,
      schema: {
        tags: ['Преподаватель'],
        summary: 'Обновление занятия в расписании с уведомлением студентов группы',
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        body: updateScheduleItemRequestSchema,
        response: {
          200: scheduleItemDtoSchema,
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
      const body = request.body;

      const [existing] = await db
        .select()
        .from(scheduleItems)
        .where(eq(scheduleItems.id, id))
        .limit(1);

      if (!existing) {
        throw new AppHttpError(404, 'Не найдено', 'Занятие в расписании не найдено');
      }

      if (actor.role === 'teacher' && existing.teacherId !== actor.id) {
        throw new AppHttpError(
          403,
          'Доступ запрещён',
          'Вы можете изменять только свои занятия в расписании',
        );
      }

      const targetGroupId = body.groupId ?? existing.groupId;
      const targetSubjectId = body.subjectId ?? existing.subjectId;
      const targetDay = body.dayOfWeek ?? existing.dayOfWeek;
      const targetWeekType = body.weekType ?? existing.weekType;
      const targetPair = body.pairNumber ?? existing.pairNumber;
      const targetStart = body.startTime ?? existing.startTime;
      const targetEnd = body.endTime ?? existing.endTime;

      if (targetEnd <= targetStart) {
        throw new AppHttpError(
          400,
          'Ошибка валидации',
          'Время окончания пары должно быть позже времени начала',
        );
      }

      const group = await findGroupOrThrow(targetGroupId);
      const subjectInfo = await findSubjectWithTeacherOrThrow(targetSubjectId);
      const targetTeacherId = body.teacherId ?? existing.teacherId;

      if (actor.role === 'teacher') {
        if (body.teacherId !== undefined && body.teacherId !== actor.id) {
          throw new AppHttpError(
            403,
            'Доступ запрещён',
            'Изменять преподавателя занятия может только администратор',
          );
        }
        if (subjectInfo.subject.teacherId !== actor.id) {
          throw new AppHttpError(
            403,
            'Доступ запрещён',
            'Вы не можете назначать предметы других преподавателей',
          );
        }
      }

      const [teacherRow] = await db
        .select({
          id: users.id,
          fullName: users.fullName,
          role: users.role,
        })
        .from(users)
        .where(eq(users.id, targetTeacherId))
        .limit(1);

      if (!teacherRow || teacherRow.role === 'student') {
        throw new AppHttpError(
          400,
          'Некорректный преподаватель',
          'Указанный пользователь не является преподавателем или администратором',
        );
      }

      await assertNoScheduleConflict({
        groupId: targetGroupId,
        dayOfWeek: targetDay,
        pairNumber: targetPair,
        weekType: targetWeekType,
        excludeId: id,
      });

      const [updated] = await db
        .update(scheduleItems)
        .set({
          groupId: targetGroupId,
          subjectId: targetSubjectId,
          teacherId: targetTeacherId,
          dayOfWeek: targetDay,
          weekType: targetWeekType,
          pairNumber: targetPair,
          startTime: targetStart,
          endTime: targetEnd,
          ...(body.room !== undefined ? { room: body.room } : {}),
        })
        .where(eq(scheduleItems.id, id))
        .returning();

      await notificationService.notifyScheduleUpdated({
        groupId: group.id,
        groupName: group.name,
        subjectName: subjectInfo.subject.name,
        dayOfWeek: updated!.dayOfWeek,
        pairNumber: updated!.pairNumber,
        room: updated!.room,
        action: 'updated',
      });

      return reply.status(200).send(
        toScheduleItemDto(updated!, {
          groupName: group.name,
          subjectName: subjectInfo.subject.name,
          teacherName: teacherRow.fullName,
        }),
      );
    },
  );

  // Удаление занятия из расписания с уведомлением студентов группы.
  typedApp.delete(
    '/api/v1/teacher/schedule/:id',
    {
      preHandler: teacherGuard,
      schema: {
        tags: ['Преподаватель'],
        summary: 'Удаление пары из расписания с уведомлением студентов группы',
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        response: {
          200: messageResponseSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const actor = request.currentUser!;
      const { id } = request.params;

      const [existing] = await db
        .select({
          row: scheduleItems,
          groupName: groups.name,
          subjectName: subjects.name,
        })
        .from(scheduleItems)
        .innerJoin(groups, eq(scheduleItems.groupId, groups.id))
        .innerJoin(subjects, eq(scheduleItems.subjectId, subjects.id))
        .where(eq(scheduleItems.id, id))
        .limit(1);

      if (!existing) {
        throw new AppHttpError(404, 'Не найдено', 'Занятие в расписании не найдено');
      }

      if (actor.role === 'teacher' && existing.row.teacherId !== actor.id) {
        throw new AppHttpError(
          403,
          'Доступ запрещён',
          'Вы можете удалять только свои занятия в расписании',
        );
      }

      await db.delete(scheduleItems).where(eq(scheduleItems.id, id));

      await notificationService.notifyScheduleUpdated({
        groupId: existing.row.groupId,
        groupName: existing.groupName,
        subjectName: existing.subjectName,
        dayOfWeek: existing.row.dayOfWeek,
        pairNumber: existing.row.pairNumber,
        room: existing.row.room,
        action: 'deleted',
      });

      return reply.status(200).send({
        message: 'Занятие удалено из расписания',
      });
    },
  );

  // Список ожидающих рассмотрения заявок студентов на самостоятельную регистрацию.
  typedApp.get(
    '/api/v1/teacher/registrations',
    {
      preHandler: teacherGuard,
      schema: {
        tags: ['Преподаватель'],
        summary: 'Список заявок студентов на регистрацию (статус pending)',
        security: [{ bearerAuth: [] }],
        response: {
          200: teacherRegistrationsResponseSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const actor = request.currentUser!;
      const conditions = [
        eq(users.role, 'student'),
        eq(users.approvalStatus, 'pending'),
      ];
      if (actor.role === 'teacher') {
        conditions.push(eq(groups.curatorId, actor.id));
      }

      const rows = await db
        .select({
          id: users.id,
          login: users.login,
          fullName: users.fullName,
          groupId: users.groupId,
          groupName: groups.name,
          approvalStatus: users.approvalStatus,
          createdAt: users.createdAt,
        })
        .from(users)
        .leftJoin(groups, eq(users.groupId, groups.id))
        .where(and(...conditions))
        .orderBy(desc(users.createdAt), desc(users.id));

      return reply.status(200).send({
        pendingCount: rows.length,
        items: rows.map(toPendingRegistrationDto),
      });
    },
  );

  // Одобрение или отклонение заявки студента куратором или администратором.
  typedApp.post(
    '/api/v1/teacher/registrations/:id/decision',
    {
      preHandler: teacherGuard,
      schema: {
        tags: ['Преподаватель'],
        summary: 'Решение по заявке студента на регистрацию (одобрить или отклонить)',
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        body: registrationDecisionRequestSchema,
        response: {
          200: registrationDecisionResponseSchema,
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
      const { decision } = request.body;

      const curatorUsers = alias(users, 'curator');
      const [existing] = await db
        .select({
          id: users.id,
          login: users.login,
          fullName: users.fullName,
          role: users.role,
          groupId: users.groupId,
          groupName: groups.name,
          groupCuratorId: groups.curatorId,
          curatorName: curatorUsers.fullName,
          approvalStatus: users.approvalStatus,
          consentAcceptedAt: users.consentAcceptedAt,
          createdAt: users.createdAt,
        })
        .from(users)
        .leftJoin(groups, eq(users.groupId, groups.id))
        .leftJoin(curatorUsers, eq(groups.curatorId, curatorUsers.id))
        .where(eq(users.id, id))
        .limit(1);

      if (!existing || existing.role !== 'student') {
        throw new AppHttpError(404, 'Не найдено', 'Заявка студента не найдена');
      }

      if (actor.role === 'teacher' && existing.groupCuratorId !== actor.id) {
        throw new AppHttpError(
          403,
          'Доступ запрещён',
          'Вы можете рассматривать заявки на регистрацию только студентов курируемых вами групп',
        );
      }

      if (existing.approvalStatus !== 'pending') {
        throw new AppHttpError(
          409,
          'Конфликт статуса',
          'Решение по этой заявке уже принято ранее',
        );
      }

      await db
        .update(users)
        .set({ approvalStatus: decision })
        .where(eq(users.id, id));

      return reply.status(200).send({
        message:
          decision === 'approved'
            ? 'Заявка одобрена, студент может войти в систему'
            : 'Заявка на регистрацию отклонена',
        user: toUserPublicDto({
          ...existing,
          curatorName: existing.curatorName ?? null,
          approvalStatus: decision,
        }),
      });
    },
  );
}
