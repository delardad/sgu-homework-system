# Сборка Android APK / AAB и публикация в RuStore (`/mobile-student`)

Руководство по подготовке и сборке Android-приложения **«Учебный дневник»** (`ru.student.dzdiary`) на базе **Capacitor 6** для публикации в магазине приложений **RuStore**.

## 1. Требования к окружению

- Node.js 20+ и npm 10+
- Android Studio (Ladybug или новее) + Android SDK (API Level 34 / 35)
- JDK 17 или JDK 21 (встроен в Android Studio)

## 2. Настройка продакшен-адреса API (152-ФЗ)

Перед релизной сборкой создайте файл `mobile-student/.env.production` и укажите адрес российского сервера API по **HTTPS**:

```env
VITE_API_URL=https://api.example.ru
```

> **Важно (OWASP MASVS / 152-ФЗ):** в продакшен-сборке запрещено использовать незашифрованный `http://` (кроме локального `http://localhost:4000` при отладке), а также любые зарубежные CDN, Google Fonts, Google Play Services, Firebase и Telegram.

## 3. Подготовка веб-бандла и синхронизация Capacitor

Из папки `mobile-student` выполните:

```bash
npm install
npm run build
npx cap add android
npx cap sync android
```

Если папка `android/` уже создана ранее, достаточно команды:

```bash
npm run cap:sync
```

## 4. Проверка настроек безопасности Android (`AndroidManifest.xml`)

Перед сборкой убедитесь, что в файле `mobile-student/android/app/src/main/AndroidManifest.xml`:

1. Присутствует только минимально необходимое разрешение:
   ```xml
   <uses-permission android:name="android.permission.INTERNET" />
   ```
2. Отключено резервное копирование в облако и незашифрованный HTTP-трафик для релизной сборки:
   ```xml
   <application
       android:allowBackup="false"
       android:usesCleartextTraffic="false"
       android:label="Учебный дневник"
       ... >
   ```
3. В качестве иконки приложения используется оригинальная непрозрачная иконка `512×512` (`mobile-student/resources/icon-512.png`, без официального герба и товарного знака СГУ согласно требованиям RuStore).

## 5. Создание ключа подписи (Keystore)

Сгенерируйте приватный ключ подписи (выполняется один раз, файл `.jks` **никогда** не добавляется в Git):

```bash
keytool -genkey -v -keystore dzdiary-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias dzdiary
```

Сохраните `dzdiary-release.jks` в надёжном месте вне репозитория.

## 6. Сборка подписанного AAB / APK в Android Studio

1. Откройте Android-проект в Android Studio:
   ```bash
   npx cap open android
   ```
2. Дождитесь завершения синхронизации Gradle.
3. В меню выберите **Build → Generate Signed Bundle / APK...**.
4. Выберите формат **Android App Bundle (AAB)** (рекомендуется для RuStore) или **APK**.
5. Укажите путь к `dzdiary-release.jks`, псевдоним ключа `dzdiary` и пароли.
6. Выберите тип сборки **release** и нажмите **Create**.

Готовый подписанный файл появится по пути:
- `mobile-student/android/app/release/app-release.aab` (или `app-release.apk`).

## 7. Сборка из командной строки (Gradle)

При настроенном `signingConfigs` в `android/app/build.gradle`:

```bash
cd android
./gradlew bundleRelease
# или для APK:
./gradlew assembleRelease
```

## 8. Чеклист перед отправкой в RuStore

- [ ] Все тексты и ошибки на русском языке (168-ФЗ).
- [ ] На экране входа и в профиле доступна «Политика конфиденциальности» (152-ФЗ).
- [ ] Отсутствуют кнопки-заглушки («В разработке», «Скоро»).
- [ ] `appId` нейтральный (`ru.student.dzdiary`), название — «Учебный дневник».
- [ ] Используется оригинальная иконка `512×512` без прозрачного фона и без сторонних товарных знаков.
- [ ] Проверено переключение `VITE_API_URL` на HTTPS-сервер в РФ и `android:usesCleartextTraffic="false"`.
