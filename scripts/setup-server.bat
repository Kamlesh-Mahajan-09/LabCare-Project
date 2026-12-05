@echo off
REM ============================================================
REM LabCare - Server setup (run once on the CENTRAL SERVER PC)
REM ============================================================
setlocal
cd /d "%~dp0..\backend"

echo === LabCare Server Setup ===
echo.

if not exist ".env" (
  echo Creating .env from .env.example ...
  copy ".env.example" ".env" >nul
  echo   Edit backend\.env and set a strong JWT_SECRET and your admin password.
) else (
  echo .env already exists - leaving it untouched.
)

echo.
echo Installing dependencies ...
call npm install
if errorlevel 1 goto :error

echo.
echo Initialising the database (creates an EMPTY database) ...
call node database\init.js
if errorlevel 1 goto :error

echo.
echo Setup complete. Start the server with:  scripts\start-server.bat
goto :eof

:error
echo.
echo Setup failed. Check that Node.js 18+ is installed and on PATH.
exit /b 1
