import { PGlite } from '@electric-sql/pglite';
import type {
  HomeworkDto,
  HomeworkSubmissionsResponseDto,
  LoginResponseDto,
  StudentDashboardDto,
  StudentHomeworkItemDto,
  StudentNotificationsResponseDto,
  SubmissionDto,
  TeacherMetaDto,
} from '@sgu-homework/shared';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { buildApp } from '../app.js';
import type { AppEnv } from '../config/env.js';
import type { AppDb } from '../db/index.js';
import * as schema from '../db/schema.js';
import { seedDatabase } from '../db/seed.js';

describe('Сквозной E2E-сценарий: Куратор Скоробогатова Л.Г. -> ДЗ -> Колокольчик -> Студент Дронов Д.И. (delar) -> Оценка 5', () => {
  let client: PGlite;
  let db: AppDb;
  let app: Awaited<ReturnType<typeof buildApp>>;
  let apiBaseUrl: string;

  before(async () => {
    client = new PGlite();
    db = drizzle(client, { schema }) as unknown as AppDb;

    const migrationsFolder = path.resolve(import.meta.dirname, '../../drizzle');
    await migrate(drizzle(client, { schema }), { migrationsFolder });
    await seedDatabase(db);

    const env: AppEnv = {
      NODE_ENV: 'test',
      HOST: '127.0.0.1',
      PORT: 4000,
      DATABASE_MODE: 'pglite',
      DATABASE_URL: 'postgresql://localhost:5432/test_e2e',
      PGLITE_DATA_DIR: '.data/pglite',
      JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
      JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
      JWT_ACCESS_EXPIRES_IN: '15m',
      JWT_REFRESH_EXPIRES_IN: '7d',
      CORS_ORIGINS: ['http://localhost:3000', 'http://localhost:5173'],
      RATE_LIMIT_LOGIN_MAX: 50,
      RATE_LIMIT_LOGIN_WINDOW_MS: 60000,
    };

    app = await buildApp({ db, env });
    apiBaseUrl = await app.listen({ host: '127.0.0.1', port: 0 });
  });

  after(async () => {
    await app.close();
    await client.close();
  });

  it('выполняет полный цикл с проверкой CORS (3000 и 5173), колокольчика и списка проверенных ДЗ', async () => {
    const teacherOrigin = 'http://localhost:3000';
    const studentOrigin = 'http://localhost:5173';

    // 1. Проверка CORS preflight с портов web-teacher (3000) и mobile-student (5173)
    const preflightTeacher = await fetch(`${apiBaseUrl}/api/v1/teacher/homeworks`, {
      method: 'OPTIONS',
      headers: {
        Origin: teacherOrigin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'Content-Type,Authorization',
      },
    });
    assert.equal(preflightTeacher.headers.get('access-control-allow-origin'), teacherOrigin);

    const preflightStudent = await fetch(`${apiBaseUrl}/api/v1/student/notifications`, {
      method: 'OPTIONS',
      headers: {
        Origin: studentOrigin,
        'Access-Control-Request-Method': 'GET',
        'Access-Control-Request-Headers': 'Authorization',
      },
    });
    assert.equal(preflightStudent.headers.get('access-control-allow-origin'), studentOrigin);

    // 2. Вход куратором skorobogatova с портала 3000
    const teacherLoginRes = await fetch(`${apiBaseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: teacherOrigin,
      },
      body: JSON.stringify({
        login: 'skorobogatova',
        password: process.env.SEED_TEACHER_PASSWORD || 'Teacher123!',
        consentAccepted: true,
      }),
    });
    assert.equal(teacherLoginRes.status, 200);
    assert.equal(teacherLoginRes.headers.get('access-control-allow-origin'), teacherOrigin);
    const teacherAuth = (await teacherLoginRes.json()) as LoginResponseDto;

    // 3. Вход студентом Дроновым Д.И. (delar) с мобильного приложения 5173
    const studentLoginRes = await fetch(`${apiBaseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: studentOrigin,
      },
      body: JSON.stringify({
        login: 'delar',
        password: process.env.SEED_STUDENT_PASSWORD || 'Student123!',
        consentAccepted: true,
      }),
    });
    assert.equal(studentLoginRes.status, 200);
    assert.equal(studentLoginRes.headers.get('access-control-allow-origin'), studentOrigin);
    const studentAuth = (await studentLoginRes.json()) as LoginResponseDto;
    assert.equal(studentAuth.user.groupName, '25-КИС-1');
    assert.equal(studentAuth.user.curatorName, 'Скоробогатова Лия Геннадьевна');

    const initialNotifRes = await fetch(`${apiBaseUrl}/api/v1/student/notifications`, {
      headers: { Authorization: `Bearer ${studentAuth.accessToken}`, Origin: studentOrigin },
    });
    assert.equal(initialNotifRes.status, 200);
    const initialNotifs = (await initialNotifRes.json()) as StudentNotificationsResponseDto;
    assert.equal(initialNotifs.unreadCount, 2);

    // 4. Преподаватель выбирает группу 25-КИС-1 и предмет «Основы алгоритмизации и программирования»
    const metaRes = await fetch(`${apiBaseUrl}/api/v1/teacher/meta`, {
      headers: { Authorization: `Bearer ${teacherAuth.accessToken}`, Origin: teacherOrigin },
    });
    assert.equal(metaRes.status, 200);
    const meta = (await metaRes.json()) as TeacherMetaDto;
    const groupKis1 = meta.groups.find((g) => g.name === '25-КИС-1');
    const algoSubject = meta.subjects.find(
      (s) => s.name === 'Основы алгоритмизации и программирования',
    );
    assert.ok(groupKis1, 'Группа 25-КИС-1 должна присутствовать');
    assert.ok(algoSubject, 'Предмет «Основы алгоритмизации и программирования» должен присутствовать');

    const dueAtIso = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const createHwRes = await fetch(`${apiBaseUrl}/api/v1/teacher/homeworks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${teacherAuth.accessToken}`,
        Origin: teacherOrigin,
      },
      body: JSON.stringify({
        groupId: groupKis1.id,
        subjectId: algoSubject.id,
        title: 'Циклы и рекурсивные функции в алгоритмизации',
        description: 'Реализуйте рекурсивный обход массива и оцените временную сложность.',
        attachmentNote: 'Практикум №3',
        dueAt: dueAtIso,
      }),
    });
    assert.equal(createHwRes.status, 201);
    const createdHw = (await createHwRes.json()) as HomeworkDto;

    // 5. Проверка: у delar сразу появилось новое непрочитанное уведомление в колокольчике
    const afterCreateNotifRes = await fetch(`${apiBaseUrl}/api/v1/student/notifications`, {
      headers: { Authorization: `Bearer ${studentAuth.accessToken}`, Origin: studentOrigin },
    });
    assert.equal(afterCreateNotifRes.status, 200);
    const afterCreateNotifs =
      (await afterCreateNotifRes.json()) as StudentNotificationsResponseDto;
    assert.equal(afterCreateNotifs.unreadCount, initialNotifs.unreadCount + 1);
    const hwCreatedNotif = afterCreateNotifs.items.find(
      (n) =>
        n.type === 'new_homework' &&
        n.relatedHomeworkId === createdHw.id &&
        n.isRead === false,
    );
    assert.ok(hwCreatedNotif, 'Должно появиться непрочитанное уведомление о новом ДЗ');

    // 6. Студент отправляет ответ на это ДЗ
    const submitRes = await fetch(
      `${apiBaseUrl}/api/v1/student/homeworks/${createdHw.id}/submit`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentAuth.accessToken}`,
          Origin: studentOrigin,
        },
        body: JSON.stringify({
          answerText: 'Решение выполнено и загружено в локальный репозиторий',
        }),
      },
    );
    assert.equal(submitRes.status, 200);
    const submission = (await submitRes.json()) as SubmissionDto;
    assert.equal(submission.status, 'submitted');

    // 7. Преподаватель проверяет работу и выставляет оценку «5» с комментарием
    const matrixRes = await fetch(
      `${apiBaseUrl}/api/v1/teacher/homeworks/${createdHw.id}/submissions`,
      {
        headers: { Authorization: `Bearer ${teacherAuth.accessToken}`, Origin: teacherOrigin },
      },
    );
    assert.equal(matrixRes.status, 200);
    const matrix = (await matrixRes.json()) as HomeworkSubmissionsResponseDto;
    assert.equal(matrix.students.length, 29);
    const studentEntry = matrix.students.find((s) => s.studentLogin === 'delar');
    assert.ok(studentEntry?.submission);

    const gradeRes = await fetch(
      `${apiBaseUrl}/api/v1/teacher/submissions/${studentEntry.submission.id}/grade`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${teacherAuth.accessToken}`,
          Origin: teacherOrigin,
        },
        body: JSON.stringify({
          status: 'graded',
          grade5Scale: 5,
          teacherComment: 'Безупречная реализация и подробный разбор сложности!',
        }),
      },
    );
    assert.equal(gradeRes.status, 200);
    const gradedSubmission = (await gradeRes.json()) as SubmissionDto;
    assert.equal(gradedSubmission.status, 'graded');
    assert.equal(gradedSubmission.grade5Scale, 5);

    // 8. Проверка: у delar появилось второе уведомление в колокольчике
    const afterGradeNotifRes = await fetch(`${apiBaseUrl}/api/v1/student/notifications`, {
      headers: { Authorization: `Bearer ${studentAuth.accessToken}`, Origin: studentOrigin },
    });
    assert.equal(afterGradeNotifRes.status, 200);
    const afterGradeNotifs =
      (await afterGradeNotifRes.json()) as StudentNotificationsResponseDto;
    assert.equal(afterGradeNotifs.unreadCount, initialNotifs.unreadCount + 2);
    const gradedNotif = afterGradeNotifs.items.find(
      (n) =>
        n.type === 'homework_graded' &&
        n.relatedHomeworkId === createdHw.id &&
        n.title.includes('5') &&
        n.isRead === false,
    );
    assert.ok(gradedNotif, 'Должно появиться второе уведомление о выставленной оценке 5');

    // 9. Проверка: ДЗ и оценка «5» отображаются в списке проверенных у студента
    const gradedListRes = await fetch(
      `${apiBaseUrl}/api/v1/student/homeworks?status=graded`,
      {
        headers: { Authorization: `Bearer ${studentAuth.accessToken}`, Origin: studentOrigin },
      },
    );
    assert.equal(gradedListRes.status, 200);
    const gradedList = (await gradedListRes.json()) as StudentHomeworkItemDto[];
    const targetGraded = gradedList.find((h) => h.id === createdHw.id);
    assert.ok(targetGraded, 'Проверенное ДЗ должно присутствовать в списке status=graded');
    assert.equal(targetGraded.computedStatus, 'graded');
    assert.equal(targetGraded.submission?.grade5Scale, 5);

    // 10. Проверка: сводка студента отражает актуальный счётчик уведомлений и текущую неделю СГУ
    const dashboardRes = await fetch(`${apiBaseUrl}/api/v1/student/dashboard`, {
      headers: { Authorization: `Bearer ${studentAuth.accessToken}`, Origin: studentOrigin },
    });
    assert.equal(dashboardRes.status, 200);
    const dashboard = (await dashboardRes.json()) as StudentDashboardDto;
    assert.equal(dashboard.unreadNotificationsCount, initialNotifs.unreadCount + 2);
    assert.equal(dashboard.averageGrade, 5);
    assert.ok(dashboard.currentWeekType === 'upper' || dashboard.currentWeekType === 'lower');
  });
});
