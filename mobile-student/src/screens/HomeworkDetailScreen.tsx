/**
 * Детальный экран домашнего задания и форма отправки ответа.
 * Зачем: показывает условие, заметку, выделенный блок комментария преподавателя (особенно при возврате на доработку) и форму отправки ответа.
 */
import {
  submitHomeworkRequestSchema,
  type StudentHomeworkItemDto,
} from '@sgu-homework/shared';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  MessageSquareText,
  Paperclip,
  RotateCcw,
  Send,
  UserCheck,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApiClientError, studentApi } from '@/api/client';
import {
  extractSafeHttpUrls,
  formatDateTimeRu,
  formatTimeRemainingRu,
  getStudentStatusBadge,
} from '@/lib/format';

interface HomeworkDetailScreenProps {
  homework: StudentHomeworkItemDto;
  onBack: () => void;
  onSubmitted: (updated: StudentHomeworkItemDto) => Promise<void>;
  onNotifyToast: (variant: 'success' | 'error', message: string) => void;
}

export function HomeworkDetailScreen({
  homework,
  onBack,
  onSubmitted,
  onNotifyToast,
}: HomeworkDetailScreenProps) {
  const [answerText, setAnswerText] = useState(
    homework.submission?.answerText ?? '',
  );
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const badge = getStudentStatusBadge(homework.computedStatus);
  const isGraded = homework.computedStatus === 'graded';
  const isRejected = homework.computedStatus === 'rejected';
  const answerLinks = homework.submission
    ? extractSafeHttpUrls(homework.submission.answerText)
    : [];
  const remaining =
    homework.computedStatus === 'current' ||
    homework.computedStatus === 'overdue' ||
    isRejected
      ? formatTimeRemainingRu(homework.dueAt)
      : null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    const parsed = submitHomeworkRequestSchema.safeParse({
      answerText,
    });
    if (!parsed.success) {
      setFormError(
        parsed.error.issues[0]?.message ?? 'Укажите текст ответа или ссылку.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const submission = await studentApi.submitHomework(homework.id, parsed.data);
      const updatedHomework: StudentHomeworkItemDto = {
        ...homework,
        computedStatus: 'submitted',
        submission,
      };
      onNotifyToast('success', 'Ответ отправлен на проверку!');
      await onSubmitted(updatedHomework);
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : 'Не удалось отправить ответ. Попробуйте ещё раз.';
      setFormError(msg);
      onNotifyToast('error', msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-full flex-col bg-[#F5F7FA]">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-slate-200/80 bg-white/95 px-4 py-3 backdrop-blur-md">
        <button
          type="button"
          onClick={onBack}
          aria-label="К списку заданий"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-[#F8FAFC] text-[#0F172A] transition active:scale-95 hover:bg-slate-100"
        >
          <ArrowLeft className="h-4.5 w-4.5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-[#2563EB]">
            {homework.subjectName}
          </p>
          <h1 className="truncate text-sm font-semibold text-[#0F172A]">
            {homework.title}
          </h1>
        </div>
        <span
          className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${badge.bgClass} ${badge.textClass} ${badge.borderClass}`}
        >
          {badge.label}
        </span>
      </header>

      <div className="flex-1 space-y-4 p-4">
        {/* Описание задания */}
        <section className="rounded-3xl border border-slate-200/85 bg-white p-4 shadow-xs">
          <h2 className="text-base font-semibold leading-snug text-[#0F172A]">
            {homework.title}
          </h2>

          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[#64748B]">
            <span className="inline-flex items-center gap-1.5">
              <UserCheck className="h-3.5 w-3.5 text-[#2563EB]" />
              {homework.teacherName ?? 'Преподаватель'}
            </span>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Calendar className="h-3.5 w-3.5 text-[#2563EB]" />
              Выдано: {formatDateTimeRu(homework.issuedAt)}
            </span>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums ${
                homework.computedStatus === 'overdue'
                  ? 'border-red-200 bg-red-50 text-red-700'
                  : 'border-blue-200 bg-[#EEF4FF] text-[#1D4ED8]'
              }`}
            >
              Срок: {formatDateTimeRu(homework.dueAt)}
            </span>
            {remaining?.label && (
              <span
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums ${
                  remaining.tone === 'overdue'
                    ? 'border-red-200 bg-red-50 text-red-700'
                    : remaining.tone === 'urgent'
                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                      : 'border-slate-200 bg-slate-50 text-[#526071]'
                }`}
              >
                <Clock className="h-3 w-3" />
                {remaining.label}
              </span>
            )}
          </div>

          <div className="mt-4 border-t border-slate-100 pt-3.5">
            <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Описание задания
            </h3>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#0F172A]">
              {homework.description}
            </p>
          </div>

          {homework.attachmentNote && (
            <div className="mt-3.5 flex items-start gap-2.5 rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-3 text-xs text-[#526071]">
              <Paperclip className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
              <div>
                <span className="font-semibold text-[#0F172A]">
                  Материалы и рекомендации:{' '}
                </span>
                <span>{homework.attachmentNote}</span>
              </div>
            </div>
          )}
        </section>

        {/* Выделенный визуальный блок комментария преподавателя / оценки */}
        {(homework.submission?.grade5Scale !== null &&
          homework.submission?.grade5Scale !== undefined) ||
        homework.submission?.teacherComment ||
        isRejected ? (
          <section
            className={`relative overflow-hidden rounded-3xl border bg-white p-4 shadow-xs ${
              isRejected
                ? 'border-violet-200 ring-1 ring-inset ring-violet-500/10'
                : 'border-emerald-200 ring-1 ring-inset ring-emerald-500/10'
            }`}
          >
            <div
              className={`absolute bottom-0 left-0 top-0 w-1.5 ${
                isRejected ? 'bg-violet-600' : 'bg-emerald-600'
              }`}
            />

            <div className="flex items-start justify-between gap-3 pl-2">
              <div className="flex items-start gap-2.5">
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                    isRejected
                      ? 'bg-violet-50 text-violet-700'
                      : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {isRejected ? (
                    <RotateCcw className="h-4 w-4" />
                  ) : (
                    <MessageSquareText className="h-4 w-4" />
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">
                    {isRejected
                      ? 'Требуется доработка'
                      : 'Комментарий преподавателя'}
                  </h3>
                  <p className="text-[11px] text-[#64748B]">
                    {isRejected
                      ? 'Проверьте замечания и отправьте обновлённый ответ ниже'
                      : homework.submission?.gradedAt
                        ? `Проверено: ${formatDateTimeRu(homework.submission.gradedAt)}`
                        : 'Работа проверена преподавателем'}
                  </p>
                </div>
              </div>

              {homework.submission?.grade5Scale !== null &&
                homework.submission?.grade5Scale !== undefined && (
                  <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-700">
                    <span className="text-xl font-bold leading-none tabular-nums">
                      {homework.submission.grade5Scale}
                    </span>
                    <span className="text-[9px] font-semibold uppercase tracking-wide">
                      оценка
                    </span>
                  </div>
                )}
            </div>

            {homework.submission?.teacherComment && (
              <div
                className={`mt-3 ml-2 rounded-2xl border p-3 text-sm leading-relaxed text-[#0F172A] whitespace-pre-wrap ${
                  isRejected
                    ? 'border-violet-100 bg-violet-50/70'
                    : 'border-emerald-100 bg-emerald-50/60'
                }`}
              >
                {homework.submission.teacherComment}
              </div>
            )}
          </section>
        ) : null}

        {/* Форма сдачи / сохранённый ответ */}
        <section className="rounded-3xl border border-slate-200/85 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              {isGraded ? 'Ваш отправленный ответ' : 'Отправка ответа'}
            </h3>
            {homework.submission && (
              <span className="text-[11px] text-[#64748B] tabular-nums">
                {formatDateTimeRu(homework.submission.submittedAt)}
              </span>
            )}
          </div>

          {isGraded ? (
            <div className="space-y-3">
              <div className="whitespace-pre-wrap break-words rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3.5 text-sm leading-relaxed text-[#0F172A]">
                {homework.submission?.answerText}
              </div>
              {answerLinks.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {answerLinks.map((url) => (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-[#EEF4FF] px-3 py-1.5 text-xs font-semibold text-[#1D4ED8]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Открыть ссылку</span>
                    </a>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2.5 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Работа проверена и оценена. Повторная отправка не требуется.
                </span>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              {formError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div>
                <label
                  htmlFor="homework-answer-text"
                  className="mb-1.5 block text-xs font-medium text-[#526071]"
                >
                  Текст решения или ссылка на репозиторий / документ
                </label>
                <textarea
                  id="homework-answer-text"
                  rows={5}
                  required
                  maxLength={10000}
                  value={answerText}
                  onChange={(e) => setAnswerText(e.target.value)}
                  placeholder="Напишите ответ или вставьте ссылку на решение..."
                  className="w-full rounded-2xl border border-slate-300 bg-white p-3.5 text-sm text-[#0F172A] outline-none transition placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#2563EB] py-3.5 text-sm font-semibold text-white shadow-xs transition active:scale-[0.99] hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                <span>
                  {submitting
                    ? 'Отправка...'
                    : homework.computedStatus === 'rejected' ||
                        homework.computedStatus === 'submitted'
                      ? 'Отправить повторно'
                      : 'Отправить на проверку'}
                </span>
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
