/**
 * Единый HTTP-клиент мобильного приложения студента.
 * Зачем: берёт токены из @capacitor/preferences, подставляет JWT и автоматически обновляет сессию при 401.
 */
import type {
  ApiErrorDto,
  ApiValidationDetail,
  ChangePasswordRequestDto,
  ChangePasswordResponseDto,
  HomeworkStudentStatus,
  LoginRequestDto,
  LoginResponseDto,
  MessageResponseDto,
  NotificationDto,
  PublicGroupOptionDto,
  RefreshResponseDto,
  RegisterStudentRequestDto,
  RegisterStudentResponseDto,
  ScheduleItemDto,
  StudentDashboardDto,
  StudentHomeworkItemDto,
  StudentNotificationsResponseDto,
  SubmissionDto,
  SubmitHomeworkRequestDto,
  UserPublicDto,
} from '@sgu-homework/shared';
import {
  getSecureItem,
  removeSecureItem,
  setSecureItem,
  STORAGE_KEYS,
} from '@/lib/storage';

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:4000'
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

export async function saveStudentSession(
  tokens: { accessToken: string; refreshToken: string },
  user?: UserPublicDto,
): Promise<void> {
  await setSecureItem(STORAGE_KEYS.accessToken, tokens.accessToken);
  await setSecureItem(STORAGE_KEYS.refreshToken, tokens.refreshToken);
  if (user) {
    await setSecureItem(STORAGE_KEYS.userProfile, JSON.stringify(user));
  }
}

export async function loadCachedStudentUser(): Promise<{
  hasToken: boolean;
  user: UserPublicDto | null;
}> {
  const token = await getSecureItem(STORAGE_KEYS.accessToken);
  const rawUser = await getSecureItem(STORAGE_KEYS.userProfile);
  if (!token) {
    return { hasToken: false, user: null };
  }
  if (!rawUser) {
    return { hasToken: true, user: null };
  }
  try {
    return { hasToken: true, user: JSON.parse(rawUser) as UserPublicDto };
  } catch {
    return { hasToken: true, user: null };
  }
}

export async function clearStudentSession(): Promise<void> {
  await Promise.all([
    removeSecureItem(STORAGE_KEYS.accessToken),
    removeSecureItem(STORAGE_KEYS.refreshToken),
    removeSecureItem(STORAGE_KEYS.userProfile),
    removeSecureItem(STORAGE_KEYS.offlineWorkspaceCache),
  ]);
}

async function parseErrorResponse(response: Response): Promise<ApiClientError> {
  try {
    const data = (await response.json()) as Partial<ApiErrorDto>;
    const message =
      data.message ||
      (response.status === 401
        ? 'Требуется авторизация. Выполните вход заново.'
        : response.status === 403
          ? 'Недостаточно прав для выполнения действия.'
          : response.status === 404
            ? 'Запись не найдена.'
            : 'Ошибка при обращении к серверу.');
    return new ApiClientError(response.status, message, data.details);
  } catch {
    return new ApiClientError(
      response.status,
      'Не удалось разобрать ответ сервера. Повторите попытку позже.',
    );
  }
}

async function performTokenRefresh(): Promise<boolean> {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    const refreshToken = await getSecureItem(STORAGE_KEYS.refreshToken);
    if (!refreshToken) {
      return false;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      if (!response.ok) {
        return false;
      }

      const data = (await response.json()) as RefreshResponseDto;
      await saveStudentSession(data);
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
    const token = await getSecureItem(STORAGE_KEYS.accessToken);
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
      'Нет связи с сервером. Проверьте подключение или запуск API.',
    );
  }

  if (response.status === 401 && auth && retryOn401) {
    const refreshed = await performTokenRefresh();
    if (refreshed) {
      return apiRequest<T>(path, { ...options, retryOn401: false });
    }
    await clearStudentSession();
    notifyUnauthorized();
    throw new ApiClientError(
      401,
      'Сессия истекла. Пожалуйста, войдите в приложение заново.',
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

export const studentApi = {
  async getPublicGroups(): Promise<PublicGroupOptionDto[]> {
    return apiRequest<PublicGroupOptionDto[]>('/api/v1/auth/groups', {
      auth: false,
      retryOn401: false,
    });
  },

  async register(
    payload: RegisterStudentRequestDto,
  ): Promise<RegisterStudentResponseDto> {
    return apiRequest<RegisterStudentResponseDto>('/api/v1/auth/register', {
      method: 'POST',
      body: payload,
      auth: false,
      retryOn401: false,
    });
  },

  async login(payload: LoginRequestDto): Promise<LoginResponseDto> {
    return apiRequest<LoginResponseDto>('/api/v1/auth/login', {
      method: 'POST',
      body: payload,
      auth: false,
      retryOn401: false,
    });
  },

  async getMe(): Promise<UserPublicDto> {
    const user = await apiRequest<UserPublicDto>('/api/v1/auth/me');
    await setSecureItem(STORAGE_KEYS.userProfile, JSON.stringify(user));
    return user;
  },

  async logout(): Promise<void> {
    const token = await getSecureItem(STORAGE_KEYS.accessToken);
    try {
      if (token) {
        await apiRequest<MessageResponseDto>('/api/v1/auth/logout', {
          method: 'POST',
          retryOn401: false,
        });
      }
    } catch {
      // Локальная сессия всё равно очищается даже при отсутствии сети
    } finally {
      await clearStudentSession();
    }
  },

  async changePassword(
    payload: ChangePasswordRequestDto,
  ): Promise<ChangePasswordResponseDto> {
    const res = await apiRequest<ChangePasswordResponseDto>(
      '/api/v1/auth/change-password',
      {
        method: 'POST',
        body: payload,
      },
    );
    await saveStudentSession({
      accessToken: res.accessToken,
      refreshToken: res.refreshToken,
    });
    return res;
  },

  async getDashboard(): Promise<StudentDashboardDto> {
    return apiRequest<StudentDashboardDto>('/api/v1/student/dashboard');
  },

  async getHomeworks(filters?: {
    status?: HomeworkStudentStatus;
    subjectId?: number;
  }): Promise<StudentHomeworkItemDto[]> {
    const qs = buildQuery({
      status: filters?.status,
      subjectId: filters?.subjectId,
    });
    return apiRequest<StudentHomeworkItemDto[]>(`/api/v1/student/homeworks${qs}`);
  },

  async getHomeworkById(id: number): Promise<StudentHomeworkItemDto> {
    return apiRequest<StudentHomeworkItemDto>(`/api/v1/student/homeworks/${id}`);
  },

  async submitHomework(
    id: number,
    payload: SubmitHomeworkRequestDto,
  ): Promise<SubmissionDto> {
    return apiRequest<SubmissionDto>(`/api/v1/student/homeworks/${id}/submit`, {
      method: 'POST',
      body: payload,
    });
  },

  async getSchedule(dayOfWeek?: number): Promise<ScheduleItemDto[]> {
    const qs = buildQuery({ dayOfWeek });
    return apiRequest<ScheduleItemDto[]>(`/api/v1/student/schedule${qs}`);
  },

  async getNotifications(): Promise<StudentNotificationsResponseDto> {
    return apiRequest<StudentNotificationsResponseDto>(
      '/api/v1/student/notifications',
    );
  },

  async markNotificationRead(id: number): Promise<NotificationDto> {
    return apiRequest<NotificationDto>(
      `/api/v1/student/notifications/${id}/read`,
      { method: 'POST' },
    );
  },

  async markAllNotificationsRead(): Promise<MessageResponseDto> {
    return apiRequest<MessageResponseDto>(
      '/api/v1/student/notifications/read-all',
      { method: 'POST' },
    );
  },
};
