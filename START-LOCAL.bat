@echo off
cd /d "%~dp0"
where node >nul 2>&1 || (echo Install Node.js 22+ first & pause & exit /b 1)
node local.cjs --open
pause
