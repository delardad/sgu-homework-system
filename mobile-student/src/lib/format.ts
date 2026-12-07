import {
  HOMEWORK_STATUS_META,
  type DayOfWeek,
  type HomeworkStudentStatus,
} from '@sgu-homework/shared';

export const DAY_SHORT_LABELS: Record<DayOfWeek, string> = {
  1: 'Пн',
  2: 'Вт',
  3: 'Ср',
  4: 'Чт',
  5: 'Пт',
  6: 'Сб',
};

const MOSCOW_WEEKDAY_MAP: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

export function getTodayDayOfWeekLocal(now: Date = new Date()): number {
  const short = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: 'Europe/Moscow',
  }).format(now);
  return MOSCOW_WEEKDAY_MAP[short] ?? 1;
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

export function formatDateShortRu(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Europe/Moscow',
  }).format(date);
}

export function formatFullDateRu(iso: string): string {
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

export function formatTimeRemainingRu(
  dueAtIso: string,
  nowMs: number = Date.now(),
): {
  label: string;
  tone: 'overdue' | 'urgent' | 'normal';
} {
  const dueMs = new Date(dueAtIso).getTime();
  if (Number.isNaN(dueMs)) {
    return { label: '', tone: 'normal' };
  }
  const diffMs = dueMs - nowMs;
  if (diffMs <= 0) {
    const overdueHours = Math.floor(Math.abs(diffMs) / (1000 * 60 * 60));
    if (overdueHours < 24) {
      return {
        label: `Просрочено на ${Math.max(1, overdueHours)} ч`,
        tone: 'overdue',
      };
    }
    const overdueDays = Math.floor(overdueHours / 24);
    return {
      label: `Просрочено на ${overdueDays} дн.`,
      tone: 'overdue',
    };
  }

  const totalMinutes = Math.floor(diffMs / (1000 * 60));
  const totalHours = Math.floor(totalMinutes / 60);
  if (totalHours < 1) {
    return {
      label: `Осталось ${Math.max(1, totalMinutes)} мин`,
      tone: 'urgent',
    };
  }
  if (totalHours < 24) {
    return {
      label: `Осталось ${totalHours} ч`,
      tone: 'urgent',
    };
  }

  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  if (days <= 2) {
    return {
      label: remHours > 0 ? `Осталось ${days} дн. ${remHours} ч` : `Осталось ${days} дн.`,
      tone: 'urgent',
    };
  }
  return {
    label: `Осталось ${days} дн.`,
    tone: 'normal',
  };
}

export interface StudentStatusBadgeStyle {
  label: string;
  colorHex: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
}

export function getStudentStatusBadge(
  status: HomeworkStudentStatus,
): StudentStatusBadgeStyle {
  const meta = HOMEWORK_STATUS_META[status];
  switch (status) {
    case 'submitted':
      return {
        label: meta.label,
        colorHex: meta.colorHex,
        bgClass: 'bg-amber-50/95',
        textClass: 'text-amber-800',
        borderClass: 'border-amber-200',
      };
    case 'overdue':
      return {
        label: meta.label,
        colorHex: meta.colorHex,
        bgClass: 'bg-red-50/95',
        textClass: 'text-red-700',
        borderClass: 'border-red-200',
      };
    case 'graded':
      return {
        label: meta.label,
        colorHex: meta.colorHex,
        bgClass: 'bg-emerald-50/95',
        textClass: 'text-emerald-800',
        borderClass: 'border-emerald-200',
      };
    case 'rejected':
      return {
        label: meta.label,
        colorHex: meta.colorHex,
        bgClass: 'bg-violet-50/95',
        textClass: 'text-violet-800',
        borderClass: 'border-violet-200',
      };
    case 'current':
    default:
      return {
        label: meta.label,
        colorHex: meta.colorHex,
        bgClass: 'bg-[#EEF4FF]',
        textClass: 'text-[#1D4ED8]',
        borderClass: 'border-blue-200',
      };
  }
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

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'СТ';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
}
