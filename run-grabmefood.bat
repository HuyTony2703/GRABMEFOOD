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

rem --- 1. Kiem tra Node / Java, thieu thi tu cai bang winget ---
set "NEED_NODE=0"
set "NEED_JAVA=0"
set "NODEMAJOR=0"
set "JAVAMAJOR=0"
where node >nul 2>nul || set "NEED_NODE=1"
where npm >nul 2>nul || set "NEED_NODE=1"
if "%NEED_NODE%"=="0" for /f "tokens=1 delims=." %%V in ('node -v') do set "NODEMAJOR=%%V"
set "NODEMAJOR=%NODEMAJOR:v=%"
if "%NEED_NODE%"=="0" if %NODEMAJOR% LSS 20 set "NEED_NODE=1"
where java >nul 2>nul || set "NEED_JAVA=1"
if "%NEED_JAVA%"=="0" for /f "tokens=2 delims==" %%M in ('java -XshowSettings:properties -version 2^>^&1 ^| findstr /C:"java.specification.version"') do set "JAVAMAJOR=%%M"
set "JAVAMAJOR=%JAVAMAJOR: =%"
if "%NEED_JAVA%"=="0" if %JAVAMAJOR% LSS 21 set "NEED_JAVA=1"

if "%NEED_NODE%%NEED_JAVA%"=="00" goto envok

where winget >nul 2>nul
if errorlevel 1 (
  echo [LOI] May thieu Node.js ^(v20+^) hoac Java 21 va khong co winget de tu cai.
  echo       Cai thu cong: https://nodejs.org  va  https://adoptium.net  roi chay lai.
  pause & exit /b 1
)
if "%NEED_NODE%"=="1" (
  echo Dang cai Node.js LTS ^(co the hien hop thoai xin quyen, hay chon Yes^)...
  winget install -e --id OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements
)
if "%NEED_JAVA%"=="1" (
  echo Dang cai Java JDK 21...
  winget install -e --id EclipseAdoptium.Temurin.21.JDK --silent --accept-package-agreements --accept-source-agreements
)
rem Nap lai PATH de dung ngay, khong can mo lai cua so
for /f "usebackq delims=" %%A in (`powershell -NoProfile -Command "[Environment]::GetEnvironmentVariable('Path','Machine')+';'+[Environment]::GetEnvironmentVariable('Path','User')"`) do set "PATH=%%A"
where node >nul 2>nul
if errorlevel 1 (
  echo [LOI] Cai Node.js chua thanh cong. Cai thu cong tai https://nodejs.org roi chay lai.
  pause & exit /b 1
)
where java >nul 2>nul
if errorlevel 1 (
  echo [LOI] Cai Java chua thanh cong. Cai thu cong tai https://adoptium.net roi chay lai.
  pause & exit /b 1
)
:envok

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
