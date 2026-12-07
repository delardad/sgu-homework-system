'use client';

/**
 * Страница управления расписанием занятий (/schedule).
 * Зачем: отображает недельную сетку Пн–Сб с чётким разделением верхней и нижней недели СГУ, выделением сегодняшнего дня и поддержкой пар 1–7.
 */
import {
  createScheduleItemRequestSchema,
  DAY_OF_WEEK_LABELS,
  DAYS_OF_WEEK,
  getCurrentSguWeekType,
  PAIR_NUMBERS,
  SCHEDULE_WEEK_TYPE_LABELS,
  SCHEDULE_WEEK_TYPES,
  type GroupDto,
  type ScheduleItemDto,
  type ScheduleWeekType,
  type SubjectDto,
  type UserPublicDto,
  updateScheduleItemRequestSchema,
} from '@sgu-homework/shared';
import {
  CalendarDays,
  Clock,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from 'react';
import { useAuth } from '@/components/auth-provider';
import { Modal } from '@/components/modal';
import { PortalShell } from '@/components/portal-shell';
import { useToast } from '@/components/toast-provider';
import { api, ApiClientError } from '@/lib/api';
import { getTodayDayOfWeekMoscow, PAIR_TIME_PRESETS } from '@/lib/format';

type ScheduleWeekFilter = 'upper' | 'lower' | 'all';

const subscribeNoop = () => () => {};

export default function SchedulePage() {
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();
  const isAdmin = user?.role === 'admin';

  const [currentSguWeek] = useState<'upper' | 'lower'>(() =>
    getCurrentSguWeekType(),
  );
  const [weekFilter, setWeekFilter] = useState<ScheduleWeekFilter>(() =>
    getCurrentSguWeekType(),
  );
  const todayDayOfWeek = useSyncExternalStore(
    subscribeNoop,
    () => getTodayDayOfWeekMoscow(),
    () => null,
  );

  const [groups, setGroups] = useState<GroupDto[]>([]);
  const [subjects, setSubjects] = useState<SubjectDto[]>([]);
  const [staffUsers, setStaffUsers] = useState<UserPublicDto[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const [schedule, setSchedule] = useState<ScheduleItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Модальное окно добавления/редактирования пары
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ScheduleItemDto | null>(null);
  const [formGroupId, setFormGroupId] = useState<string>('');
  const [formSubjectId, setFormSubjectId] = useState<string>('');
  const [formTeacherId, setFormTeacherId] = useState<string>('');
  const [formDayOfWeek, setFormDayOfWeek] = useState<number>(1);
  const [formWeekType, setFormWeekType] = useState<ScheduleWeekType>('both');
  const [formPairNumber, setFormPairNumber] = useState<number>(1);
  const [formStartTime, setFormStartTime] = useState(PAIR_TIME_PRESETS[1]!.start);
  const [formEndTime, setFormEndTime] = useState(PAIR_TIME_PRESETS[1]!.end);
  const [formRoom, setFormRoom] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSaving, setFormSaving] = useState(false);

  // Модальное окно удаления пары
  const [deletingItem, setDeletingItem] = useState<ScheduleItemDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadMetaAndSchedule = useCallback(
    async (groupIdOverride?: number | null) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const [meta, adminUsers] = await Promise.all([
          api.getTeacherMeta(),
          isAdmin ? api.getAdminUsers() : Promise.resolve(null),
        ]);
        setGroups(meta.groups);
        setSubjects(meta.subjects);
        if (adminUsers) {
          setStaffUsers(
            adminUsers.filter(
              (u) => u.role === 'teacher' || u.role === 'admin',
            ),
          );
        }

        const activeGroupId =
          groupIdOverride ??
          selectedGroupId ??
          (meta.groups[0] ? meta.groups[0].id : null);

        if (activeGroupId !== selectedGroupId) {
          setSelectedGroupId(activeGroupId);
        }

        if (activeGroupId !== null) {
          const items = await api.getTeacherSchedule({ groupId: activeGroupId });
          setSchedule(items);
        } else {
          setSchedule([]);
        }
      } catch (error) {
        setErrorMessage(
          error instanceof ApiClientError
            ? error.message
            : 'Не удалось загрузить расписание занятий',
        );
      } finally {
        setLoading(false);
      }
    },
    [selectedGroupId, isAdmin],
  );

  useEffect(() => {
    let active = true;
    async function fetchInitial() {
      try {
        const [meta, adminUsers] = await Promise.all([
          api.getTeacherMeta(),
          isAdmin ? api.getAdminUsers() : Promise.resolve(null),
        ]);
        if (!active) return;
        setGroups(meta.groups);
        setSubjects(meta.subjects);
        if (adminUsers) {
          setStaffUsers(
            adminUsers.filter(
              (u) => u.role === 'teacher' || u.role === 'admin',
            ),
          );
        }

        const defaultGroupId = meta.groups[0] ? meta.groups[0].id : null;
        setSelectedGroupId(defaultGroupId);

        if (defaultGroupId !== null) {
          const items = await api.getTeacherSchedule({ groupId: defaultGroupId });
          if (!active) return;
          setSchedule(items);
        } else {
          setSchedule([]);
        }
        setErrorMessage(null);
      } catch (error) {
        if (!active) return;
        setErrorMessage(
          error instanceof ApiClientError
            ? error.message
            : 'Не удалось загрузить расписание занятий',
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    void fetchInitial();
    return () => {
      active = false;
    };
  }, [isAdmin]);

  function openAddModal(dayOfWeek = 1) {
    setEditingItem(null);
    setFormGroupId(
      selectedGroupId
        ? String(selectedGroupId)
        : groups[0]
          ? String(groups[0].id)
          : '',
    );
    const defaultSubject = subjects[0];
    setFormSubjectId(defaultSubject ? String(defaultSubject.id) : '');
    setFormTeacherId(
      defaultSubject
        ? String(defaultSubject.teacherId)
        : staffUsers[0]
          ? String(staffUsers[0].id)
          : '',
    );
    setFormDayOfWeek(dayOfWeek);
    setFormWeekType(weekFilter === 'all' ? 'both' : weekFilter);
    setFormPairNumber(1);
    setFormStartTime(PAIR_TIME_PRESETS[1]!.start);
    setFormEndTime(PAIR_TIME_PRESETS[1]!.end);
    setFormRoom('ауд. 201/1');
    setFormError(null);
    setFormOpen(true);
  }

  function openEditModal(item: ScheduleItemDto) {
    setEditingItem(item);
    setFormGroupId(String(item.groupId));
    setFormSubjectId(String(item.subjectId));
    setFormTeacherId(String(item.teacherId));
    setFormDayOfWeek(item.dayOfWeek);
    setFormWeekType(item.weekType);
    setFormPairNumber(item.pairNumber);
    setFormStartTime(item.startTime);
    setFormEndTime(item.endTime);
    setFormRoom(item.room);
    setFormError(null);
    setFormOpen(true);
  }

  function handlePairChange(pairNum: number) {
    setFormPairNumber(pairNum);
    if (!editingItem && PAIR_TIME_PRESETS[pairNum]) {
      setFormStartTime(PAIR_TIME_PRESETS[pairNum]!.start);
      setFormEndTime(PAIR_TIME_PRESETS[pairNum]!.end);
    }
  }

  async function handleSaveSchedule(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    const payload = {
      groupId: Number(formGroupId),
      subjectId: Number(formSubjectId),
      ...(user?.role === 'admin' && formTeacherId
        ? { teacherId: Number(formTeacherId) }
        : {}),
      dayOfWeek: formDayOfWeek,
      weekType: formWeekType,
      pairNumber: formPairNumber,
      startTime: formStartTime.trim(),
      endTime: formEndTime.trim(),
      room: formRoom.trim(),
    };

    const schema = editingItem
      ? updateScheduleItemRequestSchema
      : createScheduleItemRequestSchema;
    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      setFormError(
        parsed.error.issues[0]?.message ?? 'Проверьте параметры занятия',
      );
      return;
    }

    setFormSaving(true);
    try {
      if (editingItem) {
        await api.updateScheduleItem(editingItem.id, parsed.data);
        showSuccess('Расписание обновлено, студенты группы уведомлены');
      } else {
        await api.createScheduleItem(payload);
        showSuccess('Занятие добавлено, студенты группы уведомлены');
      }
      setFormOpen(false);
      await loadMetaAndSchedule(Number(formGroupId));
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : 'Не удалось сохранить занятие';
      setFormError(msg);
      showError(msg);
    } finally {
      setFormSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingItem) return;
    setDeleting(true);
    try {
      await api.deleteScheduleItem(deletingItem.id);
      showSuccess('Занятие удалено, студенты группы уведомлены');
      setDeletingItem(null);
      await loadMetaAndSchedule(selectedGroupId);
    } catch (error) {
      showError(
        error instanceof ApiClientError
          ? error.message
          : 'Не удалось удалить занятие',
      );
    } finally {
      setDeleting(false);
    }
  }

  const canManageItem = (item: ScheduleItemDto): boolean => {
    if (!user) return false;
    return user.role === 'admin' || item.teacherId === user.id;
  };

  const currentWeekBadgeClass =
    currentSguWeek === 'upper'
      ? 'border-blue-200 bg-[#EEF4FF] text-[#1D4ED8]'
      : 'border-teal-200 bg-teal-50 text-teal-800';

  return (
    <PortalShell
      title="Расписание занятий"
      subtitle="Недельная сетка Пн–Сб с учётом верхней и нижней недели СГУ и пар 1–7"
    >
      <section className="mb-6 space-y-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="sm:w-72">
            <label
              htmlFor="schedule-group"
              className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#64748B]"
            >
              Учебная группа
            </label>
            <select
              id="schedule-group"
              value={selectedGroupId ?? ''}
              onChange={(e) => {
                const nextId = e.target.value ? Number(e.target.value) : null;
                setSelectedGroupId(nextId);
                void loadMetaAndSchedule(nextId);
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#0F172A] outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
            >
              {groups.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name} ({group.course} курс)
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadMetaAndSchedule(selectedGroupId)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-[#0F172A] transition hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 text-[#526071] ${loading ? 'animate-spin' : ''}`}
              />
              <span>Обновить</span>
            </button>
            <button
              type="button"
              onClick={() => openAddModal(1)}
              disabled={groups.length === 0 || subjects.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-[#1D4ED8] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>Добавить пару</span>
            </button>
          </div>
        </div>

        {/* Бейдж текущей недели и визуальный переключатель Верхняя / Нижняя / Все */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold ${currentWeekBadgeClass}`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  currentSguWeek === 'upper' ? 'bg-[#2563EB]' : 'bg-teal-600'
                }`}
              />
              <span>
                Сейчас по календарю СГУ:{' '}
                {currentSguWeek === 'upper'
                  ? 'Верхняя неделя'
                  : 'Нижняя неделя'}
              </span>
            </div>
            {todayDayOfWeek !== null &&
              todayDayOfWeek >= 1 &&
              todayDayOfWeek <= 6 && (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F172A]">
                  <CalendarDays className="h-3.5 w-3.5 text-[#2563EB]" />
                  <span>
                    Сегодня: {DAY_OF_WEEK_LABELS[todayDayOfWeek as 1 | 2 | 3 | 4 | 5 | 6]}
                  </span>
                </span>
              )}
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-1">
            {(
              [
                {
                  key: 'upper',
                  label: 'Верхняя неделя',
                  activeClass: 'bg-[#2563EB] text-white shadow-xs',
                  dotColor: '#2563EB',
                },
                {
                  key: 'lower',
                  label: 'Нижняя неделя',
                  activeClass: 'bg-teal-600 text-white shadow-xs',
                  dotColor: '#0D9488',
                },
                {
                  key: 'all',
                  label: 'Все недели',
                  activeClass: 'bg-[#0F172A] text-white shadow-xs',
                  dotColor: '#64748B',
                },
              ] as const
            ).map((tab) => {
              const active = weekFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setWeekFilter(tab.key)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? tab.activeClass
                      : 'text-[#526071] hover:text-[#0F172A]'
                  }`}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{
                      backgroundColor: active ? '#FFFFFF' : tab.dotColor,
                    }}
                  />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {errorMessage && (
        <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div
              key={idx}
              className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {DAYS_OF_WEEK.map((day) => {
            const isToday = todayDayOfWeek === day;
            const dayItems = schedule
              .filter(
                (item) =>
                  item.dayOfWeek === day &&
                  (weekFilter === 'all' ||
                    item.weekType === 'both' ||
                    item.weekType === weekFilter),
              )
              .sort((a, b) => a.pairNumber - b.pairNumber);

            return (
              <section
                key={day}
                className={`flex flex-col overflow-hidden rounded-2xl border bg-white shadow-xs transition ${
                  isToday
                    ? 'border-[#2563EB]/60 ring-2 ring-blue-500/12'
                    : 'border-slate-200/90'
                }`}
              >
                <div
                  className={`flex items-center justify-between border-b px-4 py-3 ${
                    isToday
                      ? 'border-blue-200/80 bg-[#EEF4FF]/70'
                      : 'border-slate-200/80 bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <CalendarDays
                      className={`h-4 w-4 ${
                        isToday ? 'text-[#2563EB]' : 'text-slate-500'
                      }`}
                    />
                    <h2 className="text-sm font-semibold text-[#0F172A]">
                      {DAY_OF_WEEK_LABELS[day]}
                    </h2>
                    {isToday && (
                      <span className="rounded-md bg-[#2563EB] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                        Сегодня
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openAddModal(day)}
                    disabled={groups.length === 0 || subjects.length === 0}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[#2563EB] transition hover:bg-blue-50 disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Добавить</span>
                  </button>
                </div>

                <div className="flex-1 space-y-2.5 p-4">
                  {dayItems.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] px-3 py-8 text-center text-xs text-[#64748B]">
                      {day === 5 ? (
                        <span className="font-semibold text-[#0F172A]">
                          День самоподготовки
                        </span>
                      ) : (
                        'Занятий нет'
                      )}
                    </div>
                  ) : (
                    dayItems.map((item) => {
                      const editable = canManageItem(item);
                      const weekTagClass =
                        item.weekType === 'upper'
                          ? 'border-blue-200 bg-[#EEF4FF] text-[#1D4ED8]'
                          : item.weekType === 'lower'
                            ? 'border-teal-200 bg-teal-50 text-teal-800'
                            : 'border-slate-200 bg-white text-[#526071]';

                      return (
                        <div
                          key={item.id}
                          className="group rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3.5 transition hover:border-slate-300 hover:bg-white"
                        >
                          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="rounded-md bg-[#EEF4FF] px-2 py-0.5 text-xs font-bold text-[#1D4ED8] tabular-nums">
                                {item.pairNumber}-я пара
                              </span>
                              {item.weekType !== 'both' && (
                                <span
                                  className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${weekTagClass}`}
                                >
                                  {SCHEDULE_WEEK_TYPE_LABELS[item.weekType]}
                                </span>
                              )}
                            </div>
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#526071] tabular-nums">
                              <Clock className="h-3.5 w-3.5 text-slate-400" />
                              {item.startTime} – {item.endTime}
                            </span>
                          </div>

                          <p className="text-sm font-semibold text-[#0F172A]">
                            {item.subjectName ?? `Предмет #${item.subjectId}`}
                          </p>
                          <p className="mt-0.5 text-xs text-[#526071]">
                            {item.teacherName ?? `Преподаватель #${item.teacherId}`}
                          </p>

                          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2">
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0F172A]">
                              <MapPin className="h-3.5 w-3.5 text-[#2563EB]" />
                              {item.room}
                            </span>

                            {editable ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(item)}
                                  aria-label="Редактировать пару"
                                  className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-[#2563EB]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingItem(item)}
                                  aria-label="Удалить пару"
                                  className="rounded-lg p-1.5 text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                Другой преподаватель
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Модальное окно добавления / редактирования пары */}
      <Modal
        open={formOpen}
        title={
          editingItem
            ? 'Редактирование пары в расписании'
            : 'Добавить пару в расписание'
        }
        subtitle="После сохранения студентам группы придёт уведомление об изменении расписания"
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSaveSchedule} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Группа
              </label>
              <select
                required
                value={formGroupId}
                onChange={(e) => setFormGroupId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#2563EB]"
              >
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Предмет
              </label>
              <select
                required
                value={formSubjectId}
                onChange={(e) => {
                  const nextSubjectId = e.target.value;
                  setFormSubjectId(nextSubjectId);
                  if (!editingItem) {
                    const matched = subjects.find(
                      (s) => String(s.id) === nextSubjectId,
                    );
                    if (matched) {
                      setFormTeacherId(String(matched.teacherId));
                    }
                  }
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#2563EB]"
              >
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {user?.role === 'admin' && (
            <div>
              <label
                htmlFor="schedule-form-teacher"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#64748B]"
              >
                Преподаватель (при замене можно выбрать другого)
              </label>
              <select
                id="schedule-form-teacher"
                required
                value={formTeacherId}
                onChange={(e) => setFormTeacherId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#2563EB]"
              >
                {staffUsers.map((staff) => (
                  <option key={staff.id} value={staff.id}>
                    {staff.fullName} (@{staff.login})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                День недели
              </label>
              <select
                value={formDayOfWeek}
                onChange={(e) => setFormDayOfWeek(Number(e.target.value))}
                className="h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#2563EB]"
              >
                {DAYS_OF_WEEK.map((day) => (
                  <option key={day} value={day}>
                    {DAY_OF_WEEK_LABELS[day]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Неделя
              </label>
              <select
                value={formWeekType}
                onChange={(e) =>
                  setFormWeekType(e.target.value as ScheduleWeekType)
                }
                className="h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#2563EB]"
              >
                {SCHEDULE_WEEK_TYPES.map((wk) => (
                  <option key={wk} value={wk}>
                    {SCHEDULE_WEEK_TYPE_LABELS[wk]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Пара (1–7)
              </label>
              <select
                value={formPairNumber}
                onChange={(e) => handlePairChange(Number(e.target.value))}
                className="h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#2563EB]"
              >
                {PAIR_NUMBERS.map((num) => (
                  <option key={num} value={num}>
                    {num}-я пара
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Начало (ЧЧ:ММ)
              </label>
              <input
                type="time"
                required
                value={formStartTime}
                onChange={(e) => setFormStartTime(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Окончание (ЧЧ:ММ)
              </label>
              <input
                type="time"
                required
                value={formEndTime}
                onChange={(e) => setFormEndTime(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Аудитория
              </label>
              <input
                type="text"
                required
                maxLength={64}
                value={formRoom}
                onChange={(e) => setFormRoom(e.target.value)}
                placeholder="ауд. 201/1"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-[#526071] hover:bg-slate-50"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={formSaving}
              className="rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              {formSaving ? 'Сохранение...' : 'Сохранить'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Модальное окно удаления пары */}
      <Modal
        open={deletingItem !== null}
        title="Удаление пары из расписания"
        onClose={() => setDeletingItem(null)}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-[#526071]">
            Удалить занятие{' '}
            <strong className="text-[#0F172A]">
              «{deletingItem?.subjectName}»
            </strong>{' '}
            ({deletingItem?.pairNumber}-я пара, {deletingItem?.room})? Студенты
            группы получат уведомление об изменении.
          </p>
          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setDeletingItem(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-[#526071] hover:bg-slate-50"
            >
              Отмена
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
              className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
            >
              {deleting ? 'Удаление...' : 'Удалить пару'}
            </button>
          </div>
        </div>
      </Modal>
    </PortalShell>
  );
}
