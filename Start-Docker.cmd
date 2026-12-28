@echo off
setlocal
cd /d "%~dp0"
echo Dang mo Docker Desktop...
docker info >nul 2>&1
if errorlevel 1 (
    docker desktop start --timeout 120
    if errorlevel 1 goto failed
)
echo Dang khoi dong Soundwave. Lan dau co the mat vai phut...
docker compose up -d --build --wait --wait-timeout 240
if errorlevel 1 goto failed
echo Soundwave da san sang tai http://localhost:5180/
start "" "http://localhost:5180/"
exit /b 0

:failed
echo Khong mo duoc Soundwave. Kiem tra Docker Desktop, cong 5180 va database\seed_media\audio.
docker compose logs --tail 15 backend
pause
exit /b 1
