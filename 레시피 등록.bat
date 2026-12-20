@echo off
chcp 65001 >nul
rem Recipe importer launcher (ASCII + CRLF on purpose: cmd misreads UTF-8/LF batch files)
cd /d "%~dp0tools\importer" || (echo [ERROR] tools\importer folder not found. & pause & exit /b 1)
where node >nul 2>nul || (echo [ERROR] Node.js is not installed. Get it from https://nodejs.org & pause & exit /b 1)
if not exist node_modules (
  echo Installing required files, first run only...
  call npm install --no-fund --no-audit || (echo [ERROR] npm install failed. & pause & exit /b 1)
)
start "" http://localhost:3939
node server.mjs
pause
