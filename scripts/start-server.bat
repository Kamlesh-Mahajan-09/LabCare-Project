@echo off
REM ============================================================
REM LabCare - Start the central server (listens on the LAN)
REM ============================================================
setlocal
cd /d "%~dp0..\backend"

if not exist "node_modules" (
  echo Dependencies are missing. Running npm install first ...
  call npm install
)

echo.
echo Starting LabCare Central Server ...
echo Dashboard: http://localhost:8080  (and http://THIS-PC-LAN-IP:8080)
echo Press Ctrl+C to stop.
echo.
call npm start
endlocal
