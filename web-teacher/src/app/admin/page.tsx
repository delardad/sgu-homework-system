'use client';

/**
 * Панель администрирования (/admin), доступная только роли admin.
 * Зачем: управление учебными группами, предметами и учётными записями (включая генерацию и копирование пароля).
 */
import {
  createGroupRequestSchema,
  createSubjectRequestSchema,
  createUserRequestSchema,
  importStudentsRequestSchema,
  USER_ROLE_LABELS,
  USER_ROLES,
  type GroupDto,
  type ImportedStudentCredentialDto,
  type SubjectDto,
  type UserPublicDto,
  type UserRole,
} from '@sgu-homework/shared';
import {
  BookMarked,
  Check,
  Copy,
  Download,
  KeyRound,
  Plus,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Wand2,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { useAuth } from '@/components/auth-provider';
import { Modal } from '@/components/modal';
import { PortalShell } from '@/components/portal-shell';
import { useToast } from '@/components/toast-provider';
import { api, ApiClientError } from '@/lib/api';
import {
  buildImportedCredentialsCsv,
  buildUtf8BomCsv,
  downloadCsvFile,
  parseStudentsImportCsv,
} from '@/lib/csv';
import { formatDateRu, generateSecurePassword } from '@/lib/format';

type AdminTab = 'groups' | 'subjects' | 'users';

export default function AdminPage() {
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();

  const [activeTab, setActiveTab] = useState<AdminTab>('users');
  const [groups, setGroups] = useState<GroupDto[]>([]);
  const [subjects, setSubjects] = useState<SubjectDto[]>([]);
  const [usersList, setUsersList] = useState<UserPublicDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [filterRole, setFilterRole] = useState<UserRole | ''>('');

  // Форма группы
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupCourse, setGroupCourse] = useState(2);
  const [groupCuratorId, setGroupCuratorId] = useState('');
  const [groupSaving, setGroupSaving] = useState(false);

  // Форма предмета
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [subjectName, setSubjectName] = useState('');
  const [subjectTeacherId, setSubjectTeacherId] = useState('');
  const [subjectSaving, setSubjectSaving] = useState(false);

  // Форма пользователя
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [newUserLogin, setNewUserLogin] = useState('');
  const [newUserFullName, setNewUserFullName] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('student');
  const [newUserGroupId, setNewUserGroupId] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [userFormError, setUserFormError] = useState<string | null>(null);
  const [userSaving, setUserSaving] = useState(false);

  // Выданные учётные данные после создания пользователя
  const [issuedCredentials, setIssuedCredentials] = useState<{
    fullName: string;
    login: string;
    password: string;
    role: UserRole;
  } | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  // Удаление пользователя
  const [deletingUser, setDeletingUser] = useState<UserPublicDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Массовый импорт студентов (CSV)
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importCsvText, setImportCsvText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importSaving, setImportSaving] = useState(false);
  const [importedStudents, setImportedStudents] = useState<
    ImportedStudentCredentialDto[]
  >([]);

  const parsedCsv = useMemo(
    () => parseStudentsImportCsv(importCsvText),
    [importCsvText],
  );

  const loadAll = useCallback(async () => {
    if (user?.role !== 'admin') return;
    setLoading(true);
    setErrorMessage(null);
    try {
      const [g, s, u] = await Promise.all([
        api.getAdminGroups(),
        api.getAdminSubjects(),
        api.getAdminUsers(),
      ]);
      setGroups(g);
      setSubjects(s);
      setUsersList(u);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError
          ? error.message
          : 'Не удалось загрузить данные администрирования',
      );
    } finally {
      setLoading(false);
    }
  }, [user?.role]);

  useEffect(() => {
    if (user?.role !== 'admin') return;
    let active = true;
    async function fetchAdminData() {
      try {
        const [g, s, u] = await Promise.all([
          api.getAdminGroups(),
          api.getAdminSubjects(),
          api.getAdminUsers(),
        ]);
        if (!active) return;
        setGroups(g);
        setSubjects(s);
        setUsersList(u);
        setErrorMessage(null);
      } catch (error) {
        if (!active) return;
        setErrorMessage(
          error instanceof ApiClientError
            ? error.message
            : 'Не удалось загрузить данные администрирования',
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    void fetchAdminData();
    return () => {
      active = false;
    };
  }, [user?.role]);

  const teachersAndAdmins = usersList.filter(
    (u) => u.role === 'teacher' || u.role === 'admin',
  );

  const visibleUsers = filterRole
    ? usersList.filter((u) => u.role === filterRole)
    : usersList;

  async function handleCreateGroup(event: FormEvent) {
    event.preventDefault();
    const parsed = createGroupRequestSchema.safeParse({
      name: groupName.trim(),
      course: Number(groupCourse),
      curatorId: groupCuratorId ? Number(groupCuratorId) : null,
    });
    if (!parsed.success) {
      showError(parsed.error.issues[0]?.message ?? 'Проверьте данные группы');
      return;
    }

    setGroupSaving(true);
    try {
      await api.createAdminGroup(parsed.data);
      showSuccess(`Группа «${parsed.data.name}» создана`);
      setGroupModalOpen(false);
      setGroupName('');
      setGroupCuratorId('');
      await loadAll();
    } catch (error) {
      showError(
        error instanceof ApiClientError
          ? error.message
          : 'Не удалось создать группу',
      );
    } finally {
      setGroupSaving(false);
    }
  }

  async function handleCreateSubject(event: FormEvent) {
    event.preventDefault();
    const parsed = createSubjectRequestSchema.safeParse({
      name: subjectName.trim(),
      teacherId: Number(subjectTeacherId),
    });
    if (!parsed.success) {
      showError(parsed.error.issues[0]?.message ?? 'Проверьте данные предмета');
      return;
    }

    setSubjectSaving(true);
    try {
      await api.createAdminSubject(parsed.data);
      showSuccess(`Предмет «${parsed.data.name}» добавлен`);
      setSubjectModalOpen(false);
      setSubjectName('');
      await loadAll();
    } catch (error) {
      showError(
        error instanceof ApiClientError
          ? error.message
          : 'Не удалось добавить предмет',
      );
    } finally {
      setSubjectSaving(false);
    }
  }

  function openCreateUserModal() {
    setNewUserLogin('');
    setNewUserFullName('');
    setNewUserRole('student');
    setNewUserGroupId(groups[0] ? String(groups[0].id) : '');
    setNewUserPassword(generateSecurePassword(12));
    setUserFormError(null);
    setUserModalOpen(true);
  }

  async function handleCreateUser(event: FormEvent) {
    event.preventDefault();
    setUserFormError(null);

    const passwordInput = newUserPassword.trim();
    const payload = {
      login: newUserLogin.trim(),
      fullName: newUserFullName.trim(),
      role: newUserRole,
      groupId:
        newUserRole === 'student' && newUserGroupId
          ? Number(newUserGroupId)
          : null,
      ...(passwordInput ? { password: passwordInput } : {}),
    };

    const parsed = createUserRequestSchema.safeParse(payload);
    if (!parsed.success) {
      setUserFormError(
        parsed.error.issues[0]?.message ?? 'Проверьте поля учётной записи',
      );
      return;
    }

    setUserSaving(true);
    try {
      const response = await api.createAdminUser(parsed.data);
      const finalPassword = response.generatedPassword ?? passwordInput;
      setIssuedCredentials({
        fullName: response.user.fullName,
        login: response.user.login,
        password: finalPassword,
        role: response.user.role,
      });
      setCopiedCreds(false);
      showSuccess(`Учётная запись @${response.user.login} создана`);
      setUserModalOpen(false);
      await loadAll();
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : 'Не удалось создать пользователя';
      setUserFormError(msg);
      showError(msg);
    } finally {
      setUserSaving(false);
    }
  }

  async function handleCopyCredentials() {
    if (!issuedCredentials) return;
    const text = `Роль: ${USER_ROLE_LABELS[issuedCredentials.role]}\nФИО: ${issuedCredentials.fullName}\nЛогин: ${issuedCredentials.login}\nПароль: ${issuedCredentials.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCreds(true);
      showSuccess('Логин и пароль скопированы в буфер обмена');
    } catch {
      showError('Не удалось скопировать автоматически — выделите текст вручную');
    }
  }

  async function handleDeleteUser() {
    if (!deletingUser) return;
    setDeleting(true);
    try {
      await api.deleteAdminUser(deletingUser.id);
      showSuccess(`Пользователь @${deletingUser.login} удалён`);
      setDeletingUser(null);
      await loadAll();
    } catch (error) {
      showError(
        error instanceof ApiClientError
          ? error.message
          : 'Не удалось удалить пользователя',
      );
    } finally {
      setDeleting(false);
    }
  }

  function openImportModal() {
    setImportCsvText('');
    setImportError(null);
    setImportedStudents([]);
    setImportModalOpen(true);
  }

  async function handleImportFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setImportCsvText(content);
      setImportError(null);
    } catch {
      setImportError('Не удалось прочитать выбранный файл');
    }
  }

  async function handleImportStudents(event: FormEvent) {
    event.preventDefault();
    setImportError(null);

    if (parsedCsv.errors.length > 0) {
      setImportError(parsedCsv.errors[0]!);
      return;
    }

    const validated = importStudentsRequestSchema.safeParse({
      rows: parsedCsv.rows,
    });
    if (!validated.success) {
      setImportError(
        validated.error.issues[0]?.message ?? 'Проверьте формат списка студентов',
      );
      return;
    }

    setImportSaving(true);
    try {
      const result = await api.importAdminStudents(validated.data);
      setImportedStudents(result.students);
      showSuccess(`Импортировано студентов: ${result.createdCount}`);
      await loadAll();
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : 'Не удалось выполнить импорт студентов';
      setImportError(msg);
      showError(msg);
    } finally {
      setImportSaving(false);
    }
  }

  return (
    <PortalShell
      title="Администрирование"
      subtitle="Управление учебными группами, предметами и учётными записями пользователей"
      requireAdmin
    >
      {/* Карточка выдачи логина и пароля после создания аккаунта */}
      {issuedCredentials && (
        <section className="mb-6 rounded-2xl border border-green-200 bg-green-50 p-5 shadow-sm">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-green-900">
                <KeyRound className="h-4.5 w-4.5 text-green-700" />
                <span>Учётная запись создана — данные для выдачи</span>
              </div>
              <p className="mt-1 text-sm text-green-800">
                {issuedCredentials.fullName} (
                {USER_ROLE_LABELS[issuedCredentials.role]})
              </p>
              <div className="mt-2.5 flex flex-wrap gap-3 text-sm">
                <span className="rounded-lg border border-green-200 bg-white px-3 py-1 font-mono text-[#0F172A]">
                  Логин: <strong>{issuedCredentials.login}</strong>
                </span>
                <span className="rounded-lg border border-green-200 bg-white px-3 py-1 font-mono text-[#0F172A]">
                  Пароль: <strong>{issuedCredentials.password}</strong>
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyCredentials()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-green-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-green-800"
              >
                {copiedCreds ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                <span>
                  {copiedCreds ? 'Скопировано' : 'Копировать логин и пароль'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setIssuedCredentials(null)}
                className="rounded-xl border border-green-200 bg-white px-3 py-2 text-xs font-medium text-green-900 hover:bg-green-100"
              >
                Скрыть
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Вкладки */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200/90 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setActiveTab('groups')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'groups'
                ? 'bg-[#2563EB] text-white shadow-xs'
                : 'text-[#526071] hover:text-[#0F172A]'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>Группы ({groups.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('subjects')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'subjects'
                ? 'bg-[#2563EB] text-white shadow-xs'
                : 'text-[#526071] hover:text-[#0F172A]'
            }`}
          >
            <BookMarked className="h-4 w-4" />
            <span>Предметы ({subjects.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'users'
                ? 'bg-[#2563EB] text-white shadow-xs'
                : 'text-[#526071] hover:text-[#0F172A]'
            }`}
          >
            <UserPlus className="h-4 w-4" />
            <span>Пользователи ({usersList.length})</span>
          </button>
        </div>

        <div>
          {activeTab === 'groups' && (
            <button
              type="button"
              onClick={() => setGroupModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#1D4ED8]"
            >
              <Plus className="h-4.5 w-4.5" />
              <span>Создать группу</span>
            </button>
          )}
          {activeTab === 'subjects' && (
            <button
              type="button"
              onClick={() => {
                setSubjectTeacherId(
                  teachersAndAdmins[0] ? String(teachersAndAdmins[0].id) : '',
                );
                setSubjectModalOpen(true);
              }}
              disabled={teachersAndAdmins.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#1D4ED8] disabled:opacity-50"
            >
              <Plus className="h-4.5 w-4.5" />
              <span>Добавить предмет</span>
            </button>
          )}
          {activeTab === 'users' && (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={openImportModal}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-[#0F172A] shadow-xs transition hover:bg-slate-50"
              >
                <Upload className="h-4.5 w-4.5 text-[#2563EB]" />
                <span>Импорт студентов (CSV)</span>
              </button>
              <button
                type="button"
                onClick={openCreateUserModal}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#1D4ED8]"
              >
                <UserPlus className="h-4.5 w-4.5" />
                <span>Создать пользователя</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {errorMessage && (
        <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : activeTab === 'groups' ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200/80 bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <th className="px-5 py-3.5">Название группы</th>
                <th className="px-5 py-3.5">Курс</th>
                <th className="px-5 py-3.5">Куратор</th>
                <th className="px-5 py-3.5">Создана</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {groups.map((group) => (
                <tr key={group.id} className="hover:bg-[#F8FAFC]">
                  <td className="px-5 py-3.5 font-semibold text-[#0F172A]">
                    {group.name}
                  </td>
                  <td className="px-5 py-3.5 text-[#526071] tabular-nums">
                    {group.course} курс
                  </td>
                  <td className="px-5 py-3.5 text-sm text-[#526071]">
                    {group.curatorName ?? 'Не назначен'}
                  </td>
                  <td className="px-5 py-3.5 text-xs text-[#64748B] tabular-nums">
                    {formatDateRu(group.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : activeTab === 'subjects' ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200/80 bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <th className="px-5 py-3.5">Дисциплина</th>
                <th className="px-5 py-3.5">Преподаватель</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {subjects.map((subject) => (
                <tr key={subject.id} className="hover:bg-[#F8FAFC]">
                  <td className="px-5 py-3.5 font-semibold text-[#0F172A]">
                    {subject.name}
                  </td>
                  <td className="px-5 py-3.5 text-[#526071]">
                    {subject.teacherName ?? `Преподаватель #${subject.teacherId}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterRole('')}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold tabular-nums transition ${
                filterRole === ''
                  ? 'bg-[#2563EB] text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-[#526071] hover:bg-slate-50'
              }`}
            >
              Все ({usersList.length})
            </button>
            {USER_ROLES.map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setFilterRole(role)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold tabular-nums transition ${
                  filterRole === role
                    ? 'bg-[#2563EB] text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-[#526071] hover:bg-slate-50'
                }`}
              >
                {USER_ROLE_LABELS[role]} (
                {usersList.filter((u) => u.role === role).length})
              </button>
            ))}
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-[#475569]">
                    <th className="px-5 py-3.5">ФИО и логин</th>
                    <th className="px-5 py-3.5">Роль</th>
                    <th className="px-5 py-3.5">Группа</th>
                    <th className="px-5 py-3.5">Согласие 152-ФЗ</th>
                    <th className="px-5 py-3.5 text-right">Действия</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleUsers.map((item) => {
                    const isSelf = item.id === user?.id;
                    return (
                      <tr key={item.id} className="hover:bg-[#F8FAFC]">
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-[#0F172A]">
                            {item.fullName}
                          </p>
                          <p className="text-xs text-[#475569]">
                            @{item.login}
                          </p>
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="rounded-lg bg-[#F1F5F9] px-2.5 py-1 text-xs font-semibold text-[#0F172A]">
                            {USER_ROLE_LABELS[item.role]}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-sm text-[#475569]">
                          {item.groupName ?? '—'}
                        </td>
                        <td className="px-5 py-3.5 text-xs">
                          {item.consentAcceptedAt ? (
                            <span className="rounded-lg bg-green-50 px-2.5 py-1 font-medium text-green-700">
                              Принято ({formatDateRu(item.consentAcceptedAt)})
                            </span>
                          ) : (
                            <span className="rounded-lg bg-amber-50 px-2.5 py-1 font-medium text-amber-700">
                              Ожидает первого входа
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          {isSelf ? (
                            <span className="text-xs font-medium text-slate-400">
                              Текущий аккаунт
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setDeletingUser(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Удалить</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Модальное окно создания группы */}
      <Modal
        open={groupModalOpen}
        title="Создать учебную группу"
        onClose={() => setGroupModalOpen(false)}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateGroup} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#0F172A]">
              Название группы
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={32}
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Например, 25-КИС-3"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#1D4ED8]"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#0F172A]">
              Курс обучения
            </label>
            <input
              type="number"
              required
              min={1}
              max={6}
              value={groupCourse}
              onChange={(e) => setGroupCourse(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#1D4ED8]"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#0F172A]">
              Куратор группы (опционально)
            </label>
            <select
              value={groupCuratorId}
              onChange={(e) => setGroupCuratorId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#1D4ED8]"
            >
              <option value="">Без куратора</option>
              {teachersAndAdmins.map((staff) => (
                <option key={staff.id} value={staff.id}>
                  {staff.fullName}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setGroupModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-[#475569] hover:bg-slate-100"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={groupSaving}
              className="rounded-xl bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60"
            >
              {groupSaving ? 'Создание...' : 'Создать группу'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Модальное окно создания предмета */}
      <Modal
        open={subjectModalOpen}
        title="Добавить учебный предмет"
        onClose={() => setSubjectModalOpen(false)}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateSubject} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#0F172A]">
              Название предмета
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={subjectName}
              onChange={(e) => setSubjectName(e.target.value)}
              placeholder="Например, Операционные системы и среды"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#1D4ED8]"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#0F172A]">
              Преподаватель
            </label>
            <select
              required
              value={subjectTeacherId}
              onChange={(e) => setSubjectTeacherId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#1D4ED8]"
            >
              {teachersAndAdmins.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName} (@{t.login})
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setSubjectModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-[#475569] hover:bg-slate-100"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={subjectSaving}
              className="rounded-xl bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60"
            >
              {subjectSaving ? 'Сохранение...' : 'Добавить предмет'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Модальное окно создания пользователя */}
      <Modal
        open={userModalOpen}
        title="Создать пользователя"
        subtitle="Сформируйте учётную запись студента, преподавателя или администратора"
        onClose={() => setUserModalOpen(false)}
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          {userFormError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {userFormError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#0F172A]">
                Роль
              </label>
              <select
                value={newUserRole}
                onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#1D4ED8]"
              >
                {USER_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {USER_ROLE_LABELS[role]}
                  </option>
                ))}
              </select>
            </div>

            {newUserRole === 'student' && (
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#0F172A]">
                  Учебная группа
                </label>
                <select
                  required
                  value={newUserGroupId}
                  onChange={(e) => setNewUserGroupId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#1D4ED8]"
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
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#0F172A]">
              ФИО полностью
            </label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={150}
              value={newUserFullName}
              onChange={(e) => setNewUserFullName(e.target.value)}
              placeholder="Например, Новиков Егор Максимович"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#0F172A]">
              Логин (латиница и цифры)
            </label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={64}
              value={newUserLogin}
              onChange={(e) => setNewUserLogin(e.target.value)}
              placeholder="Например, student6"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-sm font-medium text-[#0F172A]">
                Временный пароль
              </label>
              <button
                type="button"
                onClick={() => setNewUserPassword(generateSecurePassword(12))}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-[#1D4ED8] transition hover:bg-blue-100"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>Сгенерировать пароль</span>
              </button>
            </div>
            <input
              type="text"
              value={newUserPassword}
              onChange={(e) => setNewUserPassword(e.target.value)}
              placeholder="Оставьте пустым для автогенерации на сервере"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm outline-none focus:border-[#1D4ED8]"
            />
            <p className="mt-1 text-xs text-[#475569]">
              При первом входе пользователь подтвердит согласие на обработку
              персональных данных (152-ФЗ).
            </p>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setUserModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-[#475569] hover:bg-slate-100"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={userSaving}
              className="rounded-xl bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60"
            >
              {userSaving ? 'Создание...' : 'Создать пользователя'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Модальное окно удаления пользователя */}
      <Modal
        open={deletingUser !== null}
        title="Удаление пользователя"
        onClose={() => setDeletingUser(null)}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#475569]">
            Вы действительно хотите удалить учётную запись{' '}
            <strong className="text-[#0F172A]">
              {deletingUser?.fullName} (@{deletingUser?.login})
            </strong>
            ?
          </p>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setDeletingUser(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-[#475569] hover:bg-slate-100"
            >
              Отмена
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleDeleteUser()}
              className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
            >
              {deleting ? 'Удаление...' : 'Удалить'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Модальное окно массового импорта студентов из CSV */}
      <Modal
        open={importModalOpen}
        title="Импорт студентов из CSV"
        subtitle="Укажите список в формате ФИО;Логин;Группа — пароли будут сгенерированы автоматически"
        onClose={() => setImportModalOpen(false)}
        maxWidthClass="max-w-2xl"
      >
        {importedStudents.length > 0 ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900">
              <span>
                Успешно создано учётных записей:{' '}
                <strong>{importedStudents.length}</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  const csv = buildImportedCredentialsCsv(importedStudents);
                  downloadCsvFile('логины_и_пароли_студентов.csv', csv);
                  showSuccess('Файл с логинами и паролями скачан');
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-green-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-green-800"
              >
                <Download className="h-4 w-4" />
                <span>Скачать пароли (CSV)</span>
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F8FAFC] font-semibold text-[#475569]">
                    <th className="px-3.5 py-2.5">ФИО</th>
                    <th className="px-3.5 py-2.5">Логин</th>
                    <th className="px-3.5 py-2.5">Группа</th>
                    <th className="px-3.5 py-2.5">Временный пароль</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {importedStudents.map((student) => (
                    <tr key={student.id}>
                      <td className="px-3.5 py-2 font-medium text-[#0F172A]">
                        {student.fullName}
                      </td>
                      <td className="px-3.5 py-2 font-mono text-[#475569]">
                        {student.login}
                      </td>
                      <td className="px-3.5 py-2 text-[#475569]">
                        {student.groupName}
                      </td>
                      <td className="px-3.5 py-2 font-mono font-semibold text-[#0F172A]">
                        {student.generatedPassword}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setImportedStudents([]);
                  setImportCsvText('');
                }}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-[#475569] hover:bg-slate-100"
              >
                Импортировать ещё
              </button>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="rounded-xl bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF]"
              >
                Готово
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleImportStudents} className="space-y-4">
            {importError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {importError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] shadow-sm hover:bg-slate-50">
                <Upload className="h-4 w-4 text-[#1D4ED8]" />
                <span>Загрузить файл CSV</span>
                <input
                  type="file"
                  accept=".csv,.txt"
                  onChange={(e) => void handleImportFileChange(e)}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={() => {
                  const defaultGroup = groups[0]?.name ?? '25-КИС-1';
                  const sample = buildUtf8BomCsv(
                    ['ФИО', 'Логин', 'Группа'],
                    [
                      ['Смирнов Никита Алексеевич', 'smirnov_na', defaultGroup],
                      ['Волкова Алина Дмитриевна', 'volkova_ad', defaultGroup],
                    ],
                  );
                  downloadCsvFile('шаблон_импорта_студентов.csv', sample);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:underline"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Скачать шаблон CSV</span>
              </button>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#0F172A]">
                Содержимое таблицы (ФИО;Логин;Группа)
              </label>
              <textarea
                rows={7}
                value={importCsvText}
                onChange={(e) => {
                  setImportCsvText(e.target.value);
                  setImportError(null);
                }}
                placeholder={
                  'ФИО;Логин;Группа\nИванов Артём Сергеевич;ivanov_as;25-КИС-1\nКузнецова Мария Игоревна;kuznetsova_mi;25-КИС-1'
                }
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-xs outline-none focus:border-[#1D4ED8]"
              />
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
                <span>
                  Распознано строк: <strong>{parsedCsv.rows.length}</strong>
                </span>
                {parsedCsv.errors.length > 0 && (
                  <span className="text-red-600">
                    Ошибок формата: {parsedCsv.errors.length}
                  </span>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-[#475569] hover:bg-slate-100"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={importSaving || parsedCsv.rows.length === 0}
                className="rounded-xl bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60"
              >
                {importSaving ? 'Импортирование...' : 'Импортировать студентов'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </PortalShell>
  );
}
