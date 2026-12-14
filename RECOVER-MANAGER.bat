@echo off
cd /d "%~dp0"
echo Stop START-LOCAL first. Only the LOCAL manager password will change.
choice /M "Back up local data and reset manager password"
if errorlevel 2 exit /b
node recover-manager.cjs
pause
