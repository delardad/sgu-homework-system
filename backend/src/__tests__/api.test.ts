import { PGlite } from '@electric-sql/pglite';
import type {
  ChangePasswordResponseDto,
  CreateUserResponseDto,
  GroupDto,
  HomeworkDto,
  HomeworkSubmissionsResponseDto,
  ImportStudentsResponseDto,
  LoginResponseDto,
  PublicGroupOptionDto,
  RefreshResponseDto,
  RegisterStudentResponseDto,
  RegistrationDecisionResponseDto,
  ScheduleItemDto,
  StudentDashboardDto,
  StudentNotificationsResponseDto,
  SubjectDto,
  SubmissionDto,
  TeacherMetaDto,
  TeacherRegistrationsResponseDto,
} from '@sgu-homework/shared';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { buildApp, isCorsOriginAllowed } from '../app.js';
import { parseEnv, type AppEnv } from '../config/env.js';
import type { AppDb } from '../db/index.js';
import * as schema from '../db/schema.js';
import { seedDatabase } from '../db/seed.js';
import type {
  NotificationChannel,
  NotificationPayload,
} from '../services/notifications.js';

function createTestEnv(overrides: Partial<AppEnv> = {}): AppEnv {
  return {
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: 4000,
    DATABASE_MODE: 'pglite',
    DATABASE_URL: 'postgresql://localhost:5432/test_db',
    PGLITE_DATA_DIR: '.data/pglite',
    JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
    JWT_ACCESS_EXPIRES_IN: '15m',
    JWT_REFRESH_EXPIRES_IN: '7d',
    CORS_ORIGINS: ['http://localhost:3000', 'http://localhost:5173'],
    RATE_LIMIT_LOGIN_MAX: 50,
    RATE_LIMIT_LOGIN_WINDOW_MS: 60000,
    ...overrides,
  };
}

class SpyNotificationChannel implements NotificationChannel {
  readonly channelName = 'spy_v2_channel';
  readonly sentBatches: NotificationPayload[][] = [];

  async sendBatch(items: NotificationPayload[]): Promise<void> {
    this.sentBatches.push(items);
  }
}

describe('Backend REST API (PGlite + Drizzle + Fastify · группа 25-КИС-1)', () => {
  let client: PGlite;
  let db: AppDb;
  let spyChannel: SpyNotificationChannel;
  let app: Awaited<ReturnType<typeof buildApp>>;

  before(async () => {
    client = new PGlite();
    db = drizzle(client, { schema }) as unknown as AppDb;

    const migrationsFolder = path.resolve(import.meta.dirname, '../../drizzle');
    await migrate(drizzle(client, { schema }), { migrationsFolder });

    const seedRes = await seedDatabase(db);
    assert.equal(seedRes.skipped, false);
    assert.equal(seedRes.groupsCreated, 1);
    assert.equal(seedRes.usersCreated, 31);
    assert.equal(seedRes.subjectsCreated, 8);
    assert.equal(seedRes.scheduleItemsCreated, 16);
    assert.equal(seedRes.homeworksCreated, 4);
    assert.equal(seedRes.submissionsCreated, 6);
    assert.equal(seedRes.notificationsCreated, 34);

    // Идемпотентность seed
    const secondSeed = await seedDatabase(db);
    assert.equal(secondSeed.skipped, true);

    spyChannel = new SpyNotificationChannel();
    app = await buildApp({
      db,
      env: createTestEnv(),
      extraNotificationChannels: [spyChannel],
    });
    await app.ready();
  });

  after(async () => {
    await app.close();
    await client.close();
  });

  it('валидирует переменные окружения через Zod на русском языке', () => {
    assert.throws(
      () =>
        parseEnv({
          DATABASE_URL: 'invalid-url',
          JWT_ACCESS_SECRET: 'short',
          JWT_REFRESH_SECRET: 'short',
        }),
      /Ошибка конфигурации переменных окружения/,
    );
  });

  it('проверяет /api/v1/health, /docs, /docs/openapi.yaml и отсутствие удалённых модулей', async () => {
    const healthRes = await app.inject({ method: 'GET', url: '/api/v1/health' });
    assert.equal(healthRes.statusCode, 200);
    assert.equal(healthRes.json().status, 'ok');

    const docsHtmlRes = await app.inject({ method: 'GET', url: '/docs' });
    assert.equal(docsHtmlRes.statusCode, 200);

    const yamlRes = await app.inject({ method: 'GET', url: '/docs/openapi.yaml' });
    assert.equal(yamlRes.statusCode, 200);
    assert.match(yamlRes.body, /\/api\/v1\/auth\/login/);
    assert.match(yamlRes.body, /\/api\/v1\/auth\/register/);
    assert.match(yamlRes.body, /\/api\/v1\/student\/homeworks/);
    assert.match(yamlRes.body, /\/api\/v1\/teacher\/registrations/);

    // Удалённые модули должны отсутствовать (404)
    for (const removedPath of [
      '/api/v1/student/grades',
      '/api/v1/student/announcements',
      '/api/v1/student/rating',
      '/api/v1/teacher/announcements',
      '/api/v1/auth/preferences',
    ]) {
      const res = await app.inject({ method: 'GET', url: removedPath });
      assert.equal(res.statusCode, 404);
    }
  });

  it('проверяет CORS для разрешённых портов, Vercel и Capacitor-источников и блокирует сторонние домены', async () => {
    const defaultEnv = parseEnv({
      JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
      JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
    });
    assert.ok(defaultEnv.CORS_ORIGINS.includes('capacitor://localhost'));
    assert.ok(defaultEnv.CORS_ORIGINS.includes('https://localhost'));
    assert.ok(defaultEnv.CORS_ORIGINS.includes('https://*.vercel.app'));
    assert.equal(defaultEnv.ALLOW_DEMO_SEED, false);

    assert.equal(
      isCorsOriginAllowed('https://uetk-teacher.vercel.app', defaultEnv.CORS_ORIGINS),
      true,
    );
    assert.equal(
      isCorsOriginAllowed('https://uetk-student-git-main.vercel.app', defaultEnv.CORS_ORIGINS),
      true,
    );
    assert.equal(
      isCorsOriginAllowed('http://insecure.vercel.app', defaultEnv.CORS_ORIGINS),
      false,
    );
    assert.equal(
      isCorsOriginAllowed('https://vercel.app.attacker.com', defaultEnv.CORS_ORIGINS),
      false,
    );
    assert.equal(
      isCorsOriginAllowed('https://vercel.app', defaultEnv.CORS_ORIGINS),
      false,
    );

    const allowedRes = await app.inject({
      method: 'OPTIONS',
      url: '/api/v1/health',
      headers: {
        origin: 'http://localhost:5173',
        'access-control-request-method': 'GET',
      },
    });
    assert.equal(allowedRes.headers['access-control-allow-origin'], 'http://localhost:5173');

    const vercelApp = await buildApp({
      db,
      env: createTestEnv({
        CORS_ORIGINS: ['https://*.vercel.app'],
      }),
    });
    await vercelApp.ready();
    try {
      const vercelAllowed = await vercelApp.inject({
        method: 'OPTIONS',
        url: '/api/v1/health',
        headers: {
          origin: 'https://uetk-portal-demo.vercel.app',
          'access-control-request-method': 'GET',
        },
      });
      assert.equal(
        vercelAllowed.headers['access-control-allow-origin'],
        'https://uetk-portal-demo.vercel.app',
      );
    } finally {
      await vercelApp.close();
    }

    const deniedRes = await app.inject({
      method: 'OPTIONS',
      url: '/api/v1/health',
      headers: {
        origin: 'https://evil.example.com',
        'access-control-request-method': 'GET',
      },
    });
    assert.equal(deniedRes.headers['access-control-allow-origin'], undefined);
  });

  it('требует согласие 152-ФЗ при первом входе, блокирует неверный пароль и ограничивает rate-limit', async () => {
    const adminLoginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: {
        login: 'admin',
        password: process.env.SEED_ADMIN_PASSWORD || 'Admin123!',
      },
    });
    const adminAuth = adminLoginRes.json() as LoginResponseDto;

    const groupsRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/groups',
      headers: { authorization: `Bearer ${adminAuth.accessToken}` },
    });
    const kis1 = (groupsRes.json() as GroupDto[]).find((g) => g.name === '25-КИС-1')!;
    assert.equal(kis1.curatorName, 'Скоробогатова Лия Геннадьевна');

    const createdRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/users',
      headers: { authorization: `Bearer ${adminAuth.accessToken}` },
      payload: {
        login: 'consent_check_user',
        fullName: 'Проверка Согласия Тест',
        role: 'student',
        groupId: kis1.id,
        password: 'ConsentPass123!',
      },
    });
    assert.equal(createdRes.statusCode, 201);

    const noConsentRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: {
        login: 'consent_check_user',
        password: 'ConsentPass123!',
      },
    });
    assert.equal(noConsentRes.statusCode, 400);
    assert.match(noConsentRes.json().message, /согласие на обработку персональных данных/);

    const withConsentRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: {
        login: 'consent_check_user',
        password: 'ConsentPass123!',
        consentAccepted: true,
      },
    });
    assert.equal(withConsentRes.statusCode, 200);
    const consentData = withConsentRes.json() as LoginResponseDto;
    assert.ok(consentData.user.consentAcceptedAt);
    assert.equal(consentData.user.curatorName, 'Скоробогатова Лия Геннадьевна');

    const badPassRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { login: 'delar', password: 'WrongPassword!' },
    });
    assert.equal(badPassRes.statusCode, 401);
    assert.equal(badPassRes.json().message, 'Неверный логин или пароль');

    const strictApp = await buildApp({
      db,
      env: createTestEnv({ RATE_LIMIT_LOGIN_MAX: 2, RATE_LIMIT_LOGIN_WINDOW_MS: 60000 }),
    });
    await strictApp.ready();
    try {
      for (let i = 0; i < 2; i += 1) {
        await strictApp.inject({
          method: 'POST',
          url: '/api/v1/auth/login',
          payload: { login: 'delar', password: 'Wrong' },
        });
      }
      const rateLimitedRes = await strictApp.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { login: 'delar', password: 'Wrong' },
      });
      assert.equal(rateLimitedRes.statusCode, 429);
      assert.match(rateLimitedRes.json().message, /Превышено допустимое число попыток/);
    } finally {
      await strictApp.close();
    }
  });

  it('полный сценарий для 25-КИС-1: вход delar и skorobogatova, ДЗ, сдача, проверка, колокольчик и расписание с неделями', async () => {
    const studentLoginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: {
        login: 'delar',
        password: process.env.SEED_STUDENT_PASSWORD || 'Student123!',
      },
    });
    assert.equal(studentLoginRes.statusCode, 200);
    const studentAuth = studentLoginRes.json() as LoginResponseDto;
    assert.equal(studentAuth.user.fullName, 'Дронов Дмитрий Игоревич');
    assert.equal(studentAuth.user.role, 'student');
    assert.equal(studentAuth.user.groupName, '25-КИС-1');
    assert.equal(studentAuth.user.curatorName, 'Скоробогатова Лия Геннадьевна');
    assert.equal('passwordHash' in (studentAuth.user as unknown as Record<string, unknown>), false);

    // Refresh token + /auth/me
    const refreshRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: studentAuth.refreshToken },
    });
    assert.equal(refreshRes.statusCode, 200);
    const refreshed = refreshRes.json() as RefreshResponseDto;

    const meRes = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { authorization: `Bearer ${refreshed.accessToken}` },
    });
    assert.equal(meRes.statusCode, 200);
    assert.equal(meRes.json().login, 'delar');
    assert.equal(meRes.json().curatorName, 'Скоробогатова Лия Геннадьевна');

    // Реальное расписание 25-КИС-1: среда имеет разные 4-е пары для верхней и нижней недели, пятница пуста
    const [upperSchedRes, lowerSchedRes] = await Promise.all([
      app.inject({
        method: 'GET',
        url: '/api/v1/student/schedule?dayOfWeek=3&weekType=upper',
        headers: { authorization: `Bearer ${studentAuth.accessToken}` },
      }),
      app.inject({
        method: 'GET',
        url: '/api/v1/student/schedule?dayOfWeek=3&weekType=lower',
        headers: { authorization: `Bearer ${studentAuth.accessToken}` },
      }),
    ]);
    assert.equal(upperSchedRes.statusCode, 200);
    assert.equal(lowerSchedRes.statusCode, 200);
    const upperPair4 = (upperSchedRes.json() as ScheduleItemDto[]).find((p) => p.pairNumber === 4);
    const lowerPair4 = (lowerSchedRes.json() as ScheduleItemDto[]).find((p) => p.pairNumber === 4);
    assert.equal(upperPair4?.subjectName, 'Архитектура аппаратных средств');
    assert.equal(lowerPair4?.subjectName, 'Основы проектирования баз данных');

    const fridaySchedRes = await app.inject({
      method: 'GET',
      url: '/api/v1/student/schedule?dayOfWeek=5',
      headers: { authorization: `Bearer ${studentAuth.accessToken}` },
    });
    assert.equal((fridaySchedRes.json() as ScheduleItemDto[]).length, 0);

    // RBAC: студент не может зайти в teacher или admin маршруты
    const forbiddenRes = await app.inject({
      method: 'GET',
      url: '/api/v1/teacher/meta',
      headers: { authorization: `Bearer ${studentAuth.accessToken}` },
    });
    assert.equal(forbiddenRes.statusCode, 403);

    // Логин преподавателя-куратора skorobogatova
    const teacherLoginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: {
        login: 'skorobogatova',
        password: process.env.SEED_TEACHER_PASSWORD || 'Teacher123!',
      },
    });
    assert.equal(teacherLoginRes.statusCode, 200);
    const teacherAuth = teacherLoginRes.json() as LoginResponseDto;

    const metaRes = await app.inject({
      method: 'GET',
      url: '/api/v1/teacher/meta',
      headers: { authorization: `Bearer ${teacherAuth.accessToken}` },
    });
    const meta = metaRes.json() as TeacherMetaDto;
    const kis1 = meta.groups.find((g) => g.name === '25-КИС-1')!;
    const dbSubject = meta.subjects.find(
      (s) => s.name === 'Основы проектирования баз данных',
    )!;

    // Куратор создаёт новое ДЗ -> уведомление в колокольчик студентам
    const dueFuture = new Date(Date.now() + 5 * 86400_000).toISOString();
    const createHwRes = await app.inject({
      method: 'POST',
      url: '/api/v1/teacher/homeworks',
      headers: { authorization: `Bearer ${teacherAuth.accessToken}` },
      payload: {
        groupId: kis1.id,
        subjectId: dbSubject.id,
        title: 'Нормализация таблиц базы данных до 3НФ',
        description: 'Привести отношение «Ведомость группы» к третьей нормальной форме.',
        attachmentNote: 'Методические указания в ауд. 201/1',
        dueAt: dueFuture,
      },
    });
    assert.equal(createHwRes.statusCode, 201);
    const createdHw = createHwRes.json() as HomeworkDto;
    assert.ok(spyChannel.sentBatches.some((b) => b.some((n) => n.type === 'new_homework')));

    const notifRes1 = await app.inject({
      method: 'GET',
      url: '/api/v1/student/notifications',
      headers: { authorization: `Bearer ${studentAuth.accessToken}` },
    });
    const notifData1 = notifRes1.json() as StudentNotificationsResponseDto;
    assert.equal(notifData1.unreadCount, 3);
    assert.ok(
      notifData1.items.some(
        (n) => n.type === 'new_homework' && n.relatedHomeworkId === createdHw.id,
      ),
    );

    // Студент отправляет решение и получает оценку 5
    const submitRes = await app.inject({
      method: 'POST',
      url: `/api/v1/student/homeworks/${createdHw.id}/submit`,
      headers: { authorization: `Bearer ${studentAuth.accessToken}` },
      payload: { answerText: 'ER-схема и DDL-скрипт прикреплены.' },
    });
    assert.equal(submitRes.statusCode, 200);
    const createdSubmission = submitRes.json() as SubmissionDto;

    const matrixRes = await app.inject({
      method: 'GET',
      url: `/api/v1/teacher/homeworks/${createdHw.id}/submissions`,
      headers: { authorization: `Bearer ${teacherAuth.accessToken}` },
    });
    const matrix = matrixRes.json() as HomeworkSubmissionsResponseDto;
    assert.ok(matrix.students.length >= 29);

    const gradeRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/teacher/submissions/${createdSubmission.id}/grade`,
      headers: { authorization: `Bearer ${teacherAuth.accessToken}` },
      payload: {
        status: 'graded',
        grade5Scale: 5,
        teacherComment: 'Все функциональные зависимости выявлены верно.',
      },
    });
    assert.equal(gradeRes.statusCode, 200);

    // Повторная отправка оценённой работы запрещена (409)
    const resubmitGraded = await app.inject({
      method: 'POST',
      url: `/api/v1/student/homeworks/${createdHw.id}/submit`,
      headers: { authorization: `Bearer ${studentAuth.accessToken}` },
      payload: { answerText: 'Попытка перезаписать' },
    });
    assert.equal(resubmitGraded.statusCode, 409);

    // Преподаватель добавляет 7-ю пару (18:20–19:50) -> уведомление группе
    const addScheduleRes = await app.inject({
      method: 'POST',
      url: '/api/v1/teacher/schedule',
      headers: { authorization: `Bearer ${teacherAuth.accessToken}` },
      payload: {
        groupId: kis1.id,
        subjectId: dbSubject.id,
        dayOfWeek: 5,
        weekType: 'upper',
        pairNumber: 7,
        startTime: '18:20',
        endTime: '19:50',
        room: 'ауд. 201/1',
      },
    });
    assert.equal(addScheduleRes.statusCode, 201);
    const addedPair = addScheduleRes.json() as ScheduleItemDto;
    assert.equal(addedPair.pairNumber, 7);
    assert.equal(addedPair.weekType, 'upper');

    // Повторное добавление на тот же слот и тип недели (или 'both') запрещено (409)
    const conflictBothRes = await app.inject({
      method: 'POST',
      url: '/api/v1/teacher/schedule',
      headers: { authorization: `Bearer ${teacherAuth.accessToken}` },
      payload: {
        groupId: kis1.id,
        subjectId: dbSubject.id,
        dayOfWeek: 5,
        weekType: 'both',
        pairNumber: 7,
        startTime: '18:20',
        endTime: '19:50',
        room: 'ауд. 201/1',
      },
    });
    assert.equal(conflictBothRes.statusCode, 409);

    // Удаляем добавленную тестовую пару, чтобы пятница оставалась днём самоподготовки
    const cleanupSchedRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/teacher/schedule/${addedPair.id}`,
      headers: { authorization: `Bearer ${teacherAuth.accessToken}` },
    });
    assert.equal(cleanupSchedRes.statusCode, 200);

    const dashboardRes = await app.inject({
      method: 'GET',
      url: '/api/v1/student/dashboard',
      headers: { authorization: `Bearer ${studentAuth.accessToken}` },
    });
    const dashboard = dashboardRes.json() as StudentDashboardDto;
    assert.equal(dashboard.averageGrade, 5);
    assert.ok(dashboard.unreadNotificationsCount >= 3);

    const readAllRes = await app.inject({
      method: 'POST',
      url: '/api/v1/student/notifications/read-all',
      headers: { authorization: `Bearer ${studentAuth.accessToken}` },
    });
    assert.equal(readAllRes.statusCode, 200);
  });

  it('строго соблюдает RBAC, защиту от IDOR и возвращает русские ошибки при некорректных JSON-данных', async () => {
    const [adminLogin, teacherLogin, delarLogin] = await Promise.all([
      app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { login: 'admin', password: process.env.SEED_ADMIN_PASSWORD || 'Admin123!' },
      }),
      app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: {
          login: 'skorobogatova',
          password: process.env.SEED_TEACHER_PASSWORD || 'Teacher123!',
        },
      }),
      app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { login: 'delar', password: process.env.SEED_STUDENT_PASSWORD || 'Student123!' },
      }),
    ]);

    const adminAuth = adminLogin.json() as LoginResponseDto;
    const tAuth = teacherLogin.json() as LoginResponseDto;
    const sDelar = delarLogin.json() as LoginResponseDto;

    // 1. RBAC: студент и преподаватель не имеют доступа к /api/v1/admin/*
    assert.equal(
      (
        await app.inject({
          method: 'GET',
          url: '/api/v1/admin/users',
          headers: { authorization: `Bearer ${sDelar.accessToken}` },
        })
      ).statusCode,
      403,
    );
    assert.equal(
      (
        await app.inject({
          method: 'GET',
          url: '/api/v1/admin/users',
          headers: { authorization: `Bearer ${tAuth.accessToken}` },
        })
      ).statusCode,
      403,
    );

    // 2. IDOR: создаём изолированную группу 25-ТЕСТ-IDOR с ДЗ; delar не имеет к ней доступа (404)
    const testGroup = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/admin/groups',
        headers: { authorization: `Bearer ${adminAuth.accessToken}` },
        payload: { name: '25-ТЕСТ-IDOR', course: 2, curatorId: tAuth.user.id },
      })
    ).json() as GroupDto;
    assert.equal(testGroup.curatorName, 'Скоробогатова Лия Геннадьевна');

    const meta = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/teacher/meta',
        headers: { authorization: `Bearer ${tAuth.accessToken}` },
      })
    ).json() as TeacherMetaDto;

    const foreignHw = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/teacher/homeworks',
        headers: { authorization: `Bearer ${tAuth.accessToken}` },
        payload: {
          groupId: testGroup.id,
          subjectId: meta.subjects[0]!.id,
          title: 'Закрытое задание чужой группы',
          description: 'Не должно быть видно студенту другой группы.',
          dueAt: new Date(Date.now() + 86400_000).toISOString(),
        },
      })
    ).json() as HomeworkDto;

    const crossView = await app.inject({
      method: 'GET',
      url: `/api/v1/student/homeworks/${foreignHw.id}`,
      headers: { authorization: `Bearer ${sDelar.accessToken}` },
    });
    assert.equal(crossView.statusCode, 404);

    const crossSubmit = await app.inject({
      method: 'POST',
      url: `/api/v1/student/homeworks/${foreignHw.id}/submit`,
      headers: { authorization: `Bearer ${sDelar.accessToken}` },
      payload: { answerText: 'Попытка доступа IDOR' },
    });
    assert.equal(crossSubmit.statusCode, 404);

    // 3. IDOR: студент abdulaev_a не может отметить чужое уведомление delar
    const abdulaevAuth = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: {
          login: 'abdulaev_a',
          password: process.env.SEED_STUDENT_PASSWORD || 'Student123!',
        },
      })
    ).json() as LoginResponseDto;

    const delarNotifs = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/student/notifications',
        headers: { authorization: `Bearer ${sDelar.accessToken}` },
      })
    ).json() as StudentNotificationsResponseDto;
    assert.ok(delarNotifs.items.length >= 1);

    const crossNotifRes = await app.inject({
      method: 'POST',
      url: `/api/v1/student/notifications/${delarNotifs.items[0]!.id}/read`,
      headers: { authorization: `Bearer ${abdulaevAuth.accessToken}` },
    });
    assert.equal(crossNotifRes.statusCode, 404);

    // 4. 168-ФЗ: при передаче [] вместо {} ошибка на русском языке
    const malformedBodyRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: [],
    });
    assert.equal(malformedBodyRes.statusCode, 400);
    assert.match(malformedBodyRes.json().message, /[А-Яа-яЁё]/);
    assert.equal(/[A-Za-z]{4,}/.test(malformedBodyRes.json().message), false);
  });

  it('поддерживает выход с отзывом токенов (tokenVersion) и отзывает старые токены при смене пароля', async () => {
    const adminAuth = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { login: 'admin', password: process.env.SEED_ADMIN_PASSWORD || 'Admin123!' },
      })
    ).json() as LoginResponseDto;

    const groupsList = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/admin/groups',
        headers: { authorization: `Bearer ${adminAuth.accessToken}` },
      })
    ).json() as GroupDto[];
    const kis1 = groupsList.find((g) => g.name === '25-КИС-1')!;

    const createdUser = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/admin/users',
        headers: { authorization: `Bearer ${adminAuth.accessToken}` },
        payload: {
          login: 'token_check_student',
          fullName: 'Тестов Токен Сессиевич',
          role: 'student',
          groupId: kis1.id,
        },
      })
    ).json() as CreateUserResponseDto;
    const initialPassword = createdUser.generatedPassword!;

    const session1 = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: {
          login: 'token_check_student',
          password: initialPassword,
          consentAccepted: true,
        },
      })
    ).json() as LoginResponseDto;

    const logoutRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: { authorization: `Bearer ${session1.accessToken}` },
    });
    assert.equal(logoutRes.statusCode, 200);

    assert.equal(
      (
        await app.inject({
          method: 'GET',
          url: '/api/v1/auth/me',
          headers: { authorization: `Bearer ${session1.accessToken}` },
        })
      ).statusCode,
      401,
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/api/v1/auth/refresh',
          payload: { refreshToken: session1.refreshToken },
        })
      ).statusCode,
      401,
    );

    const session2 = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { login: 'token_check_student', password: initialPassword },
      })
    ).json() as LoginResponseDto;

    const changePwdRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/change-password',
      headers: { authorization: `Bearer ${session2.accessToken}` },
      payload: {
        currentPassword: initialPassword,
        newPassword: 'NewStrongPassword123!',
      },
    });
    assert.equal(changePwdRes.statusCode, 200);
    const changed = changePwdRes.json() as ChangePasswordResponseDto;

    assert.equal(
      (
        await app.inject({
          method: 'GET',
          url: '/api/v1/auth/me',
          headers: { authorization: `Bearer ${session2.accessToken}` },
        })
      ).statusCode,
      401,
    );
    assert.equal(
      (
        await app.inject({
          method: 'GET',
          url: '/api/v1/auth/me',
          headers: { authorization: `Bearer ${changed.accessToken}` },
        })
      ).statusCode,
      200,
    );
  });

  it('запрещает преподавателю менять преподавателя или чужой предмет в PATCH /api/v1/teacher/schedule/:id', async () => {
    const [adminRes, t1Res] = await Promise.all([
      app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { login: 'admin', password: process.env.SEED_ADMIN_PASSWORD || 'Admin123!' },
      }),
      app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: {
          login: 'skorobogatova',
          password: process.env.SEED_TEACHER_PASSWORD || 'Teacher123!',
        },
      }),
    ]);
    const adminAuth = adminRes.json() as LoginResponseDto;
    const t1Auth = t1Res.json() as LoginResponseDto;

    // Админ создаёт второго преподавателя и предмет для проверки RBAC-ограничения
    const secondTeacher = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/admin/users',
        headers: { authorization: `Bearer ${adminAuth.accessToken}` },
        payload: {
          login: 'second_rbac_teacher',
          fullName: 'Преподаватель Второй Тест',
          role: 'teacher',
          password: 'TeacherPass123!',
        },
      })
    ).json() as CreateUserResponseDto;

    const secondSubject = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/admin/subjects',
        headers: { authorization: `Bearer ${adminAuth.accessToken}` },
        payload: {
          name: 'Тестовая дисциплина второго преподавателя',
          teacherId: secondTeacher.user.id,
        },
      })
    ).json() as SubjectDto;

    const t1Meta = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/teacher/meta',
        headers: { authorization: `Bearer ${t1Auth.accessToken}` },
      })
    ).json() as TeacherMetaDto;
    const kis1 = t1Meta.groups.find((g) => g.name === '25-КИС-1')!;
    const t1Subject = t1Meta.subjects[0]!;

    const createdItem = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/teacher/schedule',
        headers: { authorization: `Bearer ${t1Auth.accessToken}` },
        payload: {
          groupId: kis1.id,
          subjectId: t1Subject.id,
          dayOfWeek: 6,
          weekType: 'upper',
          pairNumber: 7,
          startTime: '18:20',
          endTime: '19:50',
          room: 'ауд. 310/1',
        },
      })
    ).json() as ScheduleItemDto;

    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/api/v1/teacher/schedule/${createdItem.id}`,
          headers: { authorization: `Bearer ${t1Auth.accessToken}` },
          payload: { teacherId: secondTeacher.user.id },
        })
      ).statusCode,
      403,
    );

    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: `/api/v1/teacher/schedule/${createdItem.id}`,
          headers: { authorization: `Bearer ${t1Auth.accessToken}` },
          payload: { subjectId: secondSubject.id },
        })
      ).statusCode,
      403,
    );

    const adminReassignRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/teacher/schedule/${createdItem.id}`,
      headers: { authorization: `Bearer ${adminAuth.accessToken}` },
      payload: { subjectId: secondSubject.id, teacherId: secondTeacher.user.id },
    });
    assert.equal(adminReassignRes.statusCode, 200);

    await app.inject({
      method: 'DELETE',
      url: `/api/v1/teacher/schedule/${createdItem.id}`,
      headers: { authorization: `Bearer ${adminAuth.accessToken}` },
    });
  });

  it('самостоятельная регистрация -> блокировка входа до одобрения -> одобрение преподавателем -> успешный вход и CSV-импорт', async () => {
    const [adminRes, t1Res] = await Promise.all([
      app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { login: 'admin', password: process.env.SEED_ADMIN_PASSWORD || 'Admin123!' },
      }),
      app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: {
          login: 'skorobogatova',
          password: process.env.SEED_TEACHER_PASSWORD || 'Teacher123!',
        },
      }),
    ]);
    const adminAuth = adminRes.json() as LoginResponseDto;
    const t1Auth = t1Res.json() as LoginResponseDto;

    // 1. Публичный GET /api/v1/auth/groups отдаёт только id и name
    const publicGroupsRes = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/groups',
    });
    assert.equal(publicGroupsRes.statusCode, 200);
    const publicGroups = publicGroupsRes.json() as PublicGroupOptionDto[];
    const kis1Public = publicGroups.find((g) => g.name === '25-КИС-1')!;
    assert.deepEqual(Object.keys(kis1Public).sort(), ['id', 'name']);

    // 2. Самостоятельная регистрация требует consentAccepted: true
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/api/v1/auth/register',
          payload: {
            fullName: 'Без Согласия Тест',
            login: 'reg_no_consent',
            password: 'StudentPass123!',
            groupId: kis1Public.id,
            consentAccepted: false,
          },
        })
      ).statusCode,
      400,
    );

    const regApproveRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: {
        fullName: 'Новый Студент Одобряемый',
        login: 'reg_approved_student',
        password: 'StudentPass123!',
        groupId: kis1Public.id,
        consentAccepted: true,
      },
    });
    assert.equal(regApproveRes.statusCode, 201);
    const regUser = (regApproveRes.json() as RegisterStudentResponseDto).user;
    assert.equal(regUser.approvalStatus, 'pending');

    const regRejectRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: {
        fullName: 'Отклонённый Студент Тест',
        login: 'reg_rejected_student',
        password: 'StudentPass123!',
        groupId: kis1Public.id,
        consentAccepted: true,
      },
    });
    const rejectedUser = (regRejectRes.json() as RegisterStudentResponseDto).user;

    // 3. До одобрения вход заблокирован (403)
    const pendingLoginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: {
        login: 'reg_approved_student',
        password: 'StudentPass123!',
      },
    });
    assert.equal(pendingLoginRes.statusCode, 403);
    assert.equal(
      pendingLoginRes.json().message,
      'Ваша заявка на регистрацию находится на проверке у куратора',
    );

    // 4. Некуратор не видит чужую группу и получает 403 при попытке решения по заявке; куратор видит и решает
    const secondTeacherLogin = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: {
          login: 'second_rbac_teacher',
          password: 'TeacherPass123!',
          consentAccepted: true,
        },
      })
    ).json() as LoginResponseDto;

    const foreignPendingList = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/teacher/registrations',
        headers: { authorization: `Bearer ${secondTeacherLogin.accessToken}` },
      })
    ).json() as TeacherRegistrationsResponseDto;
    assert.equal(
      foreignPendingList.items.some((item) => item.id === regUser.id),
      false,
    );

    const foreignDecisionRes = await app.inject({
      method: 'POST',
      url: `/api/v1/teacher/registrations/${regUser.id}/decision`,
      headers: { authorization: `Bearer ${secondTeacherLogin.accessToken}` },
      payload: { decision: 'approved' },
    });
    assert.equal(foreignDecisionRes.statusCode, 403);

    // Одобренный/неподтверждённый статус: пока заявки pending/rejected, они не попадают в матрицу сдачи и уведомления
    const t1MetaForIsolation = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/teacher/meta',
        headers: { authorization: `Bearer ${t1Auth.accessToken}` },
      })
    ).json() as TeacherMetaDto;
    const tempHwForIsolation = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/teacher/homeworks',
        headers: { authorization: `Bearer ${t1Auth.accessToken}` },
        payload: {
          groupId: kis1Public.id,
          subjectId: t1MetaForIsolation.subjects[0]!.id,
          title: 'Проверка фильтрации одобренных и удаления уведомлений',
          description: 'Неподтверждённые студенты не должны попадать в ведомость.',
          dueAt: new Date(Date.now() + 86400_000).toISOString(),
        },
      })
    ).json() as HomeworkDto;

    const matrixIsolation = (
      await app.inject({
        method: 'GET',
        url: `/api/v1/teacher/homeworks/${tempHwForIsolation.id}/submissions`,
        headers: { authorization: `Bearer ${t1Auth.accessToken}` },
      })
    ).json() as HomeworkSubmissionsResponseDto;
    assert.equal(matrixIsolation.students.length, 31);
    assert.equal(
      matrixIsolation.students.some(
        (s) => s.studentId === regUser.id || s.studentId === rejectedUser.id,
      ),
      false,
    );

    const hwListIsolation = (
      await app.inject({
        method: 'GET',
        url: `/api/v1/teacher/homeworks?groupId=${kis1Public.id}`,
        headers: { authorization: `Bearer ${t1Auth.accessToken}` },
      })
    ).json() as Array<{ id: number; totalStudents: number }>;
    const isolationHwEntry = hwListIsolation.find(
      (item) => item.id === tempHwForIsolation.id,
    );
    assert.equal(isolationHwEntry?.totalStudents, 31);

    // Удаление ДЗ удаляет связанные уведомления у студентов
    const delarAuthForCleanup = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: {
          login: 'delar',
          password: process.env.SEED_STUDENT_PASSWORD || 'Student123!',
        },
      })
    ).json() as LoginResponseDto;

    const notifsBeforeDelete = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/student/notifications',
        headers: { authorization: `Bearer ${delarAuthForCleanup.accessToken}` },
      })
    ).json() as StudentNotificationsResponseDto;
    assert.ok(
      notifsBeforeDelete.items.some(
        (n) => n.relatedHomeworkId === tempHwForIsolation.id,
      ),
    );

    const deleteTempHwRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/teacher/homeworks/${tempHwForIsolation.id}`,
      headers: { authorization: `Bearer ${t1Auth.accessToken}` },
    });
    assert.equal(deleteTempHwRes.statusCode, 200);

    const notifsAfterDelete = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/student/notifications',
        headers: { authorization: `Bearer ${delarAuthForCleanup.accessToken}` },
      })
    ).json() as StudentNotificationsResponseDto;
    assert.equal(
      notifsAfterDelete.items.some(
        (n) => n.relatedHomeworkId === tempHwForIsolation.id,
      ),
      false,
    );

    const pendingList = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/teacher/registrations',
        headers: { authorization: `Bearer ${t1Auth.accessToken}` },
      })
    ).json() as TeacherRegistrationsResponseDto;
    assert.ok(pendingList.pendingCount >= 2);

    const approveDecision = await app.inject({
      method: 'POST',
      url: `/api/v1/teacher/registrations/${regUser.id}/decision`,
      headers: { authorization: `Bearer ${t1Auth.accessToken}` },
      payload: { decision: 'approved' },
    });
    assert.equal(approveDecision.statusCode, 200);
    assert.equal(
      (approveDecision.json() as RegistrationDecisionResponseDto).user.approvalStatus,
      'approved',
    );

    await app.inject({
      method: 'POST',
      url: `/api/v1/teacher/registrations/${rejectedUser.id}/decision`,
      headers: { authorization: `Bearer ${t1Auth.accessToken}` },
      payload: { decision: 'rejected' },
    });

    // Повторное решение возвращает 409
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: `/api/v1/teacher/registrations/${regUser.id}/decision`,
          headers: { authorization: `Bearer ${t1Auth.accessToken}` },
          payload: { decision: 'rejected' },
        })
      ).statusCode,
      409,
    );

    const rejectedLoginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: {
        login: 'reg_rejected_student',
        password: 'StudentPass123!',
      },
    });
    assert.equal(rejectedLoginRes.statusCode, 403);
    assert.equal(
      rejectedLoginRes.json().message,
      'Заявка на регистрацию отклонена администратором',
    );

    // 5. Одобренный студент успешно входит и видит куратора Скоробогатову Л.Г.
    const approvedLoginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: {
        login: 'reg_approved_student',
        password: 'StudentPass123!',
      },
    });
    assert.equal(approvedLoginRes.statusCode, 200);
    assert.equal(
      (approvedLoginRes.json() as LoginResponseDto).user.curatorName,
      'Скоробогатова Лия Геннадьевна',
    );

    // 6. Массовый импорт CSV администратором
    const importOkRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/users/import',
      headers: { authorization: `Bearer ${adminAuth.accessToken}` },
      payload: {
        rows: [
          {
            fullName: 'Импортов Алексей Сергеевич',
            login: 'csv_importov_as',
            groupName: '25-КИС-1',
          },
        ],
      },
    });
    assert.equal(importOkRes.statusCode, 201);
    const imported = importOkRes.json() as ImportStudentsResponseDto;
    assert.equal(imported.createdCount, 1);

    const importedLoginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: {
        login: imported.students[0]!.login,
        password: imported.students[0]!.generatedPassword,
        consentAccepted: true,
      },
    });
    assert.equal(importedLoginRes.statusCode, 200);
  });
});
