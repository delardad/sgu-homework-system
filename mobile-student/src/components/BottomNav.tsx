/**
 * Нижняя панель навигации в стиле Material 3 (Главная, Задания, Расписание, Профиль).
 * Зачем: обеспечивает нативное переключение разделов с пилюлей-индикатором активной вкладки и счётчиком ДЗ.
 */
import {
  BookOpenCheck,
  CalendarDays,
  Home,
  User,
} from 'lucide-react';

export type StudentTabKey = 'home' | 'homeworks' | 'schedule' | 'profile';

interface BottomNavProps {
  activeTab: StudentTabKey;
  pendingBadgeCount: number;
  onSelectTab: (tab: StudentTabKey) => void;
}

export function BottomNav({
  activeTab,
  pendingBadgeCount,
  onSelectTab,
}: BottomNavProps) {
  const items: Array<{
    key: StudentTabKey;
    label: string;
    icon: typeof Home;
    badge?: number;
  }> = [
    { key: 'home', label: 'Главная', icon: Home },
    {
      key: 'homeworks',
      label: 'Задания',
      icon: BookOpenCheck,
      badge: pendingBadgeCount,
    },
    { key: 'schedule', label: 'Расписание', icon: CalendarDays },
    { key: 'profile', label: 'Профиль', icon: User },
  ];

  return (
    <nav
      aria-label="Нижняя навигация"
      className="sticky bottom-0 z-20 grid grid-cols-4 border-t border-slate-200/80 bg-white/95 px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur-md"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.key;

        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onSelectTab(item.key)}
            aria-current={active ? 'page' : undefined}
            className="group flex flex-col items-center justify-center gap-1 py-0.5 transition active:scale-95"
          >
            <div
              className={`relative flex h-8 w-14 items-center justify-center rounded-full transition-colors ${
                active
                  ? 'bg-[#EEF4FF] text-[#2563EB]'
                  : 'text-[#64748B] group-hover:bg-slate-100 group-hover:text-[#0F172A]'
              }`}
            >
              <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.25 : 1.9} />
              {item.badge !== undefined && item.badge > 0 && (
                <span className="absolute right-2 top-0.5 flex min-w-[16px] items-center justify-center rounded-full bg-[#2563EB] px-1 text-[10px] font-bold leading-4 text-white tabular-nums ring-2 ring-white">
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              )}
            </div>
            <span
              className={`text-[11px] leading-none transition-colors ${
                active
                  ? 'font-semibold text-[#1D4ED8]'
                  : 'font-medium text-[#64748B]'
              }`}
            >
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
