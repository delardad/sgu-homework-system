/**
 * Нативный bottom-sheet уведомлений (колокольчик).
 * Зачем: отображает новые ДЗ, оценки, возвраты на доработку и изменения расписания с переходом к нужному ДЗ.
 */
import type { NotificationDto } from '@sgu-homework/shared';
import {
  Award,
  BellOff,
  BookOpen,
  CalendarClock,
  CheckCheck,
  ChevronRight,
  RotateCcw,
  X,
} from 'lucide-react';
import { formatDateTimeRu } from '@/lib/format';

interface NotificationsSheetProps {
  open: boolean;
  items: NotificationDto[];
  unreadCount: number;
  busy: boolean;
  onClose: () => void;
  onReadAll: () => Promise<void>;
  onSelectNotification: (item: NotificationDto) => Promise<void>;
}

function getNotificationIcon(type: NotificationDto['type']) {
  switch (type) {
    case 'new_homework':
      return {
        icon: BookOpen,
        bg: 'bg-[#EEF4FF] text-[#2563EB]',
      };
    case 'homework_graded':
      return {
        icon: Award,
        bg: 'bg-emerald-50 text-emerald-600',
      };
    case 'homework_rejected':
      return {
        icon: RotateCcw,
        bg: 'bg-violet-50 text-violet-600',
      };
    case 'schedule_updated':
    default:
      return {
        icon: CalendarClock,
        bg: 'bg-amber-50 text-amber-600',
      };
  }
}

export function NotificationsSheet({
  open,
  items,
  unreadCount,
  busy,
  onClose,
  onReadAll,
  onSelectNotification,
}: NotificationsSheetProps) {
  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/35 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Уведомления"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[86vh] w-full max-w-[430px] flex-col overflow-hidden rounded-t-[28px] border border-slate-200/80 bg-white shadow-2xl sm:rounded-3xl">
        {/* Нативная ручка шторки */}
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-slate-300" />
        </div>

        <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-white px-4 py-3">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Уведомления
            </h2>
            <p className="text-xs text-[#64748B] tabular-nums">
              {unreadCount > 0
                ? `Непрочитанных: ${unreadCount}`
                : 'Все уведомления прочитаны'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onReadAll()}
                className="inline-flex items-center gap-1 rounded-full bg-[#EEF4FF] px-3 py-1.5 text-xs font-semibold text-[#2563EB] transition hover:bg-blue-100 disabled:opacity-60"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Прочитать все</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть уведомления"
              className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-[#F5F7FA] p-3.5">
          {items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center">
              <BellOff className="mx-auto mb-2.5 h-9 w-9 text-slate-400" />
              <p className="text-sm font-semibold text-[#0F172A]">
                Уведомлений пока нет
              </p>
              <p className="mt-1 px-4 text-xs text-[#64748B]">
                Здесь появятся новые задания, оценки, возвраты на доработку и
                изменения расписания.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {items.map((item) => {
                const iconStyle = getNotificationIcon(item.type);
                const Icon = iconStyle.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void onSelectNotification(item)}
                    className={`flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition active:scale-[0.99] ${
                      item.isRead
                        ? 'border-slate-200/80 bg-white hover:border-slate-300'
                        : 'border-blue-200 bg-white shadow-xs ring-1 ring-inset ring-blue-500/10'
                    }`}
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconStyle.bg}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[13.5px] font-semibold leading-snug text-[#0F172A]">
                          {item.title}
                        </p>
                        <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                          {!item.isRead && (
                            <span
                              aria-label="Непрочитано"
                              className="h-2 w-2 rounded-full bg-[#2563EB]"
                            />
                          )}
                          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                        </div>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#526071]">
                        {item.body}
                      </p>
                      <p className="mt-1.5 text-[11px] text-slate-400 tabular-nums">
                        {formatDateTimeRu(item.createdAt)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
