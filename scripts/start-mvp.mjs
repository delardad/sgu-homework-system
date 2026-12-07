import concurrently from 'concurrently';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const ENV_PATH = path.join(ROOT_DIR, '.env');
const ENV_EXAMPLE_PATH = path.join(ROOT_DIR, '.env.example');
const IS_WINDOWS = process.platform === 'win32';
const NPM_CMD = IS_WINDOWS ? 'npm.cmd' : 'npm';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function ensureEnvFile() {
  if (existsSync(ENV_PATH)) {
    return;
  }
  if (!existsSync(ENV_EXAMPLE_PATH)) {
    throw new Error('Отсутствует .env и .env.example в корне проекта.');
  }

  let template = readFileSync(ENV_EXAMPLE_PATH, 'utf8');
  const accessSecret = randomBytes(32).toString('hex');
  const refreshSecret = randomBytes(32).toString('hex');

  template = template
    .replace(/^JWT_ACCESS_SECRET=.*$/m, `JWT_ACCESS_SECRET=${accessSecret}`)
    .replace(/^JWT_REFRESH_SECRET=.*$/m, `JWT_REFRESH_SECRET=${refreshSecret}`);

  writeFileSync(ENV_PATH, template, 'utf8');
  console.info('[MVP] Создан файл .env на основе .env.example с уникальными JWT-секретами.');
}

function parseSimpleEnv(filePath) {
  const result = {};
  if (!existsSync(filePath)) return result;
  const lines = readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    const val = line.slice(eqIndex + 1).trim();
    result[key] = val;
  }
  return result;
}

function runSync(command, args, options = {}) {
  const execOptions = {
    cwd: ROOT_DIR,
    stdio: options.silent ? 'ignore' : 'inherit',
    ...(options.env ? { env: options.env } : {}),
  };

  if (IS_WINDOWS && command.endsWith('.cmd')) {
    execFileSync('cmd.exe', ['/d', '/s', '/c', command, ...args], execOptions);
    return;
  }
  execFileSync(command, args, execOptions);
}

function checkTcpPort(host, port, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    let settled = false;

    const finish = (ok) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };

    socket.setTimeout(timeoutMs);
    socket.on('connect', () => finish(true));
    socket.on('timeout', () => finish(false));
    socket.on('error', () => finish(false));
  });
}

function isDockerAvailable() {
  try {
    runSync('docker', ['info'], { silent: true });
    return true;
  } catch {
    return false;
  }
}

function isPostgresContainerHealthy() {
  try {
    const output = execFileSync(
      'docker',
      ['inspect', '-f', '{{.State.Health.Status}}', 'sgu-homework-postgres'],
      { cwd: ROOT_DIR, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    ).trim();
    return output === 'healthy';
  } catch {
    return false;
  }
}

async function ensureDatabaseReady(pgPort, dbMode) {
  console.info(`[1/4] Проверка базы данных (режим DATABASE_MODE=${dbMode})...`);

  if (dbMode === 'pglite') {
    console.info('[1/4] Выбран встроенный режим PGlite с сохранением на диск (backend/.data/pglite).');
    return 'pglite';
  }

  const dockerOk = isDockerAvailable();

  if (dockerOk) {
    try {
      console.info('[1/4] Запуск контейнера PostgreSQL (docker compose up -d)...');
      runSync('docker', ['compose', 'up', '-d']);

      for (let attempt = 1; attempt <= 30; attempt += 1) {
        if (isPostgresContainerHealthy() && (await checkTcpPort('127.0.0.1', pgPort))) {
          console.info('[1/4] PostgreSQL 16 в Docker готов к работе.');
          return 'postgres';
        }
        await sleep(1500);
      }

      if (dbMode === 'postgres') {
        throw new Error('PostgreSQL в Docker не перешёл в состояние healthy за 45 секунд.');
      }
      console.warn('[1/4] Контейнер PostgreSQL не ответил вовремя — проверка локального порта.');
    } catch (error) {
      if (dbMode === 'postgres') {
        throw error;
      }
      console.warn(
        `[1/4] Docker недоступен для запуска PostgreSQL (${error instanceof Error ? error.message : String(error)}).`,
      );
    }
  }

  const localPgAlive = await checkTcpPort('127.0.0.1', pgPort);
  if (localPgAlive) {
    console.info(`[1/4] Порт ${pgPort} отвечает — используется локальный PostgreSQL.`);
    return 'postgres';
  }

  if (dbMode === 'postgres') {
    throw new Error(
      `Режим DATABASE_MODE=postgres, но Docker не запущен и PostgreSQL на порту ${pgPort} не отвечает.\n` +
        'Запустите Docker Desktop, поднимите PostgreSQL 16 на порт 5432 или установите DATABASE_MODE=pglite.',
    );
  }

  console.info(
    `[1/4] Docker и PostgreSQL на порту ${pgPort} не обнаружены — автоматический запуск на встроенном PGlite (backend/.data/pglite).`,
  );
  return 'pglite';
}

function printBanner(apiPort, activeDbMode) {
  console.info('');
  console.info('============================================================================');
  console.info('  ИНФОРМАЦИОННАЯ СИСТЕМА ПРОВЕРКИ ДОМАШНЕГО ЗАДАНИЯ (УЭТК СГУ) ЗАПУЩЕНА');
  console.info('============================================================================');
  console.info(
    `  База данных:               ${activeDbMode === 'pglite' ? 'PGlite (локально в backend/.data/pglite)' : 'PostgreSQL 16'}`,
  );
  console.info(`  API Бэкенд:                http://localhost:${apiPort}`);
  console.info(`  Swagger / OpenAPI:         http://localhost:${apiPort}/docs`);
  console.info('  Портал преподавателя:      http://localhost:3000');
  console.info('  Приложение студента:       http://localhost:5173');
  console.info('----------------------------------------------------------------------------');
  console.info('  Учётные записи группы 25-КИС-1:');
  console.info('   - Администратор:          admin         / Admin123!');
  console.info('   - Куратор (преп.):        skorobogatova / Teacher123!  (Скоробогатова Л.Г.)');
  console.info('   - Студент (25-КИС-1):     delar         / Student123!  (Дронов Дмитрий Игоревич)');
  console.info('----------------------------------------------------------------------------');
  console.info('  Нажмите Ctrl+C для остановки всех сервисов.');
  console.info('============================================================================');
  console.info('');
}

async function main() {
  ensureEnvFile();
  const envFileVars = parseSimpleEnv(ENV_PATH);
  const pgPort = Number(process.env.POSTGRES_PORT || envFileVars.POSTGRES_PORT || 5432);
  const dbMode = (process.env.DATABASE_MODE || envFileVars.DATABASE_MODE || 'auto').toLowerCase();
  const apiPort = Number(process.env.PORT || envFileVars.PORT || 4000);
  const apiUrl =
    process.env.NEXT_PUBLIC_API_URL ||
    envFileVars.NEXT_PUBLIC_API_URL ||
    `http://localhost:${apiPort}`;

  const resolvedDbMode = await ensureDatabaseReady(pgPort, dbMode);

  const childEnv = {
    ...process.env,
    DATABASE_MODE: resolvedDbMode,
    PGLITE_DATA_DIR:
      process.env.PGLITE_DATA_DIR || envFileVars.PGLITE_DATA_DIR || '.data/pglite',
    NEXT_PUBLIC_API_URL: apiUrl,
    VITE_API_URL: process.env.VITE_API_URL || envFileVars.VITE_API_URL || apiUrl,
  };

  console.info('[2/4] Сборка общих типов (@sgu-homework/shared)...');
  runSync(NPM_CMD, ['run', 'build', '--workspace=shared'], { env: childEnv });

  console.info('[3/4] Применение миграций Drizzle...');
  runSync(NPM_CMD, ['run', 'db:migrate'], { env: childEnv });

  console.info('[4/4] Идемпотентное наполнение базы данных (seed)...');
  runSync(NPM_CMD, ['run', 'db:seed'], { env: childEnv });

  printBanner(apiPort, resolvedDbMode);

  const { result } = concurrently(
    [
      {
        command: `${NPM_CMD} run dev:backend`,
        name: 'API',
        prefixColor: 'blue',
        env: childEnv,
      },
      {
        command: `${NPM_CMD} run dev:web`,
        name: 'WEB',
        prefixColor: 'green',
        env: childEnv,
      },
      {
        command: `${NPM_CMD} run dev:mobile`,
        name: 'MOBILE',
        prefixColor: 'magenta',
        env: childEnv,
      },
    ],
    {
      cwd: ROOT_DIR,
      prefix: 'name',
      killOthersOn: ['failure'],
      restartTries: 0,
    },
  );

  await result;
}

main().catch((error) => {
  console.error('\n[ОШИБКА ЗАПУСКА MVP]', error instanceof Error ? error.message : error);
  process.exit(1);
});
