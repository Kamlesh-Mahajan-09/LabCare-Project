@echo off
setlocal
cd /d "%~dp0..\agent"
set UPLOADS=%~dp0..\backend\uploads
set BUILT=

echo === Building LabCare Agent ===

where cmake >nul 2>nul
if errorlevel 1 goto :failed

echo Trying CMake with Visual Studio ...
if exist build rmdir /s /q build
cmake -S . -B build -A x64
if errorlevel 1 goto :failed
cmake --build build --config Release
if errorlevel 1 goto :failed
if exist "build\Release\LabCareAgent.exe" set BUILT=build\Release\LabCareAgent.exe
if defined BUILT goto :publish
goto :failed

:publish
if not exist "%UPLOADS%" mkdir "%UPLOADS%"
copy /Y "%BUILT%" "%UPLOADS%\LabCareAgent.exe" >nul
if errorlevel 1 goto :failed
echo.
echo Build succeeded: agent\%BUILT%
echo Copied to:       backend\uploads\LabCareAgent.exe
echo The dashboard "Download Agent" button is now ready.
pause
goto :done

:failed
echo.
echo Build failed. Please verify Visual Studio Build Tools path.
pause
endlocal
exit /b 1

:done
endlocal
