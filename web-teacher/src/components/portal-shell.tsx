'use client';

/**
 * Общая оболочка портала: боковая панель навигации, шапка с аватаром и счётчиком заявок, смена пароля и проверка прав администратора.
 * Зачем: обеспечивает единую навигацию, защиту маршрутов от неавторизованных пользователей и скрытие /admin для роли teacher.
 */
import {
  changePasswordRequestSchema,
  type PendingRegistrationItemDto,
  USER_ROLE_LABELS,
} from '@sgu-homework/shared';
import {
  BookOpenCheck,
  CalendarDays,
  ClipboardCheck,
  FileText,
  KeyRound,
  LogOut,
  Menu,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { api, ApiClientError } from '@/lib/api';
import { getInitials } from '@/lib/format';
import { useAuth } from './auth-provider';
import { BrandLogo } from './brand-logo';
import { Modal } from './modal';
import { useToast } from './toast-provider';

interface PortalRegistrationsContextValue {
  items: PendingRegistrationItemDto[];
  pendingCount: number;
  loading: boolean;
  errorMessage: string | null;
  reloadRegistrations: () => Promise<void>;
}

const PortalRegistrationsContext =
  createContext<PortalRegistrationsContextValue | null>(null);

export function usePortalRegistrations(): PortalRegistrationsContextValue {
  const ctx = useContext(PortalRegistrationsContext);
  if (!ctx) {
    throw new Error(
      'usePortalRegistrations должен использоваться внутри PortalShell',
    );
  }
  return ctx;
}

interface PortalShellProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  requireAdmin?: boolean;
}

export function PortalShell({
  title,
  subtitle,
  children,
  requireAdmin = false,
}: PortalShellProps) {
  const { user, isReady, signOut } = useAuth();
  const { showSuccess, showError } = useToast();
  const pathname = usePathname();
  const router = useRouter();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [registrationItems, setRegistrationItems] = useState<
    PendingRegistrationItemDto[]
  >([]);
  const [pendingRegistrationsCount, setPendingRegistrationsCount] = useState(0);
  const [registrationsLoading, setRegistrationsLoading] = useState(true);
  const [registrationsError, setRegistrationsError] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (isReady && !user) {
      router.replace('/login');
    }
  }, [isReady, user, router]);

  const reloadRegistrations = useCallback(async () => {
    if (!user) return;
    try {
      const res = await api.getTeacherRegistrations();
      setRegistrationItems(res.items);
      setPendingRegistrationsCount(res.pendingCount);
      setRegistrationsError(null);
    } catch (error) {
      setRegistrationsError(
        error instanceof ApiClientError
          ? error.message
          : 'Не удалось загрузить заявки на регистрацию',
      );
    } finally {
      setRegistrationsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!isReady || !user) return;
    let active = true;

    async function fetchRegistrations() {
      try {
        const res = await api.getTeacherRegistrations();
        if (!active) return;
        setRegistrationItems(res.items);
        setPendingRegistrationsCount(res.pendingCount);
        setRegistrationsError(null);
      } catch (error) {
        if (!active) return;
        setRegistrationsError(
          error instanceof ApiClientError
            ? error.message
            : 'Не удалось загрузить заявки на регистрацию',
        );
      } finally {
        if (active) {
          setRegistrationsLoading(false);
        }
      }
    }

    void fetchRegistrations();
    const onUpdated = () => {
      void fetchRegistrations();
    };
    window.addEventListener('sgu-registrations-updated', onUpdated);
    return () => {
      active = false;
      window.removeEventListener('sgu-registrations-updated', onUpdated);
    };
  }, [isReady, user]);

  const registrationsContextValue = useMemo<PortalRegistrationsContextValue>(
    () => ({
      items: registrationItems,
      pendingCount: pendingRegistrationsCount,
      loading: registrationsLoading,
      errorMessage: registrationsError,
      reloadRegistrations,
    }),
    [
      registrationItems,
      pendingRegistrationsCount,
      registrationsLoading,
      registrationsError,
      reloadRegistrations,
    ],
  );

  if (!isReady || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F8FA] px-4">
        <div className="w-full max-w-sm rounded-2xl border border-slate-200/90 bg-white p-6 text-center shadow-xs">
          <div className="mx-auto mb-3 h-7 w-7 animate-spin rounded-full border-3 border-slate-200 border-t-[#2563EB]" />
          <p className="text-sm font-medium text-[#0F172A]">
            Загрузка рабочего пространства...
          </p>
        </div>
      </div>
    );
  }

  const navItems = [
    {
      href: '/homeworks',
      label: 'Домашние задания',
      icon: BookOpenCheck,
      visible: true,
    },
    {
      href: '/submissions',
      label: 'Проверка работ',
      icon: ClipboardCheck,
      visible: true,
    },
    {
      href: '/schedule',
      label: 'Расписание занятий',
      icon: CalendarDays,
      visible: true,
    },
    {
      href: '/registrations',
      label: 'Заявки на регистрацию',
      icon: UserCheck,
      visible: true,
      badge: pendingRegistrationsCount,
    },
    {
      href: '/admin',
      label: 'Администрирование',
      icon: ShieldCheck,
      visible: user.role === 'admin',
      badge: 0,
    },
  ].filter((item) => item.visible);

  async function handleChangePassword(event: FormEvent) {
    event.preventDefault();
    setPasswordError(null);

    if (newPassword !== confirmPassword) {
      setPasswordError('Новый пароль и подтверждение не совпадают');
      return;
    }

    const parsed = changePasswordRequestSchema.safeParse({
      currentPassword,
      newPassword,
    });
    if (!parsed.success) {
      setPasswordError(parsed.error.issues[0]?.message ?? 'Проверьте поля формы');
      return;
    }

    setPasswordSaving(true);
    try {
      await api.changePassword(parsed.data);
      showSuccess('Пароль успешно изменён');
      setPasswordModalOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : 'Не удалось изменить пароль';
      setPasswordError(msg);
      showError(msg);
    } finally {
      setPasswordSaving(false);
    }
  }

  const userInitials = getInitials(user.fullName);

  const renderNavLinks = (onNavigate?: () => void) => (
    <div className="flex flex-1 flex-col">
      <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        Рабочее пространство
      </p>
      <nav aria-label="Основная навигация" className="flex flex-1 flex-col gap-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={`group flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium transition ${
                active
                  ? 'bg-[#EEF4FF] font-semibold text-[#1D4ED8] ring-1 ring-inset ring-blue-200/80'
                  : 'text-[#526071] hover:bg-slate-100/80 hover:text-[#0F172A]'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Icon
                  className={`h-4 w-4 shrink-0 transition ${
                    active
                      ? 'text-[#2563EB]'
                      : 'text-slate-400 group-hover:text-slate-700'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {(item.badge ?? 0) > 0 && (
                <span
                  className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                    active
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-red-50 text-red-600 ring-1 ring-inset ring-red-200'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );

  const renderSidebarFooter = (onNavigate?: () => void) => (
    <div className="mt-6 space-y-2 border-t border-slate-100 pt-4">
      <Link
        href="/privacy"
        onClick={onNavigate}
        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#526071] transition hover:bg-slate-100/80 hover:text-[#0F172A]"
      >
        <FileText className="h-4 w-4 shrink-0 text-slate-400" />
        <span>Политика обработки ПДн</span>
      </Link>
      <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-3 py-2.5 text-[11px] leading-relaxed text-[#64748B]">
        <p className="font-semibold text-[#0F172A]">УЭТК ФГБОУ ВО «СГУ»</p>
        <p>Локальный контур РФ · 152-ФЗ</p>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F7F8FA] text-[#0F172A]">
      {/* Боковая панель для десктопа */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200/85 bg-white px-3.5 py-4 lg:flex">
        <div className="mb-5 border-b border-slate-100 px-1.5 pb-4">
          <BrandLogo />
        </div>
        {renderNavLinks()}
        {renderSidebarFooter()}
      </aside>

      {/* Мобильное боковое меню */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 flex bg-slate-950/35 backdrop-blur-[1px] lg:hidden"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setMobileMenuOpen(false);
            }
          }}
        >
          <aside className="flex h-full w-72 flex-col bg-white px-4 py-4 shadow-2xl">
            <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-4">
              <BrandLogo />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Закрыть меню"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks(() => setMobileMenuOpen(false))}
            {renderSidebarFooter(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Основная область */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-slate-200/85 bg-white/90 px-4 py-3 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Открыть меню навигации"
                className="rounded-lg border border-slate-200 bg-white p-2 text-slate-700 transition hover:bg-slate-50 lg:hidden"
              >
                <Menu className="h-4.5 w-4.5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-base font-semibold tracking-tight text-[#0F172A] sm:text-lg">
                  {title}
                </h1>
                {subtitle && (
                  <p className="hidden truncate text-xs text-[#64748B] sm:block">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <Link
                href="/registrations"
                title="Заявки студентов на регистрацию"
                className={`hidden items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition sm:inline-flex ${
                  pendingRegistrationsCount > 0
                    ? 'border-amber-200 bg-amber-50/90 text-amber-800 hover:bg-amber-100/70'
                    : 'border-slate-200 bg-white text-[#526071] hover:bg-slate-50'
                }`}
              >
                <UserCheck className="h-3.5 w-3.5" />
                <span>Заявки</span>
                <span
                  className={`inline-flex min-w-4.5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                    pendingRegistrationsCount > 0
                      ? 'bg-amber-600 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {pendingRegistrationsCount}
                </span>
              </Link>

              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-[#F8FAFC] py-1 pl-1.5 pr-3">
                <div
                  aria-hidden="true"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#2563EB] text-[11px] font-bold text-white"
                >
                  {userInitials}
                </div>
                <div className="hidden min-w-0 md:block">
                  <p className="max-w-[190px] truncate text-xs font-semibold leading-tight text-[#0F172A]">
                    {user.fullName}
                  </p>
                  <p className="truncate text-[11px] text-[#64748B]">
                    {USER_ROLE_LABELS[user.role]} · @{user.login}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setPasswordError(null);
                  setPasswordModalOpen(true);
                }}
                title="Сменить пароль"
                aria-label="Сменить пароль"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-[#0F172A] transition hover:bg-slate-50 sm:px-3"
              >
                <KeyRound className="h-3.5 w-3.5 text-[#526071]" />
                <span className="hidden xl:inline">Пароль</span>
              </button>

              <button
                type="button"
                onClick={() => void signOut()}
                title="Выйти из аккаунта"
                aria-label="Выйти"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-red-600 transition hover:border-red-200 hover:bg-red-50 sm:px-3"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Выйти</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {requireAdmin && user.role !== 'admin' ? (
            <div className="mx-auto max-w-lg rounded-2xl border border-red-200 bg-white p-8 text-center shadow-xs">
              <ShieldCheck className="mx-auto mb-3 h-10 w-10 text-red-600" />
              <h2 className="text-lg font-bold text-[#0F172A]">
                Доступ ограничен
              </h2>
              <p className="mt-2 text-sm text-[#526071]">
                Раздел «Администрирование» доступен только пользователям с ролью
                администратора.
              </p>
              <Link
                href="/homeworks"
                className="mt-5 inline-flex items-center justify-center rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D4ED8]"
              >
                Вернуться к домашним заданиям
              </Link>
            </div>
          ) : (
            <PortalRegistrationsContext.Provider value={registrationsContextValue}>
              {children}
            </PortalRegistrationsContext.Provider>
          )}
        </main>
      </div>

      <Modal
        open={passwordModalOpen}
        title="Смена пароля"
        subtitle="Укажите текущий и новый пароль (минимум 8 символов)"
        onClose={() => setPasswordModalOpen(false)}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleChangePassword} className="space-y-4">
          {passwordError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {passwordError}
            </div>
          )}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#0F172A]">
              Текущий пароль
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
              placeholder="Введите текущий пароль"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#0F172A]">
              Новый пароль
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
              placeholder="Минимум 8 символов"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#0F172A]">
              Подтверждение нового пароля
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
              placeholder="Повторите новый пароль"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setPasswordModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-[#526071] hover:bg-slate-100"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={passwordSaving}
              className="rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              {passwordSaving ? 'Сохранение...' : 'Сохранить пароль'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
