/**
 * Корневой компонент мобильного приложения студента.
 * Зачем: управляет сессией, навигацией между 4 вкладками, фоновым опросом колокольчика каждые 30 секунд и офлайн-кэшем.
 */
import type {
  HomeworkStudentStatus,
  LoginResponseDto,
  NotificationDto,
  ScheduleItemDto,
  StudentDashboardDto,
  StudentHomeworkItemDto,
  UserPublicDto,
} from '@sgu-homework/shared';
import { AlertCircle, CheckCircle2, WifiOff, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ApiClientError,
  clearStudentSession,
  loadCachedStudentUser,
  studentApi,
  subscribeUnauthorized,
} from '@/api/client';
import { AppHeader } from '@/components/AppHeader';
import { BottomNav, type StudentTabKey } from '@/components/BottomNav';
import { NotificationsSheet } from '@/components/NotificationsSheet';
import {
  readOfflineWorkspaceCache,
  writeOfflineWorkspaceCache,
} from '@/lib/storage';
import { HomeworkDetailScreen } from '@/screens/HomeworkDetailScreen';
import {
  HomeworksTab,
  type HomeworkFilterTab,
} from '@/screens/HomeworksTab';
import { HomeTab } from '@/screens/HomeTab';
import { LoginScreen } from '@/screens/LoginScreen';
import { PrivacyScreen } from '@/screens/PrivacyScreen';
import { ProfileTab } from '@/screens/ProfileTab';
import { ScheduleTab } from '@/screens/ScheduleTab';

const TAB_TITLES: Record<StudentTabKey, string> = {
  home: 'Главная',
  homeworks: 'Задания',
  schedule: 'Расписание',
  profile: 'Профиль',
};

interface OfflineWorkspacePayload {
  dashboard: StudentDashboardDto | null;
  homeworks: StudentHomeworkItemDto[];
  schedule: ScheduleItemDto[];
  notifications: NotificationDto[];
  unreadCount: number;
  savedAt: string;
}

export function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<UserPublicDto | null>(null);
  const [showPrivacy, setShowPrivacy] = useState(false);

  const [activeTab, setActiveTab] = useState<StudentTabKey>('home');
  const [homeworkFilter, setHomeworkFilter] = useState<HomeworkFilterTab>('all');
  const [subjectFilterId, setSubjectFilterId] = useState<number | null>(null);
  const [selectedHomeworkId, setSelectedHomeworkId] = useState<number | null>(
    null,
  );

  const [dashboard, setDashboard] = useState<StudentDashboardDto | null>(null);
  const [homeworks, setHomeworks] = useState<StudentHomeworkItemDto[]>([]);
  const [schedule, setSchedule] = useState<ScheduleItemDto[]>([]);
  const [notifications, setNotifications] = useState<NotificationDto[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [dataLoading, setDataLoading] = useState(false);
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [offlineMode, setOfflineMode] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationsBusy, setNotificationsBusy] = useState(false);

  const unreadCountRef = useRef(0);
  const lastSyncedUnreadCountRef = useRef<number | null>(null);
  const initializedUnreadSyncRef = useRef(false);

  useEffect(() => {
    unreadCountRef.current = unreadCount;
  }, [unreadCount]);

  const [toast, setToast] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  const showToast = useCallback(
    (variant: 'success' | 'error', message: string) => {
      setToast({ variant, message });
      window.setTimeout(() => {
        setToast((curr) => (curr?.message === message ? null : curr));
      }, 3800);
    },
    [],
  );

  const applyWorkspaceSnapshot = useCallback(
    async (payload: {
      dashboard: StudentDashboardDto;
      homeworks: StudentHomeworkItemDto[];
      schedule: ScheduleItemDto[];
      notifications: NotificationDto[];
      unreadCount: number;
    }) => {
      setDashboard(payload.dashboard);
      setHomeworks(payload.homeworks);
      setSchedule(payload.schedule);
      setNotifications(payload.notifications);
      unreadCountRef.current = payload.unreadCount;
      lastSyncedUnreadCountRef.current = payload.unreadCount;
      setUnreadCount(payload.unreadCount);
      setOfflineMode(false);
      setDataError(null);
      await writeOfflineWorkspaceCache<OfflineWorkspacePayload>({
        ...payload,
        savedAt: new Date().toISOString(),
      });
    },
    [],
  );

  const refreshWorkspaceSilently = useCallback(async () => {
    try {
      const [dashRes, hwRes, schedRes, notifRes] = await Promise.all([
        studentApi.getDashboard(),
        studentApi.getHomeworks(),
        studentApi.getSchedule(),
        studentApi.getNotifications(),
      ]);
      await applyWorkspaceSnapshot({
        dashboard: dashRes,
        homeworks: hwRes,
        schedule: schedRes,
        notifications: notifRes.items,
        unreadCount: notifRes.unreadCount,
      });
    } catch {
      // Фоновое обновление не должно мешать работе пользователя
    }
  }, [applyWorkspaceSnapshot]);

  const refreshNotificationsAndSync = useCallback(async () => {
    try {
      const notifRes = await studentApi.getNotifications();
      const prevCount = unreadCountRef.current;
      setNotifications(notifRes.items);
      unreadCountRef.current = notifRes.unreadCount;
      setUnreadCount(notifRes.unreadCount);
      if (notifRes.unreadCount !== prevCount) {
        await refreshWorkspaceSilently();
      }
    } catch {
      // Фоновое обновление не должно мешать работе пользователя
    }
  }, [refreshWorkspaceSilently]);

  const loadStudentWorkspace = useCallback(async () => {
    setDataLoading(true);
    setDataError(null);
    try {
      const [dashRes, hwRes, schedRes, notifRes] = await Promise.all([
        studentApi.getDashboard(),
        studentApi.getHomeworks(),
        studentApi.getSchedule(),
        studentApi.getNotifications(),
      ]);
      await applyWorkspaceSnapshot({
        dashboard: dashRes,
        homeworks: hwRes,
        schedule: schedRes,
        notifications: notifRes.items,
        unreadCount: notifRes.unreadCount,
      });
    } catch (error) {
      if (error instanceof ApiClientError && error.statusCode === 0) {
        const cached =
          await readOfflineWorkspaceCache<OfflineWorkspacePayload>();
        if (cached) {
          setDashboard(cached.dashboard);
          setHomeworks(cached.homeworks);
          setSchedule(cached.schedule);
          setNotifications(cached.notifications);
          unreadCountRef.current = cached.unreadCount;
          setUnreadCount(cached.unreadCount);
          setOfflineMode(true);
          setDataError(null);
          return;
        }
      }
      setOfflineMode(false);
      setDataError(
        error instanceof ApiClientError
          ? error.message
          : 'Не удалось загрузить учебные данные.',
      );
    } finally {
      setDataLoading(false);
    }
  }, [applyWorkspaceSnapshot]);

  const handleManualRefresh = useCallback(async () => {
    setManualRefreshing(true);
    try {
      const [dashRes, hwRes, schedRes, notifRes] = await Promise.all([
        studentApi.getDashboard(),
        studentApi.getHomeworks(),
        studentApi.getSchedule(),
        studentApi.getNotifications(),
      ]);
      await applyWorkspaceSnapshot({
        dashboard: dashRes,
        homeworks: hwRes,
        schedule: schedRes,
        notifications: notifRes.items,
        unreadCount: notifRes.unreadCount,
      });
      showToast('success', 'Данные дневника обновлены');
    } catch (error) {
      showToast(
        'error',
        error instanceof ApiClientError
          ? error.message
          : 'Не удалось обновить данные.',
      );
    } finally {
      setManualRefreshing(false);
    }
  }, [applyWorkspaceSnapshot, showToast]);

  useEffect(() => {
    let active = true;

    async function bootstrapAuth() {
      const cached = await loadCachedStudentUser();
      if (!active) return;

      if (!cached.hasToken) {
        setUser(null);
        setAuthReady(true);
        return;
      }

      try {
        const fresh = await studentApi.getMe();
        if (!active) return;
        if (fresh.role !== 'student') {
          await clearStudentSession();
          setUser(null);
        } else {
          setUser(fresh);
        }
      } catch (error) {
        if (!active) return;
        if (
          error instanceof ApiClientError &&
          error.statusCode === 0 &&
          cached.user?.role === 'student'
        ) {
          setUser(cached.user);
          setOfflineMode(true);
        } else {
          await clearStudentSession();
          setUser(null);
        }
      } finally {
        if (active) {
          setAuthReady(true);
        }
      }
    }

    void bootstrapAuth();

    const unsubscribe = subscribeUnauthorized(() => {
      setUser(null);
      setSelectedHomeworkId(null);
      setNotificationsOpen(false);
      setOfflineMode(false);
      lastSyncedUnreadCountRef.current = null;
      initializedUnreadSyncRef.current = false;
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Загрузка данных и фоновое обновление (сводка, ДЗ, расписание и уведомления) каждые 30 секунд + при фокусе окна
  useEffect(() => {
    if (!user) return;
    let active = true;

    async function fetchInitialStudentData() {
      try {
        const [dashRes, hwRes, schedRes, notifRes] = await Promise.all([
          studentApi.getDashboard(),
          studentApi.getHomeworks(),
          studentApi.getSchedule(),
          studentApi.getNotifications(),
        ]);
        if (!active) return;
        await applyWorkspaceSnapshot({
          dashboard: dashRes,
          homeworks: hwRes,
          schedule: schedRes,
          notifications: notifRes.items,
          unreadCount: notifRes.unreadCount,
        });
        initializedUnreadSyncRef.current = true;
      } catch (error) {
        if (!active) return;
        if (error instanceof ApiClientError && error.statusCode === 0) {
          const cached =
            await readOfflineWorkspaceCache<OfflineWorkspacePayload>();
          if (!active) return;
          if (cached) {
            setDashboard(cached.dashboard);
            setHomeworks(cached.homeworks);
            setSchedule(cached.schedule);
            setNotifications(cached.notifications);
            unreadCountRef.current = cached.unreadCount;
            setUnreadCount(cached.unreadCount);
            setOfflineMode(true);
            setDataError(null);
            initializedUnreadSyncRef.current = true;
            return;
          }
        }
        setOfflineMode(false);
        setDataError(
          error instanceof ApiClientError
            ? error.message
            : 'Не удалось загрузить данные.',
        );
      } finally {
        if (active) {
          setDataLoading(false);
        }
      }
    }

    void fetchInitialStudentData();

    const intervalId = window.setInterval(() => {
      void refreshWorkspaceSilently();
    }, 30_000);

    const handleFocus = () => {
      void refreshWorkspaceSilently();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshWorkspaceSilently();
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [user, applyWorkspaceSnapshot, refreshWorkspaceSilently]);

  // При изменении числа непрочитанных уведомлений синхронизируем сводку и список ДЗ
  useEffect(() => {
    if (!user || !initializedUnreadSyncRef.current) return;
    if (lastSyncedUnreadCountRef.current === unreadCount) return;
    lastSyncedUnreadCountRef.current = unreadCount;
    void Promise.all([studentApi.getDashboard(), studentApi.getHomeworks()])
      .then(([dashRes, hwRes]) => {
        setDashboard(dashRes);
        setHomeworks(hwRes);
      })
      .catch(() => {
        // Игнорируем ошибку фоновой досинхронизации
      });
  }, [user, unreadCount]);

  function handleLoginSuccess(res: LoginResponseDto) {
    lastSyncedUnreadCountRef.current = null;
    initializedUnreadSyncRef.current = false;
    setDataLoading(true);
    setUser(res.user);
    setActiveTab('home');
    setSelectedHomeworkId(null);
  }

  async function handleSignOut() {
    await studentApi.logout();
    lastSyncedUnreadCountRef.current = null;
    initializedUnreadSyncRef.current = false;
    unreadCountRef.current = 0;
    setUser(null);
    setDashboard(null);
    setHomeworks([]);
    setSchedule([]);
    setNotifications([]);
    setUnreadCount(0);
    setOfflineMode(false);
    setSelectedHomeworkId(null);
    setNotificationsOpen(false);
  }

  async function handleOpenNotifications() {
    setNotificationsOpen(true);
    await refreshNotificationsAndSync();
  }

  async function handleReadAllNotifications() {
    setNotificationsBusy(true);
    try {
      await studentApi.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      unreadCountRef.current = 0;
      setUnreadCount(0);
      setDashboard((prev) =>
        prev ? { ...prev, unreadNotificationsCount: 0 } : prev,
      );
    } catch (error) {
      showToast(
        'error',
        error instanceof ApiClientError
          ? error.message
          : 'Не удалось обновить статус уведомлений',
      );
    } finally {
      setNotificationsBusy(false);
    }
  }

  async function handleSelectNotification(item: NotificationDto) {
    if (!item.isRead) {
      try {
        await studentApi.markNotificationRead(item.id);
        setNotifications((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)),
        );
        const nextUnread = Math.max(0, unreadCountRef.current - 1);
        unreadCountRef.current = nextUnread;
        setUnreadCount(nextUnread);
      } catch {
        // Продолжаем переход даже при временной ошибке отметки
      }
    }

    setNotificationsOpen(false);
    if (item.relatedHomeworkId !== null) {
      try {
        const freshHw = await studentApi.getHomeworkById(item.relatedHomeworkId);
        setHomeworks((prev) => {
          const exists = prev.some((h) => h.id === freshHw.id);
          return exists
            ? prev.map((h) => (h.id === freshHw.id ? freshHw : h))
            : [freshHw, ...prev];
        });
        setActiveTab('homeworks');
        setSelectedHomeworkId(freshHw.id);
        void studentApi
          .getDashboard()
          .then(setDashboard)
          .catch(() => undefined);
      } catch (error) {
        if (error instanceof ApiClientError && error.statusCode === 0) {
          const cachedExists = homeworks.some(
            (h) => h.id === item.relatedHomeworkId,
          );
          if (cachedExists) {
            setActiveTab('homeworks');
            setSelectedHomeworkId(item.relatedHomeworkId);
            return;
          }
        }
        showToast(
          'error',
          error instanceof ApiClientError
            ? error.message
            : 'Не удалось загрузить актуальные данные задания.',
        );
        setActiveTab('homeworks');
        setSelectedHomeworkId(null);
        void refreshWorkspaceSilently();
      }
    } else if (item.type === 'schedule_updated') {
      setSelectedHomeworkId(null);
      setActiveTab('schedule');
      try {
        const [freshSchedule, freshDashboard] = await Promise.all([
          studentApi.getSchedule(),
          studentApi.getDashboard(),
        ]);
        setSchedule(freshSchedule);
        setDashboard(freshDashboard);
      } catch {
        // При ошибке сети остаётся кэшированное расписание
      }
    }
  }

  function handleOpenHomeworkFilter(status: HomeworkStudentStatus) {
    setHomeworkFilter(status);
    setSubjectFilterId(null);
    setSelectedHomeworkId(null);
    setActiveTab('homeworks');
  }

  async function handleHomeworkSubmitted(updated: StudentHomeworkItemDto) {
    setHomeworks((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
    await loadStudentWorkspace();
  }

  const selectedHomework =
    selectedHomeworkId !== null
      ? homeworks.find((h) => h.id === selectedHomeworkId) ?? null
      : null;

  const pendingHomeworkBadge =
    (dashboard?.homeworkCounts.current ?? 0) +
    (dashboard?.homeworkCounts.overdue ?? 0) +
    (dashboard?.homeworkCounts.rejected ?? 0);

  return (
    <div className="flex min-h-screen justify-center bg-[#EDF0F5] sm:py-4">
      <div className="relative flex min-h-screen w-full max-w-[430px] flex-col overflow-hidden bg-[#F5F7FA] sm:min-h-[calc(100vh-2rem)] sm:max-h-[900px] sm:rounded-[32px] sm:border sm:border-slate-200/90 sm:shadow-2xl">
        {!authReady ? (
          <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
            <div className="mb-3 h-7 w-7 animate-spin rounded-full border-3 border-slate-200 border-t-[#2563EB]" />
            <p className="text-sm font-medium text-[#0F172A]">
              Загрузка приложения...
            </p>
          </div>
        ) : showPrivacy ? (
          <div className="flex-1 overflow-y-auto">
            <PrivacyScreen onBack={() => setShowPrivacy(false)} />
          </div>
        ) : !user ? (
          <div className="flex-1 overflow-y-auto">
            <LoginScreen
              onSuccess={handleLoginSuccess}
              onOpenPrivacy={() => setShowPrivacy(true)}
            />
          </div>
        ) : selectedHomework ? (
          <div className="flex-1 overflow-y-auto">
            <HomeworkDetailScreen
              key={selectedHomework.id}
              homework={selectedHomework}
              onBack={() => setSelectedHomeworkId(null)}
              onSubmitted={handleHomeworkSubmitted}
              onNotifyToast={showToast}
            />
          </div>
        ) : (
          <>
            <AppHeader
              title={TAB_TITLES[activeTab]}
              groupName={user.groupName}
              unreadCount={unreadCount}
              refreshing={dataLoading || manualRefreshing}
              onRefresh={() => void handleManualRefresh()}
              onOpenNotifications={() => void handleOpenNotifications()}
            />

            <main className="flex-1 overflow-y-auto">
              {offlineMode && (
                <div className="mx-4 mt-4 flex items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  <div className="flex items-center gap-2">
                    <WifiOff className="h-4 w-4 shrink-0 text-[#D97706]" />
                    <span>
                      Офлайн-режим: показаны последние сохранённые данные
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadStudentWorkspace()}
                    className="shrink-0 font-bold underline"
                  >
                    Повторить
                  </button>
                </div>
              )}

              {dataError && (
                <div className="mx-4 mt-4 flex items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                  <span>{dataError}</span>
                  <button
                    type="button"
                    onClick={() => void loadStudentWorkspace()}
                    className="shrink-0 font-bold underline"
                  >
                    Повторить
                  </button>
                </div>
              )}

              {activeTab === 'home' && (
                <HomeTab
                  user={user}
                  dashboard={dashboard}
                  homeworks={homeworks}
                  loading={dataLoading}
                  onOpenHomeworkFilter={handleOpenHomeworkFilter}
                  onOpenHomeworkDetail={(id) => {
                    setActiveTab('homeworks');
                    setSelectedHomeworkId(id);
                  }}
                  onOpenSchedule={() => setActiveTab('schedule')}
                />
              )}

              {activeTab === 'homeworks' && (
                <HomeworksTab
                  homeworks={homeworks}
                  loading={dataLoading}
                  statusFilter={homeworkFilter}
                  subjectFilterId={subjectFilterId}
                  onChangeStatusFilter={setHomeworkFilter}
                  onChangeSubjectFilter={setSubjectFilterId}
                  onSelectHomework={(id) => setSelectedHomeworkId(id)}
                />
              )}

              {activeTab === 'schedule' && (
                <ScheduleTab
                  schedule={schedule}
                  loading={dataLoading}
                  todayDayOfWeek={dashboard?.todayDayOfWeek}
                  currentWeekType={dashboard?.currentWeekType}
                />
              )}

              {activeTab === 'profile' && (
                <ProfileTab
                  user={user}
                  onOpenPrivacy={() => setShowPrivacy(true)}
                  onSignOut={handleSignOut}
                  onNotifyToast={showToast}
                />
              )}
            </main>

            <BottomNav
              activeTab={activeTab}
              pendingBadgeCount={pendingHomeworkBadge}
              onSelectTab={(tab) => {
                setSelectedHomeworkId(null);
                setActiveTab(tab);
              }}
            />

            <NotificationsSheet
              open={notificationsOpen}
              items={notifications}
              unreadCount={unreadCount}
              busy={notificationsBusy}
              onClose={() => setNotificationsOpen(false)}
              onReadAll={handleReadAllNotifications}
              onSelectNotification={handleSelectNotification}
            />
          </>
        )}

        {/* Всплывающее уведомление внутри мобильной рамки */}
        {toast && (
          <div className="pointer-events-none absolute bottom-22 left-3.5 right-3.5 z-50 flex justify-center">
            <div
              role="status"
              className={`pointer-events-auto flex items-center gap-2 rounded-2xl border bg-white px-3.5 py-2.5 text-xs font-semibold text-[#0F172A] shadow-lg ring-1 ring-slate-950/5 ${
                toast.variant === 'success'
                  ? 'border-emerald-200'
                  : 'border-red-200'
              }`}
            >
              {toast.variant === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 text-[#DC2626]" />
              )}
              <span>{toast.message}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Закрыть"
                className="ml-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
