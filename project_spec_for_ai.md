# Техническое задание, архитектура и юридический аудит для ИИ-разработки (Antigravity / Gemini Hydrogen Extra High)

> **Назначение файла:** Этот документ — единый источник правды (Single Source of Truth) для ИИ-агента. Все решения по стеку, архитектуре, базе данных, UX, локальному запуску, безопасности и законодательству РФ зафиксированы ниже. Отклоняться от них без прямой команды пользователя запрещено.

---

## 1. Паспорт проекта и цели MVP

- **Официальное название:** Информационная система проверки домашнего задания
- **Учебное заведение:** Университетский экономико-технологический колледж (УЭТК), ФГБОУ ВО «Сочинский государственный университет» (СочиГУ), специальность 09.02.07 «Информационные системы и программирование»
- **Цель этапа 1 (MVP):** Собрать полностью рабочую, быструю и визуально аккуратную локальную систему («Веб-сайт для преподавателей и админа» + «Мобильное Android-приложение для студентов» + «Единый API и БД»), которую можно запустить на Windows-ПК одной командой, протестировать все сценарии и в дальнейшем без переписывания кода перенести на российский VPS-сервер и опубликовать в **RuStore**.
- **UX-ориентир:** Электронный дневник *Journal* (Компьютерная Академия TOP), очищенный от лишних модулей (без геймификации, валюты, маркета и бухгалтерии) и адаптированный под российскую **5-балльную шкалу** (2–5) и реалии колледжа.
- **Стиль и визуальные ориентиры СочиГУ:** Вдохновлён актуальной палитрой [официального сайта СочиГУ](https://sochi.university/) и [канала СочиГУ в MAX](https://max.ru/id2320051199_biz):
  - Основной фон: `#FFFFFF`, вторичные поверхности: `#F8FAFC` / `#F1F5F9`
  - Основной акцент (королевский синий): `#1D4ED8` (тёмный для текста: `#1E3A8A`)
  - Основной текст: `#0F172A`, вторичный текст: `#475569`
  - Цвета статусов ДЗ: Текущее — `#1D4ED8` (синий), На проверке — `#D97706` (янтарный), Просрочено — `#DC2626` (красный), Проверено — `#16A34A` (зелёный), На доработке — `#9333EA` (фиолетовый).
  - **Важно по брендингу:** До получения письменного разрешения от СГУ в приложении и на сайте **не использовать** официальный герб/товарный знак СГУ и слово «Официальное» (требование [правил RuStore](https://www.rustore.ru/help/developers/publishing-and-verifying-apps/requirement-apps)). Использовать нейтральное название «Учебный дневник: ДЗ и расписание» и оригинальную геометрическую иконку.

---

## 2. Зафиксированный технологический стек (Вариант Б — Единый TypeScript)

Выбран единый язык **TypeScript** на всех уровнях, чтобы сайт и приложение использовали общие типы данных (`/shared`) и никогда не конфликтовали друг с другом:

| Компонент | Технологии | Назначение |
| --- | --- | --- |
| **Общие типы (`/shared`)** | TypeScript + Zod | Единые схемы валидации, типы запросов/ответов API, перечисления ролей и статусов. |
| **Бэкенд (`/backend`)** | **Node.js 22 LTS + Fastify + TypeScript + Drizzle ORM** | Высокопроизводительный REST API (`/api/v1`), JWT-авторизация, RBAC, автогенерация OpenAPI/Swagger. |
| **База данных** | **PostgreSQL 16** (Docker Compose + fallback на PGlite) | Надёжное реляционное хранилище с миграциями Drizzle Kit и seed-скриптом. |
| **Веб-портал (`/web-teacher`)** | **Next.js 15 (App Router) + React 19 + Tailwind CSS** | Кабинет преподавателя и администратора (создание ДЗ, проверка работ, расписание, аккаунты). |
| **Мобильное приложение (`/mobile-student`)** | **React 19 + Vite + Tailwind CSS + Capacitor 6 (Android)** | Быстрый интерфейс студента (работает и в браузере на `localhost` для тестов, и собирается в Android APK/AAB для RuStore). |
| **Уведомления (MVP)** | **Встроенный колокольчик** (таблица `notifications` в PostgreSQL) | Мгновенные уведомления внутри приложения («Новое ДЗ», «ДЗ проверено», «Изменено расписание»). В коде заложить интерфейс `NotificationChannel` для будущего подключения бота MAX или RuStore Push в v2.0. |

---

## 3. Структура монорепозитория

```text
sgu-homework-system/
├── docker-compose.yml              # PostgreSQL 16 для локального запуска
├── package.json                    # Корневой workspace (npm workspaces) + общие скрипты
├── START_MVP.bat                   # Скрипт запуска всего проекта на Windows одной командой
├── .env.example                    # Шаблон переменных (без реальных секретов)
├── shared/                         # Общие TypeScript-типы и Zod-схемы
│   └── src/
│       ├── types.ts
│       └── schemas.ts
├── backend/                        # Node.js + Fastify + Drizzle ORM
│   ├── src/
│   │   ├── index.ts                # Точка входа Fastify
│   │   ├── config/env.ts           # Валидация .env через Zod
│   │   ├── db/
│   │   │   ├── schema.ts           # Схема всех 7 таблиц Drizzle
│   │   │   ├── index.ts            # Подключение к PostgreSQL
│   │   │   └── seed.ts             # Реалистичные тестовые данные колледжа
│   │   ├── plugins/auth.ts         # JWT + проверка ролей (RBAC)
│   │   ├── services/
│   │   │   └── notifications.ts    # Сервис уведомлений + интерфейс NotificationChannel
│   │   └── routes/
│   │       ├── auth.ts
│   │       ├── student.ts
│   │       ├── teacher.ts
│   │       └── admin.ts
│   └── drizzle.config.ts
├── web-teacher/                    # Next.js (App Router) + React + Tailwind
│   ├── public/fonts/               # Локальные шрифты (без Google Fonts!)
│   └── src/app/
│       ├── login/page.tsx
│       ├── privacy/page.tsx        # Политика обработки ПДн (152-ФЗ)
│       ├── homeworks/page.tsx
│       ├── submissions/page.tsx
│       ├── schedule/page.tsx
│       └── admin/page.tsx
├── mobile-student/                 # React + Vite + Capacitor (Android / RuStore)
│   ├── capacitor.config.ts
│   ├── public/fonts/               # Локальные шрифты (без Google Fonts!)
│   ├── android/                    # Конфигурация Android-проекта под RuStore
│   └── src/
│       ├── api/client.ts           # Единый HTTP-клиент с авто-обновлением JWT
│       ├── components/             # Нижняя навигация, колокольчик, карточки ДЗ
│       └── pages/                  # Вход, Главная, Задания, Детали ДЗ, Расписание, Профиль, Политика
└── docs/
    ├── openapi.yaml                # Спецификация API
    ├── SECURITY_AUDIT_REPORT.md    # Отчёт автоматического аудита
    └── DEFENSE_CHEATSHEET.md       # Шпаргалка для защиты проекта в УЭТК СГУ
```

---

## 4. Схема базы данных PostgreSQL (7 таблиц)

1. **`groups`**: `id (serial PK)`, `name (varchar, unique, напр. '25-КИС-1')`, `course (smallint)`, `created_at (timestamp)`.
2. **`users`**: `id (serial PK)`, `login (varchar, unique)`, `password_hash (text, bcrypt)`, `full_name (varchar)`, `role (enum: 'student' | 'teacher' | 'admin')`, `group_id (FK -> groups.id, nullable для teacher/admin)`, `consent_accepted_at (timestamp, nullable — фиксация согласия 152-ФЗ)`, `created_at (timestamp)`.
3. **`subjects`**: `id (serial PK)`, `name (varchar)`, `teacher_id (FK -> users.id)`.
4. **`schedule_items`**: `id (serial PK)`, `group_id (FK -> groups.id)`, `subject_id (FK -> subjects.id)`, `teacher_id (FK -> users.id)`, `day_of_week (smallint, 1=Пн .. 6=Сб)`, `pair_number (smallint, 1..6)`, `start_time (varchar, '09:00')`, `end_time (varchar, '10:30')`, `room (varchar, 'Ауд. 304')`.
5. **`homeworks`**: `id (serial PK)`, `group_id (FK -> groups.id)`, `subject_id (FK -> subjects.id)`, `teacher_id (FK -> users.id)`, `title (varchar)`, `description (text)`, `attachment_note (text, nullable)`, `issued_at (timestamp)`, `due_at (timestamp)`.
6. **`submissions`**: `id (serial PK)`, `homework_id (FK -> homeworks.id)`, `student_id (FK -> users.id)`, `answer_text (text)`, `status (enum: 'submitted' | 'graded' | 'rejected')`, `grade_5scale (smallint, check 2..5, nullable)`, `teacher_comment (text, nullable)`, `submitted_at (timestamp)`, `graded_at (timestamp, nullable)`. Уникальный индекс `(homework_id, student_id)`.
7. **`notifications`**: `id (serial PK)`, `user_id (FK -> users.id)`, `type (enum: 'new_homework' | 'homework_graded' | 'homework_rejected' | 'schedule_updated')`, `title (varchar)`, `body (text)`, `related_homework_id (FK -> homeworks.id, nullable)`, `is_read (boolean, default false)`, `created_at (timestamp)`.

**Логика вычисления статуса ДЗ для студента:**
- Если есть запись в `submissions` со статусом `graded` → **Проверено** (показываем оценку 2–5 и комментарий).
- Если есть запись со статусом `submitted` → **На проверке**.
- Если есть запись со статусом `rejected` → **На доработке** (студент может переотправить ответ).
- Если записи нет и `now() <= due_at` → **Текущее**.
- Если записи нет и `now() > due_at` → **Просрочено** (студент всё ещё может сдать, если не закрыто, но карточка отмечена красным).

---

## 5. Единый контракт REST API (`/api/v1`)

Все защищённые маршруты требуют заголовок `Authorization: Bearer <accessToken>`.

- **Авторизация:**
  - `POST /api/v1/auth/login` — вход по `{ login, password, consentAccepted }`, возвращает `{ accessToken, refreshToken, user }`.
  - `POST /api/v1/auth/refresh` — обновление токена.
  - `GET /api/v1/auth/me` — текущий профиль + название группы.
  - `POST /api/v1/auth/change-password` — смена пароля пользователем.
- **Студент (роль `student`):**
  - `GET /api/v1/student/dashboard` — пары на сегодня, счётчики ДЗ по статусам, средний балл, количество непрочитанных уведомлений.
  - `GET /api/v1/student/homeworks?status=&subjectId=` — список ДЗ группы с вычисленным статусом и оценкой.
  - `GET /api/v1/student/homeworks/:id` — карточка одного ДЗ + текущая попытка сдачи.
  - `POST /api/v1/student/homeworks/:id/submit` — отправка/переотправка текстового ответа или ссылки (`{ answerText }`).
  - `GET /api/v1/student/schedule?dayOfWeek=` — расписание группы.
  - `GET /api/v1/student/notifications` — список уведомлений для колокольчика + `unreadCount`.
  - `POST /api/v1/student/notifications/:id/read` и `POST /api/v1/student/notifications/read-all` — пометить прочитанным.
- **Преподаватель (роли `teacher`, `admin`):**
  - `GET /api/v1/teacher/meta` — список групп и предметов преподавателя.
  - `GET /api/v1/teacher/homeworks`, `POST /api/v1/teacher/homeworks`, `PATCH /api/v1/teacher/homeworks/:id`, `DELETE /api/v1/teacher/homeworks/:id` — при создании ДЗ автоматически создаются уведомления `new_homework` для всех студентов выбранной группы!
  - `GET /api/v1/teacher/homeworks/:id/submissions` — матрица всех студентов группы и их статусов сдачи по этому ДЗ.
  - `PATCH /api/v1/teacher/submissions/:id/grade` — выставление оценки `{ status: 'graded' | 'rejected', grade5Scale, teacherComment }` + автоматическое уведомление студенту!
  - `GET /api/v1/teacher/schedule`, `POST /api/v1/teacher/schedule`, `PATCH /api/v1/teacher/schedule/:id`, `DELETE /api/v1/teacher/schedule/:id` — управление расписанием + уведомление группе при изменении.
- **Администратор (роль `admin`):**
  - `GET /api/v1/admin/groups`, `POST /api/v1/admin/groups`
  - `GET /api/v1/admin/subjects`, `POST /api/v1/admin/subjects`
  - `GET /api/v1/admin/users`, `POST /api/v1/admin/users` (создание студента/преподавателя с генерацией пароля), `DELETE /api/v1/admin/users/:id`

---

## 6. Юридические требования РФ и правила RuStore (Обязательно для кода!)

1. **152-ФЗ «О персональных данных» (поправки с 1 июля 2025 г.):**
   - Никаких зарубежных сервисов, SDK, аналитики и CDN: **строго запрещены** Google Fonts (`fonts.googleapis.com`), Google Analytics, Firebase, Cloudflare, jsDelivr, unpkg, Telegram Widget/API ([ЦентрДеп](https://centraldep.ru/news/zapret-ispolzovaniya-inostrannykh-servisov-dlya-sbora-personalnykh-dannykh-chto-izmenitsya-dlya-komp/); [Б-152](https://b-152.ru/zakon-o-personalnyh-dannyh-2025)).
   - Все шрифты (или системный стек шрифтов) и иконки (например, `lucide-react` в бандле) хранятся **строго локально** внутри сборки.
   - На экране входа и в профиле размещается встроенная страница «Политика обработки персональных данных» на русском языке и обязательный чекбокс согласия при первом входе.
2. **168-ФЗ «О государственном языке РФ» (действует с 1 марта 2026 г.):**
   - **100% пользовательского интерфейса** (кнопки, заголовки, статусы, плейсхолдеры, сообщения об ошибках валидации и сети) должны быть на русском языке без англицизмов ([Контур](https://kontur.ru/articles/343)).
   - Запрещены слова: *Login, Dashboard, Submit, Deadline, Pending, Rejected, Profile, Settings, Error 401*. Вместо них: *Вход, Главная, Отправить, Срок сдачи, На проверке, На доработке, Профиль, Настройки, Неверный логин или пароль*.
3. **149-ФЗ и запрет иностранных мессенджеров в образовании:**
   - Никаких интеграций с Telegram или WhatsApp ([СоветникПроф](https://sovetnikprof.ru/media/articles/75501-perekhod-obrazovatelnykh-organizatsiy-na-messendzher-max-trebovaniya-zakonodatelstva-i-prakticheskie/)). В MVP используются только встроенные уведомления (колокольчик).
4. **Правила модерации RuStore:**
   - **Запрет заглушек:** ни одной неработающей кнопки или экрана «В разработке» ([Правила RuStore](https://www.rustore.ru/help/developers/publishing-and-verifying-apps/requirement-apps)).
   - **Права и бренд:** в `capacitor.config.ts` и `AndroidManifest.xml` использовать нейтральный `appId` (например, `ru.student.dzdiary`) и название «Учебный дневник: ДЗ и расписание».
   - **Безопасность Android (OWASP MASVS):** минимальные разрешения (`android.permission.INTERNET`), хранение токенов через `@capacitor/preferences` (или безопасный storage), запрет вывода паролей/токенов в `console.log`, конфигурация переключения `API_URL` через `.env` (локально `http://localhost:4000`, для продакшена в РФ — `https://...`).

---

## 7. Правила работы для ИИ-агента (Режим «Без ручной правки кода пользователем»)

Так как пользователь проверяет результат целиком после сборки, ИИ-агент обязан соблюдать протокол автономного качества:

1. **Никаких TODO и обрезанных файлов:** каждый файл должен быть написан полностью и готов к компиляции.
2. **Самопроверка после каждого этапа:** после написания кода обязательно запускай в терминале `npm run typecheck`, `npm run build` и автотесты/smoke-проверки. Если есть хоть одна ошибка компиляции, миграции или HTTP-запроса — исправь её сам до завершения шага.
3. **Удобство локального запуска:** все порты фиксированы — PostgreSQL `5432`, Backend API `4000`, Web-портал преподавателя `3000`, Mobile-версия студента (dev-превью в браузере) `5173`.
4. **Чистые демонстрационные аккаунты в seed (`backend/src/db/seed.ts`):**
   - Администратор: `admin` / `Admin123!` (Администратор УЭТК)
   - Преподаватель (куратор `25-КИС-1`): `skorobogatova` / `Teacher123!` (Скоробогатова Лия Геннадьевна)
   - Студент (основной демо-аккаунт `25-КИС-1`): `delar` / `Student123!` (Дронов Дмитрий Игоревич), а также ещё 28 студентов группы `25-КИС-1` (`abdulaev_a`, `avakyan_n`, `bikheva_a` и др. с паролем `Student123!`).
   - Данные аккаунтов продублированы в `README.md`, чтобы пользователь мог сразу войти и проверить всё без поиска в коде.
