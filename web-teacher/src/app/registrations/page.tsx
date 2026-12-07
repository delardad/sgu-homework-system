'use client';

/**
 * Страница рассмотрения заявок студентов на самостоятельную регистрацию (/registrations).
 * Зачем: позволяет кураторам (преподавателям) и администратору одобрять или отклонять заявки студентов.
 */
import type {
  PendingRegistrationItemDto,
  RegistrationDecision,
} from '@sgu-homework/shared';
import {
  CheckCircle2,
  RefreshCw,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useState } from 'react';
import {
  PortalShell,
  usePortalRegistrations,
} from '@/components/portal-shell';
import { useToast } from '@/components/toast-provider';
import { api, ApiClientError } from '@/lib/api';
import { formatDateTimeRu, getInitials } from '@/lib/format';

function RegistrationsContent() {
  const { showSuccess, showError } = useToast();
  const { items, loading, errorMessage, reloadRegistrations } =
    usePortalRegistrations();
  const [busyId, setBusyId] = useState<number | null>(null);

  async function handleDecision(
    item: PendingRegistrationItemDto,
    decision: RegistrationDecision,
  ) {
    setBusyId(item.id);
    try {
      const result = await api.decideTeacherRegistration(item.id, decision);
      showSuccess(result.message);
      await reloadRegistrations();
    } catch (error) {
      showError(
        error instanceof ApiClientError
          ? error.message
          : 'Не удалось обработать заявку студента',
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <section className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF4FF] text-[#2563EB]">
            <UserCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#0F172A] tabular-nums">
              Ожидают проверки: {items.length}
            </p>
            <p className="text-xs text-[#64748B]">
              До одобрения студент не сможет войти в мобильное приложение
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void reloadRegistrations()}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] shadow-xs transition hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#2563EB]" />
          <span>Обновить список</span>
        </button>
      </section>

      {errorMessage && (
        <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-emerald-600" />
          <p className="text-sm font-semibold text-[#0F172A]">
            Новых заявок на регистрацию сейчас нет
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            Когда студент отправит заявку из мобильного приложения, она появится здесь.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  <th className="px-5 py-3.5">Студент</th>
                  <th className="px-5 py-3.5">Логин</th>
                  <th className="px-5 py-3.5">Группа</th>
                  <th className="px-5 py-3.5">Дата заявки</th>
                  <th className="px-5 py-3.5 text-right">Решение</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const isBusy = busyId === item.id;
                  return (
                    <tr key={item.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span
                            aria-hidden="true"
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[11px] font-bold text-[#526071]"
                          >
                            {getInitials(item.fullName)}
                          </span>
                          <span className="font-semibold text-[#0F172A]">
                            {item.fullName}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs text-[#526071]">
                        @{item.login}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex rounded-lg border border-blue-200/80 bg-[#EEF4FF] px-2.5 py-0.5 text-xs font-semibold text-[#1D4ED8]">
                          {item.groupName ?? 'Не указана'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#526071] tabular-nums">
                        {formatDateTimeRu(item.createdAt)} МСК
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDecision(item, 'approved')}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            <span>Одобрить</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDecision(item, 'rejected')}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-60"
                          >
                            <UserX className="h-3.5 w-3.5" />
                            <span>Отклонить</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}

export default function RegistrationsPage() {
  return (
    <PortalShell
      title="Заявки на регистрацию"
      subtitle="Проверка и подтверждение самостоятельной регистрации студентов перед первым входом"
    >
      <RegistrationsContent />
    </PortalShell>
  );
}
