'use client';

/**
 * Контекст авторизации веб-портала (React Context).
 * Зачем: хранит текущего пользователя, проверяет сессию при запуске и не допускает студентов на портал.
 */
import type { LoginRequestDto, UserPublicDto } from '@sgu-homework/shared';
import { useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  api,
  ApiClientError,
  clearAuthSession,
  getStoredAccessToken,
  getStoredUser,
  saveAuthSession,
  subscribeUnauthorized,
} from '@/lib/api';

interface AuthContextValue {
  user: UserPublicDto | null;
  isReady: boolean;
  signIn: (payload: LoginRequestDto) => Promise<UserPublicDto>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<UserPublicDto | null>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      const token = getStoredAccessToken();
      const cached = getStoredUser();

      if (!token) {
        if (active) {
          setUser(null);
          setIsReady(true);
        }
        return;
      }

      if (cached && active) {
        if (cached.role === 'student') {
          clearAuthSession();
          setUser(null);
          setIsReady(true);
          return;
        }
        setUser(cached);
      }

      try {
        const fresh = await api.getMe();
        if (!active) return;
        if (fresh.role === 'student') {
          clearAuthSession();
          setUser(null);
        } else {
          setUser(fresh);
        }
      } catch {
        if (active) {
          clearAuthSession();
          setUser(null);
        }
      } finally {
        if (active) {
          setIsReady(true);
        }
      }
    }

    void bootstrap();

    const unsubscribe = subscribeUnauthorized(() => {
      setUser(null);
      router.replace('/login');
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [router]);

  const signIn = useCallback(async (payload: LoginRequestDto): Promise<UserPublicDto> => {
    const response = await api.login(payload);
    if (response.user.role === 'student') {
      clearAuthSession();
      throw new ApiClientError(
        403,
        'Вход на веб-портал доступен только преподавателям и администраторам. Студентам необходимо использовать мобильное приложение.',
      );
    }

    saveAuthSession(
      { accessToken: response.accessToken, refreshToken: response.refreshToken },
      response.user,
    );
    setUser(response.user);
    setIsReady(true);
    return response.user;
  }, []);

  const signOut = useCallback(async () => {
    await api.logout();
    setUser(null);
    router.replace('/login');
  }, [router]);

  const refreshProfile = useCallback(async () => {
    const fresh = await api.getMe();
    setUser(fresh);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isReady,
      signIn,
      signOut,
      refreshProfile,
    }),
    [user, isReady, signIn, signOut, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth должен использоваться внутри AuthProvider');
  }
  return ctx;
}
