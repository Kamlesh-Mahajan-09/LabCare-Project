# LabCare - Installation Guide

## 0. Prerequisites
- Central server PC: Windows 10/11, Node.js 18+.
- Agent PCs: Windows 10/11 + a C++ compiler (Visual Studio Build Tools or MinGW-w64).
- All PCs on the same LAN / Wi-Fi.

## 1. Server installation
```bat
cd C:\LabCare\backend
copy .env.example .env
npm install
```
Edit `.env`:
- Set a strong `JWT_SECRET`.
- Optionally change `DEFAULT_ADMIN_PASSWORD`.
- Keep `HOST=0.0.0.0` so other PCs can connect.

## 2. Database initialisation
```bat
node database\init.js
```
Creates the schema and seeds only roles, default settings and one Super Admin.
Computers and monitoring data remain at **0**.

## 3. Start the server
```bat
npm start
```
Or double-click `scripts\start-server.bat`.
Open `http://localhost:8080` (server) / `http://<SERVER-LAN-IP>:8080` (others).

## 4. Firewall
```bat
netsh advfirewall firewall add rule name="LabCare Backend" dir=in action=allow protocol=TCP localport=8080
```

## 5. First login
Username `superadmin`, password from `.env` (default `Admin@123`).
The account is flagged to change password on first login.

## 6. Register a PC
Computers → **+ Register PC** → enter PC ID, name, location → copy the one-time
**agent token**.

## 7. Build the agent
```bat
cd C:\LabCare\agent
build-agent.bat
:: or
mkdir build && cd build
cmake .. -G "Visual Studio 17 2022" -A x64
cmake --build . --config Release
```

## 8. Configure the agent
```bat
copy config\config.example.json config.json
notepad config.json
```
Set `pcId`, `primaryServerUrl`, `backupServerUrl` (optional) and `agentToken`.

## 9. Run the agent
```bat
LabCareAgent.exe -c C:\LabCare\agent\config.json
```
It logs to `agent\logs\agent.log`. The PC appears ONLINE on the dashboard.

## 10. Autostart
`scripts\install-agent-service.bat` registers a Task Scheduler job at logon.
`scripts\uninstall-agent.bat` removes it.

## 11. Repeat for every PC
Use a unique `pcId` and token for each machine. All connect to the same server.

## 12. Verify
Follow the Testing Checklist in the root `README.md`.
