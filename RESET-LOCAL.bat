@echo off
cd /d "%~dp0"
echo Stop START-LOCAL first. Existing local data will be archived.
choice /M "Reset only the local test database"
if errorlevel 2 exit /b
node -e "const fs=require('fs'); if(fs.existsSync('.local.json'))fs.renameSync('.local.json','.local-backup-'+Date.now()+'.json')"
if errorlevel 1 (pause & exit /b 1)
call START-LOCAL.bat
