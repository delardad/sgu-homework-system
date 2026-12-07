/**
 * Верхняя шапка мобильного приложения в стиле нативного Android-клиента.
 * Зачем: показывает текущий раздел, учебную группу, кнопку ручного обновления и колокольчик уведомлений.
 */
import { Bell, RefreshCw } from 'lucide-react';
import { BrandMark } from './BrandMark';

interface AppHeaderProps {
  title: string;
  groupName: string | null;
  unreadCount: number;
  refreshing?: boolean;
  onRefresh?: () => void;
  onOpenNotifications: () => void;
}

export function AppHeader({
  title,
  groupName,
  unreadCount,
  refreshing = false,
  onRefresh,
  onOpenNotifications,
}: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200/80 bg-white/95 px-4 py-3 backdrop-blur-md">
      <div className="flex min-w-0 items-center gap-3">
        <BrandMark size={36} />
        <div className="min-w-0">
          <h1 className="truncate text-[17px] font-semibold tracking-tight text-[#0F172A]">
            {title}
          </h1>
          <p className="truncate text-xs font-medium text-[#64748B]">
            {groupName ? `Группа ${groupName}` : 'Учебный дневник · УЭТК'}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {onRefresh && (
          <button
            type="button"
            disabled={refreshing}
            onClick={onRefresh}
            aria-label="Обновить данные"
            title="Обновить данные"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200/80 bg-[#F8FAFC] text-[#526071] transition active:scale-95 hover:bg-slate-100 hover:text-[#2563EB] disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? 'animate-spin text-[#2563EB]' : ''}`}
            />
          </button>
        )}

        <button
          type="button"
          onClick={onOpenNotifications}
          aria-label={`Уведомления (${unreadCount} непрочитанных)`}
          className="relative flex h-10 w-10 items-center justify-center rounded-full border border-slate-200/80 bg-[#F8FAFC] text-[#0F172A] transition active:scale-95 hover:bg-slate-100"
        >
          <Bell className="h-4.5 w-4.5" />
          {unreadCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex min-w-[18px] items-center justify-center rounded-full bg-[#DC2626] px-1 py-0.5 text-[10px] font-bold leading-none text-white tabular-nums ring-2 ring-white">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
