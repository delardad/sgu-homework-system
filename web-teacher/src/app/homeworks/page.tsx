'use client';

/**
 * Страница управления домашними заданиями (/homeworks).
 * Зачем: выводит KPI-метрики, прогресс сдачи по группе, фильтрацию, создание (с автоуведомлением студентов), редактирование и удаление ДЗ.
 */
import {
  createHomeworkRequestSchema,
  type GroupDto,
  type SubjectDto,
  type TeacherHomeworkItemDto,
  updateHomeworkRequestSchema,
} from '@sgu-homework/shared';
import {
  BookOpenCheck,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FilterX,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Modal } from '@/components/modal';
import { PortalShell } from '@/components/portal-shell';
import { useToast } from '@/components/toast-provider';
import { api, ApiClientError } from '@/lib/api';
import {
  formatDateTimeRu,
  fromDateTimeLocalInputValue,
  getDefaultDueDateInputValue,
  getHomeworkDeadlineStatus,
  toDateTimeLocalInputValue,
} from '@/lib/format';

export default function HomeworksPage() {
  const { showSuccess, showError } = useToast();

  const [groups, setGroups] = useState<GroupDto[]>([]);
  const [subjects, setSubjects] = useState<SubjectDto[]>([]);
  const [homeworks, setHomeworks] = useState<TeacherHomeworkItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [filterGroupId, setFilterGroupId] = useState<string>('');
  const [filterSubjectId, setFilterSubjectId] = useState<string>('');
  const [nowMs, setNowMs] = useState<number>(0);

  // Модальное окно создания/редактирования
  const [formOpen, setFormOpen] = useState(false);
  const [editingHomework, setEditingHomework] =
    useState<TeacherHomeworkItemDto | null>(null);
  const [formGroupId, setFormGroupId] = useState<string>('');
  const [formSubjectId, setFormSubjectId] = useState<string>('');
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formAttachmentNote, setFormAttachmentNote] = useState('');
  const [formDueAt, setFormDueAt] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSaving, setFormSaving] = useState(false);

  // Модальное окно подтверждения удаления
  const [deletingHomework, setDeletingHomework] =
    useState<TeacherHomeworkItemDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const reloadData = useCallback(async (groupFilter: string, subjectFilter: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const [meta, hwList] = await Promise.all([
        api.getTeacherMeta(),
        api.getTeacherHomeworks({
          groupId: groupFilter ? Number(groupFilter) : undefined,
          subjectId: subjectFilter ? Number(subjectFilter) : undefined,
        }),
      ]);
      setGroups(meta.groups);
      setSubjects(meta.subjects);
      setHomeworks(hwList);
      setNowMs(Date.now());
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : 'Не удалось загрузить домашние задания';
      setLoadError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function fetchFiltered() {
      try {
        const [meta, hwList] = await Promise.all([
          api.getTeacherMeta(),
          api.getTeacherHomeworks({
            groupId: filterGroupId ? Number(filterGroupId) : undefined,
            subjectId: filterSubjectId ? Number(filterSubjectId) : undefined,
          }),
        ]);
        if (!active) return;
        setGroups(meta.groups);
        setSubjects(meta.subjects);
        setHomeworks(hwList);
        setNowMs(Date.now());
        setLoadError(null);
      } catch (error) {
        if (!active) return;
        setLoadError(
          error instanceof ApiClientError
            ? error.message
            : 'Не удалось загрузить домашние задания',
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    void fetchFiltered();
    return () => {
      active = false;
    };
  }, [filterGroupId, filterSubjectId]);

  const kpi = useMemo(() => {
    const totalHomeworks = homeworks.length;
    const waitingReview = homeworks.reduce(
      (sum, hw) => sum + hw.submittedCount,
      0,
    );
    const returnedCount = homeworks.reduce(
      (sum, hw) => sum + hw.rejectedCount,
      0,
    );
    const gradedTotal = homeworks.reduce((sum, hw) => sum + hw.gradedCount, 0);
    const activeDeadlines =
      nowMs > 0
        ? homeworks.filter((hw) => new Date(hw.dueAt).getTime() >= nowMs).length
        : homeworks.length;
    return {
      totalHomeworks,
      waitingReview,
      returnedCount,
      gradedTotal,
      activeDeadlines,
    };
  }, [homeworks, nowMs]);

  function openCreateModal() {
    setEditingHomework(null);
    setFormGroupId(filterGroupId || (groups[0] ? String(groups[0].id) : ''));
    setFormSubjectId(
      filterSubjectId || (subjects[0] ? String(subjects[0].id) : ''),
    );
    setFormTitle('');
    setFormDescription('');
    setFormAttachmentNote('');
    setFormDueAt(getDefaultDueDateInputValue(3));
    setFormError(null);
    setFormOpen(true);
  }

  function openEditModal(hw: TeacherHomeworkItemDto) {
    setEditingHomework(hw);
    setFormGroupId(String(hw.groupId));
    setFormSubjectId(String(hw.subjectId));
    setFormTitle(hw.title);
    setFormDescription(hw.description);
    setFormAttachmentNote(hw.attachmentNote ?? '');
    setFormDueAt(toDateTimeLocalInputValue(hw.dueAt));
    setFormError(null);
    setFormOpen(true);
  }

  async function handleSaveHomework(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    const dueIso = fromDateTimeLocalInputValue(formDueAt);
    if (!dueIso) {
      setFormError('Укажите корректную дату и время срока сдачи');
      return;
    }

    const payload = {
      groupId: Number(formGroupId),
      subjectId: Number(formSubjectId),
      title: formTitle.trim(),
      description: formDescription.trim(),
      attachmentNote: formAttachmentNote.trim() || null,
      dueAt: dueIso,
    };

    const schema = editingHomework
      ? updateHomeworkRequestSchema
      : createHomeworkRequestSchema;
    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      setFormError(
        parsed.error.issues[0]?.message ?? 'Проверьте корректность полей задания',
      );
      return;
    }

    setFormSaving(true);
    try {
      if (editingHomework) {
        await api.updateHomework(editingHomework.id, parsed.data);
        showSuccess('Домашнее задание обновлено');
      } else {
        await api.createHomework(payload);
        showSuccess('Задание создано, студенты группы уведомлены');
      }
      setFormOpen(false);
      await reloadData(filterGroupId, filterSubjectId);
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : 'Не удалось сохранить домашнее задание';
      setFormError(msg);
      showError(msg);
    } finally {
      setFormSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingHomework) return;
    setDeleting(true);
    try {
      await api.deleteHomework(deletingHomework.id);
      showSuccess('Домашнее задание удалено');
      setDeletingHomework(null);
      await reloadData(filterGroupId, filterSubjectId);
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : 'Не удалось удалить домашнее задание';
      showError(msg);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <PortalShell
      title="Домашние задания"
      subtitle="Выдача заданий учебным группам и контроль хода выполнения"
    >
      {/* Полоса KPI-метрик */}
      <section className="mb-5 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#64748B]">
              Всего ДЗ
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EEF4FF] text-[#2563EB]">
              <BookOpenCheck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums">
            {kpi.totalHomeworks}
          </p>
          <p className="mt-1 text-[11px] text-[#64748B]">
            Активных по сроку: {kpi.activeDeadlines}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#64748B]">
              Ждут проверки
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <p
            className={`mt-2.5 text-2xl font-bold tracking-tight tabular-nums ${
              kpi.waitingReview > 0 ? 'text-amber-700' : 'text-[#0F172A]'
            }`}
          >
            {kpi.waitingReview}
          </p>
          <p className="mt-1 text-[11px] text-[#64748B]">
            Отправленных студентами работ
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#64748B]">
              Возвращены на доработку
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
              <RotateCcw className="h-4 w-4" />
            </div>
          </div>
          <p
            className={`mt-2.5 text-2xl font-bold tracking-tight tabular-nums ${
              kpi.returnedCount > 0 ? 'text-violet-700' : 'text-[#0F172A]'
            }`}
          >
            {kpi.returnedCount}
          </p>
          <p className="mt-1 text-[11px] text-[#64748B]">
            Ожидают исправления ответа
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#64748B]">
              Оценено работ
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl font-bold tracking-tight text-emerald-700 tabular-nums">
            {kpi.gradedTotal}
          </p>
          <p className="mt-1 text-[11px] text-[#64748B]">
            Выставлены оценки 2–5
          </p>
        </div>
      </section>

      {/* Панель фильтров и действий */}
      <section className="mb-6 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:max-w-xl">
            <div>
              <label
                htmlFor="filter-group"
                className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#64748B]"
              >
                Учебная группа
              </label>
              <select
                id="filter-group"
                value={filterGroupId}
                onChange={(e) => setFilterGroupId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#0F172A] outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
              >
                <option value="">Все группы</option>
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name} ({group.course} курс)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-subject"
                className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#64748B]"
              >
                Предмет
              </label>
              <select
                id="filter-subject"
                value={filterSubjectId}
                onChange={(e) => setFilterSubjectId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#0F172A] outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
              >
                <option value="">Все предметы</option>
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(filterGroupId || filterSubjectId) && (
              <button
                type="button"
                onClick={() => {
                  setFilterGroupId('');
                  setFilterSubjectId('');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-[#526071] transition hover:bg-slate-50 hover:text-[#0F172A]"
              >
                <FilterX className="h-4 w-4" />
                <span>Сбросить</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void reloadData(filterGroupId, filterSubjectId)}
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
              onClick={openCreateModal}
              disabled={groups.length === 0 || subjects.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-[#1D4ED8] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>Создать задание</span>
            </button>
          </div>
        </div>
      </section>

      {loadError && (
        <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {loadError}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
            />
          ))}
        </div>
      ) : homeworks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <BookOpenCheck className="mx-auto mb-3 h-10 w-10 text-slate-400" />
          <h2 className="text-base font-semibold text-[#0F172A]">
            Домашние задания не найдены
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            {filterGroupId || filterSubjectId
              ? 'Попробуйте сбросить фильтры или создать новое задание.'
              : 'Создайте первое домашнее задание, чтобы студенты получили уведомление.'}
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            disabled={groups.length === 0 || subjects.length === 0}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1D4ED8] disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>Создать задание</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {homeworks.map((hw) => {
            const totalSubmitted = Math.min(
              hw.totalStudents,
              hw.submittedCount + hw.gradedCount + hw.rejectedCount,
            );
            const totalBase = Math.max(hw.totalStudents, 1);
            const submittedPercent =
              hw.totalStudents > 0
                ? Math.min(100, Math.round((totalSubmitted / totalBase) * 100))
                : 0;
            const gradedPct =
              hw.totalStudents > 0
                ? Math.min(100, (hw.gradedCount / totalBase) * 100)
                : 0;
            const reviewPct =
              hw.totalStudents > 0
                ? Math.min(
                    100 - gradedPct,
                    (hw.submittedCount / totalBase) * 100,
                  )
                : 0;
            const rejectedPct =
              hw.totalStudents > 0
                ? Math.min(
                    100 - gradedPct - reviewPct,
                    (hw.rejectedCount / totalBase) * 100,
                  )
                : 0;

            const deadline = getHomeworkDeadlineStatus(hw.dueAt, nowMs);
            const deadlineClasses =
              deadline.tone === 'overdue'
                ? 'border-red-200 bg-red-50/90 text-red-700'
                : deadline.tone === 'soon'
                  ? 'border-amber-200 bg-amber-50/90 text-amber-800'
                  : 'border-blue-200 bg-[#EEF4FF] text-[#1D4ED8]';

            return (
              <article
                key={hw.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:border-slate-300"
              >
                <div>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span className="rounded-lg border border-blue-200/80 bg-[#EEF4FF] px-2.5 py-1 text-xs font-semibold text-[#1D4ED8]">
                        {hw.groupName ?? `Группа #${hw.groupId}`}
                      </span>
                      <span className="truncate rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-[#0F172A]">
                        {hw.subjectName ?? `Предмет #${hw.subjectId}`}
                      </span>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums ${deadlineClasses}`}
                    >
                      <CalendarClock className="h-3.5 w-3.5" />
                      {deadline.label}
                    </span>
                  </div>

                  <h2 className="text-base font-semibold leading-snug text-[#0F172A]">
                    {hw.title}
                  </h2>
                  <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[#526071]">
                    {hw.description}
                  </p>
                  {hw.attachmentNote && (
                    <p className="mt-2.5 truncate rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-3 py-1.5 text-xs text-[#526071]">
                      <span className="font-semibold text-[#0F172A]">
                        Материалы:{' '}
                      </span>
                      {hw.attachmentNote}
                    </p>
                  )}
                </div>

                <div className="mt-5 space-y-4 border-t border-slate-100 pt-4">
                  {/* Мини-прогресс-бар сдачи */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#0F172A] tabular-nums">
                        Сдали{' '}
                        <strong>
                          {totalSubmitted} из {hw.totalStudents}
                        </strong>{' '}
                        студентов
                        <span className="ml-1.5 text-[#64748B]">
                          ({submittedPercent}%)
                        </span>
                      </span>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
                        <span className="font-medium text-emerald-700">
                          Проверено: {hw.gradedCount}
                        </span>
                        {hw.submittedCount > 0 && (
                          <span className="rounded-md bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-800">
                            Ждут проверки: {hw.submittedCount}
                          </span>
                        )}
                        {hw.rejectedCount > 0 && (
                          <span className="rounded-md bg-violet-50 px-1.5 py-0.5 font-semibold text-violet-700">
                            На доработке: {hw.rejectedCount}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      {gradedPct > 0 && (
                        <div
                          style={{ width: `${gradedPct}%` }}
                          className="h-full bg-emerald-500 transition-all"
                        />
                      )}
                      {reviewPct > 0 && (
                        <div
                          style={{ width: `${reviewPct}%` }}
                          className="h-full bg-amber-400 transition-all"
                        />
                      )}
                      {rejectedPct > 0 && (
                        <div
                          style={{ width: `${rejectedPct}%` }}
                          className="h-full bg-violet-500 transition-all"
                        />
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-[#64748B] tabular-nums">
                      Срок:{' '}
                      <strong className="font-semibold text-[#0F172A]">
                        {formatDateTimeRu(hw.dueAt)}
                      </strong>
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/submissions?homeworkId=${hw.id}`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1D4ED8]"
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        <span>Проверить работы</span>
                        {hw.submittedCount > 0 && (
                          <span className="rounded-full bg-white/20 px-1.5 py-0.2 text-[10px] font-bold tabular-nums">
                            {hw.submittedCount}
                          </span>
                        )}
                      </Link>
                      <button
                        type="button"
                        onClick={() => openEditModal(hw)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#0F172A] transition hover:bg-slate-50"
                      >
                        <Pencil className="h-3.5 w-3.5 text-[#526071]" />
                        <span>Изменить</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingHomework(hw)}
                        aria-label={`Удалить задание ${hw.title}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-600 transition hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Удалить</span>
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Модальное окно создания / редактирования задания */}
      <Modal
        open={formOpen}
        title={
          editingHomework
            ? 'Редактирование домашнего задания'
            : 'Создать домашнее задание'
        }
        subtitle={
          editingHomework
            ? 'Внесённые изменения сразу отобразятся у студентов группы'
            : 'После создания все студенты выбранной группы автоматически получат уведомление'
        }
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSaveHomework} className="space-y-4">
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
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
              >
                <option value="" disabled>
                  Выберите группу
                </option>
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
                onChange={(e) => setFormSubjectId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
              >
                <option value="" disabled>
                  Выберите предмет
                </option>
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Тема задания
            </label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={200}
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder="Например, Лабораторная работа №4: Классы и интерфейсы"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Подробное описание
            </label>
            <textarea
              required
              rows={4}
              minLength={3}
              maxLength={10000}
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              placeholder="Опишите требования к выполнению задания и формат сдачи..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Срок сдачи
              </label>
              <input
                type="datetime-local"
                required
                value={formDueAt}
                onChange={(e) => setFormDueAt(e.target.value)}
                className="h-[42px] w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Материалы или ссылка
              </label>
              <input
                type="text"
                maxLength={2000}
                value={formAttachmentNote}
                onChange={(e) => setFormAttachmentNote(e.target.value)}
                placeholder="Необязательно"
                className="h-[42px] w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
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
              {formSaving
                ? 'Сохранение...'
                : editingHomework
                  ? 'Сохранить изменения'
                  : 'Создать задание'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Модальное окно удаления */}
      <Modal
        open={deletingHomework !== null}
        title="Удаление домашнего задания"
        onClose={() => setDeletingHomework(null)}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-[#526071]">
            Вы действительно хотите удалить задание{' '}
            <strong className="text-[#0F172A]">
              «{deletingHomework?.title}»
            </strong>
            ? Все отправленные студентами ответы и связанные уведомления по
            этому заданию будут удалены.
          </p>
          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setDeletingHomework(null)}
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
              {deleting ? 'Удаление...' : 'Удалить задание'}
            </button>
          </div>
        </div>
      </Modal>
    </PortalShell>
  );
}
