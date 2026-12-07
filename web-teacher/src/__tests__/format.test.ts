import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  extractSafeHttpUrls,
  formatDateRu,
  formatDateTimeRu,
  fromDateTimeLocalInputValue,
  getHomeworkDeadlineStatus,
  getInitials,
  getSubmissionMatrixStatusBadge,
  getTodayDayOfWeekMoscow,
  PAIR_TIME_PRESETS,
  toDateTimeLocalInputValue,
} from '../lib/format.js';

describe('web-teacher: вспомогательные функции и бейджи статусов', () => {
  it('возвращает корректные русские бейджи статусов для матрицы проверки', () => {
    assert.equal(getSubmissionMatrixStatusBadge('current').label, 'Не сдано');
    assert.equal(
      getSubmissionMatrixStatusBadge('overdue').label,
      'Не сдано (просрочено)',
    );
    assert.equal(getSubmissionMatrixStatusBadge('submitted').label, 'На проверке');
    assert.equal(getSubmissionMatrixStatusBadge('graded').label, 'Проверено');
    assert.equal(getSubmissionMatrixStatusBadge('rejected').label, 'На доработке');
  });

  it('безопасно извлекает только http/https ссылки из текста ответа', () => {
    const urls = extractSafeHttpUrls(
      'Смотрите https://gitverse.ru/petrov/lab1 и javascript:alert(1) и http://localhost:4000/docs',
    );
    assert.deepEqual(urls, [
      'https://gitverse.ru/petrov/lab1',
      'http://localhost:4000/docs',
    ]);
  });

  it('корректно преобразует ISO-дату в формат datetime-local и обратно', () => {
    const iso = '2026-12-05T15:30:00.000Z';
    const localInput = toDateTimeLocalInputValue(iso);
    assert.match(localInput, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    const roundTrip = fromDateTimeLocalInputValue(localInput);
    assert.equal(new Date(roundTrip).getTime(), new Date(iso).getTime());
    assert.equal(PAIR_TIME_PRESETS[1]?.start, '08:00');
    assert.equal(PAIR_TIME_PRESETS[7]?.start, '18:20');
    assert.equal(PAIR_TIME_PRESETS[7]?.end, '19:50');
  });

  it('форматирует даты, инициалы, день недели МСК и статусы сроков', () => {
    const iso = '2026-05-10T11:30:00.000Z';
    assert.equal(formatDateTimeRu(iso), '10.05.2026, 14:30');
    assert.match(formatDateRu('2026-05-10T22:30:00.000Z'), /^11 мая 2026/);
    assert.equal(getInitials('Скоробогатова Лия Геннадьевна'), 'СЛ');
    assert.equal(getTodayDayOfWeekMoscow(new Date('2026-05-10T22:30:00.000Z')), 1);

    const nowMs = Date.parse('2026-05-10T10:00:00.000Z');
    assert.equal(
      getHomeworkDeadlineStatus('2026-05-09T10:00:00.000Z', nowMs).tone,
      'overdue',
    );
    assert.equal(
      getHomeworkDeadlineStatus('2026-05-11T10:00:00.000Z', nowMs).tone,
      'soon',
    );
    assert.equal(
      getHomeworkDeadlineStatus('2026-05-15T10:00:00.000Z', nowMs).tone,
      'active',
    );
  });
});
