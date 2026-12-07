/**
 * Схема реляционной базы данных PostgreSQL 16 (7 таблиц, описанных через Drizzle ORM).
 * Зачем: определяет структуру таблиц, внешние ключи, уникальные индексы и проверочные ограничения.
 */
import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  serial,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';

export const userRoleEnum = pgEnum('user_role', ['student', 'teacher', 'admin']);

export const userApprovalStatusEnum = pgEnum('user_approval_status', [
  'pending',
  'approved',
  'rejected',
]);

export const submissionStatusEnum = pgEnum('submission_status', [
  'submitted',
  'graded',
  'rejected',
]);

export const notificationTypeEnum = pgEnum('notification_type', [
  'new_homework',
  'homework_graded',
  'homework_rejected',
  'schedule_updated',
]);

export const scheduleWeekTypeEnum = pgEnum('schedule_week_type', [
  'both',
  'upper',
  'lower',
]);

// 1. Учебные группы колледжа (например, 25-КИС-1) — связывают студентов, куратора, расписание и ДЗ.
export const groups = pgTable('groups', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 32 }).notNull().unique(),
  course: smallint('course').notNull(),
  curatorId: integer('curator_id').references((): AnyPgColumn => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 2. Пользователи (студенты, преподаватели, администраторы) — хранят хеш пароля bcrypt, статус заявки, версию токенов и согласие 152-ФЗ.
export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    login: varchar('login', { length: 64 }).notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    fullName: varchar('full_name', { length: 150 }).notNull(),
    role: userRoleEnum('role').notNull(),
    groupId: integer('group_id').references(() => groups.id, { onDelete: 'set null' }),
    approvalStatus: userApprovalStatusEnum('approval_status').default('approved').notNull(),
    tokenVersion: integer('token_version').default(0).notNull(),
    consentAcceptedAt: timestamp('consent_accepted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('users_group_idx').on(table.groupId), index('users_role_idx').on(table.role)],
);

// 3. Предметы (учебные дисциплины) — закрепляются за конкретным преподавателем.
export const subjects = pgTable(
  'subjects',
  {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 120 }).notNull(),
    teacherId: integer('teacher_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [index('subjects_teacher_idx').on(table.teacherId)],
);

// 4. Расписание занятий на Пн–Сб (пары 1–7 с учётом верхней и нижней недели СГУ).
export const scheduleItems = pgTable(
  'schedule_items',
  {
    id: serial('id').primaryKey(),
    groupId: integer('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    subjectId: integer('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    teacherId: integer('teacher_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    dayOfWeek: smallint('day_of_week').notNull(),
    weekType: scheduleWeekTypeEnum('week_type').default('both').notNull(),
    pairNumber: smallint('pair_number').notNull(),
    startTime: varchar('start_time', { length: 5 }).notNull(),
    endTime: varchar('end_time', { length: 5 }).notNull(),
    room: varchar('room', { length: 64 }).notNull(),
  },
  (table) => [
    uniqueIndex('schedule_group_week_day_pair_uidx').on(
      table.groupId,
      table.weekType,
      table.dayOfWeek,
      table.pairNumber,
    ),
    index('schedule_teacher_day_idx').on(table.teacherId, table.dayOfWeek),
    check(
      'schedule_day_of_week_check',
      sql`${table.dayOfWeek} >= 1 AND ${table.dayOfWeek} <= 6`,
    ),
    check(
      'schedule_pair_number_check',
      sql`${table.pairNumber} >= 1 AND ${table.pairNumber} <= 7`,
    ),
  ],
);

// 5. Домашние задания — назначаются группой, предметом, автором и сроком сдачи.
export const homeworks = pgTable(
  'homeworks',
  {
    id: serial('id').primaryKey(),
    groupId: integer('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    subjectId: integer('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    teacherId: integer('teacher_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    title: varchar('title', { length: 200 }).notNull(),
    description: text('description').notNull(),
    attachmentNote: text('attachment_note'),
    issuedAt: timestamp('issued_at', { withTimezone: true }).defaultNow().notNull(),
    dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('homeworks_group_due_idx').on(table.groupId, table.dueAt),
    index('homeworks_teacher_idx').on(table.teacherId),
  ],
);

// 6. Ответы и оценки студентов — уникальный индекс (homework_id, student_id) хранит актуальную попытку сдачи.
export const submissions = pgTable(
  'submissions',
  {
    id: serial('id').primaryKey(),
    homeworkId: integer('homework_id')
      .notNull()
      .references(() => homeworks.id, { onDelete: 'cascade' }),
    studentId: integer('student_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    answerText: text('answer_text').notNull(),
    status: submissionStatusEnum('status').notNull().default('submitted'),
    grade5Scale: smallint('grade_5scale'),
    teacherComment: text('teacher_comment'),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).defaultNow().notNull(),
    gradedAt: timestamp('graded_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('submissions_homework_student_uidx').on(table.homeworkId, table.studentId),
    index('submissions_student_idx').on(table.studentId),
    check(
      'submissions_grade_5scale_check',
      sql`${table.grade5Scale} IS NULL OR (${table.grade5Scale} >= 2 AND ${table.grade5Scale} <= 5)`,
    ),
  ],
);

// 7. Уведомления встроенного колокольчика — создаются автоматически при выдаче ДЗ, оценке и изменении расписания.
export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: notificationTypeEnum('type').notNull(),
    title: varchar('title', { length: 200 }).notNull(),
    body: text('body').notNull(),
    relatedHomeworkId: integer('related_homework_id').references(() => homeworks.id, {
      onDelete: 'set null',
    }),
    isRead: boolean('is_read').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('notifications_user_read_created_idx').on(
      table.userId,
      table.isRead,
      table.createdAt,
    ),
  ],
);

export type GroupRow = typeof groups.$inferSelect;
export type UserRow = typeof users.$inferSelect;
export type SubjectRow = typeof subjects.$inferSelect;
export type ScheduleItemRow = typeof scheduleItems.$inferSelect;
export type HomeworkRow = typeof homeworks.$inferSelect;
export type SubmissionRow = typeof submissions.$inferSelect;
export type NotificationRow = typeof notifications.$inferSelect;
