/**
 * Обёртка безопасного локального хранения токенов и профиля через Capacitor Preferences.
 * Зачем: на Android данные сохраняются в нативное хранилище приложения, а в браузере используется резервный localStorage.
 */
import { Preferences } from '@capacitor/preferences';

export const STORAGE_KEYS = {
  accessToken: 'sgu_student_access_token',
  refreshToken: 'sgu_student_refresh_token',
  userProfile: 'sgu_student_user',
  offlineWorkspaceCache: 'sgu_student_offline_workspace_v1',
} as const;

export async function readOfflineWorkspaceCache<T>(): Promise<T | null> {
  const raw = await getSecureItem(STORAGE_KEYS.offlineWorkspaceCache);
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function writeOfflineWorkspaceCache<T>(payload: T): Promise<void> {
  try {
    await setSecureItem(STORAGE_KEYS.offlineWorkspaceCache, JSON.stringify(payload));
  } catch {
    // Игнорируем ошибку квоты локального кэша
  }
}

export async function clearOfflineWorkspaceCache(): Promise<void> {
  await removeSecureItem(STORAGE_KEYS.offlineWorkspaceCache);
}

export async function getSecureItem(key: string): Promise<string | null> {
  try {
    const result = await Preferences.get({ key });
    if (result.value !== null) {
      return result.value;
    }
  } catch {
    // Безопасный резервный вариант для браузерного окружения
  }

  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage.getItem(key);
  }
  return null;
}

export async function setSecureItem(key: string, value: string): Promise<void> {
  try {
    await Preferences.set({ key, value });
    return;
  } catch {
    // Резервное сохранение в локальном браузере
  }

  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(key, value);
  }
}

export async function removeSecureItem(key: string): Promise<void> {
  try {
    await Preferences.remove({ key });
  } catch {
    // Игнорируем ошибку недоступности нативного хранилища
  }

  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.removeItem(key);
  }
}
