import {
  SGU_PAIR_TIME_PRESETS,
  type HomeworkStudentStatus,
} from '@sgu-homework/shared';

export const PAIR_TIME_PRESETS: Record<number, { start: string; end: string }> =
  SGU_PAIR_TIME_PRESETS;

const MOSCOW_WEEKDAY_MAP: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

export function getTodayDayOfWeekMoscow(now: Date = new Date()): number {
  const short = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: 'Europe/Moscow',
  }).format(now);
  return MOSCOW_WEEKDAY_MAP[short] ?? 1;
}

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ПР';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
}

export function formatDateTimeRu(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Moscow',
  }).format(date);
}

export function formatDateRu(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Moscow',
  }).format(date);
}

export function getHomeworkDeadlineStatus(
  dueAtIso: string,
  nowMs: number,
): {
  label: string;
  tone: 'overdue' | 'soon' | 'active';
} {
  const dueMs = new Date(dueAtIso).getTime();
  if (Number.isNaN(dueMs) || nowMs <= 0) {
    return { label: 'Актуально', tone: 'active' };
  }
  const diffMs = dueMs - nowMs;
  if (diffMs < 0) {
    return { label: 'Срок истёк', tone: 'overdue' };
  }
  const hoursLeft = Math.ceil(diffMs / (1000 * 60 * 60));
  if (hoursLeft <= 48) {
    if (hoursLeft < 24) {
      return {
        label: `Осталось ${Math.max(1, hoursLeft)} ч`,
        tone: 'soon',
      };
    }
    const daysLeft = Math.ceil(hoursLeft / 24);
    return {
      label: `Осталось ${daysLeft} дн.`,
      tone: 'soon',
    };
  }
  return { label: 'Актуально', tone: 'active' };
}

export function toDateTimeLocalInputValue(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function getDefaultDueDateInputValue(daysAhead = 3): string {
  const target = new Date();
  target.setDate(target.getDate() + daysAhead);
  target.setHours(23, 59, 0, 0);
  return toDateTimeLocalInputValue(target.toISOString());
}

export function fromDateTimeLocalInputValue(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  return parsed.toISOString();
}

export interface StatusBadgeStyle {
  label: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  dotColor: string;
}

export function getSubmissionMatrixStatusBadge(
  status: HomeworkStudentStatus,
): StatusBadgeStyle {
  switch (status) {
    case 'submitted':
      return {
        label: 'На проверке',
        bgClass: 'bg-amber-50/90',
        textClass: 'text-amber-800',
        borderClass: 'border-amber-200',
        dotColor: '#D97706',
      };
    case 'graded':
      return {
        label: 'Проверено',
        bgClass: 'bg-emerald-50/90',
        textClass: 'text-emerald-800',
        borderClass: 'border-emerald-200',
        dotColor: '#059669',
      };
    case 'rejected':
      return {
        label: 'На доработке',
        bgClass: 'bg-violet-50/90',
        textClass: 'text-violet-800',
        borderClass: 'border-violet-200',
        dotColor: '#7C3AED',
      };
    case 'overdue':
      return {
        label: 'Не сдано (просрочено)',
        bgClass: 'bg-red-50/90',
        textClass: 'text-red-700',
        borderClass: 'border-red-200',
        dotColor: '#DC2626',
      };
    case 'current':
    default:
      return {
        label: 'Не сдано',
        bgClass: 'bg-blue-50/90',
        textClass: 'text-blue-700',
        borderClass: 'border-blue-200',
        dotColor: '#2563EB',
      };
  }
}

export function generateSecurePassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const special = '!@#$%';
  const all = upper + lower + digits + special;

  const getIndex = (max: number): number => {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return (arr[0] ?? 0) % max;
  };

  const chars = [
    upper[getIndex(upper.length)]!,
    lower[getIndex(lower.length)]!,
    digits[getIndex(digits.length)]!,
    special[getIndex(special.length)]!,
  ];

  for (let i = chars.length; i < length; i += 1) {
    chars.push(all[getIndex(all.length)]!);
  }

  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = getIndex(i + 1);
    const tmp = chars[i]!;
    chars[i] = chars[j]!;
    chars[j] = tmp;
  }

  return chars.join('');
}

export function extractSafeHttpUrls(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s<>"')]+/g) ?? [];
  return [...new Set(matches)].filter((raw) => {
    try {
      const parsed = new URL(raw);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  });
}
