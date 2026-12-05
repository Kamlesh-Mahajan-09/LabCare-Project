@echo off
REM ============================================================
REM LabCare - Register the agent to run ONCE at every Windows start
REM Run this ONCE on each lab PC (as Administrator).
REM
REM /SC ONSTART creates a single AT SYSTEM STARTUP trigger.
REM There is NO repetition interval: the agent scans once per boot
REM and exits by itself (one scan per boot, no continuous polling).
REM ============================================================
setlocal
set AGENT_DIR=%~dp0..\agent
set AGENT_EXE=%AGENT_DIR%\LabCareAgent.exe
set AGENT_CFG=%AGENT_DIR%\config.json

if not exist "%AGENT_EXE%" (
  echo ERROR: %AGENT_EXE% not found. Build the agent first ^(scripts\build-agent.bat^).
  exit /b 1
)
if not exist "%AGENT_CFG%" (
  echo ERROR: %AGENT_CFG% not found. Copy config\config.example.json to config.json and edit it.
  exit /b 1
)

echo Creating scheduled task "LabCare Agent" (trigger: at system startup, no repetition) ...
schtasks /Create /TN "LabCare Agent" /TR "\"%AGENT_EXE%\" -c \"%AGENT_CFG%\"" /SC ONSTART /RU SYSTEM /RL HIGHEST /F
if errorlevel 1 (
  echo.
  echo Could not create the scheduled task. Re-run this script as Administrator.
  exit /b 1
)

REM Protect the local state + report queue: only SYSTEM and Administrators
REM may read it (it holds pending reports and the agent token).
set STATE_DIR=%AGENT_DIR%\state
if not exist "%STATE_DIR%" mkdir "%STATE_DIR%"
icacls "%STATE_DIR%" /inheritance:r /grant:r "SYSTEM:(OI)(CI)F" "Administrators:(OI)(CI)F" >nul 2>nul

echo.
echo Done. The LabCare Agent will start once at every Windows startup,
echo perform ONE scan and exit. It never polls or repeats while the PC is on.
echo To run one scan now without rebooting:  schtasks /Run /TN "LabCare Agent"
endlocal
