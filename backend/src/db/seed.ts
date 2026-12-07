/**
 * Идемпотентный скрипт начального наполнения БД реальными данными группы 25-КИС-1 (УЭТК СГУ).
 * Зачем: создаёт администратора, куратора Скоробогатову Л.Г., 29 студентов 25-КИС-1, 8 предметов, реальное расписание (верхняя/нижняя неделя) и 4 реалистичных ДЗ во всех ключевых статусах.
 */
import { SGU_PAIR_TIME_PRESETS, type ScheduleWeekType } from '@sgu-homework/shared';
import bcrypt from 'bcryptjs';
import { and, eq } from 'drizzle-orm';
import { pathToFileURL } from 'node:url';
import { getEnv } from '../config/env.js';
import { createDatabaseConnection, type AppDb } from './index.js';
import {
  groups,
  homeworks,
  notifications,
  scheduleItems,
  subjects,
  submissions,
  users,
} from './schema.js';

const BCRYPT_ROUNDS = 10;

export interface SeedResult {
  skipped: boolean;
  groupsCreated: number;
  usersCreated: number;
  subjectsCreated: number;
  scheduleItemsCreated: number;
  homeworksCreated: number;
  submissionsCreated: number;
  notificationsCreated: number;
}

const REAL_STUDENTS_25_KIS_1: ReadonlyArray<{ login: string; fullName: string }> = [
  { login: 'abdulaev_a', fullName: 'Абдулаев Амир' },
  { login: 'avakyan_n', fullName: 'Авакян Назар' },
  { login: 'aleksanyan_v', fullName: 'Алексанян Вероника' },
  { login: 'arakelyan_e', fullName: 'Аракелян Эдгар' },
  { login: 'beglaryan_r', fullName: 'Бегларян Рубен' },
  { login: 'bikheva_a', fullName: 'Бихева Аэлита' },
  { login: 'bukhenskaya_e', fullName: 'Бухенская Елизавета' },
  { login: 'voloskova_k', fullName: 'Волоскова Кристина' },
  { login: 'gnatko_a', fullName: 'Гнатко Александра' },
  { login: 'dallakyan_d', fullName: 'Даллакян Даниэл' },
  { login: 'danilov_i', fullName: 'Данилов Иван' },
  { login: 'grinkevich_v', fullName: 'Гринкевич Валерий' },
  { login: 'demyanyuk_m', fullName: 'Демьянюк Максим' },
  { login: 'delar', fullName: 'Дронов Дмитрий Игоревич' },
  { login: 'ermilov_r', fullName: 'Ермилов Роман' },
  { login: 'kalenov_s', fullName: 'Калёнов Сергей' },
  { login: 'kasatkin_m', fullName: 'Касаткин Михаил' },
  { login: 'kirile_k', fullName: 'Кирилэ Кирилл' },
  { login: 'kobenyakov_m', fullName: 'Кобеняков Максим' },
  { login: 'kolesnikov_m', fullName: 'Колесников Максим' },
  { login: 'kokhanovskiy_g', fullName: 'Кохановский Герман' },
  { login: 'metreveli_n', fullName: 'Метревели Ника' },
  { login: 'ryzhkin_i', fullName: 'Рыжкин Иван' },
  { login: 'semakova_k', fullName: 'Семакова Кира' },
  { login: 'sklyarenko_v', fullName: 'Скляренко Виктория' },
  { login: 'toropov_i', fullName: 'Торопов Илья' },
  { login: 'trofimov_y', fullName: 'Трофимов Ярослав' },
  { login: 'chmykhalova_e', fullName: 'Чмыхалова Елизавета' },
  { login: 'shoko_g', fullName: 'Шоко Глеб' },
];

const REAL_SUBJECT_NAMES = [
  'Основы алгоритмизации и программирования',
  'Иностранный язык профессиональной деятельности',
  'Основы финансовой грамотности',
  'Элементы высшей математики',
  'Архитектура аппаратных средств',
  'Основы проектирования баз данных',
  'Операционные системы и среды',
  'Физкультура',
] as const;

export async function seedDatabase(
  db: AppDb,
  options: { now?: Date; forceReset?: boolean } = {},
): Promise<SeedResult> {
  const existingUsers = await db.select({ id: users.id }).from(users).limit(1);
  if (existingUsers.length > 0 && !options.forceReset) {
    // Синхронизируем исправление отчества куратора в уже проинициализированной демо-БД без перезаписи данных.
    await db
      .update(users)
      .set({ fullName: 'Скоробогатова Лия Годерзовна' })
      .where(
        and(
          eq(users.login, 'skorobogatova'),
          eq(users.fullName, 'Скоробогатова Лия Геннадьевна'),
        ),
      );
    return {
      skipped: true,
      groupsCreated: 0,
      usersCreated: 0,
      subjectsCreated: 0,
      scheduleItemsCreated: 0,
      homeworksCreated: 0,
      submissionsCreated: 0,
      notificationsCreated: 0,
    };
  }

  const now = options.now ?? new Date();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin123!';
  const teacherPassword = process.env.SEED_TEACHER_PASSWORD || 'Teacher123!';
  const studentPassword = process.env.SEED_STUDENT_PASSWORD || 'Student123!';

  const [adminHash, teacherHash, studentHash] = await Promise.all([
    bcrypt.hash(adminPassword, BCRYPT_ROUNDS),
    bcrypt.hash(teacherPassword, BCRYPT_ROUNDS),
    bcrypt.hash(studentPassword, BCRYPT_ROUNDS),
  ]);

  return db.transaction(async (tx) => {
    if (options.forceReset) {
      await tx.delete(notifications);
      await tx.delete(submissions);
      await tx.delete(homeworks);
      await tx.delete(scheduleItems);
      await tx.delete(subjects);
      await tx.update(groups).set({ curatorId: null });
      await tx.delete(users);
      await tx.delete(groups);
    }

    // 1. Администратор УЭТК и куратор группы 25-КИС-1 Скоробогатова Лия Годерзовна
    const insertedStaff = await tx
      .insert(users)
      .values([
        {
          login: 'admin',
          passwordHash: adminHash,
          fullName: 'Администратор УЭТК',
          role: 'admin',
          groupId: null,
          approvalStatus: 'approved',
          consentAcceptedAt: now,
        },
        {
          login: 'skorobogatova',
          passwordHash: teacherHash,
          fullName: 'Скоробогатова Лия Годерзовна',
          role: 'teacher',
          groupId: null,
          approvalStatus: 'approved',
          consentAcceptedAt: now,
        },
      ])
      .returning();

    const curatorTeacher = insertedStaff.find((u) => u.login === 'skorobogatova');
    if (!curatorTeacher) {
      throw new Error('Не удалось создать учётную запись куратора');
    }

    // 2. Реальная учебная группа 25-КИС-1 (2 курс, куратор Скоробогатова Л.Г.)
    const [groupKis1] = await tx
      .insert(groups)
      .values({
        name: '25-КИС-1',
        course: 2,
        curatorId: curatorTeacher.id,
      })
      .returning();

    if (!groupKis1) {
      throw new Error('Не удалось создать учебную группу 25-КИС-1');
    }

    // 3. 29 реальных студентов группы 25-КИС-1
    const insertedStudents = await tx
      .insert(users)
      .values(
        REAL_STUDENTS_25_KIS_1.map((student) => ({
          login: student.login,
          passwordHash: studentHash,
          fullName: student.fullName,
          role: 'student' as const,
          groupId: groupKis1.id,
          approvalStatus: 'approved' as const,
          consentAcceptedAt: now,
        })),
      )
      .returning();

    // 4. 8 реальных предметов из расписания 25-КИС-1 (закреплены за Скоробогатовой Л.Г.)
    const insertedSubjects = await tx
      .insert(subjects)
      .values(
        REAL_SUBJECT_NAMES.map((name) => ({
          name,
          teacherId: curatorTeacher.id,
        })),
      )
      .returning();

    const subjectIdByName = new Map(insertedSubjects.map((s) => [s.name, s.id]));
    const subj = (name: (typeof REAL_SUBJECT_NAMES)[number]): number => {
      const id = subjectIdByName.get(name);
      if (!id) {
        throw new Error(`Предмет «${name}» не найден после создания`);
      }
      return id;
    };

    // 5. Точное расписание группы 25-КИС-1 (пятница — день самоподготовки, без пар)
    const scheduleSeedSpec: Array<{
      dayOfWeek: 1 | 2 | 3 | 4 | 5 | 6;
      weekType: ScheduleWeekType;
      pairNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7;
      subjectName: (typeof REAL_SUBJECT_NAMES)[number];
      room: string;
    }> = [
      // Понедельник (both)
      {
        dayOfWeek: 1,
        weekType: 'both',
        pairNumber: 2,
        subjectName: 'Основы алгоритмизации и программирования',
        room: 'ауд. 201/1 (1 подгруппа)',
      },
      {
        dayOfWeek: 1,
        weekType: 'both',
        pairNumber: 3,
        subjectName: 'Основы алгоритмизации и программирования',
        room: 'ауд. 201/1',
      },
      {
        dayOfWeek: 1,
        weekType: 'both',
        pairNumber: 4,
        subjectName: 'Основы алгоритмизации и программирования',
        room: 'ауд. 201/1 (2 подгруппа)',
      },
      // Вторник (both)
      {
        dayOfWeek: 2,
        weekType: 'both',
        pairNumber: 1,
        subjectName: 'Иностранный язык профессиональной деятельности',
        room: 'ауд. 406/1, 304/1',
      },
      {
        dayOfWeek: 2,
        weekType: 'both',
        pairNumber: 2,
        subjectName: 'Основы финансовой грамотности',
        room: 'ауд. 205/1',
      },
      {
        dayOfWeek: 2,
        weekType: 'both',
        pairNumber: 3,
        subjectName: 'Элементы высшей математики',
        room: 'ауд. 103/1',
      },
      // Среда (чередование 4-й пары по верхней/нижней неделе)
      {
        dayOfWeek: 3,
        weekType: 'both',
        pairNumber: 3,
        subjectName: 'Архитектура аппаратных средств',
        room: 'ауд. 213/1',
      },
      {
        dayOfWeek: 3,
        weekType: 'lower',
        pairNumber: 4,
        subjectName: 'Основы проектирования баз данных',
        room: 'ауд. 201/1',
      },
      {
        dayOfWeek: 3,
        weekType: 'upper',
        pairNumber: 4,
        subjectName: 'Архитектура аппаратных средств',
        room: 'ауд. 213/1',
      },
      {
        dayOfWeek: 3,
        weekType: 'both',
        pairNumber: 5,
        subjectName: 'Основы проектирования баз данных',
        room: 'ауд. 201/1',
      },
      {
        dayOfWeek: 3,
        weekType: 'both',
        pairNumber: 6,
        subjectName: 'Основы проектирования баз данных',
        room: 'ауд. 201/1',
      },
      // Четверг (both)
      {
        dayOfWeek: 4,
        weekType: 'both',
        pairNumber: 1,
        subjectName: 'Операционные системы и среды',
        room: 'ауд. 201/1',
      },
      {
        dayOfWeek: 4,
        weekType: 'both',
        pairNumber: 2,
        subjectName: 'Операционные системы и среды',
        room: 'ауд. 201/1',
      },
      {
        dayOfWeek: 4,
        weekType: 'both',
        pairNumber: 3,
        subjectName: 'Физкультура',
        room: 'спортивный зал',
      },
      // Суббота (both)
      {
        dayOfWeek: 6,
        weekType: 'both',
        pairNumber: 2,
        subjectName: 'Элементы высшей математики',
        room: 'ауд. 103/1',
      },
      {
        dayOfWeek: 6,
        weekType: 'both',
        pairNumber: 3,
        subjectName: 'Элементы высшей математики',
        room: 'ауд. 103/1',
      },
    ];

    const insertedSchedule = await tx
      .insert(scheduleItems)
      .values(
        scheduleSeedSpec.map((item) => {
          const preset = SGU_PAIR_TIME_PRESETS[item.pairNumber];
          return {
            groupId: groupKis1.id,
            subjectId: subj(item.subjectName),
            teacherId: curatorTeacher.id,
            dayOfWeek: item.dayOfWeek,
            weekType: item.weekType,
            pairNumber: item.pairNumber,
            startTime: preset.start,
            endTime: preset.end,
            room: item.room,
          };
        }),
      )
      .returning();

    const studentByLogin = new Map(insertedStudents.map((s) => [s.login, s]));
    const delarStudent = studentByLogin.get('delar');
    if (!delarStudent) {
      throw new Error('Ошибка проверки целостности при наполнении группы 25-КИС-1');
    }

    // 6. 4 реалистичных ДЗ по разным предметам для группы 25-КИС-1
    const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);
    const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);
    const daysAhead = (d: number) => new Date(now.getTime() + d * 86_400_000);

    const insertedHomeworks = await tx
      .insert(homeworks)
      .values([
        {
          groupId: groupKis1.id,
          subjectId: subj('Основы алгоритмизации и программирования'),
          teacherId: curatorTeacher.id,
          title: 'Практическая работа №2: Алгоритмы сортировки массивов',
          description:
            'Реализуйте сортировку пузырьком и вставками, сравните время выполнения на массивах из 1000 и 10 000 элементов и приложите ссылку на репозиторий.',
          attachmentNote: 'Методические указания выданы на паре (ауд. 201/1)',
          issuedAt: daysAgo(10),
          dueAt: daysAgo(4),
        },
        {
          groupId: groupKis1.id,
          subjectId: subj('Основы проектирования баз данных'),
          teacherId: curatorTeacher.id,
          title: 'Лабораторная работа №3: ER-модель и нормализация до 3НФ',
          description:
            'Постройте ER-диаграмму предметной области «Учебный колледж» и приведите таблицы к третьей нормальной форме с описанием первичных и внешних ключей.',
          attachmentNote: 'Нотация Чена или Crow’s Foot, ссылка на схему или SQL DDL',
          issuedAt: daysAgo(4),
          dueAt: daysAhead(2),
        },
        {
          groupId: groupKis1.id,
          subjectId: subj('Операционные системы и среды'),
          teacherId: curatorTeacher.id,
          title: 'Практическое задание №4: Права доступа и процессы в Linux',
          description:
            'Настройте права доступа chmod/chown для каталога учебного проекта и опишите назначение команд ps, top и systemctl в отчёте.',
          attachmentNote: 'Текстовый отчёт или ссылка на конспект',
          issuedAt: daysAgo(6),
          dueAt: daysAhead(1),
        },
        {
          groupId: groupKis1.id,
          subjectId: subj('Элементы высшей математики'),
          teacherId: curatorTeacher.id,
          title: 'Контрольная подготовка: Определители и обратные матрицы',
          description:
            'Решите задачи №1–№6 из методического пособия и распишите пошаговое решение СЛАУ методом Гаусса.',
          attachmentNote: 'Практикум, стр. 42–45',
          issuedAt: hoursAgo(3),
          dueAt: daysAhead(3),
        },
      ])
      .returning();

    const [hw1, hw2, hw3, hw4] = insertedHomeworks;
    if (!hw1 || !hw2 || !hw3 || !hw4) {
      throw new Error('Не удалось создать стартовые домашние задания');
    }

    const hw1GradedAt = daysAgo(4);
    const hw3RejectedComment =
      'Дополните отчёт примерами настройки прав групп (chmod g+rx) и описанием юнитов systemctl.';
    const hw3RejectedAt = daysAgo(2);

    const submissionValues: Array<typeof submissions.$inferInsert> = [
      // ДЗ №1: сдано delar и оценено на 5
      {
        homeworkId: hw1.id,
        studentId: delarStudent.id,
        answerText: 'Реализация сортировок с замерами времени: https://gitverse.ru/delar/lab2-sorting',
        status: 'graded',
        grade5Scale: 5,
        teacherComment: 'Отличная работа! Код аккуратный, временная сложность разобрана верно.',
        submittedAt: daysAgo(5),
        gradedAt: hw1GradedAt,
      },
      // ДЗ №2: сдано delar и ожидает проверки
      {
        homeworkId: hw2.id,
        studentId: delarStudent.id,
        answerText: 'ER-диаграмма и SQL DDL-скрипт: https://gitverse.ru/delar/db-3nf-lab3',
        status: 'submitted',
        grade5Scale: null,
        teacherComment: null,
        submittedAt: daysAgo(1),
        gradedAt: null,
      },
      // ДЗ №3: возвращено на доработку
      {
        homeworkId: hw3.id,
        studentId: delarStudent.id,
        answerText: 'Черновик отчёта: описаны базовые команды ps и chmod.',
        status: 'rejected',
        grade5Scale: null,
        teacherComment: hw3RejectedComment,
        submittedAt: daysAgo(3),
        gradedAt: hw3RejectedAt,
      },
    ];

    const bikheva = studentByLogin.get('bikheva_a');
    if (bikheva) {
      submissionValues.push({
        homeworkId: hw1.id,
        studentId: bikheva.id,
        answerText: 'Исходный код лабораторной №2: https://gitverse.ru/bikheva/sorting-c-sharp',
        status: 'graded',
        grade5Scale: 5,
        teacherComment: 'Всё корректно, графики замеров приложены.',
        submittedAt: daysAgo(5),
        gradedAt: hw1GradedAt,
      });
    }

    const abdulaev = studentByLogin.get('abdulaev_a');
    if (abdulaev) {
      submissionValues.push({
        homeworkId: hw1.id,
        studentId: abdulaev.id,
        answerText: 'Сортировки выполнены в консольном приложении.',
        status: 'graded',
        grade5Scale: 4,
        teacherComment: 'Хорошо, добавьте вывод количества перестановок.',
        submittedAt: daysAgo(5),
        gradedAt: hw1GradedAt,
      });
    }

    const avakyan = studentByLogin.get('avakyan_n');
    if (avakyan) {
      submissionValues.push({
        homeworkId: hw2.id,
        studentId: avakyan.id,
        answerText: 'Схема базы данных колледжа в 3НФ: https://gitverse.ru/avakyan/college-erd',
        status: 'submitted',
        grade5Scale: null,
        teacherComment: null,
        submittedAt: hoursAgo(12),
        gradedAt: null,
      });
    }

    const insertedSubmissions = await tx
      .insert(submissions)
      .values(submissionValues)
      .returning();

    const notificationValues: Array<typeof notifications.$inferInsert> = [
      {
        userId: delarStudent.id,
        type: 'new_homework',
        title: 'Новое задание по предмету «Основы алгоритмизации и программирования»',
        body: `Задано «${hw1.title}».`,
        relatedHomeworkId: hw1.id,
        isRead: true,
        createdAt: hw1.issuedAt,
      },
      {
        userId: delarStudent.id,
        type: 'homework_graded',
        title: 'Оценка 5 по предмету «Основы алгоритмизации и программирования»',
        body: `Задание «${hw1.title}» проверено. Комментарий: Отличная работа! Код аккуратный, временная сложность разобрана верно.`,
        relatedHomeworkId: hw1.id,
        isRead: true,
        createdAt: hw1GradedAt,
      },
      {
        userId: delarStudent.id,
        type: 'new_homework',
        title: 'Новое задание по предмету «Основы проектирования баз данных»',
        body: `Задано «${hw2.title}».`,
        relatedHomeworkId: hw2.id,
        isRead: true,
        createdAt: hw2.issuedAt,
      },
      {
        userId: delarStudent.id,
        type: 'new_homework',
        title: 'Новое задание по предмету «Операционные системы и среды»',
        body: `Задано «${hw3.title}».`,
        relatedHomeworkId: hw3.id,
        isRead: true,
        createdAt: hw3.issuedAt,
      },
      {
        userId: delarStudent.id,
        type: 'homework_rejected',
        title: 'Задание возвращено на доработку',
        body: `Преподаватель вернул на доработку задание «${hw3.title}» (Операционные системы и среды). Комментарий: ${hw3RejectedComment}`,
        relatedHomeworkId: hw3.id,
        isRead: false,
        createdAt: hw3RejectedAt,
      },
      ...insertedStudents.map((student) => ({
        userId: student.id,
        type: 'new_homework' as const,
        title: 'Новое задание по предмету «Элементы высшей математики»',
        body: `Задано «${hw4.title}». Подготовьте решение к ближайшему занятию.`,
        relatedHomeworkId: hw4.id,
        isRead: false,
        createdAt: hw4.issuedAt,
      })),
    ];

    const insertedNotifications = await tx
      .insert(notifications)
      .values(notificationValues)
      .returning();

    return {
      skipped: false,
      groupsCreated: 1,
      usersCreated: insertedStaff.length + insertedStudents.length,
      subjectsCreated: insertedSubjects.length,
      scheduleItemsCreated: insertedSchedule.length,
      homeworksCreated: insertedHomeworks.length,
      submissionsCreated: insertedSubmissions.length,
      notificationsCreated: insertedNotifications.length,
    };
  });
}

async function runCliSeed(): Promise<void> {
  const env = getEnv();
  if (env.NODE_ENV === 'production') {
    throw new Error('Запуск тестового seed-скрипта в среде production запрещён.');
  }

  const forceReset = process.argv.includes('--reset') || process.env.SEED_RESET === 'true';
  const connection = await createDatabaseConnection({
    databaseMode: env.DATABASE_MODE,
    databaseUrl: env.DATABASE_URL,
    pgliteDataDir: env.PGLITE_DATA_DIR,
  });
  try {
    const result = await seedDatabase(connection.db, { forceReset });
    if (result.skipped) {
      console.info(
        'База данных уже содержит записи. Повторное наполнение пропущено (используйте --reset для сброса).',
      );
    } else {
      console.info(
        `БД успешно наполнена (${connection.driver}): групп=${result.groupsCreated}, пользователей=${result.usersCreated}, предметов=${result.subjectsCreated}, пар=${result.scheduleItemsCreated}, ДЗ=${result.homeworksCreated}.`,
      );
    }
  } finally {
    await connection.close();
  }
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  runCliSeed().catch((error: unknown) => {
    console.error(
      'Ошибка при наполнении базы данных:',
      error instanceof Error ? error.message : error,
    );
    process.exit(1);
  });
}
