# Отчёт автоматического аудита безопасности и соответствия законодательству РФ

**Проект:** Информационная система проверки домашнего задания («Учебный дневник: ДЗ и расписание», УЭТК СГУ)  
**Дата аудита:** 29.11.2026  
**Проверенные пакеты:** `/shared`, `/backend`, `/web-teacher`, `/mobile-student`, `/scripts`, конфигурация Docker и Android (Capacitor 6)  
**Нормативная база:** `PROJECT_SPEC_FOR_AI.md`, `ai-project-shield` (`SECURITY_CHECKLIST.md`), 152-ФЗ, 168-ФЗ, 149-ФЗ, OWASP MASVS / Cheat Sheet Series, требования RuStore.

---

## 1. Соответствие 152-ФЗ и отказ от зарубежных сервисов

- **Сканирование кода на внешние сервисы и CDN:** проверено отсутствие ссылок и импортов `googleapis.com`, `fonts.google.com`, `gstatic.com`, `firebase`, `google-analytics`, `googletagmanager`, `cloudflare`, `cdnjs`, `jsdelivr`, `unpkg`, `telegram`, `whatsapp` по всем исходникам и конфигурациям (`0` совпадений).
- **Шрифты и иконки:** используются только локальный системный стек шрифтов и иконки `lucide-react` из npm-бандла; документация Swagger UI в `@fastify/swagger-ui` обслуживается локально.
- **Политика обработки персональных данных и фиксация согласия:**
  - В `/web-teacher` доступна страница `/privacy` (открывается со страницы `/login` и из бокового меню кабинета), включая раздел «Контакты лица, ответственного за обработку персональных данных» и порядок удаления данных.
  - В `/mobile-student` встроен экран `PrivacyScreen` (открывается с экрана входа и из вкладки «Профиль»), также дополненный контактами ответственного за ПДн УЭТК СГУ.
  - При входе требуется обязательное подтверждение согласия, дата и время фиксируются в БД в поле `users.consent_accepted_at`.
- **Исправление в ходе аудита:** из шаблонных файлов Capacitor `mobile-student/android/build.gradle` и `mobile-student/android/app/build.gradle` удалены неиспользуемые ссылки на плагин `com.google.gms:google-services` (`google-services.json`).

## 2. Соответствие 168-ФЗ (государственный язык РФ)

- **Интерфейс `/web-teacher` и `/mobile-student`:** 100% кнопок, заголовков, статусов ДЗ, плейсхолдеров, дат (`Intl.DateTimeFormat('ru-RU')`), тостов и экранов ошибок выполнены на русском языке.
- **Сообщения об ошибках `/shared` и `/backend`:** все HTTP-ответы `400`, `401`, `403`, `404`, `409`, `429`, `500` и ошибки валидации Zod возвращаются на русском языке.
- **Исправление в ходе аудита:** в `backend/src/plugins/error-handler.ts` добавлена функция `toRussianValidationMessage`, гарантирующая перевод на русский язык любых встроенных системных сообщений Zod при передаче некорректной структуры JSON (например, массива `[]` вместо объекта `{}`).

## 3. Безопасность (OWASP MASVS / Web & Backend Security)

- **Секреты и конфигурация:**
  - Валидация `.env` выполняется при старте через Zod (`backend/src/config/env.ts`); `JWT_ACCESS_SECRET` и `JWT_REFRESH_SECRET` не имеют захардкоженных значений в коде, обязаны быть не короче 32 символов и отличаться друг от друга.
  - Файл `.gitignore` исключает `.env`, `.env.*` (кроме `.env.example`), `*.jks`, `*.keystore`, `*.pem`, `*.key`, `local.properties`, `*.zip` и каталоги сборки.
  - В `scripts/start-mvp.mjs` при первом запуске создаётся локальный `.env` со случайно сгенерированными через `crypto.randomBytes(32)` ключами.
  - В тестовом `backend/src/db/seed.ts` демо-пароли блокируются от запуска при `NODE_ENV=production`.
- **RBAC и защита от IDOR:**
  - Маршруты `/api/v1/student/*` доступны только роли `student`; данные фильтруются по `groupId` и `studentId` текущего пользователя (доступ к ДЗ другой группы и чужим уведомлениям возвращает `404`).
  - Маршруты `/api/v1/teacher/*` доступны только ролям `teacher` и `admin`, с проверкой принадлежности предмета/ДЗ/занятия преподавателю (`403` при попытке доступа или переназначения чужих преподавателей/предметов в `PATCH /api/v1/teacher/schedule/:id`).
  - Маршруты `/api/v1/admin/*` доступны только роли `admin` (`403` для `student` и `teacher`), в `/web-teacher` пункт меню «Администрирование» скрыт от преподавателя.
- **Хеширование, отзыв токенов, логирование, XSS и SQL-инъекции:**
  - Пароли хешируются через `bcryptjs` (10 раундов) и никогда не возвращаются в DTO и не попадают в логи.
  - Реализован серверный отзыв JWT через `users.token_version`: `POST /api/v1/auth/logout` и `POST /api/v1/auth/change-password` увеличивают `token_version`, делая прежние `access` и `refresh` токены недействительными (`401`).
  - В Fastify настроено редактирование (`redact`) заголовков `Authorization`, `Cookie` и полей паролей/токенов.
  - Все запросы к PostgreSQL/PGlite выполняются исключительно через параметризованный Drizzle ORM (без сырой конкатенации SQL); при экспорте в CSV нейтрализуются формульные префиксы (`=`, `+`, `-`, `@`).
  - Все входные данные валидируются схемами Zod из `@sgu-homework/shared`; в UI нет `dangerouslySetInnerHTML`/`innerHTML`, ссылки проверяются на протокол `http:`/`https:`.
  - В `backend/src/app.ts` на `/api/v1/auth/login` включён `@fastify/rate-limit`, а CORS ограничен явным списком `CORS_ORIGINS` (`http://localhost:3000`, `http://localhost:5173`, `https://localhost`, `http://localhost`, `capacitor://localhost`); отклонённый `Origin` обрабатывается через `callback(null, false)` без генерации ошибки `500`.
- **Android-безопасность:**
  - Токены и офлайн-кэш дневника в `/mobile-student` хранятся через `@capacitor/preferences` (с резервным `localStorage` в локальном браузере).
  - В `mobile-student/android/app/build.gradle` для релизной сборки включены `minifyEnabled true`, `shrinkResources true` и правила ProGuard (`proguard-rules.pro`) для Capacitor WebView.
  - В `mobile-student/android/app/src/main/AndroidManifest.xml` установлено `android:allowBackup="false"`, `android:usesCleartextTraffic="false"`, `android:exported="false"` для `FileProvider` и единственное разрешение `android.permission.INTERNET`.

## 4. Готовность к RuStore

- Проверены все `<button>` и переходы в `/web-teacher` и `/mobile-student` — неработающих кнопок, пустых экранов и заглушек («В разработке», «Скоро») нет.
- В `mobile-student/capacitor.config.ts` указаны нейтральные `appId: 'ru.student.dzdiary'` и `appName: 'Учебный дневник'` без использования товарного знака/герба СГУ.
- Иконка `mobile-student/resources/icon-512.png` (`512×512`, `color_type=2` без альфа-канала) и адаптивные иконки Android в `res/mipmap-*` сформированы и синхронизированы.

## 5. Результаты проверок и итоговый статус (`SECURITY_CHECKLIST.md`)

1. **Что найдено и исправлено (включая итоги внешнего аудита):**
   - Удалены неиспользуемые ссылки на `com.google.gms:google-services` из `mobile-student/android/build.gradle` и `mobile-student/android/app/build.gradle`.
   - Улучшена обработка неразрешённого `Origin` в CORS (`backend/src/app.ts`) без генерации ошибки `500`, а список `CORS_ORIGINS` по умолчанию дополнен источниками Capacitor WebView (`https://localhost`, `http://localhost`, `capacitor://localhost`).
   - Внедрён механизм серверного отзыва токенов через `users.token_version` (`POST /api/v1/auth/logout` и при смене пароля) с вызовом из обоих клиентов.
   - Закрыт вектор обхода RBAC в `PATCH /api/v1/teacher/schedule/:id` (запрет смены `teacherId` на другого преподавателя и выбора чужих предметов для роли `teacher`).
   - В `mobile-student/android/app/build.gradle` включены `minifyEnabled true`, `shrinkResources true` и правила `proguard-rules.pro`.
   - Обеспечен локальный запуск без Docker за счёт режима `DATABASE_MODE=auto|pglite` на базе `@electric-sql/pglite` с сохранением на диск (`backend/.data/pglite`).
   - Унифицирован часовой пояс `Europe/Moscow` во всех функциях форматирования дат веб-портала и мобильного приложения, добавлен офлайн-кэш в `@capacitor/preferences`, экспорт/импорт CSV (UTF-8 BOM), а система очищена строго до фокуса «Домашние задания + Расписание» для реальной группы `25-КИС-1` (удалены лишние модули объявлений, рейтинга и сводной успеваемости, обновлена сетка 1–7 пар и календарь верхней/нижней недель СГУ).
2. **Статус тестов, сборки и линтера (после всех исправлений):**
   - `npm run typecheck` (`shared`, `backend`, `web-teacher`, `mobile-student`): **0 ошибок**.
   - `npm run build` (`tsc`, `next build`, `vite build`): **0 ошибок**.
   - `npm run lint` (`tsc --noEmit`, `eslint src`): **0 ошибок**.
   - `npm test`: **25 из 25 тестов пройдено** (`shared`: 5/5, `backend`: 10/10 включая сквозной E2E-сценарий, отзыв токенов, RBAC/IDOR, премодерацию регистрации, расписание с верхней/нижней неделей и проверку `404` для удалённых маршрутов, CSV-импорт; `web-teacher`: 6/6; `mobile-student`: 4/4).
   - `npx cap sync android` в `/mobile-student`: **успешно (0 ошибок)**.
3. **Подтверждение отсутствия секретов:** автоматическое сканирование исходного кода и конфигураций не выявило утечек ключей, токенов, зарубежных сервисов, `TODO`/`FIXME`, `dangerouslySetInnerHTML` или секретов в логах (`0` совпадений).
4. **Готовность к `git push`:** проект готов к публикации при условии соблюдения `.gitignore` (исключение локальных `.env*`, `*.zip` и ключей подписи `*.jks`/`*.keystore`).
