/**
 * Вкладка «Расписание» мобильного приложения с чередованием Верхняя / Нижняя неделя СГУ и выделением текущего дня.
 * Зачем: показывает актуальную учебную неделю, пары 1–7 и «День самоподготовки» в пятницу.
 */
import {
  DAY_OF_WEEK_LABELS,
  DAYS_OF_WEEK,
  getCurrentSguWeekType,
  SCHEDULE_WEEK_TYPE_LABELS,
  type ActiveCalendarWeekType,
  type DayOfWeek,
  type ScheduleItemDto,
} from '@sgu-homework/shared';
import { BookOpen, CalendarDays, Clock, MapPin, User } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DAY_SHORT_LABELS, getTodayDayOfWeekLocal } from '@/lib/format';

interface ScheduleTabProps {
  schedule: ScheduleItemDto[];
  loading: boolean;
  todayDayOfWeek?: number;
  currentWeekType?: ActiveCalendarWeekType;
}

export function ScheduleTab({
  schedule,
  loading,
  todayDayOfWeek,
  currentWeekType,
}: ScheduleTabProps) {
  const resolvedToday = todayDayOfWeek ?? getTodayDayOfWeekLocal();
  const calendarWeek = currentWeekType ?? getCurrentSguWeekType();

  const userPickedWeekRef = useRef(false);
  const userPickedDayRef = useRef(false);

  const [selectedWeek, setSelectedWeek] = useState<ActiveCalendarWeekType>(
    () => currentWeekType ?? getCurrentSguWeekType(),
  );
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(() => {
    const initial = todayDayOfWeek ?? getTodayDayOfWeekLocal();
    return initial >= 1 && initial <= 6 ? (initial as DayOfWeek) : 1;
  });

  useEffect(() => {
    if (currentWeekType && !userPickedWeekRef.current) {
      setSelectedWeek(currentWeekType);
    }
  }, [currentWeekType]);

  useEffect(() => {
    if (todayDayOfWeek !== undefined && !userPickedDayRef.current) {
      setSelectedDay(
        todayDayOfWeek >= 1 && todayDayOfWeek <= 6
          ? (todayDayOfWeek as DayOfWeek)
          : 1,
      );
    }
  }, [todayDayOfWeek]);

  const dayPairs = schedule
    .filter(
      (item) =>
        item.dayOfWeek === selectedDay &&
        (item.weekType === 'both' || item.weekType === selectedWeek),
    )
    .sort((a, b) => a.pairNumber - b.pairNumber);

  return (
    <div className="space-y-4 p-4">
      {/* Переключатель Верхняя / Нижняя неделя */}
      <div className="rounded-2xl border border-slate-200/85 bg-white p-3.5 shadow-xs">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Учебная неделя СГУ
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
              calendarWeek === 'upper'
                ? 'bg-[#EEF4FF] text-[#1D4ED8]'
                : 'bg-teal-50 text-teal-800'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                calendarWeek === 'upper' ? 'bg-[#2563EB]' : 'bg-teal-600'
              }`}
            />
            Сейчас:{' '}
            {calendarWeek === 'upper' ? 'Верхняя неделя' : 'Нижняя неделя'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F5F7FA] p-1">
          {(['upper', 'lower'] as const).map((wk) => {
            const active = selectedWeek === wk;
            return (
              <button
                key={wk}
                type="button"
                onClick={() => {
                  userPickedWeekRef.current = true;
                  setSelectedWeek(wk);
                }}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  active
                    ? wk === 'upper'
                      ? 'bg-[#2563EB] text-white shadow-xs'
                      : 'bg-teal-600 text-white shadow-xs'
                    : 'text-[#526071] hover:text-[#0F172A]'
                }`}
              >
                {SCHEDULE_WEEK_TYPE_LABELS[wk]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Дни недели Пн–Сб */}
      <div className="grid grid-cols-6 gap-1.5 rounded-2xl border border-slate-200/85 bg-white p-1.5 shadow-xs">
        {DAYS_OF_WEEK.map((day) => {
          const active = selectedDay === day;
          const isToday = resolvedToday === day;

          return (
            <button
              key={day}
              type="button"
              onClick={() => {
                userPickedDayRef.current = true;
                setSelectedDay(day);
              }}
              className={`relative flex flex-col items-center justify-center rounded-xl py-2 text-xs font-semibold transition active:scale-95 ${
                active
                  ? 'bg-[#2563EB] text-white shadow-xs'
                  : isToday
                    ? 'bg-[#EEF4FF] text-[#1D4ED8]'
                    : 'text-[#526071] hover:bg-slate-50'
              }`}
            >
              <span>{DAY_SHORT_LABELS[day]}</span>
              {isToday && (
                <span
                  aria-label="Сегодня"
                  className={`mt-1 h-1.5 w-1.5 rounded-full ${
                    active ? 'bg-white' : 'bg-[#2563EB]'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between px-1">
        <h2 className="text-sm font-semibold text-[#0F172A]">
          {DAY_OF_WEEK_LABELS[selectedDay]}
        </h2>
        {resolvedToday === selectedDay && (
          <span className="rounded-full bg-[#EEF4FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
            Сегодня
          </span>
        )}
      </div>

      {loading && schedule.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-24 animate-pulse rounded-2xl bg-slate-200/80"
            />
          ))}
        </div>
      ) : dayPairs.length === 0 ? (
        selectedDay === 5 ? (
          <div className="rounded-3xl border border-blue-200/80 bg-white p-7 text-center shadow-xs">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF4FF] text-[#2563EB]">
              <BookOpen className="h-6 w-6" />
            </div>
            <p className="text-base font-semibold text-[#0F172A]">
              День самоподготовки
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
              В пятницу аудиторных занятий по расписанию нет — время выделено
              на выполнение домашних и практических заданий.
            </p>
          </div>
        ) : (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <CalendarDays className="mx-auto mb-2.5 h-9 w-9 text-slate-400" />
            <p className="text-sm font-semibold text-[#0F172A]">
              Занятий в этот день нет
            </p>
            <p className="mt-1 text-xs text-[#64748B]">
              Выберите другой день или переключите учебную неделю.
            </p>
          </div>
        )
      ) : (
        <div className="space-y-2.5">
          {dayPairs.map((pair) => (
            <article
              key={pair.id}
              className="flex items-stretch gap-3 rounded-2xl border border-slate-200/85 bg-white p-3.5 shadow-xs"
            >
              <div className="flex w-13 shrink-0 flex-col items-center justify-center rounded-xl bg-[#EEF4FF] text-[#2563EB]">
                <span className="text-lg font-bold leading-none tabular-nums">
                  {pair.pairNumber}
                </span>
                <span className="mt-0.5 text-[10px] font-medium">пара</span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] tabular-nums">
                    <Clock className="h-3.5 w-3.5" />
                    <span>
                      {pair.startTime} – {pair.endTime}
                    </span>
                  </div>
                  {pair.weekType !== 'both' && (
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                        pair.weekType === 'upper'
                          ? 'bg-[#EEF4FF] text-[#1D4ED8]'
                          : 'bg-teal-50 text-teal-800'
                      }`}
                    >
                      {SCHEDULE_WEEK_TYPE_LABELS[pair.weekType]}
                    </span>
                  )}
                </div>

                <h3 className="mt-1 text-sm font-semibold leading-snug text-[#0F172A]">
                  {pair.subjectName ?? `Предмет #${pair.subjectId}`}
                </h3>

                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
                  <p className="flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>{pair.room}</span>
                  </p>
                  <p className="flex min-w-0 items-center gap-1">
                    <User className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">
                      {pair.teacherName ?? `Преподаватель #${pair.teacherId}`}
                    </span>
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
