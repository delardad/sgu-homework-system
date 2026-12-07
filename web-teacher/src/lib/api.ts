/**
 * Единый HTTP-клиент веб-портала преподавателя и администратора.
 * Зачем: инкапсулирует запросы к /api/v1, подставляет JWT и автоматически обновляет accessToken по refreshToken.
 */
import type {
  ApiErrorDto,
  ApiValidationDetail,
  ChangePasswordRequestDto,
  ChangePasswordResponseDto,
  CreateGroupRequestDto,
  CreateHomeworkRequestDto,
  CreateScheduleItemRequestDto,
  CreateSubjectRequestDto,
  CreateUserRequestDto,
  CreateUserResponseDto,
  GradeSubmissionRequestDto,
  GroupDto,
  HomeworkDto,
  HomeworkSubmissionsResponseDto,
  ImportStudentsRequestDto,
  ImportStudentsResponseDto,
  LoginRequestDto,
  LoginResponseDto,
  MessageResponseDto,
  RefreshResponseDto,
  RegistrationDecision,
  RegistrationDecisionResponseDto,
  ScheduleItemDto,
  SubjectDto,
  SubmissionDto,
  TeacherHomeworkItemDto,
  TeacherMetaDto,
  TeacherRegistrationsResponseDto,
  UpdateHomeworkRequestDto,
  UpdateScheduleItemRequestDto,
  UserPublicDto,
  UserRole,
} from '@sgu-homework/shared';

const ACCESS_TOKEN_KEY = 'sgu_portal_access_token';
const REFRESH_TOKEN_KEY = 'sgu_portal_refresh_token';
const USER_STORAGE_KEY = 'sgu_portal_user';

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'
).replace(/\/+$/, '');

export class ApiClientError extends Error {
  readonly statusCode: number;
  readonly details?: ApiValidationDetail[];

  constructor(
    statusCode: number,
    message: string,
    details?: ApiValidationDetail[],
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

type UnauthorizedListener = () => void;

const unauthorizedListeners = new Set<UnauthorizedListener>();
let activeRefreshPromise: Promise<boolean> | null = null;

function isBrowser(): boolean {
  return typeof window !== 'undefined';
}

export function getStoredAccessToken(): string | null {
  if (!isBrowser()) return null;
  return window.localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getStoredRefreshToken(): string | null {
  if (!isBrowser()) return null;
  return window.localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function getStoredUser(): UserPublicDto | null {
  if (!isBrowser()) return null;
  const raw = window.localStorage.getItem(USER_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UserPublicDto;
  } catch {
    return null;
  }
}

export function saveAuthSession(
  tokens: { accessToken: string; refreshToken: string },
  user?: UserPublicDto,
): void {
  if (!isBrowser()) return;
  window.localStorage.setItem(ACCESS_TOKEN_KEY, tokens.accessToken);
  window.localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
  if (user) {
    window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  }
}

export function clearAuthSession(): void {
  if (!isBrowser()) return;
  window.localStorage.removeItem(ACCESS_TOKEN_KEY);
  window.localStorage.removeItem(REFRESH_TOKEN_KEY);
  window.localStorage.removeItem(USER_STORAGE_KEY);
}

export function subscribeUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function notifyUnauthorized(): void {
  for (const listener of unauthorizedListeners) {
    listener();
  }
}

async function parseErrorResponse(response: Response): Promise<ApiClientError> {
  try {
    const data = (await response.json()) as Partial<ApiErrorDto>;
    const message =
      data.message ||
      (response.status === 401
        ? 'Требуется авторизация. Войдите в систему заново.'
        : response.status === 403
          ? 'У вас недостаточно прав для выполнения этого действия.'
          : response.status === 404
            ? 'Запрашиваемая запись не найдена.'
            : 'Не удалось выполнить запрос к серверу.');
    return new ApiClientError(response.status, message, data.details);
  } catch {
    return new ApiClientError(
      response.status,
      'Сервер вернул некорректный ответ. Попробуйте повторить действие.',
    );
  }
}

async function performTokenRefresh(): Promise<boolean> {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    const refreshToken = getStoredRefreshToken();
    if (!refreshToken) {
      return false;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refreshToken }),
      });

      if (!response.ok) {
        return false;
      }

      const data = (await response.json()) as RefreshResponseDto;
      saveAuthSession(data);
      return true;
    } catch {
      return false;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  retryOn401?: boolean;
}

async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { method = 'GET', body, auth = true, retryOn401 = true } = options;

  const headers: Record<string, string> = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (auth) {
    const token = getStoredAccessToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiClientError(
      0,
      'Не удалось подключиться к серверу. Проверьте, запущен ли API-сервер.',
    );
  }

  if (response.status === 401 && auth && retryOn401) {
    const refreshed = await performTokenRefresh();
    if (refreshed) {
      return apiRequest<T>(path, { ...options, retryOn401: false });
    }
    clearAuthSession();
    notifyUnauthorized();
    throw new ApiClientError(
      401,
      'Сессия истекла. Пожалуйста, войдите в систему заново.',
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      search.set(key, String(value));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export const api = {
  // === Авторизация ===
  async login(payload: LoginRequestDto): Promise<LoginResponseDto> {
    const res = await apiRequest<LoginResponseDto>('/api/v1/auth/login', {
      method: 'POST',
      body: payload,
      auth: false,
      retryOn401: false,
    });
    return res;
  },

  async getMe(): Promise<UserPublicDto> {
    const user = await apiRequest<UserPublicDto>('/api/v1/auth/me');
    if (isBrowser()) {
      window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    }
    return user;
  },

  async logout(): Promise<void> {
    const token = getStoredAccessToken();
    try {
      if (token) {
        await apiRequest<MessageResponseDto>('/api/v1/auth/logout', {
          method: 'POST',
          retryOn401: false,
        });
      }
    } catch {
      // Игнорируем ошибку сети при выходе — локальная сессия всё равно очищается.
    } finally {
      clearAuthSession();
    }
  },

  async changePassword(
    payload: ChangePasswordRequestDto,
  ): Promise<ChangePasswordResponseDto> {
    const res = await apiRequest<ChangePasswordResponseDto>('/api/v1/auth/change-password', {
      method: 'POST',
      body: payload,
    });
    saveAuthSession({ accessToken: res.accessToken, refreshToken: res.refreshToken });
    return res;
  },

  // === Преподаватель и администратор ===
  async getTeacherMeta(): Promise<TeacherMetaDto> {
    return apiRequest<TeacherMetaDto>('/api/v1/teacher/meta');
  },

  async getTeacherHomeworks(filters?: {
    groupId?: number;
    subjectId?: number;
  }): Promise<TeacherHomeworkItemDto[]> {
    const qs = buildQuery({
      groupId: filters?.groupId,
      subjectId: filters?.subjectId,
    });
    return apiRequest<TeacherHomeworkItemDto[]>(`/api/v1/teacher/homeworks${qs}`);
  },

  async createHomework(payload: CreateHomeworkRequestDto): Promise<HomeworkDto> {
    return apiRequest<HomeworkDto>('/api/v1/teacher/homeworks', {
      method: 'POST',
      body: payload,
    });
  },

  async updateHomework(
    id: number,
    payload: UpdateHomeworkRequestDto,
  ): Promise<HomeworkDto> {
    return apiRequest<HomeworkDto>(`/api/v1/teacher/homeworks/${id}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  async deleteHomework(id: number): Promise<MessageResponseDto> {
    return apiRequest<MessageResponseDto>(`/api/v1/teacher/homeworks/${id}`, {
      method: 'DELETE',
    });
  },

  async getHomeworkSubmissions(
    homeworkId: number,
  ): Promise<HomeworkSubmissionsResponseDto> {
    return apiRequest<HomeworkSubmissionsResponseDto>(
      `/api/v1/teacher/homeworks/${homeworkId}/submissions`,
    );
  },

  async gradeSubmission(
    submissionId: number,
    payload: GradeSubmissionRequestDto,
  ): Promise<SubmissionDto> {
    return apiRequest<SubmissionDto>(
      `/api/v1/teacher/submissions/${submissionId}/grade`,
      {
        method: 'PATCH',
        body: payload,
      },
    );
  },

  async getTeacherSchedule(filters?: {
    groupId?: number;
    dayOfWeek?: number;
  }): Promise<ScheduleItemDto[]> {
    const qs = buildQuery({
      groupId: filters?.groupId,
      dayOfWeek: filters?.dayOfWeek,
    });
    return apiRequest<ScheduleItemDto[]>(`/api/v1/teacher/schedule${qs}`);
  },

  async createScheduleItem(
    payload: CreateScheduleItemRequestDto,
  ): Promise<ScheduleItemDto> {
    return apiRequest<ScheduleItemDto>('/api/v1/teacher/schedule', {
      method: 'POST',
      body: payload,
    });
  },

  async updateScheduleItem(
    id: number,
    payload: UpdateScheduleItemRequestDto,
  ): Promise<ScheduleItemDto> {
    return apiRequest<ScheduleItemDto>(`/api/v1/teacher/schedule/${id}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  async deleteScheduleItem(id: number): Promise<MessageResponseDto> {
    return apiRequest<MessageResponseDto>(`/api/v1/teacher/schedule/${id}`, {
      method: 'DELETE',
    });
  },

  async getTeacherRegistrations(): Promise<TeacherRegistrationsResponseDto> {
    return apiRequest<TeacherRegistrationsResponseDto>(
      '/api/v1/teacher/registrations',
    );
  },

  async decideTeacherRegistration(
    id: number,
    decision: RegistrationDecision,
  ): Promise<RegistrationDecisionResponseDto> {
    return apiRequest<RegistrationDecisionResponseDto>(
      `/api/v1/teacher/registrations/${id}/decision`,
      {
        method: 'POST',
        body: { decision },
      },
    );
  },

  // === Администратор ===
  async getAdminGroups(): Promise<GroupDto[]> {
    return apiRequest<GroupDto[]>('/api/v1/admin/groups');
  },

  async createAdminGroup(payload: CreateGroupRequestDto): Promise<GroupDto> {
    return apiRequest<GroupDto>('/api/v1/admin/groups', {
      method: 'POST',
      body: payload,
    });
  },

  async getAdminSubjects(): Promise<SubjectDto[]> {
    return apiRequest<SubjectDto[]>('/api/v1/admin/subjects');
  },

  async createAdminSubject(payload: CreateSubjectRequestDto): Promise<SubjectDto> {
    return apiRequest<SubjectDto>('/api/v1/admin/subjects', {
      method: 'POST',
      body: payload,
    });
  },

  async getAdminUsers(filters?: {
    role?: UserRole;
    groupId?: number;
  }): Promise<UserPublicDto[]> {
    const qs = buildQuery({
      role: filters?.role,
      groupId: filters?.groupId,
    });
    return apiRequest<UserPublicDto[]>(`/api/v1/admin/users${qs}`);
  },

  async createAdminUser(
    payload: CreateUserRequestDto,
  ): Promise<CreateUserResponseDto> {
    return apiRequest<CreateUserResponseDto>('/api/v1/admin/users', {
      method: 'POST',
      body: payload,
    });
  },

  async deleteAdminUser(id: number): Promise<MessageResponseDto> {
    return apiRequest<MessageResponseDto>(`/api/v1/admin/users/${id}`, {
      method: 'DELETE',
    });
  },

  async importAdminStudents(
    payload: ImportStudentsRequestDto,
  ): Promise<ImportStudentsResponseDto> {
    return apiRequest<ImportStudentsResponseDto>('/api/v1/admin/users/import', {
      method: 'POST',
      body: payload,
    });
  },
};
