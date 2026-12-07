import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DAY_SHORT_LABELS,
  extractSafeHttpUrls,
  formatDateShortRu,
  formatDateTimeRu,
  formatFullDateRu,
  formatTimeRemainingRu,
  getInitials,
  getStudentStatusBadge,
  getTodayDayOfWeekLocal,
} from '../lib/format.js';

describe('mobile-student: форматирование, бейджи и безопасность ссылок', () => {
  it('возвращает все 5 русских статусов ДЗ и цвета палитры СочиГУ', () => {
    assert.equal(getStudentStatusBadge('current').label, 'Текущее');
    assert.equal(getStudentStatusBadge('current').colorHex, '#1D4ED8');
    assert.equal(getStudentStatusBadge('submitted').label, 'На проверке');
    assert.equal(getStudentStatusBadge('submitted').colorHex, '#D97706');
    assert.equal(getStudentStatusBadge('overdue').label, 'Просрочено');
    assert.equal(getStudentStatusBadge('overdue').colorHex, '#DC2626');
    assert.equal(getStudentStatusBadge('graded').label, 'Проверено');
    assert.equal(getStudentStatusBadge('graded').colorHex, '#16A34A');
    assert.equal(getStudentStatusBadge('rejected').label, 'На доработке');
    assert.equal(getStudentStatusBadge('rejected').colorHex, '#9333EA');
  });

  it('корректно формирует инициалы и сокращения дней недели Пн–Сб', () => {
    assert.equal(getInitials('Дронов Дмитрий Игоревич'), 'ДД');
    assert.equal(DAY_SHORT_LABELS[1], 'Пн');
    assert.equal(DAY_SHORT_LABELS[6], 'Сб');
  });

  it('фильтрует небезопасные протоколы при извлечении ссылок из текста ответа', () => {
    const urls = extractSafeHttpUrls(
      'Репозиторий https://gitverse.ru/delar/dz-1 и попытка javascript:alert(1)',
    );
    assert.deepEqual(urls, ['https://gitverse.ru/delar/dz-1']);
  });

  it('форматирует даты, остаток времени до дедлайна и день недели в часовом поясе Europe/Moscow', () => {
    // 2026-05-10 22:30 UTC — это уже 11 мая 01:30 в Москве (понедельник, день 1)
    const utcSundayNight = new Date('2026-05-10T22:30:00.000Z');
    assert.equal(getTodayDayOfWeekLocal(utcSundayNight), 1);
    assert.equal(formatDateTimeRu(utcSundayNight.toISOString()), '11.05.2026, 01:30');
    assert.match(formatDateShortRu(utcSundayNight.toISOString()), /11/);
    assert.match(formatFullDateRu(utcSundayNight.toISOString()), /^11 мая 2026/);

    const nowMs = Date.parse('2026-05-10T10:00:00.000Z');
    assert.deepEqual(
      formatTimeRemainingRu('2026-05-10T15:00:00.000Z', nowMs),
      { label: 'Осталось 5 ч', tone: 'urgent' },
    );
    assert.deepEqual(
      formatTimeRemainingRu('2026-05-14T10:00:00.000Z', nowMs),
      { label: 'Осталось 4 дн.', tone: 'normal' },
    );
    assert.deepEqual(
      formatTimeRemainingRu('2026-05-09T10:00:00.000Z', nowMs),
      { label: 'Просрочено на 1 дн.', tone: 'overdue' },
    );
  });
});
