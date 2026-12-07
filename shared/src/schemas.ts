/**
 * Единые Zod-схемы валидации всех входных запросов и ответов REST API.
 * Зачем: проверяют типы данных и возвращают понятные сообщения об ошибках на русском языке (168-ФЗ).
 */
import { z } from 'zod';
import {
  HOMEWORK_STUDENT_STATUSES,
  NOTIFICATION_TYPES,
  SCHEDULE_WEEK_TYPES,
  SUBMISSION_STATUSES,
  USER_APPROVAL_STATUSES,
  USER_ROLES,
} from './types.js';

const positiveInt = (label: string) =>
  z
    .number({ error: `${label}: значение должно быть числом` })
    .int({ error: `${label}: значение должно быть целым числом` })
    .positive({ error: `${label}: значение должно быть положительным числом` });

const coercedPositiveInt = (label: string) =>
  z.coerce
    .number({ error: `${label}: значение должно быть числом` })
    .int({ error: `${label}: значение должно быть целым числом` })
    .positive({ error: `${label}: значение должно быть положительным числом` });

const isoDateStringRegex =
  /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})?)?$/;

export const isoDateTimeSchema = z
  .string({ error: 'Дата должна быть строкой в формате ISO 8601' })
  .trim()
  .refine(
    (value) => isoDateStringRegex.test(value) && !Number.isNaN(Date.parse(value)),
    { error: 'Некорректная дата и время (ожидается формат ISO 8601, например 2026-12-01T23:59:00Z)' },
  );

export const timeHHMMSchema = z
  .string({ error: 'Время должно быть строкой' })
  .trim()
  .regex(
    /^([01]\d|2[0-3]):[0-5]\d$/,
    'Время должно быть в формате ЧЧ:ММ (например, 08:00)',
  );

export const userRoleSchema = z.enum(USER_ROLES, {
  error: 'Роль пользователя должна быть student, teacher или admin',
});

export const userApprovalStatusSchema = z.enum(USER_APPROVAL_STATUSES, {
  error: 'Статус одобрения должен быть pending, approved или rejected',
});

export const submissionStatusSchema = z.enum(SUBMISSION_STATUSES, {
  error: 'Статус работы должен быть submitted, graded или rejected',
});

export const homeworkStudentStatusSchema = z.enum(HOMEWORK_STUDENT_STATUSES, {
  error: 'Недопустимый статус домашнего задания',
});

export const notificationTypeSchema = z.enum(NOTIFICATION_TYPES, {
  error: 'Недопустимый тип уведомления',
});

export const scheduleWeekTypeSchema = z.enum(SCHEDULE_WEEK_TYPES, {
  error: 'Тип недели должен быть both, upper или lower',
});

export const grade5ScaleSchema = z
  .number({ error: 'Оценка должна быть числом' })
  .int({ error: 'Оценка должна быть целым числом' })
  .min(2, 'Минимальная оценка по 5-балльной шкале — 2')
  .max(5, 'Максимальная оценка по 5-балльной шкале — 5');

export const dayOfWeekSchema = z
  .number({ error: 'День недели должен быть числом' })
  .int({ error: 'День недели должен быть целым числом' })
  .min(1, 'День недели должен быть от 1 (Понедельник)')
  .max(6, 'День недели должен быть до 6 (Суббота)');

export const pairNumberSchema = z
  .number({ error: 'Номер пары должен быть числом' })
  .int({ error: 'Номер пары должен быть целым числом' })
  .min(1, 'Номер пары должен быть от 1')
  .max(7, 'Номер пары должен быть до 7');

export const idParamSchema = z.object({
  id: coercedPositiveInt('Идентификатор'),
});

export const validationDetailSchema = z.object({
  field: z.string(),
  message: z.string(),
});

export const apiErrorSchema = z.object({
  statusCode: z.number().int(),
  error: z.string(),
  message: z.string(),
  details: z.array(validationDetailSchema).optional(),
});

export const messageResponseSchema = z.object({
  message: z.string(),
});

export const changePasswordResponseSchema = z.object({
  message: z.string(),
  accessToken: z.string(),
  refreshToken: z.string(),
});

// === DTO сущностей ===

export const groupDtoSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  course: z.number().int(),
  curatorId: z.number().int().positive().nullable(),
  curatorName: z.string().nullable(),
  createdAt: z.string(),
});

export const userPublicDtoSchema = z.object({
  id: z.number().int().positive(),
  login: z.string(),
  fullName: z.string(),
  role: userRoleSchema,
  groupId: z.number().int().positive().nullable(),
  groupName: z.string().nullable(),
  curatorName: z.string().nullable(),
  approvalStatus: userApprovalStatusSchema,
  consentAcceptedAt: z.string().nullable(),
  createdAt: z.string(),
});

export const subjectDtoSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  teacherId: z.number().int().positive(),
  teacherName: z.string().nullable(),
});

export const scheduleItemDtoSchema = z.object({
  id: z.number().int().positive(),
  groupId: z.number().int().positive(),
  groupName: z.string().nullable(),
  subjectId: z.number().int().positive(),
  subjectName: z.string().nullable(),
  teacherId: z.number().int().positive(),
  teacherName: z.string().nullable(),
  dayOfWeek: z.number().int().min(1).max(6),
  weekType: scheduleWeekTypeSchema,
  pairNumber: z.number().int().min(1).max(7),
  startTime: z.string(),
  endTime: z.string(),
  room: z.string(),
});

export const homeworkDtoSchema = z.object({
  id: z.number().int().positive(),
  groupId: z.number().int().positive(),
  groupName: z.string().nullable(),
  subjectId: z.number().int().positive(),
  subjectName: z.string().nullable(),
  teacherId: z.number().int().positive(),
  teacherName: z.string().nullable(),
  title: z.string(),
  description: z.string(),
  attachmentNote: z.string().nullable(),
  issuedAt: z.string(),
  dueAt: z.string(),
});

export const submissionDtoSchema = z.object({
  id: z.number().int().positive(),
  homeworkId: z.number().int().positive(),
  studentId: z.number().int().positive(),
  answerText: z.string(),
  status: submissionStatusSchema,
  grade5Scale: z.number().int().min(2).max(5).nullable(),
  teacherComment: z.string().nullable(),
  submittedAt: z.string(),
  gradedAt: z.string().nullable(),
});

export const notificationDtoSchema = z.object({
  id: z.number().int().positive(),
  userId: z.number().int().positive(),
  type: notificationTypeSchema,
  title: z.string(),
  body: z.string(),
  relatedHomeworkId: z.number().int().positive().nullable(),
  isRead: z.boolean(),
  createdAt: z.string(),
});

// === Авторизация ===

export const loginRequestSchema = z.object({
  login: z
    .string({ error: 'Укажите логин' })
    .trim()
    .min(3, 'Логин должен содержать минимум 3 символа')
    .max(64, 'Логин не должен превышать 64 символа'),
  password: z
    .string({ error: 'Укажите пароль' })
    .min(1, 'Пароль не может быть пустым')
    .max(128, 'Пароль не должен превышать 128 символов'),
  consentAccepted: z
    .boolean({ error: 'Согласие на обработку ПДн должно быть логическим значением' })
    .optional(),
});

export const loginResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  user: userPublicDtoSchema,
});

export const refreshRequestSchema = z.object({
  refreshToken: z
    .string({ error: 'Укажите токен обновления' })
    .trim()
    .min(10, 'Некорректный токен обновления'),
});

export const refreshResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
});

export const changePasswordRequestSchema = z
  .object({
    currentPassword: z
      .string({ error: 'Укажите текущий пароль' })
      .min(1, 'Текущий пароль не может быть пустым')
      .max(128, 'Пароль слишком длинный'),
    newPassword: z
      .string({ error: 'Укажите новый пароль' })
      .min(8, 'Новый пароль должен содержать минимум 8 символов')
      .max(128, 'Новый пароль не должен превышать 128 символов'),
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'Новый пароль должен отличаться от текущего',
    path: ['newPassword'],
  });

// === Студент ===

export const studentHomeworksQuerySchema = z.object({
  status: homeworkStudentStatusSchema.optional(),
  subjectId: coercedPositiveInt('Предмет').optional(),
});

export const studentScheduleQuerySchema = z.object({
  dayOfWeek: z.coerce
    .number({ error: 'День недели должен быть числом' })
    .int({ error: 'День недели должен быть целым числом' })
    .min(1, 'День недели должен быть от 1 (Понедельник)')
    .max(6, 'День недели должен быть до 6 (Суббота)')
    .optional(),
  weekType: scheduleWeekTypeSchema.optional(),
});

export const submitHomeworkRequestSchema = z.object({
  answerText: z
    .string({ error: 'Укажите текст ответа или ссылку на работу' })
    .trim()
    .min(1, 'Текст ответа не может быть пустым')
    .max(10000, 'Текст ответа не должен превышать 10 000 символов'),
});

export const studentHomeworkItemSchema = homeworkDtoSchema.extend({
  computedStatus: homeworkStudentStatusSchema,
  submission: submissionDtoSchema.nullable(),
});

export const studentDashboardCountsSchema = z.object({
  current: z.number().int().nonnegative(),
  overdue: z.number().int().nonnegative(),
  submitted: z.number().int().nonnegative(),
  graded: z.number().int().nonnegative(),
  rejected: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
});

export const studentDashboardResponseSchema = z.object({
  todayDayOfWeek: z.number().int().min(1).max(7),
  currentWeekType: z.enum(['upper', 'lower']),
  todaySchedule: z.array(scheduleItemDtoSchema),
  homeworkCounts: studentDashboardCountsSchema,
  averageGrade: z.number().nullable(),
  unreadNotificationsCount: z.number().int().nonnegative(),
});

export const studentNotificationsResponseSchema = z.object({
  items: z.array(notificationDtoSchema),
  unreadCount: z.number().int().nonnegative(),
});

// === Преподаватель ===

export const teacherMetaResponseSchema = z.object({
  groups: z.array(groupDtoSchema),
  subjects: z.array(subjectDtoSchema),
});

export const teacherHomeworksQuerySchema = z.object({
  groupId: coercedPositiveInt('Группа').optional(),
  subjectId: coercedPositiveInt('Предмет').optional(),
});

export const createHomeworkRequestSchema = z.object({
  groupId: positiveInt('Группа'),
  subjectId: positiveInt('Предмет'),
  title: z
    .string({ error: 'Укажите тему домашнего задания' })
    .trim()
    .min(3, 'Название задания должно содержать минимум 3 символа')
    .max(200, 'Название задания не должно превышать 200 символов'),
  description: z
    .string({ error: 'Укажите описание домашнего задания' })
    .trim()
    .min(3, 'Описание задания должно содержать минимум 3 символа')
    .max(10000, 'Описание задания не должно превышать 10 000 символов'),
  attachmentNote: z
    .string({ error: 'Примечание к материалам должно быть строкой' })
    .trim()
    .max(2000, 'Примечание не должно превышать 2000 символов')
    .nullable()
    .optional(),
  dueAt: isoDateTimeSchema,
});

export const updateHomeworkRequestSchema = createHomeworkRequestSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Необходимо указать хотя бы одно поле для обновления домашнего задания',
  });

export const teacherHomeworkItemSchema = homeworkDtoSchema.extend({
  totalStudents: z.number().int().nonnegative(),
  submittedCount: z.number().int().nonnegative(),
  gradedCount: z.number().int().nonnegative(),
  rejectedCount: z.number().int().nonnegative(),
});

export const homeworkSubmissionMatrixItemSchema = z.object({
  studentId: z.number().int().positive(),
  studentFullName: z.string(),
  studentLogin: z.string(),
  computedStatus: homeworkStudentStatusSchema,
  submission: submissionDtoSchema.nullable(),
});

export const homeworkSubmissionsResponseSchema = z.object({
  homework: homeworkDtoSchema,
  students: z.array(homeworkSubmissionMatrixItemSchema),
});

export const gradeSubmissionRequestSchema = z
  .object({
    status: z.enum(['graded', 'rejected'], {
      error: 'Статус проверки должен быть graded (Проверено) или rejected (На доработке)',
    }),
    grade5Scale: grade5ScaleSchema.nullable().optional(),
    teacherComment: z
      .string({ error: 'Комментарий преподавателя должен быть строкой' })
      .trim()
      .max(2000, 'Комментарий преподавателя не должен превышать 2000 символов')
      .nullable()
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.status === 'graded' && data.grade5Scale == null) {
      ctx.addIssue({
        code: 'custom',
        path: ['grade5Scale'],
        message: 'Для статуса «Проверено» необходимо выставить оценку от 2 до 5',
      });
    }
    if (data.status === 'rejected' && data.grade5Scale != null) {
      ctx.addIssue({
        code: 'custom',
        path: ['grade5Scale'],
        message: 'При возврате на доработку оценка не выставляется (укажите null или не передавайте поле)',
      });
    }
  });

export const teacherScheduleQuerySchema = z.object({
  groupId: coercedPositiveInt('Группа').optional(),
  dayOfWeek: z.coerce
    .number({ error: 'День недели должен быть числом' })
    .int({ error: 'День недели должен быть целым числом' })
    .min(1, 'День недели должен быть от 1 (Понедельник)')
    .max(6, 'День недели должен быть до 6 (Суббота)')
    .optional(),
  weekType: scheduleWeekTypeSchema.optional(),
});

const scheduleBaseObject = z.object({
  groupId: positiveInt('Группа'),
  subjectId: positiveInt('Предмет'),
  teacherId: positiveInt('Преподаватель').optional(),
  dayOfWeek: dayOfWeekSchema,
  weekType: scheduleWeekTypeSchema.default('both'),
  pairNumber: pairNumberSchema,
  startTime: timeHHMMSchema,
  endTime: timeHHMMSchema,
  room: z
    .string({ error: 'Укажите аудиторию' })
    .trim()
    .min(1, 'Аудитория не может быть пустой')
    .max(64, 'Название аудитории не должно превышать 64 символа'),
});

export const createScheduleItemRequestSchema = scheduleBaseObject.refine(
  (data) => data.endTime > data.startTime,
  {
    message: 'Время окончания пары должно быть позже времени начала',
    path: ['endTime'],
  },
);

export const updateScheduleItemRequestSchema = scheduleBaseObject
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Необходимо указать хотя бы одно поле для обновления расписания',
  })
  .refine(
    (data) => {
      if (data.startTime && data.endTime) {
        return data.endTime > data.startTime;
      }
      return true;
    },
    {
      message: 'Время окончания пары должно быть позже времени начала',
      path: ['endTime'],
    },
  );

// === Администратор ===

export const createGroupRequestSchema = z.object({
  name: z
    .string({ error: 'Укажите название учебной группы' })
    .trim()
    .min(2, 'Название группы должно содержать минимум 2 символа')
    .max(32, 'Название группы не должно превышать 32 символа'),
  course: z
    .number({ error: 'Укажите номер курса' })
    .int({ error: 'Курс должен быть целым числом' })
    .min(1, 'Курс должен быть от 1')
    .max(6, 'Курс должен быть до 6'),
  curatorId: positiveInt('Куратор').nullable().optional(),
});

export const createSubjectRequestSchema = z.object({
  name: z
    .string({ error: 'Укажите название предмета' })
    .trim()
    .min(2, 'Название предмета должно содержать минимум 2 символа')
    .max(120, 'Название предмета не должно превышать 120 символов'),
  teacherId: positiveInt('Преподаватель'),
});

export const adminUsersQuerySchema = z.object({
  role: userRoleSchema.optional(),
  groupId: coercedPositiveInt('Группа').optional(),
});

export const createUserRequestSchema = z
  .object({
    login: z
      .string({ error: 'Укажите логин пользователя' })
      .trim()
      .min(3, 'Логин должен содержать минимум 3 символа')
      .max(64, 'Логин не должен превышать 64 символа')
      .regex(
        /^[a-zA-Z0-9._-]+$/,
        'Логин может содержать только латинские буквы, цифры, точки, дефисы и подчёркивания',
      ),
    fullName: z
      .string({ error: 'Укажите ФИО пользователя' })
      .trim()
      .min(3, 'ФИО должно содержать минимум 3 символа')
      .max(150, 'ФИО не должно превышать 150 символов'),
    role: userRoleSchema,
    groupId: positiveInt('Группа').nullable().optional(),
    password: z
      .string({ error: 'Пароль должен быть строкой' })
      .min(8, 'Пароль должен содержать минимум 8 символов')
      .max(128, 'Пароль не должен превышать 128 символов')
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'student' && data.groupId == null) {
      ctx.addIssue({
        code: 'custom',
        path: ['groupId'],
        message: 'Для учётной записи студента необходимо указать учебную группу',
      });
    }
    if (data.role !== 'student' && data.groupId != null) {
      ctx.addIssue({
        code: 'custom',
        path: ['groupId'],
        message: 'Учебная группа может быть назначена только студенту',
      });
    }
  });

export const createUserResponseSchema = z.object({
  user: userPublicDtoSchema,
  generatedPassword: z.string().nullable(),
});

// === Массовый импорт студентов (CSV) ===

export const importStudentsCsvRowSchema = z.object({
  fullName: z
    .string({ error: 'Укажите ФИО студента' })
    .trim()
    .min(3, 'ФИО студента должно содержать минимум 3 символа')
    .max(150, 'ФИО студента не должно превышать 150 символов'),
  login: z
    .string({ error: 'Укажите логин студента' })
    .trim()
    .min(3, 'Логин должен содержать минимум 3 символа')
    .max(64, 'Логин не должен превышать 64 символа')
    .regex(
      /^[a-zA-Z0-9._-]+$/,
      'Логин может содержать только латинские буквы, цифры, точки, дефисы и подчёркивания',
    ),
  groupName: z
    .string({ error: 'Укажите название учебной группы' })
    .trim()
    .min(2, 'Название группы должно содержать минимум 2 символа')
    .max(32, 'Название группы не должно превышать 32 символа'),
});

export const importStudentsRequestSchema = z.object({
  rows: z
    .array(importStudentsCsvRowSchema, { error: 'Передайте список студентов для импорта' })
    .min(1, 'Список для импорта должен содержать хотя бы одного студента')
    .max(200, 'За один раз можно импортировать не более 200 студентов'),
});

export const importedStudentCredentialSchema = z.object({
  id: z.number().int().positive(),
  fullName: z.string(),
  login: z.string(),
  groupName: z.string(),
  generatedPassword: z.string(),
});

export const importStudentsResponseSchema = z.object({
  createdCount: z.number().int().nonnegative(),
  students: z.array(importedStudentCredentialSchema),
});

// === Самостоятельная регистрация студентов ===

export const publicGroupOptionSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
});

export const registerStudentRequestSchema = z.object({
  fullName: z
    .string({ error: 'Укажите ваше ФИО' })
    .trim()
    .min(3, 'ФИО должно содержать минимум 3 символа')
    .max(150, 'ФИО не должно превышать 150 символов'),
  login: z
    .string({ error: 'Укажите желаемый логин' })
    .trim()
    .min(3, 'Логин должен содержать минимум 3 символа')
    .max(64, 'Логин не должен превышать 64 символа')
    .regex(
      /^[a-zA-Z0-9._-]+$/,
      'Логин может содержать только латинские буквы, цифры, точки, дефисы и подчёркивания',
    ),
  password: z
    .string({ error: 'Укажите пароль' })
    .min(8, 'Пароль должен содержать минимум 8 символов')
    .max(128, 'Пароль не должен превышать 128 символов'),
  groupId: positiveInt('Учебная группа'),
  consentAccepted: z.literal(true, {
    error: 'Для регистрации необходимо принять согласие на обработку персональных данных',
  }),
});

export const registerStudentResponseSchema = z.object({
  message: z.string(),
  user: userPublicDtoSchema,
});

export const pendingRegistrationItemSchema = z.object({
  id: z.number().int().positive(),
  login: z.string(),
  fullName: z.string(),
  groupId: z.number().int().positive().nullable(),
  groupName: z.string().nullable(),
  approvalStatus: userApprovalStatusSchema,
  createdAt: z.string(),
});

export const teacherRegistrationsResponseSchema = z.object({
  pendingCount: z.number().int().nonnegative(),
  items: z.array(pendingRegistrationItemSchema),
});

export const registrationDecisionRequestSchema = z.object({
  decision: z.enum(['approved', 'rejected'], {
    error: 'Укажите корректное решение по заявке (одобрить или отклонить)',
  }),
});

export const registrationDecisionResponseSchema = z.object({
  message: z.string(),
  user: userPublicDtoSchema,
});
