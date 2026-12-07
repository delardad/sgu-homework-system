'use client';

/**
 * Страница проверки работ студентов (/submissions).
 * Зачем: отображает split-view матрицы сдачи и боковую панель проверки справа с крупными кнопками оценок 2–5 и возвратом на доработку.
 */
import {
  GRADES_5SCALE,
  gradeSubmissionRequestSchema,
  type HomeworkSubmissionMatrixItemDto,
  type HomeworkSubmissionsResponseDto,
  type TeacherHomeworkItemDto,
} from '@sgu-homework/shared';
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  RotateCcw,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { PortalShell } from '@/components/portal-shell';
import { useToast } from '@/components/toast-provider';
import { api, ApiClientError } from '@/lib/api';
import { buildSubmissionsStatementCsv, downloadCsvFile } from '@/lib/csv';
import {
  extractSafeHttpUrls,
  formatDateTimeRu,
  getInitials,
  getSubmissionMatrixStatusBadge,
} from '@/lib/format';

const GRADE_STYLE_MAP: Record<
  number,
  {
    caption: string;
    activeClass: string;
    idleClass: string;
  }
> = {
  2: {
    caption: 'Неуд.',
    activeClass:
      'border-red-600 bg-red-600 text-white shadow-sm ring-2 ring-red-600/20',
    idleClass:
      'border-slate-200 bg-white text-[#0F172A] hover:border-red-300 hover:bg-red-50/60 hover:text-red-700',
  },
  3: {
    caption: 'Удовл.',
    activeClass:
      'border-amber-500 bg-amber-500 text-white shadow-sm ring-2 ring-amber-500/20',
    idleClass:
      'border-slate-200 bg-white text-[#0F172A] hover:border-amber-300 hover:bg-amber-50/60 hover:text-amber-800',
  },
  4: {
    caption: 'Хорошо',
    activeClass:
      'border-[#2563EB] bg-[#2563EB] text-white shadow-sm ring-2 ring-blue-600/20',
    idleClass:
      'border-slate-200 bg-white text-[#0F172A] hover:border-blue-300 hover:bg-blue-50/60 hover:text-[#1D4ED8]',
  },
  5: {
    caption: 'Отлично',
    activeClass:
      'border-emerald-600 bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-600/20',
    idleClass:
      'border-slate-200 bg-white text-[#0F172A] hover:border-emerald-300 hover:bg-emerald-50/60 hover:text-emerald-700',
  },
};

function SubmissionsContent() {
  const searchParams = useSearchParams();
  const { showSuccess, showError } = useToast();

  const initialHwParam = searchParams.get('homeworkId');

  const [homeworks, setHomeworks] = useState<TeacherHomeworkItemDto[]>([]);
  const [selectedHomeworkId, setSelectedHomeworkId] = useState<number | null>(
    initialHwParam ? Number(initialHwParam) : null,
  );
  const [matrix, setMatrix] = useState<HomeworkSubmissionsResponseDto | null>(
    null,
  );
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(
    null,
  );

  const [loadingList, setLoadingList] = useState(true);
  const [loadingMatrix, setLoadingMatrix] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [grade5Scale, setGrade5Scale] = useState<number | null>(null);
  const [teacherComment, setTeacherComment] = useState('');
  const [savingReview, setSavingReview] = useState(false);
  const [studentFilter, setStudentFilter] = useState<
    'all' | 'submitted' | 'rejected' | 'graded' | 'not_submitted'
  >('all');

  const applySelectedStudent = useCallback(
    (student: HomeworkSubmissionMatrixItemDto | null) => {
      setSelectedStudentId(student?.studentId ?? null);
      if (student?.submission) {
        setGrade5Scale(student.submission.grade5Scale ?? null);
        setTeacherComment(student.submission.teacherComment ?? '');
      } else {
        setGrade5Scale(null);
        setTeacherComment('');
      }
    },
    [],
  );

  const loadMatrix = useCallback(
    async (hwId: number) => {
      setLoadingMatrix(true);
      setErrorMessage(null);
      try {
        const data = await api.getHomeworkSubmissions(hwId);
        setMatrix(data);
        const preferred =
          data.students.find((s) => s.studentId === selectedStudentId) ??
          data.students.find((s) => s.submission !== null) ??
          data.students[0] ??
          null;
        applySelectedStudent(preferred);
      } catch (error) {
        setErrorMessage(
          error instanceof ApiClientError
            ? error.message
            : 'Не удалось загрузить работы студентов',
        );
        setMatrix(null);
      } finally {
        setLoadingMatrix(false);
      }
    },
    [applySelectedStudent, selectedStudentId],
  );

  useEffect(() => {
    let active = true;
    async function fetchInitialHomeworks() {
      try {
        const list = await api.getTeacherHomeworks();
        if (!active) return;
        setHomeworks(list);
        const paramId = initialHwParam ? Number(initialHwParam) : null;
        const targetId =
          paramId !== null &&
          !Number.isNaN(paramId) &&
          list.some((h) => h.id === paramId)
            ? paramId
            : (list.find((h) => h.submittedCount > 0)?.id ??
              list[0]?.id ??
              null);
        if (targetId !== null) {
          setLoadingMatrix(true);
        }
        setSelectedHomeworkId(targetId);
        setErrorMessage(null);
      } catch (error) {
        if (!active) return;
        setErrorMessage(
          error instanceof ApiClientError
            ? error.message
            : 'Не удалось загрузить список домашних заданий',
        );
      } finally {
        if (active) {
          setLoadingList(false);
        }
      }
    }
    void fetchInitialHomeworks();
    return () => {
      active = false;
    };
  }, [initialHwParam]);

  useEffect(() => {
    if (selectedHomeworkId === null || Number.isNaN(selectedHomeworkId)) {
      return;
    }
    let active = true;
    async function fetchMatrix() {
      try {
        const data = await api.getHomeworkSubmissions(selectedHomeworkId!);
        if (!active) return;
        setMatrix(data);
        const preferred =
          data.students.find((s) => s.submission !== null) ??
          data.students[0] ??
          null;
        applySelectedStudent(preferred);
        setErrorMessage(null);
      } catch (error) {
        if (!active) return;
        setErrorMessage(
          error instanceof ApiClientError
            ? error.message
            : 'Не удалось загрузить работы студентов',
        );
        setMatrix(null);
      } finally {
        if (active) {
          setLoadingMatrix(false);
        }
      }
    }
    void fetchMatrix();
    return () => {
      active = false;
    };
  }, [selectedHomeworkId, applySelectedStudent]);

  const selectedStudent: HomeworkSubmissionMatrixItemDto | null = useMemo(() => {
    if (!matrix || selectedStudentId === null) return null;
    return (
      matrix.students.find((s) => s.studentId === selectedStudentId) ?? null
    );
  }, [matrix, selectedStudentId]);

  const filterCounts = useMemo(() => {
    const students = matrix?.students ?? [];
    return {
      all: students.length,
      submitted: students.filter((s) => s.computedStatus === 'submitted').length,
      rejected: students.filter((s) => s.computedStatus === 'rejected').length,
      graded: students.filter((s) => s.computedStatus === 'graded').length,
      not_submitted: students.filter(
        (s) =>
          s.computedStatus === 'current' || s.computedStatus === 'overdue',
      ).length,
    };
  }, [matrix]);

  const filteredStudents = useMemo(() => {
    if (!matrix) return [];
    switch (studentFilter) {
      case 'submitted':
        return matrix.students.filter((s) => s.computedStatus === 'submitted');
      case 'rejected':
        return matrix.students.filter((s) => s.computedStatus === 'rejected');
      case 'graded':
        return matrix.students.filter((s) => s.computedStatus === 'graded');
      case 'not_submitted':
        return matrix.students.filter(
          (s) =>
            s.computedStatus === 'current' || s.computedStatus === 'overdue',
        );
      case 'all':
      default:
        return matrix.students;
    }
  }, [matrix, studentFilter]);

  async function handleReview(status: 'graded' | 'rejected') {
    if (!selectedStudent?.submission || selectedHomeworkId === null) {
      return;
    }

    const payload =
      status === 'graded'
        ? {
            status: 'graded' as const,
            grade5Scale,
            teacherComment: teacherComment.trim() || null,
          }
        : {
            status: 'rejected' as const,
            grade5Scale: null,
            teacherComment: teacherComment.trim() || null,
          };

    const parsed = gradeSubmissionRequestSchema.safeParse(payload);
    if (!parsed.success) {
      showError(
        parsed.error.issues[0]?.message ?? 'Проверьте параметры оценки',
      );
      return;
    }

    setSavingReview(true);
    try {
      await api.gradeSubmission(selectedStudent.submission.id, parsed.data);
      showSuccess(
        status === 'graded'
          ? 'Оценка выставлена, студент уведомлён'
          : 'Работа возвращена на доработку, студент уведомлён',
      );
      await Promise.all([
        loadMatrix(selectedHomeworkId),
        api.getTeacherHomeworks().then(setHomeworks),
      ]);
    } catch (error) {
      showError(
        error instanceof ApiClientError
          ? error.message
          : 'Не удалось сохранить результат проверки',
      );
    } finally {
      setSavingReview(false);
    }
  }

  const answerLinks = selectedStudent?.submission
    ? extractSafeHttpUrls(selectedStudent.submission.answerText)
    : [];

  return (
    <>
      {/* Верхняя панель выбора задания */}
      <section className="mb-6 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 flex-1">
            <label
              htmlFor="select-homework"
              className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#64748B]"
            >
              Домашнее задание для проверки
            </label>
            <select
              id="select-homework"
              disabled={loadingList || homeworks.length === 0}
              value={selectedHomeworkId ?? ''}
              onChange={(e) => {
                const nextId = e.target.value ? Number(e.target.value) : null;
                setSelectedHomeworkId(nextId);
                setStudentFilter('all');
                if (nextId !== null) {
                  setLoadingMatrix(true);
                } else {
                  setMatrix(null);
                }
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
            >
              {homeworks.length === 0 ? (
                <option value="">Домашних заданий пока нет</option>
              ) : (
                homeworks.map((hw) => (
                  <option key={hw.id} value={hw.id}>
                    [{hw.groupName}] {hw.subjectName} — {hw.title} (на проверке:{' '}
                    {hw.submittedCount})
                  </option>
                ))
              )}
            </select>
          </div>
          {matrix && (
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#64748B] tabular-nums">
                Срок сдачи:{' '}
                <strong className="font-semibold text-[#0F172A]">
                  {formatDateTimeRu(matrix.homework.dueAt)}
                </strong>
              </div>
              <button
                type="button"
                onClick={() => {
                  const csv = buildSubmissionsStatementCsv(matrix);
                  const safeGroup = (matrix.homework.groupName ?? 'группа')
                    .replace(/[^\p{L}\p{N}_-]+/gu, '_');
                  downloadCsvFile(
                    `ведомость_${safeGroup}_дз_${matrix.homework.id}.csv`,
                    csv,
                  );
                  showSuccess('Ведомость успешно выгружена в CSV');
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-[#0F172A] shadow-xs transition hover:bg-slate-50"
              >
                <Download className="h-4 w-4 text-[#2563EB]" />
                <span>Скачать ведомость (CSV)</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {errorMessage && (
        <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {loadingList || loadingMatrix ? (
        <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : !matrix ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <ClipboardCheck className="mx-auto mb-3 h-10 w-10 text-slate-400" />
          <p className="text-sm font-medium text-[#0F172A]">
            Выберите домашнее задание для просмотра ответов студентов
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Левая часть: матрица сдачи */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs xl:col-span-7">
            <div className="space-y-3 border-b border-slate-200/80 bg-[#F8FAFC] px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  Группа {matrix.homework.groupName} · Студенты (
                  {matrix.students.length})
                </h2>
                <span className="text-xs text-[#64748B] tabular-nums">
                  Показано: {filteredStudents.length}
                </span>
              </div>

              {matrix.students.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { key: 'all', label: 'Все', count: filterCounts.all },
                      {
                        key: 'submitted',
                        label: 'На проверке',
                        count: filterCounts.submitted,
                      },
                      {
                        key: 'rejected',
                        label: 'На доработке',
                        count: filterCounts.rejected,
                      },
                      {
                        key: 'graded',
                        label: 'Оценены',
                        count: filterCounts.graded,
                      },
                      {
                        key: 'not_submitted',
                        label: 'Не сдали',
                        count: filterCounts.not_submitted,
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setStudentFilter(tab.key)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold tabular-nums transition ${
                        studentFilter === tab.key
                          ? 'bg-[#2563EB] text-white shadow-xs'
                          : 'border border-slate-200 bg-white text-[#526071] hover:bg-slate-50 hover:text-[#0F172A]'
                      }`}
                    >
                      {tab.label} ({tab.count})
                    </button>
                  ))}
                </div>
              )}
            </div>

            {matrix.students.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#64748B]">
                В этой учебной группе пока нет зарегистрированных студентов.
              </div>
            ) : filteredStudents.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#64748B]">
                Нет студентов с выбранным статусом сдачи.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200/80 bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      <th className="px-4 py-3">Студент</th>
                      <th className="px-4 py-3">Статус</th>
                      <th className="px-4 py-3">Дата сдачи</th>
                      <th className="px-4 py-3 text-center">Оценка</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredStudents.map((item) => {
                      const badge = getSubmissionMatrixStatusBadge(
                        item.computedStatus,
                      );
                      const isSelected =
                        item.studentId === selectedStudent?.studentId;

                      return (
                        <tr
                          key={item.studentId}
                          onClick={() => applySelectedStudent(item)}
                          className={`cursor-pointer transition ${
                            isSelected
                              ? 'bg-[#EEF4FF]/90'
                              : 'hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <span
                                aria-hidden="true"
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold ${
                                  isSelected
                                    ? 'bg-[#2563EB] text-white'
                                    : 'bg-slate-100 text-[#526071]'
                                }`}
                              >
                                {getInitials(item.studentFullName)}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-[#0F172A]">
                                  {item.studentFullName}
                                </p>
                                <p className="text-xs text-[#64748B]">
                                  @{item.studentLogin}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-semibold ${badge.bgClass} ${badge.textClass} ${badge.borderClass}`}
                            >
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: badge.dotColor }}
                              />
                              {badge.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#526071] tabular-nums">
                            {item.submission
                              ? formatDateTimeRu(item.submission.submittedAt)
                              : '—'}
                          </td>
                          <td className="px-4 py-3 text-center">
                            {item.submission?.grade5Scale ? (
                              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-sm font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200 tabular-nums">
                                {item.submission.grade5Scale}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Правая часть: split-view панель проверки */}
          <aside className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs xl:sticky xl:top-20 xl:col-span-5 xl:self-start">
            {!selectedStudent ? (
              <div className="py-14 text-center text-sm text-[#64748B]">
                Выберите студента из списка слева для проверки работы.
              </div>
            ) : (
              <div>
                <div className="mb-4 flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF4FF] text-xs font-bold text-[#2563EB]">
                      {getInitials(selectedStudent.studentFullName)}
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-semibold text-[#0F172A]">
                        {selectedStudent.studentFullName}
                      </h3>
                      <p className="text-xs text-[#64748B]">
                        @{selectedStudent.studentLogin}
                      </p>
                    </div>
                  </div>
                  {(() => {
                    const b = getSubmissionMatrixStatusBadge(
                      selectedStudent.computedStatus,
                    );
                    return (
                      <span
                        className={`shrink-0 rounded-lg border px-2.5 py-1 text-xs font-semibold ${b.bgClass} ${b.textClass} ${b.borderClass}`}
                      >
                        {b.label}
                      </span>
                    );
                  })()}
                </div>

                {!selectedStudent.submission ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] p-6 text-center text-sm leading-relaxed text-[#64748B]">
                    Студент ещё не отправил ответ на это задание. Проверка и
                    выставление оценки станут доступны после отправки работы.
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-[11px] text-[#64748B]">
                        <span className="font-semibold uppercase tracking-wider">
                          Ответ студента
                        </span>
                        <span className="tabular-nums">
                          {formatDateTimeRu(
                            selectedStudent.submission.submittedAt,
                          )}
                        </span>
                      </div>
                      <div className="max-h-56 overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 text-sm leading-relaxed text-[#0F172A]">
                        {selectedStudent.submission.answerText}
                      </div>
                      {answerLinks.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {answerLinks.map((url) => (
                            <a
                              key={url}
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-[#EEF4FF] px-2.5 py-1 text-xs font-medium text-[#1D4ED8] transition hover:bg-blue-100"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>Открыть ссылку</span>
                            </a>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                        Оценка (5-балльная шкала)
                      </label>
                      <div className="grid grid-cols-4 gap-2.5">
                        {GRADES_5SCALE.map((grade) => {
                          const active = grade5Scale === grade;
                          const style = GRADE_STYLE_MAP[grade]!;
                          return (
                            <button
                              key={grade}
                              type="button"
                              onClick={() => setGrade5Scale(grade)}
                              className={`flex flex-col items-center justify-center rounded-xl border py-2.5 transition ${
                                active ? style.activeClass : style.idleClass
                              }`}
                            >
                              <span className="text-lg font-bold leading-none tabular-nums">
                                {grade}
                              </span>
                              <span
                                className={`mt-1 text-[10px] font-medium ${
                                  active ? 'text-white/90' : 'text-[#64748B]'
                                }`}
                              >
                                {style.caption}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {grade5Scale === null && (
                        <p className="mt-2 text-xs font-medium text-amber-700">
                          Выберите оценку от 2 до 5, чтобы активировать кнопку выставления оценки.
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="teacher-comment"
                        className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#64748B]"
                      >
                        Комментарий преподавателя
                      </label>
                      <textarea
                        id="teacher-comment"
                        rows={3}
                        maxLength={2000}
                        value={teacherComment}
                        onChange={(e) => setTeacherComment(e.target.value)}
                        placeholder="Укажите замечания или похвалу по выполненной работе..."
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
                      <button
                        type="button"
                        disabled={savingReview || grade5Scale === null}
                        title={
                          grade5Scale === null
                            ? 'Сначала выберите оценку от 2 до 5'
                            : undefined
                        }
                        onClick={() => void handleReview('graded')}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Выставить оценку</span>
                      </button>

                      <button
                        type="button"
                        disabled={savingReview}
                        onClick={() => void handleReview('rejected')}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-violet-300 bg-violet-50 px-4 py-2.5 text-sm font-semibold text-violet-800 transition hover:bg-violet-100 disabled:opacity-60"
                      >
                        <RotateCcw className="h-4 w-4" />
                        <span>Вернуть на доработку</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  );
}

export default function SubmissionsPage() {
  return (
    <PortalShell
      title="Проверка работ"
      subtitle="Выставление оценок по 5-балльной шкале и возврат работ на доработку"
    >
      <Suspense
        fallback={
          <div className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        }
      >
        <SubmissionsContent />
      </Suspense>
    </PortalShell>
  );
}
