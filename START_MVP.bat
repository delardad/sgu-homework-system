@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo ============================================================================
echo   Учебный дневник: ДЗ и расписание (УЭТК СГУ) — Запуск локального MVP
echo   Режим БД: PostgreSQL 16 (Docker) или встроенный PGlite без Docker
echo ============================================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo [ОШИБКА] Node.js не найден в системе. Установите Node.js 20+ и повторите запуск.
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo [Подготовка] Установка зависимостей (npm install)...
    call npm.cmd install
    if errorlevel 1 (
        echo [ОШИБКА] Не удалось установить зависимости.
        pause
        exit /b 1
    )
)

call npm.cmd run dev:all
if errorlevel 1 (
    echo.
    echo [ОШИБКА] Не удалось запустить систему. Проверьте сообщения выше.
    pause
    exit /b 1
)

endlocal
