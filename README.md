# Информационная система проверки домашнего задания (УЭТК СГУ)

> «Учебный дневник: ДЗ и расписание» — единая система для преподавателей, администраторов и студентов УЭТК ФГБОУ ВО «СГУ» (специальность 09.02.07 «Информационные системы и программирование»).

## Состав монорепозитория

- `shared/` (`@sgu-homework/shared`) — общие TypeScript-типы, расчёт статусов ДЗ и Zod-схемы валидации на русском языке (168-ФЗ).
- `backend/` (`@sgu-homework/backend`) — REST API на Node.js + Fastify + TypeScript + Drizzle ORM + PostgreSQL 16 (порт `4000`, Swagger UI на `/docs`, локальный fallback на встроенный PGlite при недоступности Docker/PostgreSQL).
- `web-teacher/` (`@sgu-homework/web-teacher`) — веб-портал преподавателя и администратора на Next.js 15 + React 19 + Tailwind CSS (порт `3000`).
- `mobile-student/` (`@sgu-homework/mobile-student`) — мобильное приложение студента на React 19 + Vite + Tailwind CSS + Capacitor 6 (порт `5173`, Android / RuStore).

## Как запустить локально (Windows)

### Шаг 1. Подготовьте окружение
Установите **Node.js 20+**. При наличии **Docker Desktop** система подключится к PostgreSQL 16; если Docker/PostgreSQL на порту `5432` не запущены (`DATABASE_MODE=auto`), бэкенд автоматически использует локальное хранилище PGlite (`backend/.data/pglite`).

### Шаг 2. Запустите всю систему одной командой
Дважды кликните по файлу **`START_MVP.bat`** в корне проекта (или выполните в терминале):

```powershell
npm install
npm run dev:all
```

Скрипт автоматически:
1. Создаст `.env` из `.env.example` с уникальными JWT-секретами (если файла ещё нет).
2. Поднимет PostgreSQL 16 в Docker (если Docker запущен) или переключится на PGlite.
3. Применит миграции Drizzle и идемпотентно наполнит базу реальными учебными данными группы `25-КИС-1`.
4. Запустит одновременно все три сервиса:
   - **Портал преподавателя и администратора:** `http://localhost:3000`
   - **Мобильное приложение студента:** `http://localhost:5173`
   - **Backend REST API и Swagger UI:** `http://localhost:4000/docs`

## Тестовые и демонстрационные аккаунты (`seed.ts`)

После инициализации БД доступны реальные демонстрационные учётные записи для группы `25-КИС-1` (на экранах входа также есть кнопки **«Быстрый демо-вход»** в 1 клик):

| Роль | Логин | Пароль | ФИО / Группа |
| --- | --- | --- | --- |
| Администратор | `admin` | `Admin123!` | Администратор УЭТК |
| Преподаватель (куратор) | `skorobogatova` | `Teacher123!` | Скоробогатова Лия Геннадьевна (`25-КИС-1`) |
| Студент (основной демо-аккаунт) | `delar` | `Student123!` | Дронов Дмитрий Игоревич (`25-КИС-1`) |
| Остальные 28 студентов группы | `abdulaev_a`, `avakyan_n`, `bikheva_a` и др. | `Student123!` | Студенты группы `25-КИС-1` |

## Развёртывание в облаке (Railway + Vercel) и перенос в РФ (152-ФЗ)

1. **`DATABASE_URL`** — строка подключения к PostgreSQL 16 (в продакшене в РФ по требованиям 152-ФЗ, либо Managed PostgreSQL на Railway для демонстрации). При запуске API миграции Drizzle применяются автоматически. Чтобы однократно заполнить пустую БД демо-данными на Railway, временно установите `ALLOW_DEMO_SEED=true` (при наличии пользователей сид автоматически пропускается).
2. **`CORS_ORIGINS`** — список разрешённых доменов через запятую; поддерживаются точные адреса и шаблоны поддоменов вида `https://*.vercel.app`, а также ваш собственный HTTPS-домен (например, `https://teacher.example.ru`).
3. **`NEXT_PUBLIC_API_URL`** (в настройках `web-teacher` на Vercel) и **`VITE_API_URL`** (в настройках `mobile-student` на Vercel или в `.env.production` для Capacitor/RuStore) — URL развёрнутого Backend API (например, `https://your-api.up.railway.app`).

Обязательно задайте `NODE_ENV=production` и уникальные случайные секреты `JWT_ACCESS_SECRET` и `JWT_REFRESH_SECRET` длиной не менее 32 символов.

## Команды разработки и проверки

```bash
npm run typecheck     # Проверка TypeScript во всех пакетах
npm run build         # Сборка shared, backend, web-teacher и mobile-student
npm run lint          # Проверка ESLint / tsc во всех пакетах
npm test              # Модульные и сквозные интеграционные тесты
npm run db:generate   # Генерация миграций Drizzle
npm run db:migrate    # Применение миграций к PostgreSQL / PGlite
npm run db:seed       # Идемпотентное наполнение БД (-- --reset для сброса)
```
