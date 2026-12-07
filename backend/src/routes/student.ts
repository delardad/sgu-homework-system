/**
 * Маршруты API для кабинета и мобильного приложения студента (/api/v1/student/*).
 * Зачем: отдают сводку, ДЗ группы, расписание и уведомления строго текущего студента (RBAC + защита от IDOR).
 */
import {
  apiErrorSchema,
  computeStudentHomeworkStatus,
  getCurrentSguWeekType,
  idParamSchema,
  messageResponseSchema,
  notificationDtoSchema,
  scheduleItemDtoSchema,
  studentDashboardResponseSchema,
  studentHomeworkItemSchema,
  studentHomeworksQuerySchema,
  studentNotificationsResponseSchema,
  studentScheduleQuerySchema,
  submissionDtoSchema,
  submitHomeworkRequestSchema,
} from '@sgu-homework/shared';
import { and, asc, desc, eq, inArray, or } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppDb } from '../db/index.js';
import {
  toHomeworkDto,
  toNotificationDto,
  toScheduleItemDto,
  toSubmissionDto,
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

const WEEKDAY_MAP: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

function getTodayDayOfWeekMoscow(now: Date = new Date()): number {
  const short = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: 'Europe/Moscow',
  }).format(now);
  return WEEKDAY_MAP[short] ?? 1;
}

function assertStudentGroup(groupId: number | null): number {
  if (groupId === null) {
    throw new AppHttpError(
      403,
      'Доступ запрещён',
      'Учётная запись студента не привязана к учебной группе',
    );
  }
  return groupId;
}

export function registerStudentRoutes(
  app: FastifyInstance,
  deps: { db: AppDb },
): void {
  const { db } = deps;
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const studentGuard = [app.authenticate, app.requireRole('student')];

  // Сводка студента на вкладку «Главная»: пары на сегодня, счётчики ДЗ, средний балл и непрочитанные уведомления.
  typedApp.get(
    '/api/v1/student/dashboard',
    {
      preHandler: studentGuard,
      schema: {
        tags: ['Студент'],
        summary: 'Сводка студента (пары на сегодня, счётчики ДЗ, средний балл, уведомления)',
        security: [{ bearerAuth: [] }],
        response: {
          200: studentDashboardResponseSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const student = request.currentUser!;
      const groupId = assertStudentGroup(student.groupId);
      const now = new Date();
      const todayDayOfWeek = getTodayDayOfWeekMoscow(now);
      const currentWeekType = getCurrentSguWeekType(now);

      const todayScheduleRows =
        todayDayOfWeek <= 6
          ? await db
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
              .where(
                and(
                  eq(scheduleItems.groupId, groupId),
                  eq(scheduleItems.dayOfWeek, todayDayOfWeek),
                  or(
                    eq(scheduleItems.weekType, 'both'),
                    eq(scheduleItems.weekType, currentWeekType),
                  ),
                ),
              )
              .orderBy(asc(scheduleItems.pairNumber))
          : [];

      const groupHomeworks = await db
        .select({
          id: homeworks.id,
          dueAt: homeworks.dueAt,
        })
        .from(homeworks)
        .where(eq(homeworks.groupId, groupId));

      const homeworkIds = groupHomeworks.map((h) => h.id);
      const studentSubmissions =
        homeworkIds.length > 0
          ? await db
              .select({
                homeworkId: submissions.homeworkId,
                status: submissions.status,
                grade5Scale: submissions.grade5Scale,
              })
              .from(submissions)
              .where(
                and(
                  eq(submissions.studentId, student.id),
                  inArray(submissions.homeworkId, homeworkIds),
                ),
              )
          : [];

      const submissionByHwId = new Map(
        studentSubmissions.map((s) => [s.homeworkId, s]),
      );

      const homeworkCounts = {
        current: 0,
        overdue: 0,
        submitted: 0,
        graded: 0,
        rejected: 0,
        total: groupHomeworks.length,
      };

      const grades: number[] = [];
      for (const hw of groupHomeworks) {
        const sub = submissionByHwId.get(hw.id);
        const status = computeStudentHomeworkStatus(sub?.status ?? null, hw.dueAt, now);
        homeworkCounts[status] += 1;
        if (sub?.status === 'graded' && sub.grade5Scale !== null) {
          grades.push(sub.grade5Scale);
        }
      }

      const averageGrade =
        grades.length > 0
          ? Math.round((grades.reduce((sum, g) => sum + g, 0) / grades.length) * 100) / 100
          : null;

      const unreadRows = await db
        .select({ id: notifications.id })
        .from(notifications)
        .where(
          and(eq(notifications.userId, student.id), eq(notifications.isRead, false)),
        );

      return reply.status(200).send({
        todayDayOfWeek,
        currentWeekType,
        todaySchedule: todayScheduleRows.map((item) =>
          toScheduleItemDto(item.row, {
            groupName: item.groupName,
            subjectName: item.subjectName,
            teacherName: item.teacherName,
          }),
        ),
        homeworkCounts,
        averageGrade,
        unreadNotificationsCount: unreadRows.length,
      });
    },
  );

  // Список ДЗ группы с вычислением одного из 5 статусов (current/overdue/submitted/graded/rejected) на стороне сервера.
  typedApp.get(
    '/api/v1/student/homeworks',
    {
      preHandler: studentGuard,
      schema: {
        tags: ['Студент'],
        summary: 'Список домашних заданий группы с вычисленным статусом',
        security: [{ bearerAuth: [] }],
        querystring: studentHomeworksQuerySchema,
        response: {
          200: z.array(studentHomeworkItemSchema),
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const student = request.currentUser!;
      const groupId = assertStudentGroup(student.groupId);
      const { status: statusFilter, subjectId } = request.query;

      const conditions = [eq(homeworks.groupId, groupId)];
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
        .where(and(...conditions))
        .orderBy(desc(homeworks.issuedAt), desc(homeworks.id));

      const hwIds = hwRows.map((item) => item.row.id);
      const subRows =
        hwIds.length > 0
          ? await db
              .select()
              .from(submissions)
              .where(
                and(
                  eq(submissions.studentId, student.id),
                  inArray(submissions.homeworkId, hwIds),
                ),
              )
          : [];

      const subByHwId = new Map(subRows.map((s) => [s.homeworkId, s]));
      const now = new Date();

      const items = hwRows
        .map((item) => {
          const sub = subByHwId.get(item.row.id) ?? null;
          const computedStatus = computeStudentHomeworkStatus(
            sub?.status ?? null,
            item.row.dueAt,
            now,
          );
          return {
            ...toHomeworkDto(item.row, {
              groupName: item.groupName,
              subjectName: item.subjectName,
              teacherName: item.teacherName,
            }),
            computedStatus,
            submission: sub ? toSubmissionDto(sub) : null,
          };
        })
        .filter((item) => (statusFilter ? item.computedStatus === statusFilter : true));

      return reply.status(200).send(items);
    },
  );

  // Детальная карточка ДЗ и текущая сдача; фильтр по groupId не позволяет студенту открыть чужое задание.
  typedApp.get(
    '/api/v1/student/homeworks/:id',
    {
      preHandler: studentGuard,
      schema: {
        tags: ['Студент'],
        summary: 'Карточка домашнего задания и текущая попытка сдачи',
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        response: {
          200: studentHomeworkItemSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const student = request.currentUser!;
      const groupId = assertStudentGroup(student.groupId);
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
        .where(and(eq(homeworks.id, id), eq(homeworks.groupId, groupId)))
        .limit(1);

      if (!hwItem) {
        throw new AppHttpError(404, 'Не найдено', 'Домашнее задание не найдено');
      }

      const [sub] = await db
        .select()
        .from(submissions)
        .where(
          and(eq(submissions.homeworkId, id), eq(submissions.studentId, student.id)),
        )
        .limit(1);

      const computedStatus = computeStudentHomeworkStatus(
        sub?.status ?? null,
        hwItem.row.dueAt,
      );

      return reply.status(200).send({
        ...toHomeworkDto(hwItem.row, {
          groupName: hwItem.groupName,
          subjectName: hwItem.subjectName,
          teacherName: hwItem.teacherName,
        }),
        computedStatus,
        submission: sub ? toSubmissionDto(sub) : null,
      });
    },
  );

  // Отправка или переотправка ответа студента (блокируется только если работа уже оценена).
  typedApp.post(
    '/api/v1/student/homeworks/:id/submit',
    {
      preHandler: studentGuard,
      schema: {
        tags: ['Студент'],
        summary: 'Отправка или повторная отправка ответа на домашнее задание',
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        body: submitHomeworkRequestSchema,
        response: {
          200: submissionDtoSchema,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
          409: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const student = request.currentUser!;
      const groupId = assertStudentGroup(student.groupId);
      const { id: homeworkId } = request.params;
      const { answerText } = request.body;

      const [hw] = await db
        .select({ id: homeworks.id })
        .from(homeworks)
        .where(and(eq(homeworks.id, homeworkId), eq(homeworks.groupId, groupId)))
        .limit(1);

      if (!hw) {
        throw new AppHttpError(404, 'Не найдено', 'Домашнее задание не найдено');
      }

      const [existing] = await db
        .select()
        .from(submissions)
        .where(
          and(
            eq(submissions.homeworkId, homeworkId),
            eq(submissions.studentId, student.id),
          ),
        )
        .limit(1);

      if (existing?.status === 'graded') {
        throw new AppHttpError(
          409,
          'Конфликт статусов',
          'Задание уже проверено и оценено. Повторная отправка невозможна.',
        );
      }

      const now = new Date();
      if (!existing) {
        const [created] = await db
          .insert(submissions)
          .values({
            homeworkId,
            studentId: student.id,
            answerText,
            status: 'submitted',
            grade5Scale: null,
            teacherComment: null,
            submittedAt: now,
            gradedAt: null,
          })
          .returning();

        return reply.status(200).send(toSubmissionDto(created!));
      }

      const [updated] = await db
        .update(submissions)
        .set({
          answerText,
          status: 'submitted',
          grade5Scale: null,
          teacherComment: null,
          submittedAt: now,
          gradedAt: null,
        })
        .where(eq(submissions.id, existing.id))
        .returning();

      return reply.status(200).send(toSubmissionDto(updated!));
    },
  );

  // Расписание занятий группы студента на неделю или на выбранный день (Пн–Сб).
  typedApp.get(
    '/api/v1/student/schedule',
    {
      preHandler: studentGuard,
      schema: {
        tags: ['Студент'],
        summary: 'Расписание занятий учебной группы студента',
        security: [{ bearerAuth: [] }],
        querystring: studentScheduleQuerySchema,
        response: {
          200: z.array(scheduleItemDtoSchema),
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const student = request.currentUser!;
      const groupId = assertStudentGroup(student.groupId);
      const { dayOfWeek, weekType } = request.query;

      const conditions = [eq(scheduleItems.groupId, groupId)];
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
        .where(and(...conditions))
        .orderBy(asc(scheduleItems.dayOfWeek), asc(scheduleItems.pairNumber));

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

  // Список уведомлений для колокольчика и счётчик непрочитанных событий.
  typedApp.get(
    '/api/v1/student/notifications',
    {
      preHandler: studentGuard,
      schema: {
        tags: ['Студент'],
        summary: 'Список уведомлений для колокольчика и счётчик непрочитанных',
        security: [{ bearerAuth: [] }],
        response: {
          200: studentNotificationsResponseSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const student = request.currentUser!;
      const rows = await db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, student.id))
        .orderBy(desc(notifications.createdAt), desc(notifications.id));

      const items = rows.map(toNotificationDto);
      const unreadCount = items.reduce((acc, item) => acc + (item.isRead ? 0 : 1), 0);

      return reply.status(200).send({
        items,
        unreadCount,
      });
    },
  );

  // Отметка одного уведомления прочитанным (только владельцем уведомления).
  typedApp.post(
    '/api/v1/student/notifications/:id/read',
    {
      preHandler: studentGuard,
      schema: {
        tags: ['Студент'],
        summary: 'Отметить одно уведомление как прочитанное',
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        response: {
          200: notificationDtoSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const student = request.currentUser!;
      const { id } = request.params;

      const [updated] = await db
        .update(notifications)
        .set({ isRead: true })
        .where(and(eq(notifications.id, id), eq(notifications.userId, student.id)))
        .returning();

      if (!updated) {
        throw new AppHttpError(404, 'Не найдено', 'Уведомление не найдено');
      }

      return reply.status(200).send(toNotificationDto(updated));
    },
  );

  // Массовая отметка всех непрочитанных уведомлений студента как прочитанных.
  typedApp.post(
    '/api/v1/student/notifications/read-all',
    {
      preHandler: studentGuard,
      schema: {
        tags: ['Студент'],
        summary: 'Отметить все уведомления студента как прочитанные',
        security: [{ bearerAuth: [] }],
        response: {
          200: messageResponseSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const student = request.currentUser!;

      await db
        .update(notifications)
        .set({ isRead: true })
        .where(
          and(eq(notifications.userId, student.id), eq(notifications.isRead, false)),
        );

      return reply.status(200).send({
        message: 'Все уведомления отмечены как прочитанные',
      });
    },
  );
}
