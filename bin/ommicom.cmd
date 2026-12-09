@echo off
rem Start Ommicom Mail: the website, editor and REST API in one PHP process. No Node, no database.
rem   bin\ommicom            http://127.0.0.1:8000
rem   set PORT=9000 && bin\ommicom
setlocal
cd /d "%~dp0.."

where php >nul 2>nul || (echo PHP 8.3+ is required: https://windows.php.net/download & exit /b 1)

if "%PORT%"=="" set PORT=8000
if "%HOST%"=="" set HOST=127.0.0.1

if not exist apps\api\.env (
    copy apps\api\.env.example apps\api\.env >nul
    php apps\api\artisan key:generate --force --quiet
)

echo Ommicom Mail is running at http://%HOST%:%PORT%  (Ctrl+C to stop)
start "" http://%HOST%:%PORT%
php -d memory_limit=96M -d opcache.enable_cli=1 -S %HOST%:%PORT% -t apps\api\public apps\api\public\index.php
