/**
 * Общие перечисления, справочные словари и TypeScript-интерфейсы проекта.
 * Зачем: гарантируют единый контракт данных между бэкендом, сайтом преподавателя и приложением студента.
 */
export const USER_ROLES = ['student', 'teacher', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  student: 'Студент',
  teacher: 'Преподаватель',
  admin: 'Администратор',
};

export const USER_APPROVAL_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type UserApprovalStatus = (typeof USER_APPROVAL_STATUSES)[number];

export const USER_APPROVAL_STATUS_LABELS: Record<UserApprovalStatus, string> = {
  pending: 'На проверке',
  approved: 'Одобрена',
  rejected: 'Отклонена',
};

export const SUBMISSION_STATUSES = ['submitted', 'graded', 'rejected'] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export const HOMEWORK_STUDENT_STATUSES = [
  'current',
  'overdue',
  'submitted',
  'graded',
  'rejected',
] as const;
export type HomeworkStudentStatus = (typeof HOMEWORK_STUDENT_STATUSES)[number];

export interface HomeworkStatusMeta {
  label: string;
  colorHex: string;
}

export const HOMEWORK_STATUS_META: Record<HomeworkStudentStatus, HomeworkStatusMeta> = {
  current: { label: 'Текущее', colorHex: '#1D4ED8' },
  submitted: { label: 'На проверке', colorHex: '#D97706' },
  overdue: { label: 'Просрочено', colorHex: '#DC2626' },
  graded: { label: 'Проверено', colorHex: '#16A34A' },
  rejected: { label: 'На доработке', colorHex: '#9333EA' },
};

export const NOTIFICATION_TYPES = [
  'new_homework',
  'homework_graded',
  'homework_rejected',
  'schedule_updated',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_TYPE_LABELS: Record<NotificationType, string> = {
  new_homework: 'Новое домашнее задание',
  homework_graded: 'Домашнее задание проверено',
  homework_rejected: 'Задание возвращено на доработку',
  schedule_updated: 'Изменено расписание',
};

export const DAYS_OF_WEEK = [1, 2, 3, 4, 5, 6] as const;
export type DayOfWeek = (typeof DAYS_OF_WEEK)[number];

export const DAY_OF_WEEK_LABELS: Record<DayOfWeek, string> = {
  1: 'Понедельник',
  2: 'Вторник',
  3: 'Среда',
  4: 'Четверг',
  5: 'Пятница',
  6: 'Суббота',
};

export const PAIR_NUMBERS = [1, 2, 3, 4, 5, 6, 7] as const;
export type PairNumber = (typeof PAIR_NUMBERS)[number];

export const SGU_PAIR_TIME_PRESETS: Record<PairNumber, { start: string; end: string }> = {
  1: { start: '08:00', end: '09:30' },
  2: { start: '09:40', end: '11:10' },
  3: { start: '11:20', end: '12:50' },
  4: { start: '13:20', end: '14:50' },
  5: { start: '15:00', end: '16:30' },
  6: { start: '16:40', end: '18:10' },
  7: { start: '18:20', end: '19:50' },
};

export const SCHEDULE_WEEK_TYPES = ['both', 'upper', 'lower'] as const;
export type ScheduleWeekType = (typeof SCHEDULE_WEEK_TYPES)[number];
export type ActiveCalendarWeekType = 'upper' | 'lower';

export const SCHEDULE_WEEK_TYPE_LABELS: Record<ScheduleWeekType, string> = {
  both: 'Каждая неделя',
  upper: 'Верхняя неделя',
  lower: 'Нижняя неделя',
};

const ACTIVE_SGU_ANCHOR_UTC_MS = Date.UTC(2026, 7, 31); // 31.08.2026 (неделя 01–06.09.2026 — Верхняя)
const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000;

/**
 * Автоматически определяет тип текущей учебной недели (Верхняя / Нижняя)
 * по календарю 1 полугодия 2026–2027 уч. года СГУ в часовом поясе Europe/Moscow.
 */
export function getCurrentSguWeekType(now: Date = new Date()): ActiveCalendarWeekType {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Moscow',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = Number(parts.find((p) => p.type === 'year')?.value ?? 2026);
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? 9);
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? 1);

  const currentDayUtcMs = Date.UTC(year, month - 1, day);
  const diffWeeks = Math.floor((currentDayUtcMs - ACTIVE_SGU_ANCHOR_UTC_MS) / MS_PER_WEEK);
  const parity = ((diffWeeks % 2) + 2) % 2;
  return parity === 0 ? 'upper' : 'lower';
}

export const GRADES_5SCALE = [2, 3, 4, 5] as const;
export type Grade5Scale = (typeof GRADES_5SCALE)[number];

/**
 * Вычисляет итоговый статус домашнего задания для студента.
 */
export function computeStudentHomeworkStatus(
  submissionStatus: SubmissionStatus | null,
  dueAt: Date | string,
  now: Date = new Date(),
): HomeworkStudentStatus {
  if (submissionStatus === 'graded') {
    return 'graded';
  }
  if (submissionStatus === 'submitted') {
    return 'submitted';
  }
  if (submissionStatus === 'rejected') {
    return 'rejected';
  }

  const dueDate = dueAt instanceof Date ? dueAt : new Date(dueAt);
  return now.getTime() <= dueDate.getTime() ? 'current' : 'overdue';
}

export interface ApiValidationDetail {
  field: string;
  message: string;
}

export interface ApiErrorDto {
  statusCode: number;
  error: string;
  message: string;
  details?: ApiValidationDetail[];
}

export interface GroupDto {
  id: number;
  name: string;
  course: number;
  curatorId: number | null;
  curatorName: string | null;
  createdAt: string;
}

export interface UserPublicDto {
  id: number;
  login: string;
  fullName: string;
  role: UserRole;
  groupId: number | null;
  groupName: string | null;
  curatorName: string | null;
  approvalStatus: UserApprovalStatus;
  consentAcceptedAt: string | null;
  createdAt: string;
}

export interface SubjectDto {
  id: number;
  name: string;
  teacherId: number;
  teacherName: string | null;
}

export interface ScheduleItemDto {
  id: number;
  groupId: number;
  groupName: string | null;
  subjectId: number;
  subjectName: string | null;
  teacherId: number;
  teacherName: string | null;
  dayOfWeek: number;
  weekType: ScheduleWeekType;
  pairNumber: number;
  startTime: string;
  endTime: string;
  room: string;
}

export interface HomeworkDto {
  id: number;
  groupId: number;
  groupName: string | null;
  subjectId: number;
  subjectName: string | null;
  teacherId: number;
  teacherName: string | null;
  title: string;
  description: string;
  attachmentNote: string | null;
  issuedAt: string;
  dueAt: string;
}

export interface SubmissionDto {
  id: number;
  homeworkId: number;
  studentId: number;
  answerText: string;
  status: SubmissionStatus;
  grade5Scale: number | null;
  teacherComment: string | null;
  submittedAt: string;
  gradedAt: string | null;
}

export interface NotificationDto {
  id: number;
  userId: number;
  type: NotificationType;
  title: string;
  body: string;
  relatedHomeworkId: number | null;
  isRead: boolean;
  createdAt: string;
}

export interface LoginRequestDto {
  login: string;
  password: string;
  consentAccepted?: boolean;
}

export interface LoginResponseDto {
  accessToken: string;
  refreshToken: string;
  user: UserPublicDto;
}

export interface RefreshRequestDto {
  refreshToken: string;
}

export interface RefreshResponseDto {
  accessToken: string;
  refreshToken: string;
}

export interface ChangePasswordRequestDto {
  currentPassword: string;
  newPassword: string;
}

export interface MessageResponseDto {
  message: string;
}

export interface ChangePasswordResponseDto {
  message: string;
  accessToken: string;
  refreshToken: string;
}

export interface StudentHomeworkItemDto extends HomeworkDto {
  computedStatus: HomeworkStudentStatus;
  submission: SubmissionDto | null;
}

export interface StudentDashboardCountsDto {
  current: number;
  overdue: number;
  submitted: number;
  graded: number;
  rejected: number;
  total: number;
}

export interface StudentDashboardDto {
  todayDayOfWeek: number;
  currentWeekType: ActiveCalendarWeekType;
  todaySchedule: ScheduleItemDto[];
  homeworkCounts: StudentDashboardCountsDto;
  averageGrade: number | null;
  unreadNotificationsCount: number;
}

export interface SubmitHomeworkRequestDto {
  answerText: string;
}

export interface StudentNotificationsResponseDto {
  items: NotificationDto[];
  unreadCount: number;
}

export interface TeacherMetaDto {
  groups: GroupDto[];
  subjects: SubjectDto[];
}

export interface TeacherHomeworkItemDto extends HomeworkDto {
  totalStudents: number;
  submittedCount: number;
  gradedCount: number;
  rejectedCount: number;
}

export interface CreateHomeworkRequestDto {
  groupId: number;
  subjectId: number;
  title: string;
  description: string;
  attachmentNote?: string | null;
  dueAt: string;
}

export interface UpdateHomeworkRequestDto {
  groupId?: number;
  subjectId?: number;
  title?: string;
  description?: string;
  attachmentNote?: string | null;
  dueAt?: string;
}

export interface HomeworkSubmissionMatrixItemDto {
  studentId: number;
  studentFullName: string;
  studentLogin: string;
  computedStatus: HomeworkStudentStatus;
  submission: SubmissionDto | null;
}

export interface HomeworkSubmissionsResponseDto {
  homework: HomeworkDto;
  students: HomeworkSubmissionMatrixItemDto[];
}

export interface GradeSubmissionRequestDto {
  status: 'graded' | 'rejected';
  grade5Scale?: number | null;
  teacherComment?: string | null;
}

export interface CreateScheduleItemRequestDto {
  groupId: number;
  subjectId: number;
  teacherId?: number;
  dayOfWeek: number;
  weekType?: ScheduleWeekType;
  pairNumber: number;
  startTime: string;
  endTime: string;
  room: string;
}

export interface UpdateScheduleItemRequestDto {
  groupId?: number;
  subjectId?: number;
  teacherId?: number;
  dayOfWeek?: number;
  weekType?: ScheduleWeekType;
  pairNumber?: number;
  startTime?: string;
  endTime?: string;
  room?: string;
}

export interface CreateGroupRequestDto {
  name: string;
  course: number;
  curatorId?: number | null;
}

export interface CreateSubjectRequestDto {
  name: string;
  teacherId: number;
}

export interface CreateUserRequestDto {
  login: string;
  fullName: string;
  role: UserRole;
  groupId?: number | null;
  password?: string;
}

export interface CreateUserResponseDto {
  user: UserPublicDto;
  generatedPassword: string | null;
}

export interface ImportStudentsCsvRowDto {
  fullName: string;
  login: string;
  groupName: string;
}

export interface ImportStudentsRequestDto {
  rows: ImportStudentsCsvRowDto[];
}

export interface ImportedStudentCredentialDto {
  id: number;
  fullName: string;
  login: string;
  groupName: string;
  generatedPassword: string;
}

export interface ImportStudentsResponseDto {
  createdCount: number;
  students: ImportedStudentCredentialDto[];
}

export interface PublicGroupOptionDto {
  id: number;
  name: string;
}

export interface RegisterStudentRequestDto {
  fullName: string;
  login: string;
  password: string;
  groupId: number;
  consentAccepted: true;
}

export interface RegisterStudentResponseDto {
  message: string;
  user: UserPublicDto;
}

export interface PendingRegistrationItemDto {
  id: number;
  login: string;
  fullName: string;
  groupId: number | null;
  groupName: string | null;
  approvalStatus: UserApprovalStatus;
  createdAt: string;
}

export interface TeacherRegistrationsResponseDto {
  pendingCount: number;
  items: PendingRegistrationItemDto[];
}

export type RegistrationDecision = 'approved' | 'rejected';

export interface RegistrationDecisionRequestDto {
  decision: RegistrationDecision;
}

export interface RegistrationDecisionResponseDto {
  message: string;
  user: UserPublicDto;
}
