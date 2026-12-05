cd /d "C:\Users\Kamlesh Mahajan\Downloads\LabCareTest"
(
echo @echo off
echo cd /d "%%~dp0"
echo LabCareAgent.exe --force
) > run-agent.bat
