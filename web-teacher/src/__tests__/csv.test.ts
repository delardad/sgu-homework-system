import type { HomeworkSubmissionsResponseDto } from '@sgu-homework/shared';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildImportedCredentialsCsv,
  buildSubmissionsStatementCsv,
  parseStudentsImportCsv,
} from '../lib/csv.js';

describe('web-teacher: экспорт ведомости и парсер импорта CSV (UTF-8 BOM)', () => {
  it('формирует ведомость с BOM, разделителем «;» и защитой от CSV-инъекций', () => {
    const matrix: HomeworkSubmissionsResponseDto = {
      homework: {
        id: 1,
        groupId: 1,
        groupName: '25-КИС-1',
        subjectId: 1,
        subjectName: 'Алгоритмы',
        teacherId: 2,
        teacherName: 'Скоробогатова Л.Г.',
        title: 'Лабораторная №1',
        description: 'Описание',
        attachmentNote: null,
        issuedAt: '2026-05-01T09:00:00.000Z',
        dueAt: '2026-05-10T20:00:00.000Z',
      },
      students: [
        {
          studentId: 4,
          studentFullName: 'Дронов Дмитрий Игоревич',
          studentLogin: 'delar',
          computedStatus: 'graded',
          submission: {
            id: 10,
            homeworkId: 1,
            studentId: 4,
            answerText: 'Готово',
            status: 'graded',
            grade5Scale: 5,
            teacherComment: 'Отлично; без замечаний',
            submittedAt: '2026-05-05T11:15:00.000Z',
            gradedAt: '2026-05-06T12:00:00.000Z',
          },
        },
        {
          studentId: 5,
          studentFullName: 'Бобров Роман Станиславович',
          studentLogin: 'bobrov',
          computedStatus: 'overdue',
          submission: null,
        },
      ],
    };

    const csv = buildSubmissionsStatementCsv(matrix);
    assert.equal(csv.startsWith('\uFEFF'), true);
    const lines = csv.slice(1).trim().split('\r\n');
    assert.equal(lines[0], 'ФИО;Логин;Статус;Оценка;Дата сдачи;Комментарий');
    assert.equal(
      lines[1],
      'Дронов Дмитрий Игоревич;delar;Проверено;5;05.05.2026, 14:15;"Отлично; без замечаний"',
    );
    assert.equal(
      lines[2],
      'Бобров Роман Станиславович;bobrov;Не сдано (просрочено);;;',
    );
  });

  it('экспортирует и разбирает CSV-список студентов формата ФИО;Логин;Группа', () => {
    const input =
      '\uFEFFФИО;Логин;Группа\r\n' +
      'Смирнов Никита;smirnov_n;25-КИС-1\r\n' +
      'Волкова Алина;volkova_a;25-КИС-1\r\n' +
      'Битая строка';

    const parsed = parseStudentsImportCsv(input);
    assert.equal(parsed.rows.length, 2);
    assert.equal(parsed.errors.length, 1);
    assert.deepEqual(parsed.rows[0], {
      fullName: 'Смирнов Никита',
      login: 'smirnov_n',
      groupName: '25-КИС-1',
    });

    const credsCsv = buildImportedCredentialsCsv([
      {
        id: 10,
        fullName: 'Смирнов Никита',
        login: 'smirnov_n',
        groupName: '25-КИС-1',
        generatedPassword: '=Pass123!',
      },
    ]);
    assert.equal(credsCsv.startsWith('\uFEFF'), true);
    assert.match(credsCsv, /'=Pass123!/);
  });
});
