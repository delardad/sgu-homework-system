/**
 * Сервис формирования и рассылки учебных уведомлений через абстрактный интерфейс NotificationChannel.
 * Зачем: автоматически создаёт записи колокольчика в PostgreSQL и позволяет подключить MAX/RuStore Push в v2.0.
 */
import {
  DAY_OF_WEEK_LABELS,
  type DayOfWeek,
  type NotificationType,
} from '@sgu-homework/shared';
import { and, eq } from 'drizzle-orm';
import type { AppDb } from '../db/index.js';
import { notifications, users } from '../db/schema.js';

export interface NotificationPayload {
  userId: number;
  type: NotificationType;
  title: string;
  body: string;
  relatedHomeworkId?: number | null;
}

/**
 * Абстрактный интерфейс канала доставки уведомлений.
 * Позволяет в v2.0 подключать внешние каналы (бот MAX, RuStore Push)
 * без переписывания бизнес-логики создания уведомлений.
 */
export interface NotificationChannel {
  readonly channelName: string;
  sendBatch(items: NotificationPayload[]): Promise<void>;
}

export class PostgresInAppNotificationChannel implements NotificationChannel {
  readonly channelName = 'in_app_postgres';
  private readonly db: AppDb;

  constructor(db: AppDb) {
    this.db = db;
  }

  async sendBatch(items: NotificationPayload[]): Promise<void> {
    if (items.length === 0) {
      return;
    }

    await this.db.insert(notifications).values(
      items.map((item) => ({
        userId: item.userId,
        type: item.type,
        title: item.title,
        body: item.body,
        relatedHomeworkId: item.relatedHomeworkId ?? null,
        isRead: false,
      })),
    );
  }
}

function formatDueDateRu(date: Date): string {
  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Moscow',
  });
}

export class NotificationService {
  private readonly db: AppDb;
  private readonly channels: NotificationChannel[];

  constructor(db: AppDb, extraChannels: NotificationChannel[] = []) {
    this.db = db;
    this.channels = [new PostgresInAppNotificationChannel(db), ...extraChannels];
  }

  async dispatch(items: NotificationPayload[]): Promise<void> {
    if (items.length === 0) {
      return;
    }
    for (const channel of this.channels) {
      await channel.sendBatch(items);
    }
  }

  async notifyNewHomework(params: {
    groupId: number;
    subjectName: string;
    homeworkId: number;
    title: string;
    dueAt: Date;
  }): Promise<number> {
    const groupStudents = await this.db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.role, 'student'),
          eq(users.groupId, params.groupId),
          eq(users.approvalStatus, 'approved'),
        ),
      );

    if (groupStudents.length === 0) {
      return 0;
    }

    const payloads: NotificationPayload[] = groupStudents.map((student) => ({
      userId: student.id,
      type: 'new_homework',
      title: `Новое задание по предмету «${params.subjectName}»`,
      body: `Задано «${params.title}». Срок сдачи: ${formatDueDateRu(params.dueAt)}.`,
      relatedHomeworkId: params.homeworkId,
    }));

    await this.dispatch(payloads);
    return payloads.length;
  }

  async notifySubmissionReviewed(params: {
    studentId: number;
    subjectName: string;
    homeworkId: number;
    homeworkTitle: string;
    status: 'graded' | 'rejected';
    grade5Scale: number | null;
    teacherComment: string | null;
  }): Promise<void> {
    const commentPart = params.teacherComment
      ? ` Комментарий: ${params.teacherComment}`
      : '';

    const payload: NotificationPayload =
      params.status === 'graded'
        ? {
            userId: params.studentId,
            type: 'homework_graded',
            title: `Оценка ${params.grade5Scale ?? ''} по предмету «${params.subjectName}»`.trim(),
            body: `Задание «${params.homeworkTitle}» проверено.${commentPart}`,
            relatedHomeworkId: params.homeworkId,
          }
        : {
            userId: params.studentId,
            type: 'homework_rejected',
            title: 'Задание возвращено на доработку',
            body: `Преподаватель вернул на доработку задание «${params.homeworkTitle}» (${params.subjectName}).${commentPart}`,
            relatedHomeworkId: params.homeworkId,
          };

    await this.dispatch([payload]);
  }

  async notifyScheduleUpdated(params: {
    groupId: number;
    groupName: string;
    subjectName: string;
    dayOfWeek: number;
    pairNumber: number;
    room: string;
    action: 'created' | 'updated' | 'deleted';
  }): Promise<number> {
    const groupStudents = await this.db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.role, 'student'),
          eq(users.groupId, params.groupId),
          eq(users.approvalStatus, 'approved'),
        ),
      );

    if (groupStudents.length === 0) {
      return 0;
    }

    const dayLabel =
      DAY_OF_WEEK_LABELS[params.dayOfWeek as DayOfWeek] ?? `День ${params.dayOfWeek}`;

    const actionText =
      params.action === 'created'
        ? 'Добавлена пара'
        : params.action === 'updated'
          ? 'Обновлена пара'
          : 'Отменена пара';

    const payloads: NotificationPayload[] = groupStudents.map((student) => ({
      userId: student.id,
      type: 'schedule_updated',
      title: `Изменено расписание группы ${params.groupName}`,
      body: `${actionText}: ${dayLabel}, ${params.pairNumber}-я пара — «${params.subjectName}» (${params.room}).`,
      relatedHomeworkId: null,
    }));

    await this.dispatch(payloads);
    return payloads.length;
  }
}
