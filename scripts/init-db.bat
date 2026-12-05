@echo off
REM ============================================================
REM LabCare - Initialise / re-initialise the database (empty)
REM ============================================================
setlocal
cd /d "%~dp0..\backend"
echo === Initialising LabCare database ===
call node database\init.js
echo.
echo The monitoring tables are intentionally EMPTY (TOTAL COMPUTERS = 0).
endlocal
