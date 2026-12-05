# ============================================================
# LabCare Agent - README
# ============================================================

## What it is
A Windows C++ monitoring agent. Installed on each authorized lab PC, it collects
REAL software, hardware and network information from that machine and sends ONE
report to the LabCare Central Server. It performs monitoring only: it does not
keylog, record the screen, read personal files, or execute remote commands.

## Scan behaviour (exactly one scan per Windows startup)
- The agent is registered with Task Scheduler using a single **ONSTART** trigger
  (no repetition interval).
- On every run it computes a **boot-session ID** from the real Windows boot time
  (system time minus GetTickCount64 uptime).
- If state/state.json shows this boot session already produced a report, it exits
  immediately - no duplicate scans, even if the installation trigger and the
  startup trigger fire in the same boot session.
- Otherwise it scans ONCE, saves the completed report in state/queue/, and tries
  to upload it. On success the local copy is deleted; on failure it is kept and
  the SAME report is retried on the next run (never re-scanned).
- There are no heartbeats, no intervals, no continuous monitoring. The agent
  runs and exits.

## Build (Windows)

### Easiest - build script
    scripts\build-agent.bat
Builds the exe and copies it to backend\uploads\LabCareAgent.exe so the
dashboard "Download Agent" button can serve it.

### Option A - MSVC + CMake
    cd agent
    cmake -S . -B build -A x64
    cmake --build build --config Release
    :: binary: build\Release\LabCareAgent.exe

### Option B - MinGW-w64 (GCC 9 or newer)
    cd agent
    mingw32-make
    :: binary: agent\LabCareAgent.exe

Both produce a single executable (C++17) linked against only Windows system
libraries (winhttp, pdh, iphlpapi, ws2_32, setupapi, psapi, user32, advapi32).

### Compile check on Linux
    cd agent
    make
Linux builds a stub that only proves the code compiles; the real collectors
run on Windows only.

After building by hand, copy the exe to backend\uploads\LabCareAgent.exe.

## Configure
1. Copy config/config.example.json to config.json (next to the .exe).
2. Edit it:
   {
     "pcId": "LAB-PC-01",
     "primaryServerUrl": "https://labcare-backend.onrender.com",
     "backupServerUrl": "",
     "agentToken": "<one-time token from the dashboard>",
     "requestTimeoutMs": 8000,
     "logFile": "logs/agent.log",
     "stateDir": "state"
   }
   - pcId MUST match a PC registered in the dashboard (Computers -> Add Computer).
   - primaryServerUrl: use HTTPS for a deployed server; http://<LAN-IP>:8080
     works for local LAN testing.
   - backupServerUrl is optional (used only if the primary is unreachable).
   - The agentToken is generated once during PC registration and stored hashed
     on the server. It can be revoked by deactivating the computer.
3. Never put dashboard passwords in this file - only the per-PC agent token.

## Install / start with Windows
Run as Administrator on the lab PC:
    scripts\install-agent-service.bat
This creates the Task Scheduler job "LabCare Agent" (ONSTART, SYSTEM, no
repetition) and locks the state folder down with icacls (SYSTEM + Administrators
only), protecting pending reports and the agent token from other local users.

Uninstall:
    scripts\uninstall-agent.bat
(the state folder and logs can then be deleted manually)

## Verify a scan worked
    type logs\agent.log      (or: Get-Content logs\agent.log)
Expected lines:
    LabCare Agent started (one-shot mode, version 1.0.0)
    Scan complete, report saved locally: LAB-PC-01_<bootId>
    Report delivered to server: https://...
If the server was unreachable you will instead see "Report kept in queue and
will be retried on next run" - the next reboot (or a manual
`schtasks /Run /TN "LabCare Agent"`) re-sends the SAME report without re-scanning.

## Files the agent creates on the lab PC
    config.json        configuration (contains the agent token - protect it)
    logs\agent.log     plain-text activity log (no sensitive data)
    state\state.json   bootId + last status (prevents duplicate scans)
    state\queue\*.json completed reports waiting for the server
