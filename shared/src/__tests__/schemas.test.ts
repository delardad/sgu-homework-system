import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeStudentHomeworkStatus,
  createHomeworkRequestSchema,
  createScheduleItemRequestSchema,
  createUserRequestSchema,
  getCurrentSguWeekType,
  gradeSubmissionRequestSchema,
  loginRequestSchema,
  PAIR_NUMBERS,
  registerStudentRequestSchema,
  SGU_PAIR_TIME_PRESETS,
} from '../index.js';

describe('shared: вычисление статуса ДЗ и Zod-схемы', () => {
  it('корректно вычисляет все 5 статусов ДЗ для студента', () => {
    const now = new Date('2026-11-29T12:00:00.000Z');
    const future = new Date('2026-12-01T12:00:00.000Z');
    const past = new Date('2026-11-20T12:00:00.000Z');

    assert.equal(computeStudentHomeworkStatus('graded', past, now), 'graded');
    assert.equal(computeStudentHomeworkStatus('submitted', past, now), 'submitted');
    assert.equal(computeStudentHomeworkStatus('rejected', past, now), 'rejected');
    assert.equal(computeStudentHomeworkStatus(null, future, now), 'current');
    assert.equal(computeStudentHomeworkStatus(null, now, now), 'current');
    assert.equal(computeStudentHomeworkStatus(null, past, now), 'overdue');
  });

  it('возвращает русскоязычные ошибки валидации при некорректных данных', () => {
    const loginResult = loginRequestSchema.safeParse({
      login: 'ab',
      password: '',
    });
    assert.equal(loginResult.success, false);
    if (!loginResult.success) {
      const messages = loginResult.error.issues.map((i) => i.message);
      assert.ok(messages.some((m) => m.includes('Логин должен содержать минимум 3 символа')));
      assert.ok(messages.some((m) => m.includes('Пароль не может быть пустым')));
    }
  });

  it('проверяет правила выставления оценки и возврата на доработку', () => {
    const missingGrade = gradeSubmissionRequestSchema.safeParse({
      status: 'graded',
    });
    assert.equal(missingGrade.success, false);

    const validGrade = gradeSubmissionRequestSchema.safeParse({
      status: 'graded',
      grade5Scale: 5,
      teacherComment: 'Отличная работа!',
    });
    assert.equal(validGrade.success, true);

    const validReject = gradeSubmissionRequestSchema.safeParse({
      status: 'rejected',
      grade5Scale: null,
      teacherComment: 'Необходимо добавить обработку ошибок.',
    });
    assert.equal(validReject.success, true);

    const rejectWithGrade = gradeSubmissionRequestSchema.safeParse({
      status: 'rejected',
      grade5Scale: 3,
    });
    assert.equal(rejectWithGrade.success, false);
  });

  it('требует группу только для роли student при создании пользователя', () => {
    const studentNoGroup = createUserRequestSchema.safeParse({
      login: 'student99',
      fullName: 'Сидоров И.И.',
      role: 'student',
    });
    assert.equal(studentNoGroup.success, false);

    const teacherWithGroup = createUserRequestSchema.safeParse({
      login: 'teacher99',
      fullName: 'Сидорова И.И.',
      role: 'teacher',
      groupId: 1,
    });
    assert.equal(teacherWithGroup.success, false);

    const validHw = createHomeworkRequestSchema.safeParse({
      groupId: 1,
      subjectId: 1,
      title: 'Лабораторная работа №1',
      description: 'Реализовать консольное приложение на C#',
      dueAt: '2026-12-05T18:00:00.000Z',
    });
    assert.equal(validHw.success, true);
  });

  it('валидирует самостоятельную регистрацию студента с обязательным согласием 152-ФЗ, календарь СГУ и сетку 1–7 пар', () => {
    const noConsent = registerStudentRequestSchema.safeParse({
      fullName: 'Соколова Анна Павловна',
      login: 'sokolova_ap',
      password: 'Password123!',
      groupId: 1,
      consentAccepted: false,
    });
    assert.equal(noConsent.success, false);

    const shortPass = registerStudentRequestSchema.safeParse({
      fullName: 'Соколова Анна Павловна',
      login: 'sokolova_ap',
      password: '123',
      groupId: 1,
      consentAccepted: true,
    });
    assert.equal(shortPass.success, false);

    const validReg = registerStudentRequestSchema.safeParse({
      fullName: 'Соколова Анна Павловна',
      login: 'sokolova_ap',
      password: 'Password123!',
      groupId: 1,
      consentAccepted: true,
    });
    assert.equal(validReg.success, true);

    // Проверка календаря верхней/нижней недели СГУ (1 полугодие 2026–2027) и сетки 1–7 пар
    assert.equal(getCurrentSguWeekType(new Date('2026-09-01T09:00:00+03:00')), 'upper');
    assert.equal(getCurrentSguWeekType(new Date('2026-09-07T09:00:00+03:00')), 'lower');
    assert.equal(getCurrentSguWeekType(new Date('2026-09-28T09:00:00+03:00')), 'upper');
    assert.equal(getCurrentSguWeekType(new Date('2026-10-05T09:00:00+03:00')), 'lower');
    assert.equal(getCurrentSguWeekType(new Date('2026-11-02T09:00:00+03:00')), 'lower');
    assert.equal(getCurrentSguWeekType(new Date('2026-11-23T09:00:00+03:00')), 'upper');
    assert.equal(getCurrentSguWeekType(new Date('2026-11-30T09:00:00+03:00')), 'lower');
    assert.equal(getCurrentSguWeekType(new Date('2026-12-07T09:00:00+03:00')), 'upper');
    assert.equal(getCurrentSguWeekType(new Date('2026-12-28T09:00:00+03:00')), 'lower');

    assert.equal(PAIR_NUMBERS.length, 7);
    assert.equal(SGU_PAIR_TIME_PRESETS[1].start, '08:00');
    assert.equal(SGU_PAIR_TIME_PRESETS[7].end, '19:50');
    assert.equal(
      createScheduleItemRequestSchema.safeParse({
        groupId: 1,
        subjectId: 1,
        dayOfWeek: 3,
        weekType: 'upper',
        pairNumber: 7,
        startTime: '18:20',
        endTime: '19:50',
        room: 'ауд. 201/1',
      }).success,
      true,
    );
  });
});
