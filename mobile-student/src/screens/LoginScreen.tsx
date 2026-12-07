/**
 * Экран входа и самостоятельной регистрации студента.
 * Зачем: проверяет логин/пароль или отправляет заявку на регистрацию с выбором группы и согласием 152-ФЗ.
 */
import {
  loginRequestSchema,
  registerStudentRequestSchema,
  type LoginResponseDto,
  type PublicGroupOptionDto,
  type UserPublicDto,
} from '@sgu-homework/shared';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  ApiClientError,
  clearStudentSession,
  saveStudentSession,
  studentApi,
} from '@/api/client';
import { BrandMark } from '@/components/BrandMark';

type AuthScreenMode = 'login' | 'register' | 'submitted';

interface LoginScreenProps {
  onSuccess: (response: LoginResponseDto) => void;
  onOpenPrivacy: () => void;
}

export function LoginScreen({ onSuccess, onOpenPrivacy }: LoginScreenProps) {
  const [mode, setMode] = useState<AuthScreenMode>('login');

  // Состояние формы входа
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Состояние формы регистрации
  const [groups, setGroups] = useState<PublicGroupOptionDto[]>([]);
  const [groupsLoading, setGroupsLoading] = useState(false);
  const [regFullName, setRegFullName] = useState('');
  const [regLogin, setRegLogin] = useState('');
  const [regGroupId, setRegGroupId] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPasswordConfirm, setRegPasswordConfirm] = useState('');
  const [regConsentAccepted, setRegConsentAccepted] = useState(false);
  const [registeredUser, setRegisteredUser] = useState<UserPublicDto | null>(null);

  useEffect(() => {
    if (mode !== 'register') return;
    let active = true;

    async function fetchGroups() {
      setGroupsLoading(true);
      try {
        const list = await studentApi.getPublicGroups();
        if (!active) return;
        setGroups(list);
        if (list.length > 0) {
          setRegGroupId((prev) => prev || String(list[0]!.id));
        }
      } catch (error) {
        if (!active) return;
        setErrorMessage(
          error instanceof ApiClientError
            ? error.message
            : 'Не удалось загрузить список учебных групп.',
        );
      } finally {
        if (active) {
          setGroupsLoading(false);
        }
      }
    }

    void fetchGroups();
    return () => {
      active = false;
    };
  }, [mode]);

  async function performLogin(
    loginValue: string,
    passwordValue: string,
    consentValue: boolean,
  ) {
    setErrorMessage(null);

    if (!consentValue) {
      setErrorMessage(
        'Необходимо принять согласие на обработку персональных данных.',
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
        parsed.error.issues[0]?.message ?? 'Проверьте логин и пароль.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const result = await studentApi.login(parsed.data);
      if (result.user.role !== 'student') {
        await clearStudentSession();
        setErrorMessage(
          'Это приложение предназначено только для студентов. Преподавателям и администраторам следует использовать веб-портал.',
        );
        return;
      }

      await saveStudentSession(
        {
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
        },
        result.user,
      );
      onSuccess(result);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Не удалось выполнить вход. Проверьте подключение.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLoginSubmit(event: FormEvent) {
    event.preventDefault();
    await performLogin(login, password, consentAccepted);
  }

  function handleDemoStudentLogin() {
    setLogin('delar');
    setPassword('Student123!');
    setConsentAccepted(true);
    void performLogin('delar', 'Student123!', true);
  }

  async function handleRegisterSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);

    if (regPassword !== regPasswordConfirm) {
      setErrorMessage('Пароль и подтверждение пароля не совпадают.');
      return;
    }

    if (!regConsentAccepted) {
      setErrorMessage(
        'Для регистрации необходимо принять согласие на обработку персональных данных.',
      );
      return;
    }

    const parsed = registerStudentRequestSchema.safeParse({
      fullName: regFullName.trim(),
      login: regLogin.trim(),
      password: regPassword,
      groupId: Number(regGroupId),
      consentAccepted: true,
    });
    if (!parsed.success) {
      setErrorMessage(
        parsed.error.issues[0]?.message ?? 'Проверьте корректность заполнения полей.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await studentApi.register(parsed.data);
      setRegisteredUser(response.user);
      setMode('submitted');
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Не удалось отправить заявку. Проверьте подключение к серверу.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-full flex-col justify-between bg-[#F5F7FA] px-5 py-7">
      <div className="my-auto">
        <div className="mb-6 flex flex-col items-center text-center">
          <BrandMark size={52} />
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-[#0F172A]">
            Учебный дневник
          </h1>
          <p className="mt-1 text-xs font-medium text-[#64748B]">
            Домашние задания и расписание · УЭТК СГУ
          </p>
        </div>

        <div className="rounded-3xl border border-slate-200/85 bg-white p-5 shadow-xs">
          {mode === 'submitted' ? (
            <div className="space-y-4 py-3 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-lg font-semibold text-[#0F172A]">
                  Заявка отправлена, ожидайте подтверждения куратора
                </h2>
                <p className="text-xs leading-relaxed text-[#526071]">
                  После одобрения куратором или администратором вы сможете войти в
                  дневник по логину{' '}
                  <strong className="text-[#0F172A]">
                    @{registeredUser?.login}
                  </strong>
                  {registeredUser?.groupName
                    ? ` (группа ${registeredUser.groupName})`
                    : ''}
                  .
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setLogin(registeredUser?.login ?? '');
                  setPassword('');
                  setMode('login');
                }}
                className="w-full rounded-2xl bg-[#2563EB] py-3.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#1D4ED8]"
              >
                Вернуться ко входу
              </button>
            </div>
          ) : mode === 'register' ? (
            <>
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[#0F172A]">
                  Регистрация студента
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage(null);
                    setMode('login');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Ко входу</span>
                </button>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="reg-fullname"
                    className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#64748B]"
                  >
                    ФИО полностью
                  </label>
                  <input
                    id="reg-fullname"
                    type="text"
                    required
                    minLength={3}
                    maxLength={150}
                    value={regFullName}
                    onChange={(e) => setRegFullName(e.target.value)}
                    placeholder="Например: Соколова Анна Павловна"
                    className="w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reg-login"
                    className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#64748B]"
                  >
                    Логин (латиница и цифры)
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="reg-login"
                      type="text"
                      required
                      minLength={3}
                      maxLength={64}
                      value={regLogin}
                      onChange={(e) => setRegLogin(e.target.value)}
                      placeholder="sokolova_ap"
                      className="w-full rounded-2xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#0F172A] outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-group"
                    className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#64748B]"
                  >
                    Учебная группа
                  </label>
                  <div className="relative">
                    <Users className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <select
                      id="reg-group"
                      required
                      disabled={groupsLoading || groups.length === 0}
                      value={regGroupId}
                      onChange={(e) => setRegGroupId(e.target.value)}
                      className="w-full rounded-2xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#0F172A] outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
                    >
                      {groups.length === 0 ? (
                        <option value="">
                          {groupsLoading ? 'Загрузка групп...' : 'Группы не найдены'}
                        </option>
                      ) : (
                        groups.map((group) => (
                          <option key={group.id} value={group.id}>
                            {group.name}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-password"
                    className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#64748B]"
                  >
                    Пароль (от 8 символов)
                  </label>
                  <input
                    id="reg-password"
                    type="password"
                    required
                    minLength={8}
                    maxLength={128}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Придумайте надёжный пароль"
                    className="w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reg-password-confirm"
                    className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#64748B]"
                  >
                    Повторите пароль
                  </label>
                  <input
                    id="reg-password-confirm"
                    type="password"
                    required
                    minLength={8}
                    maxLength={128}
                    value={regPasswordConfirm}
                    onChange={(e) => setRegPasswordConfirm(e.target.value)}
                    placeholder="Повторите пароль"
                    className="w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
                  />
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-3">
                  <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#0F172A]">
                    <input
                      type="checkbox"
                      checked={regConsentAccepted}
                      onChange={(e) => setRegConsentAccepted(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-[#2563EB]"
                    />
                    <span>
                      Даю согласие на обработку персональных данных в соответствии с{' '}
                      <button
                        type="button"
                        onClick={onOpenPrivacy}
                        className="font-semibold text-[#2563EB] underline underline-offset-2"
                      >
                        Политикой обработки ПДн
                      </button>
                    </span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submitting || groupsLoading || !regGroupId}
                  className="w-full rounded-2xl bg-[#2563EB] py-3.5 text-sm font-semibold text-white shadow-xs transition active:scale-[0.99] hover:bg-[#1D4ED8] disabled:opacity-60"
                >
                  {submitting ? 'Отправка заявки...' : 'Отправить заявку'}
                </button>
              </form>
            </>
          ) : (
            <>
              {errorMessage && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="student-login"
                    className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#64748B]"
                  >
                    Логин
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="student-login"
                      type="text"
                      autoComplete="username"
                      required
                      value={login}
                      onChange={(e) => setLogin(e.target.value)}
                      placeholder="Введите ваш логин"
                      className="w-full rounded-2xl border border-slate-300 bg-white py-3 pl-10 pr-3.5 text-sm text-[#0F172A] outline-none transition placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="student-password"
                    className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#64748B]"
                  >
                    Пароль
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="student-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Введите пароль"
                      className="w-full rounded-2xl border border-slate-300 bg-white py-3 pl-10 pr-11 text-sm text-[#0F172A] outline-none transition placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-3">
                  <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#0F172A]">
                    <input
                      type="checkbox"
                      checked={consentAccepted}
                      onChange={(e) => setConsentAccepted(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-[#2563EB]"
                    />
                    <span>
                      Я согласен на обработку персональных данных в соответствии с{' '}
                      <button
                        type="button"
                        onClick={onOpenPrivacy}
                        className="font-semibold text-[#2563EB] underline underline-offset-2"
                      >
                        Политикой обработки ПДн
                      </button>
                    </span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#2563EB] py-3.5 text-sm font-semibold text-white shadow-xs transition active:scale-[0.99] hover:bg-[#1D4ED8] disabled:opacity-60"
                >
                  <span>{submitting ? 'Выполняется вход...' : 'Войти в дневник'}</span>
                  {!submitting && <ArrowRight className="h-4 w-4" />}
                </button>
              </form>

              <div className="mt-5 space-y-2.5 border-t border-slate-100 pt-4">
                <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-3">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Быстрый демо-вход
                  </p>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleDemoStudentLogin}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs font-semibold text-[#0F172A] transition hover:border-blue-300 hover:bg-[#EEF4FF] disabled:opacity-60"
                  >
                    <span>Студент (25-КИС-1)</span>
                    <span className="font-mono text-[#2563EB]">@delar</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage(null);
                    setMode('register');
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-blue-200 bg-[#EEF4FF]/80 py-3 text-sm font-semibold text-[#1D4ED8] transition hover:bg-[#EEF4FF]"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>Зарегистрироваться</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <p className="mt-6 text-center text-[11px] text-[#64748B]">
        Специальность 09.02.07 «Информационные системы и программирование»
      </p>
    </div>
  );
}
