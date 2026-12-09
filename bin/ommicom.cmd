@echo off
rem Start Ommicom Mail: the website, editor and REST API in one PHP process. No Node, no database, no internet.
rem   bin\ommicom            http://127.0.0.1:8000
rem   set PORT=9000 && bin\ommicom
rem Uses runtime\php.exe when the download includes it (the "portable" archive), otherwise PHP 8.3+ from PATH.
setlocal
cd /d "%~dp0.."

set "PHP=php"
if exist runtime\php.exe set "PHP=runtime\php.exe"
if "%PHP%"=="php" (
    where php >nul 2>nul || (echo PHP 8.3+ is required, or download ommicom-mail-windows-x64.zip, which includes it. & pause & exit /b 1)
)

if "%PORT%"=="" set PORT=8000
if "%HOST%"=="" set HOST=127.0.0.1

rem OPcache keeps compiled PHP in memory: about 6x faster and half the RAM.
set "OPCACHE=-d opcache.enable_cli=1 -d opcache.validate_timestamps=0 -d opcache.memory_consumption=32"
"%PHP%" -m 2>nul | findstr /c:"Zend OPcache" >nul || (
    "%PHP%" -d zend_extension=opcache -m 2>nul | findstr /c:"Zend OPcache" >nul && set "OPCACHE=-d zend_extension=opcache %OPCACHE%"
)

rem Writable folders Laravel needs. Archives may drop empty folders, so create them every time.
for %%d in (app logs framework\cache framework\views framework\sessions) do if not exist apps\api\storage\%%d mkdir apps\api\storage\%%d
if not exist apps\api\bootstrap\cache mkdir apps\api\bootstrap\cache

if not exist apps\api\.env (
    copy apps\api\.env.example apps\api\.env >nul
    "%PHP%" apps\api\artisan key:generate --force --quiet
)

for %%t in (config:cache route:cache event:cache) do "%PHP%" apps\api\artisan %%t --quiet

echo Ommicom Mail is running at http://%HOST%:%PORT%  (Ctrl+C to stop)
start "" http://%HOST%:%PORT%
"%PHP%" -d memory_limit=96M %OPCACHE% -S %HOST%:%PORT% -t apps\api\public apps\api\server.php
