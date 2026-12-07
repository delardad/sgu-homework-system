/**
 * Вкладка «Главная» мобильного приложения студента.
 * Зачем: показывает карточку студента, сетку 2×2 (активные, на проверке, на доработке, средний балл), ближайший дедлайн и пары на сегодня.
 */
import {
  getCurrentSguWeekType,
  type HomeworkStudentStatus,
  type StudentDashboardDto,
  type StudentHomeworkItemDto,
  type UserPublicDto,
} from '@sgu-homework/shared';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpenCheck,
  CalendarClock,
  ChevronRight,
  Clock,
  MapPin,
  RotateCcw,
} from 'lucide-react';
import {
  formatDateTimeRu,
  formatTimeRemainingRu,
  getInitials,
  getStudentStatusBadge,
} from '@/lib/format';

interface HomeTabProps {
  user: UserPublicDto;
  dashboard: StudentDashboardDto | null;
  homeworks: StudentHomeworkItemDto[];
  loading: boolean;
  onOpenHomeworkFilter: (status: HomeworkStudentStatus) => void;
  onOpenHomeworkDetail: (homeworkId: number) => void;
  onOpenSchedule: () => void;
}

export function HomeTab({
  user,
  dashboard,
  homeworks,
  loading,
  onOpenHomeworkFilter,
  onOpenHomeworkDetail,
  onOpenSchedule,
}: HomeTabProps) {
  if (loading && !dashboard) {
    return (
      <div className="space-y-4 p-4">
        <div className="h-28 animate-pulse rounded-3xl bg-slate-200/80" />
        <div className="grid grid-cols-2 gap-3">
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200/80" />
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200/80" />
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200/80" />
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200/80" />
        </div>
        <div className="h-40 animate-pulse rounded-3xl bg-slate-200/80" />
      </div>
    );
  }

  const counts = dashboard?.homeworkCounts ?? {
    current: 0,
    overdue: 0,
    submitted: 0,
    graded: 0,
    rejected: 0,
    total: 0,
  };

  const activeWeekType = dashboard?.currentWeekType ?? getCurrentSguWeekType();
  const activeWeekLabel =
    activeWeekType === 'upper' ? 'Верхняя неделя' : 'Нижняя неделя';

  const upcomingDeadlines = [...homeworks]
    .filter(
      (hw) =>
        hw.computedStatus === 'current' ||
        hw.computedStatus === 'overdue' ||
        hw.computedStatus === 'rejected',
    )
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())
    .slice(0, 2);

  const primaryDeadline = upcomingDeadlines[0] ?? null;
  const secondaryDeadline = upcomingDeadlines[1] ?? null;
  const averageGradeLabel =
    dashboard?.averageGrade !== null && dashboard?.averageGrade !== undefined
      ? dashboard.averageGrade.toFixed(1)
      : '—';

  return (
    <div className="space-y-4 p-4">
      {/* Воздушная карточка профиля и контекста группы */}
      <section className="rounded-3xl border border-slate-200/85 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-3.5">
          <div
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#2563EB] text-sm font-bold text-white shadow-xs"
          >
            {getInitials(user.fullName)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex rounded-lg bg-[#EEF4FF] px-2 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                {user.groupName ? `Группа ${user.groupName}` : 'Студент УЭТК'}
              </span>
              <span className="text-[11px] font-medium text-[#64748B] tabular-nums">
                Всего ДЗ: {counts.total}
              </span>
            </div>
            <h2 className="mt-1 truncate text-base font-semibold tracking-tight text-[#0F172A]">
              {user.fullName}
            </h2>
            {user.curatorName && (
              <p className="mt-0.5 truncate text-xs text-[#64748B]">
                Куратор: {user.curatorName}
              </p>
            )}
          </div>
        </div>
      </section>

      {counts.overdue > 0 && (
        <button
          type="button"
          onClick={() => onOpenHomeworkFilter('overdue')}
          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50/90 px-4 py-3 text-left transition active:scale-[0.99]"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4.5 w-4.5 shrink-0 text-red-600" />
            <span className="text-xs font-semibold text-red-800">
              Просроченные задания: {counts.overdue}
            </span>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-red-500" />
        </button>
      )}

      {/* Основная сетка 2×2: Активные, На проверке, На доработке, Средний балл */}
      <section>
        <div className="mb-2.5 flex items-center justify-between px-0.5">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Учебная сводка
          </h3>
          <span className="text-[11px] font-medium text-[#64748B]">
            Нажмите для перехода
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {/* Плитка 1: Активные */}
          <button
            type="button"
            onClick={() => onOpenHomeworkFilter('current')}
            className="flex flex-col justify-between rounded-2xl border border-slate-200/85 bg-white p-3.5 text-left shadow-xs transition active:scale-[0.98] hover:border-blue-200"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EEF4FF] text-[#2563EB]">
                <BookOpenCheck className="h-4 w-4" />
              </div>
              <ChevronRight className="h-4 w-4 text-slate-300" />
            </div>
            <div className="mt-3">
              <p className="text-2xl font-bold tracking-tight text-[#2563EB] tabular-nums leading-none">
                {counts.current}
              </p>
              <p className="mt-1.5 text-xs font-semibold text-[#0F172A]">
                Активные
              </p>
            </div>
          </button>

          {/* Плитка 2: На проверке */}
          <button
            type="button"
            onClick={() => onOpenHomeworkFilter('submitted')}
            className="flex flex-col justify-between rounded-2xl border border-slate-200/85 bg-white p-3.5 text-left shadow-xs transition active:scale-[0.98] hover:border-amber-200"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <Clock className="h-4 w-4" />
              </div>
              <ChevronRight className="h-4 w-4 text-slate-300" />
            </div>
            <div className="mt-3">
              <p className="text-2xl font-bold tracking-tight text-amber-600 tabular-nums leading-none">
                {counts.submitted}
              </p>
              <p className="mt-1.5 text-xs font-semibold text-[#0F172A]">
                На проверке
              </p>
            </div>
          </button>

          {/* Плитка 3: На доработке (явная плитка в сетке 2×2) */}
          <button
            type="button"
            onClick={() => onOpenHomeworkFilter('rejected')}
            className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left shadow-xs transition active:scale-[0.98] ${
              counts.rejected > 0
                ? 'border-violet-200 bg-violet-50/55 hover:border-violet-300'
                : 'border-slate-200/85 bg-white hover:border-violet-200'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-100/80 text-violet-700">
                <RotateCcw className="h-4 w-4" />
              </div>
              <ChevronRight className="h-4 w-4 text-slate-300" />
            </div>
            <div className="mt-3">
              <p className="text-2xl font-bold tracking-tight text-violet-700 tabular-nums leading-none">
                {counts.rejected}
              </p>
              <p className="mt-1.5 text-xs font-semibold text-[#0F172A]">
                На доработке
              </p>
            </div>
          </button>

          {/* Плитка 4: Средний балл */}
          <button
            type="button"
            onClick={() => onOpenHomeworkFilter('graded')}
            className="flex flex-col justify-between rounded-2xl border border-slate-200/85 bg-white p-3.5 text-left shadow-xs transition active:scale-[0.98] hover:border-emerald-200"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <Award className="h-4 w-4" />
              </div>
              <span className="text-[11px] font-medium text-[#64748B] tabular-nums">
                {counts.graded} оц.
              </span>
            </div>
            <div className="mt-3">
              <p className="text-2xl font-bold tracking-tight text-emerald-600 tabular-nums leading-none">
                {averageGradeLabel}
              </p>
              <p className="mt-1.5 text-xs font-semibold text-[#0F172A]">
                Средний балл
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Карточка ближайшего дедлайна */}
      <section className="rounded-3xl border border-slate-200/85 bg-white p-4 shadow-xs">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-[#2563EB]" />
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Ближайший дедлайн
            </h3>
          </div>
          {upcomingDeadlines.length > 0 && (
            <button
              type="button"
              onClick={() => onOpenHomeworkFilter('current')}
              className="text-xs font-semibold text-[#2563EB]"
            >
              Все задания
            </button>
          )}
        </div>

        {!primaryDeadline ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-[#F8FAFC] px-4 py-5 text-center text-xs text-[#64748B]">
            Активных невыполненных заданий сейчас нет.
          </div>
        ) : (
          <div className="space-y-2.5">
            {(() => {
              const badge = getStudentStatusBadge(primaryDeadline.computedStatus);
              const remaining = formatTimeRemainingRu(primaryDeadline.dueAt);
              const remClass =
                remaining.tone === 'overdue'
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : remaining.tone === 'urgent'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-[#EEF4FF] text-[#1D4ED8] border-blue-200';

              return (
                <button
                  type="button"
                  onClick={() => onOpenHomeworkDetail(primaryDeadline.id)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-blue-200/80 bg-[#F8FAFF] p-3.5 text-left transition active:scale-[0.99] hover:border-blue-300"
                >
                  <div className="min-w-0 flex-1">
                    <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${badge.bgClass} ${badge.textClass} ${badge.borderClass}`}
                      >
                        {badge.label}
                      </span>
                      {remaining.label && (
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold tabular-nums ${remClass}`}
                        >
                          {remaining.label}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs font-semibold text-[#2563EB]">
                      {primaryDeadline.subjectName}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-sm font-semibold leading-snug text-[#0F172A]">
                      {primaryDeadline.title}
                    </p>
                    <p className="mt-1.5 text-[11px] text-[#64748B] tabular-nums">
                      Срок сдачи: {formatDateTimeRu(primaryDeadline.dueAt)}
                    </p>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-[#2563EB]" />
                </button>
              );
            })()}

            {secondaryDeadline && (() => {
              const badge = getStudentStatusBadge(secondaryDeadline.computedStatus);
              return (
                <button
                  type="button"
                  onClick={() => onOpenHomeworkDetail(secondaryDeadline.id)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-[#F8FAFC] px-3.5 py-2.5 text-left transition active:scale-[0.99] hover:border-slate-300"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[11px] font-semibold text-[#526071]">
                        {secondaryDeadline.subjectName}
                      </span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${badge.bgClass} ${badge.textClass}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs font-semibold text-[#0F172A]">
                      {secondaryDeadline.title}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] font-medium text-[#64748B] tabular-nums">
                    {formatDateTimeRu(secondaryDeadline.dueAt)}
                  </span>
                </button>
              );
            })()}
          </div>
        )}
      </section>

      {/* Карточка пар на сегодня */}
      <section className="rounded-3xl border border-slate-200/85 bg-white p-4 shadow-xs">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Пары на сегодня
            </h3>
            <p
              className={`text-[11px] font-semibold ${
                activeWeekType === 'upper' ? 'text-[#2563EB]' : 'text-teal-700'
              }`}
            >
              {activeWeekLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSchedule}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB]"
          >
            <span>Всё расписание</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {!dashboard || dashboard.todaySchedule.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-[#F8FAFC] px-4 py-5 text-center text-xs text-[#64748B]">
            {dashboard?.todayDayOfWeek === 5
              ? 'День самоподготовки — аудиторных пар по расписанию нет.'
              : 'На сегодня занятий в расписании нет.'}
          </div>
        ) : (
          <div className="space-y-2.5">
            {dashboard.todaySchedule.map((pair) => (
              <div
                key={pair.id}
                className="flex items-start gap-3 rounded-2xl border border-slate-200/75 bg-[#F8FAFC] p-3"
              >
                <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-[#EEF4FF] text-[#2563EB]">
                  <span className="text-sm font-bold leading-none tabular-nums">
                    {pair.pairNumber}
                  </span>
                  <span className="mt-0.5 text-[10px] font-medium">пара</span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-semibold text-[#0F172A]">
                    {pair.subjectName}
                  </p>
                  <p className="truncate text-xs text-[#64748B]">
                    {pair.teacherName}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] font-medium text-[#526071] tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-[#2563EB]" />
                      {pair.startTime} – {pair.endTime}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-[#2563EB]" />
                      {pair.room}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
