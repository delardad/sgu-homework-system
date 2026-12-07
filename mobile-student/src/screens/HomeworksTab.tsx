/**
 * Вкладка «Задания» мобильного приложения студента.
 * Зачем: отображает предметный фильтр, компактные прокручиваемые фильтры-чипы, статус-бейджи и оставшееся время до дедлайна.
 */
import type {
  HomeworkStudentStatus,
  StudentHomeworkItemDto,
} from '@sgu-homework/shared';
import { BookOpenCheck, Calendar, ChevronRight, Clock } from 'lucide-react';
import {
  formatDateShortRu,
  formatTimeRemainingRu,
  getStudentStatusBadge,
} from '@/lib/format';

export type HomeworkFilterTab = 'all' | HomeworkStudentStatus;

interface HomeworksTabProps {
  homeworks: StudentHomeworkItemDto[];
  loading: boolean;
  statusFilter: HomeworkFilterTab;
  subjectFilterId: number | null;
  onChangeStatusFilter: (tab: HomeworkFilterTab) => void;
  onChangeSubjectFilter: (subjectId: number | null) => void;
  onSelectHomework: (homeworkId: number) => void;
}

const STATUS_TABS: Array<{ key: HomeworkFilterTab; label: string }> = [
  { key: 'all', label: 'Все' },
  { key: 'current', label: 'Текущие' },
  { key: 'submitted', label: 'На проверке' },
  { key: 'rejected', label: 'На доработке' },
  { key: 'overdue', label: 'Просрочено' },
  { key: 'graded', label: 'Проверено' },
];

export function HomeworksTab({
  homeworks,
  loading,
  statusFilter,
  subjectFilterId,
  onChangeStatusFilter,
  onChangeSubjectFilter,
  onSelectHomework,
}: HomeworksTabProps) {
  const subjectsMap = new Map<number, string>();
  for (const hw of homeworks) {
    if (hw.subjectName) {
      subjectsMap.set(hw.subjectId, hw.subjectName);
    }
  }
  const subjects = [...subjectsMap.entries()].map(([id, name]) => ({
    id,
    name,
  }));

  const filtered = homeworks.filter((hw) => {
    if (statusFilter !== 'all' && hw.computedStatus !== statusFilter) {
      return false;
    }
    if (subjectFilterId !== null && hw.subjectId !== subjectFilterId) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-3.5 p-4">
      {/* Фильтр по предмету */}
      <div>
        <label
          htmlFor="student-subject-filter"
          className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#64748B]"
        >
          Предмет
        </label>
        <select
          id="student-subject-filter"
          value={subjectFilterId ?? ''}
          onChange={(e) =>
            onChangeSubjectFilter(e.target.value ? Number(e.target.value) : null)
          }
          className="w-full rounded-2xl border border-slate-200/90 bg-white px-3.5 py-2.5 text-sm font-medium text-[#0F172A] shadow-xs outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
        >
          <option value="">Все предметы</option>
          {subjects.map((subject) => (
            <option key={subject.id} value={subject.id}>
              {subject.name}
            </option>
          ))}
        </select>
      </div>

      {/* Компактные горизонтально-прокручиваемые фильтры-чипы без обрезания у правого края */}
      <div className="-mx-4 overflow-x-auto no-scrollbar">
        <div className="inline-flex min-w-max items-center gap-1.5 px-4 py-1">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.key;
            const count =
              tab.key === 'all'
                ? homeworks.length
                : homeworks.filter((h) => h.computedStatus === tab.key).length;

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onChangeStatusFilter(tab.key)}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
                  active
                    ? 'bg-[#2563EB] text-white shadow-xs'
                    : 'border border-slate-200/90 bg-white text-[#526071] hover:bg-slate-50 hover:text-[#0F172A]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 text-[#526071]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Список карточек ДЗ */}
      {loading && homeworks.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-32 animate-pulse rounded-2xl bg-slate-200/80"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <BookOpenCheck className="mx-auto mb-2.5 h-9 w-9 text-slate-400" />
          <p className="text-sm font-semibold text-[#0F172A]">
            Заданий в этом разделе нет
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            Выберите другой фильтр статуса или сбросьте фильтр по предмету.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((hw) => {
            const badge = getStudentStatusBadge(hw.computedStatus);
            const grade = hw.submission?.grade5Scale ?? null;
            const showRemaining =
              hw.computedStatus === 'current' ||
              hw.computedStatus === 'overdue' ||
              hw.computedStatus === 'rejected';
            const remaining = showRemaining
              ? formatTimeRemainingRu(hw.dueAt)
              : null;

            return (
              <button
                key={hw.id}
                type="button"
                onClick={() => onSelectHomework(hw.id)}
                className="relative flex w-full items-stretch overflow-hidden rounded-2xl border border-slate-200/85 bg-white text-left shadow-xs transition active:scale-[0.99] hover:border-blue-200"
              >
                <div
                  className="w-1 shrink-0"
                  style={{ backgroundColor: badge.colorHex }}
                />

                <div className="flex min-w-0 flex-1 items-center justify-between gap-3 p-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${badge.bgClass} ${badge.textClass} ${badge.borderClass}`}
                      >
                        {badge.label}
                      </span>
                      <span className="truncate text-[11px] font-semibold text-[#2563EB]">
                        {hw.subjectName}
                      </span>
                    </div>

                    <h3 className="line-clamp-2 text-[14px] font-semibold leading-snug text-[#0F172A]">
                      {hw.title}
                    </h3>

                    <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#64748B] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3 text-slate-400" />
                        Срок: {formatDateShortRu(hw.dueAt)}
                      </span>
                      {remaining?.label && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold ${
                            remaining.tone === 'overdue'
                              ? 'bg-red-50 text-red-700'
                              : remaining.tone === 'urgent'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-slate-100 text-[#526071]'
                          }`}
                        >
                          <Clock className="h-3 w-3" />
                          {remaining.label}
                        </span>
                      )}
                    </div>
                  </div>

                  {hw.computedStatus === 'graded' && grade !== null ? (
                    <div
                      aria-label={`Оценка ${grade}`}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 text-lg font-bold text-emerald-700 tabular-nums"
                    >
                      {grade}
                    </div>
                  ) : (
                    <ChevronRight className="h-4.5 w-4.5 shrink-0 text-slate-400" />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
