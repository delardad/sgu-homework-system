import type {
  GroupDto,
  HomeworkDto,
  NotificationDto,
  PendingRegistrationItemDto,
  ScheduleItemDto,
  SubjectDto,
  SubmissionDto,
  UserApprovalStatus,
  UserPublicDto,
  UserRole,
} from '@sgu-homework/shared';
import type {
  GroupRow,
  HomeworkRow,
  NotificationRow,
  ScheduleItemRow,
  SubjectRow,
  SubmissionRow,
} from '../db/schema.js';

export function toGroupDto(
  row: GroupRow,
  curatorName: string | null = null,
): GroupDto {
  return {
    id: row.id,
    name: row.name,
    course: row.course,
    curatorId: row.curatorId ?? null,
    curatorName,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toUserPublicDto(row: {
  id: number;
  login: string;
  fullName: string;
  role: UserRole;
  groupId: number | null;
  groupName: string | null;
  curatorName?: string | null;
  approvalStatus: UserApprovalStatus;
  consentAcceptedAt: Date | null;
  createdAt: Date;
}): UserPublicDto {
  return {
    id: row.id,
    login: row.login,
    fullName: row.fullName,
    role: row.role,
    groupId: row.groupId,
    groupName: row.groupName,
    curatorName: row.curatorName ?? null,
    approvalStatus: row.approvalStatus,
    consentAcceptedAt: row.consentAcceptedAt ? row.consentAcceptedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toPendingRegistrationDto(row: {
  id: number;
  login: string;
  fullName: string;
  groupId: number | null;
  groupName: string | null;
  approvalStatus: UserApprovalStatus;
  createdAt: Date;
}): PendingRegistrationItemDto {
  return {
    id: row.id,
    login: row.login,
    fullName: row.fullName,
    groupId: row.groupId,
    groupName: row.groupName,
    approvalStatus: row.approvalStatus,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toSubjectDto(
  row: SubjectRow,
  teacherName: string | null = null,
): SubjectDto {
  return {
    id: row.id,
    name: row.name,
    teacherId: row.teacherId,
    teacherName,
  };
}

export function toScheduleItemDto(
  row: ScheduleItemRow,
  refs: {
    groupName?: string | null;
    subjectName?: string | null;
    teacherName?: string | null;
  } = {},
): ScheduleItemDto {
  return {
    id: row.id,
    groupId: row.groupId,
    groupName: refs.groupName ?? null,
    subjectId: row.subjectId,
    subjectName: refs.subjectName ?? null,
    teacherId: row.teacherId,
    teacherName: refs.teacherName ?? null,
    dayOfWeek: row.dayOfWeek,
    weekType: row.weekType,
    pairNumber: row.pairNumber,
    startTime: row.startTime,
    endTime: row.endTime,
    room: row.room,
  };
}

export function toHomeworkDto(
  row: HomeworkRow,
  refs: {
    groupName?: string | null;
    subjectName?: string | null;
    teacherName?: string | null;
  } = {},
): HomeworkDto {
  return {
    id: row.id,
    groupId: row.groupId,
    groupName: refs.groupName ?? null,
    subjectId: row.subjectId,
    subjectName: refs.subjectName ?? null,
    teacherId: row.teacherId,
    teacherName: refs.teacherName ?? null,
    title: row.title,
    description: row.description,
    attachmentNote: row.attachmentNote ?? null,
    issuedAt: row.issuedAt.toISOString(),
    dueAt: row.dueAt.toISOString(),
  };
}

export function toSubmissionDto(row: SubmissionRow): SubmissionDto {
  return {
    id: row.id,
    homeworkId: row.homeworkId,
    studentId: row.studentId,
    answerText: row.answerText,
    status: row.status,
    grade5Scale: row.grade5Scale ?? null,
    teacherComment: row.teacherComment ?? null,
    submittedAt: row.submittedAt.toISOString(),
    gradedAt: row.gradedAt ? row.gradedAt.toISOString() : null,
  };
}

export function toNotificationDto(row: NotificationRow): NotificationDto {
  return {
    id: row.id,
    userId: row.userId,
    type: row.type,
    title: row.title,
    body: row.body,
    relatedHomeworkId: row.relatedHomeworkId ?? null,
    isRead: row.isRead,
    createdAt: row.createdAt.toISOString(),
  };
}
