'use client';

/**
 * Страница входа (/login) для преподавателей и администраторов.
 * Зачем: проверяет логин, пароль и обязательное согласие на обработку персональных данных (152-ФЗ).
 */
import { loginRequestSchema } from '@sgu-homework/shared';
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, User } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import { BrandLogo } from '@/components/brand-logo';
import { useToast } from '@/components/toast-provider';
import { ApiClientError } from '@/lib/api';

export default function LoginPage() {
  const { user, isReady, signIn } = useAuth();
  const { showSuccess } = useToast();
  const router = useRouter();

  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isReady && user) {
      router.replace('/homeworks');
    }
  }, [isReady, user, router]);

  async function performLogin(
    loginValue: string,
    passwordValue: string,
    consentValue: boolean,
  ) {
    setErrorMessage(null);

    if (!consentValue) {
      setErrorMessage(
        'Для входа необходимо подтвердить согласие на обработку персональных данных.',
      );
      return;
    }

    const parsed = loginRequestSchema.safeParse({
      login: loginValue,
      password: passwordValue,
      consentAccepted: consentValue,
    });

    if (!parsed.success) {
      setErrorMessage(
        parsed.error.issues[0]?.message ?? 'Проверьте корректность логина и пароля.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const signedInUser = await signIn(parsed.data);
      showSuccess(`Добро пожаловать, ${signedInUser.fullName}`);
      router.replace('/homeworks');
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Не удалось выполнить вход. Попробуйте ещё раз.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    await performLogin(login, password, consentAccepted);
  }

  function handleDemoLogin(demoLogin: string, demoPassword: string) {
    setLogin(demoLogin);
    setPassword(demoPassword);
    setConsentAccepted(true);
    void performLogin(demoLogin, demoPassword, true);
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F8FA] px-4 py-10">
      <div className="w-full max-w-[432px] rounded-2xl border border-slate-200/90 bg-white p-7 shadow-sm sm:p-8">
        <div className="mb-6">
          <BrandLogo />
          <h1 className="mt-6 text-xl font-semibold tracking-tight text-[#0F172A] sm:text-2xl">
            Вход в рабочий кабинет
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Портал преподавателя и администратора УЭТК СГУ
          </p>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="login-input"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#526071]"
            >
              Логин
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="login-input"
                name="login"
                type="text"
                autoComplete="username"
                required
                value={login}
                onChange={(e) => setLogin(e.target.value)}
                placeholder="Введите логин учётной записи"
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#0F172A] outline-none transition placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="password-input"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#526071]"
            >
              Пароль
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="password-input"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Введите пароль"
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-11 text-sm text-[#0F172A] outline-none transition placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3.5">
            <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#0F172A]">
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-[#2563EB]"
              />
              <span>
                Я согласен на обработку персональных данных в соответствии с{' '}
                <Link
                  href="/privacy"
                  className="font-medium text-[#2563EB] underline decoration-blue-300 underline-offset-2 hover:text-[#1D4ED8]"
                >
                  Политикой обработки ПДн
                </Link>
              </span>
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#1D4ED8] disabled:opacity-60"
          >
            <span>{submitting ? 'Выполняется вход...' : 'Войти'}</span>
            {!submitting && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <div className="mt-6 border-t border-slate-100 pt-5">
          <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Быстрый демо-вход
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleDemoLogin('skorobogatova', 'Teacher123!')}
              className="flex flex-col rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-left transition hover:border-blue-300 hover:bg-[#EEF4FF] disabled:opacity-60"
            >
              <span className="text-xs font-semibold text-[#0F172A]">
                Преподаватель
              </span>
              <span className="font-mono text-[11px] text-[#2563EB]">
                @skorobogatova
              </span>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleDemoLogin('admin', 'Admin123!')}
              className="flex flex-col rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-left transition hover:border-blue-300 hover:bg-[#EEF4FF] disabled:opacity-60"
            >
              <span className="text-xs font-semibold text-[#0F172A]">
                Администратор
              </span>
              <span className="font-mono text-[11px] text-[#2563EB]">
                @admin
              </span>
            </button>
          </div>
        </div>
      </div>

      <p className="mt-6 text-center text-xs text-[#64748B]">
        УЭТК СГУ · Локальная информационная система (152-ФЗ)
      </p>
    </div>
  );
}
