/**
 * Вкладка «Профиль» студента.
 * Зачем: отображает ФИО, группу, куратора, смену пароля, политику конфиденциальности и кнопку выхода.
 */
import {
  changePasswordRequestSchema,
  type UserPublicDto,
} from '@sgu-homework/shared';
import {
  CheckCircle2,
  ChevronRight,
  FileText,
  GraduationCap,
  KeyRound,
  LogOut,
  Users,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApiClientError, studentApi } from '@/api/client';
import { formatFullDateRu, getInitials } from '@/lib/format';

interface ProfileTabProps {
  user: UserPublicDto;
  onOpenPrivacy: () => void;
  onSignOut: () => Promise<void>;
  onNotifyToast: (variant: 'success' | 'error', message: string) => void;
}

export function ProfileTab({
  user,
  onOpenPrivacy,
  onSignOut,
  onNotifyToast,
}: ProfileTabProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  async function handleChangePassword(event: FormEvent) {
    event.preventDefault();
    setPasswordError(null);

    if (newPassword !== confirmPassword) {
      setPasswordError('Новый пароль и подтверждение не совпадают.');
      return;
    }

    const parsed = changePasswordRequestSchema.safeParse({
      currentPassword,
      newPassword,
    });
    if (!parsed.success) {
      setPasswordError(
        parsed.error.issues[0]?.message ?? 'Проверьте введённые пароли.',
      );
      return;
    }

    setSavingPassword(true);
    try {
      await studentApi.changePassword(parsed.data);
      onNotifyToast('success', 'Пароль успешно изменён');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : 'Не удалось изменить пароль.';
      setPasswordError(msg);
      onNotifyToast('error', msg);
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="space-y-4 p-4">
      {/* Карточка профиля */}
      <section className="rounded-3xl border border-slate-200/85 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-[#2563EB] text-base font-bold text-white shadow-xs">
            {getInitials(user.fullName)}
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold leading-snug text-[#0F172A]">
              {user.fullName}
            </h2>
            <p className="mt-0.5 text-xs font-medium text-[#64748B]">
              Логин: @{user.login}
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-2 border-t border-slate-100 pt-3.5 text-xs">
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F8FAFC] px-3 py-2.5">
            <span className="inline-flex items-center gap-1.5 text-[#526071]">
              <Users className="h-4 w-4 text-[#2563EB]" />
              Учебная группа
            </span>
            <strong className="font-semibold text-[#0F172A]">
              {user.groupName ?? 'Не указана'}
            </strong>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F8FAFC] px-3 py-2.5">
            <span className="inline-flex items-center gap-1.5 text-[#526071]">
              <GraduationCap className="h-4 w-4 text-[#2563EB]" />
              Куратор
            </span>
            <strong className="text-right font-semibold text-[#0F172A]">
              {user.curatorName ?? 'Не назначен'}
            </strong>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F8FAFC] px-3 py-2.5">
            <span className="inline-flex items-center gap-1.5 text-[#526071]">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Согласие на обработку ПДн
            </span>
            <strong className="font-semibold text-[#0F172A] tabular-nums">
              {user.consentAcceptedAt
                ? formatFullDateRu(user.consentAcceptedAt)
                : 'Подтверждено'}
            </strong>
          </div>
        </div>
      </section>

      {/* Форма смены пароля */}
      <section className="rounded-3xl border border-slate-200/85 bg-white p-4 shadow-xs">
        <div className="mb-3 flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#2563EB]" />
          <h3 className="text-sm font-semibold text-[#0F172A]">Смена пароля</h3>
        </div>

        {passwordError && (
          <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {passwordError}
          </div>
        )}

        <form onSubmit={handleChangePassword} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#526071]">
              Текущий пароль
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Введите текущий пароль"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#526071]">
              Новый пароль (минимум 8 символов)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Введите новый пароль"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#526071]">
              Подтверждение пароля
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Повторите новый пароль"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
            />
          </div>

          <button
            type="submit"
            disabled={savingPassword}
            className="w-full rounded-2xl bg-[#2563EB] py-3 text-sm font-semibold text-white shadow-xs transition active:scale-[0.99] hover:bg-[#1D4ED8] disabled:opacity-60"
          >
            {savingPassword ? 'Сохранение...' : 'Сохранить новый пароль'}
          </button>
        </form>
      </section>

      {/* Политика конфиденциальности и выход */}
      <section className="space-y-2.5 pb-1">
        <button
          type="button"
          onClick={onOpenPrivacy}
          className="flex w-full items-center justify-between rounded-2xl border border-slate-200/85 bg-white px-4 py-3.5 text-left shadow-xs transition active:scale-[0.99] hover:bg-slate-50"
        >
          <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#0F172A]">
            <FileText className="h-4 w-4 text-[#2563EB]" />
            <span>Политика конфиденциальности</span>
          </span>
          <ChevronRight className="h-4.5 w-4.5 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={() => void onSignOut()}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-red-200 bg-white py-3.5 text-sm font-semibold text-red-600 shadow-xs transition active:scale-[0.99] hover:bg-red-50"
        >
          <LogOut className="h-4 w-4" />
          <span>Выйти из аккаунта</span>
        </button>
      </section>
    </div>
  );
}
