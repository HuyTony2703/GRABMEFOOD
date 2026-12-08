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

rem --- 1. Kiem tra Node / npm / Java ---
where node >nul 2>nul
if errorlevel 1 (
  echo [LOI] Chua cai Node.js ^(can v20 tro len^). Tai tai https://nodejs.org roi chay lai.
  pause & exit /b 1
)
where npm >nul 2>nul
if errorlevel 1 (
  echo [LOI] Khong tim thay npm. Cai lai Node.js roi chay lai.
  pause & exit /b 1
)
where java >nul 2>nul
if errorlevel 1 (
  echo [LOI] Chua cai Java 21. Cai JDK 21 va dat vao PATH roi chay lai.
  pause & exit /b 1
)

rem --- 2. Giai phong cong 4173 / 8080 neu co tien trinh cu bi ket ---
for %%P in (4173 8080) do (
  for /f "tokens=5" %%I in ('netstat -ano ^| findstr /R /C:":%%P .*LISTENING"') do (
    echo Dong tien trinh cu dang chiem cong %%P ^(PID %%I^)...
    taskkill /F /PID %%I >nul 2>nul
  )
)

rem --- 3. Tu dong npm install neu thieu hoac chua day du ---
if not exist "%ROOT%frontend\node_modules\.bin\vite.cmd" (
  echo Dang cai thu vien frontend ^(npm install^), vui long cho...
  pushd "%ROOT%frontend"
  call npm install
  if errorlevel 1 (
    popd
    echo [LOI] npm install that bai. Kiem tra ket noi Internet roi chay lai.
    pause & exit /b 1
  )
  popd
)

echo   Supabase URL : %GMF_SUPABASE_URL%
echo   Backend      : %GMF_BACKEND_ORIGIN%
echo   Frontend     : %GMF_PUBLIC_SITE_ORIGIN%
echo ==================================================

start "GrabMeFood Backend (:8080)" cmd /k "cd /d "%ROOT%backend" && mvnw.cmd spring-boot:run"
start "GrabMeFood Frontend (:4173)" cmd /k "cd /d "%ROOT%frontend" && npm run dev"

rem --- 4. Doi frontend san sang (toi da ~120s) roi moi mo trinh duyet ---
echo Dang cho server khoi dong ^(lan dau Maven tai thu vien co the mat vai phut^)...
set /a TRIES=0
:wait
powershell -NoProfile -Command "try{(Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 '%GMF_PUBLIC_SITE_ORIGIN%/').StatusCode}catch{exit 1}" >nul 2>nul
if not errorlevel 1 goto ready
set /a TRIES+=1
if %TRIES% GEQ 60 goto ready
timeout /t 2 /nobreak >nul
goto wait

:ready
start "" "%GMF_PUBLIC_SITE_ORIGIN%/"
endlocal
