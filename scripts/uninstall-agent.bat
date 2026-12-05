@echo off
REM ============================================================
REM LabCare - Stop and remove the automatic agent startup
REM ============================================================
setlocal
echo Stopping and removing the LabCare Agent scheduled task ...
schtasks /End  /TN "LabCare Agent" >nul 2>nul
schtasks /Delete /TN "LabCare Agent" /F
if errorlevel 1 (
  echo Note: no scheduled task named "LabCare Agent" was found (already removed?).
) else (
  echo The LabCare Agent will no longer start automatically.
)
endlocal