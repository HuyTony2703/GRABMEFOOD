@echo off
setlocal
chcp 65001 >nul

set "ROOT=%~dp0"
set "GMF_SUPABASE_URL=https://bdhavbwmxbttymerizvx.supabase.co"
set "GMF_SUPABASE_PUBLISHABLE_KEY=sb_publishable_B1qT3gpjRVdBf-jdlIcfPA_1ywc8FKR"
set "GMF_PUBLIC_SITE_ORIGIN=http://127.0.0.1:4173"
set "GMF_BACKEND_ORIGIN=http://127.0.0.1:8080"
set "PORT=4173"

echo ==================================================
echo   GrabMeFood - Starting Backend + Frontend
echo ==================================================
echo   Supabase URL : %GMF_SUPABASE_URL%
echo   Backend      : %GMF_BACKEND_ORIGIN%
echo   Frontend     : %GMF_PUBLIC_SITE_ORIGIN%
echo ==================================================
echo.

start "GrabMeFood Backend (:8080)" cmd /k "cd /d "%ROOT%backend" && mvnw.cmd spring-boot:run"
start "GrabMeFood Frontend (:4173)" cmd /k "cd /d "%ROOT%frontend" && npm run dev"

echo Dang khoi dong server, se tu mo trinh duyet sau 4 giay...
timeout /t 4 /nobreak >nul
start "" "%GMF_PUBLIC_SITE_ORIGIN%/"

endlocal
