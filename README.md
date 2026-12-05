# LABCARE
### Real-Time Centralized Lab Computer Monitoring System

A real-world system that monitors **real Windows laboratory computers** at
**SWAMI VIVEKANAND COLLEGE OF ENGINEERING**.
Authors: **Kamlesh Mahajan**, **Hitesh Khandagare**.

A C++ Windows **Agent** runs on each authorized lab PC and performs **ONE scan per
Windows startup**, sending ONE real report (software, hardware, network) over
HTTPS to a central **Node.js server**, which stores it in **SQLite** and serves a
professional **web admin dashboard** with faults, maintenance, physical
inspections and reports.

```
REAL WINDOWS PC  →  LabCare C++ AGENT  (one scan per boot, no polling)
        →  HTTPS  →  CENTRAL SERVER (Node.js + Express, Render)
        →  REST API + SQLite DATABASE
        →  LABCARE WEB DASHBOARD (Vercel or same server)
        →  Monitoring · Faults · Maintenance · QR Inspection · Reports
```

> **No demo data. No fake PCs. No random values. No heartbeats.**
> On a fresh install **TOTAL COMPUTERS = 0**. A computer only appears after a
> real authorized agent delivers a scan report.

---

## Table of contents
1. [Implemented features](#implemented-features)
2. [Architecture](#architecture)
3. [Technology stack](#technology-stack)
4. [Prerequisites](#prerequisites)
5. [Folder structure](#folder-structure)
6. [Local installation (step by step)](#local-installation-step-by-step)
7. [Environment configuration](#environment-configuration)
8. [Database initialization](#database-initialization)
9. [First administrator setup](#first-administrator-setup)
10. [Starting the backend](#starting-the-backend)
11. [Opening the website](#opening-the-website)
12. [Building the Windows agent](#building-the-windows-agent)
13. [Publishing the agent (Download Agent button)](#building-the-agent-package)
14. [Configuring the server URL](#configuring-the-server-url)
15. [Installing the agent on a lab PC](#installing-the-agent-on-a-lab-pc)
16. [How startup scanning works](#how-startup-scanning-works)
17. [How local report storage works](#how-local-report-storage-works)
18. [How fault detection works](#how-fault-detection-works)
19. [How the health score works](#how-the-health-score-works)
20. [How QR inspection works](#how-qr-inspection-works)
21. [How offline inspection works](#how-offline-inspection-works)
22. [Backup server configuration](#backup-server-configuration)
23. [Database backups & restore](#database-backups--restore)
24. [Deployment: Vercel (frontend) + Render (backend)](#deployment)
25. [Troubleshooting](#troubleshooting)
26. [Known limitations](#known-limitations)
27. [How to test the project](#how-to-test-the-project)

---

## Implemented features
- Real C++ Windows agent (PDH CPU counter, GlobalMemoryStatusEx, GetDiskFreeSpaceEx,
  device enumeration via SetupDi, WinHTTP with HTTPS support)
- **Exactly one scan per Windows boot** with a real boot-session ID and duplicate protection
- Disk-based offline report queue (`state/queue/`, ACL-protected) with idempotent retries
- Node.js + Express API with JWT sessions, 3 roles (SUPER_ADMIN / LAB_ADMIN / TECHNICIAN)
- Per-PC agent tokens (SHA-256 hashed on the server, revocable)
- Rule-based fault detection from real scan values with duplicate prevention
- Documented 0–100 health score
- QR code per computer → mobile physical inspection page
- Offline inspection (service worker + IndexedDB) with idempotent sync
- Maintenance records + scheduled reminders
- CSV / printable-PDF exports from real rows
- SQLite backup (`.backup()` API) and guarded restore
- Primary/backup server URL support in the agent; SERVER_ROLE on the backend

## Architecture
| Layer | Component | Responsibility |
|-------|-----------|----------------|
| 1 | **LabCare Agent (C++)** | One real scan per boot; POST one report |
| 2 | **REST API (Express)** | Authenticate agents/users, validate, store, serve reads |
| 3 | **Database (SQLite)** | computers, agents, scan_reports, health tables, faults, maintenance, inspections, audit, settings |
| 4 | **Services** | Threshold faults, health score, de-duplication, backups |
| 5 | **Web Dashboard (HTML/CSS/JS)** | Admin UI rendering only real data |

See `docs/architecture.md` and `docs/api.md`.

## Technology stack
- **Frontend:** HTML5, CSS3, vanilla JavaScript (+ service worker, IndexedDB)
- **Backend:** Node.js 18+, Express 4, better-sqlite3, jsonwebtoken, bcryptjs, qrcode
- **Database:** SQLite (WAL mode)
- **Agent:** C++17, Win32 APIs only (PDH, WinHTTP, SetupDi) — builds with MSVC or MinGW-w64
- **Startup automation:** Windows Task Scheduler (single ONSTART trigger, no repetition)

## Prerequisites
- Windows 10/11 (for the agent) — Visual Studio Build Tools 2022 **with the
  "Desktop development with C++" workload**, or MinGW-w64
- Node.js 18+ (server + tests)
- A free Render account and a free Vercel account (for deployment)

## Folder structure
```
LabCare/
├── README.md                  ← this file
├── frontend/                  dashboard + login + mobile inspection page
│   ├── index.html  login.html  dashboard.html  inspect.html
│   ├── sw.js                  service worker (offline inspection)
│   ├── css/  js/
├── backend/                   Node.js + Express + SQLite central server
│   ├── server.js  package.json  .env.example
│   ├── config/ routes/ controllers/ services/ middleware/
│   ├── database/  schema.sql, init.js, database.js, default-settings.js, backup-cli.js, backups/
│   ├── uploads/               LabCareAgent.exe is served from here (Download Agent button)
│   └── test/e2e-test.js       automated end-to-end test
├── agent/                     C++ Windows agent
│   ├── src/ (main.cpp + collectors + API client)  CMakeLists.txt  Makefile
│   ├── config/config.example.json
│   └── (build output is copied to backend/uploads/LabCareAgent.exe)
├── scripts/                   .bat helpers (Windows)
└── docs/                      architecture, api, installation, network, troubleshooting
```

## Local installation (step by step)
All commands are run in **Command Prompt on Windows** unless stated otherwise.

```bat
:: 1. Get Node.js 18+ and Git, then:
cd LabCare\backend
npm install

:: 2. Configure
copy .env.example .env
notepad .env        :: set JWT_SECRET to a long random string

:: 3. Initialise the (empty) database
npm run init
```

## Environment configuration
Edit `backend/.env` (see `.env.example` for the full annotated list):
- `JWT_SECRET` — long random string (required for real deployment)
- `DB_FILE` — path of the SQLite file; on Render use the mounted disk path
- `DEFAULT_ADMIN_USERNAME` / `DEFAULT_ADMIN_PASSWORD` / `DEFAULT_ADMIN_NAME` —
  used ONLY when the users table is empty; change the password after first login
- `PUBLIC_BASE_URL` — public URL used inside QR codes
- `SERVER_ROLE` / `PEER_SERVER_URL` — primary/backup configuration

## Database initialization
```
cd backend
npm run init
```
Prints the row counts of every monitoring table — all zeros on a fresh install.
The schema is applied with `CREATE TABLE IF NOT EXISTS` on every server start,
so upgrading never loses real records.

## First administrator setup
1. Start the server once (below). The first Super Admin is created from `.env`
   values and is flagged `must_change_password`.
2. Open the site, log in with those `.env` credentials, and change the password
   (or create your real admin account under **Users** and delete the default).
3. Create Lab Admin / Technician accounts from **Users**. Passwords are stored
   as bcrypt hashes. No production credentials are hardcoded anywhere.

## Starting the backend
```
cd backend
npm start
:: or on Windows:  scripts\start-server.bat   (also runs npm install if needed)
```

## Opening the website
- Local: <http://localhost:8080> (the backend serves the frontend)
- LAN: <http://<SERVER-LAN-IP>:8080>
- Deployed: your Vercel URL (frontend) + Render URL (backend) — see [Deployment](#deployment)

## Building the Windows agent
Run this on a Windows PC with Visual Studio Build Tools (C++) or MinGW-w64
(GCC 9 or newer):
```
scripts\build-agent.bat
```
The script builds `LabCareAgent.exe` and copies it to
`backend\uploads\LabCareAgent.exe`. You can also build by hand:
```
:: Option A - Visual Studio Build Tools + CMake
cd agent
cmake -S . -B build -A x64
cmake --build build --config Release
:: binary: agent\build\Release\LabCareAgent.exe

:: Option B - MinGW-w64
cd agent
mingw32-make
:: binary: agent\LabCareAgent.exe
```
If you build by hand, copy the exe into `backend\uploads\` yourself.

## Publishing the agent (Download Agent button) {#building-the-agent-package}
The server sends `backend\uploads\LabCareAgent.exe` to signed-in
SUPER_ADMIN and LAB_ADMIN users:

- **Dashboard top bar:** the blue **Download Agent** button.
- **Settings page:** the **Windows Agent** panel shows READY once the file exists.
- **Direct route:** `GET /api/agent-download` (needs the login token).

If the file is missing the API returns a 404 with instructions - nothing is
faked. The exe contains NO passwords or secrets (each PC gets its own token in
`config.json`). The `uploads` folder is not served as static content, so the
file can only be downloaded through the protected route.

## Configuring the server URL
- **Local LAN:** in the agent `config.json` set
  `"primaryServerUrl": "http://<SERVER-LAN-IP>:8080"`.
- **Deployed (HTTPS):** `"primaryServerUrl": "https://<your-backend>.onrender.com"`.
- The agent supports both `http://` and `https://` (WinHTTP secure flag).

## Installing the agent on a lab PC
An administrator runs the installer steps **once per computer** (there is no
network-wide silent deployment unless you add one yourself, e.g. via domain
GPO/PSExec — out of scope):

1. On the lab PC open the dashboard and click **Download Agent**
   (no pendrive needed). Save `LabCareAgent.exe` in a folder such as `C:\LabCare\agent`.
2. In the dashboard: **Computers → Add Computer** → copy the one-time agent token.
3. Next to the exe create `config.json` from `agent\config\config.example.json`
   and edit it (pcId, server URL, token).
4. Run as Administrator: `scripts\install-agent-service.bat`
   (creates the startup task and locks `state\` down with `icacls`).
5. Reboot — or run one scan immediately:
   `schtasks /Run /TN "LabCare Agent"`
6. Verify: `type C:\LabCare\logs\agent.log` and check the dashboard.

If the primary server is unreachable, download the agent from the **backup
server** (see below) - it serves its own copy from `backend\uploads`.

## How startup scanning works
- The scheduled task has a single **ONSTART** trigger — no repetition interval.
- Each run computes a **boot-session ID** from the real boot time
  (system clock minus `GetTickCount64` uptime) and stores it in `state\state.json`.
- If that boot session already produced a report, the agent exits immediately
  (this also prevents duplicates when the installation scan and the startup
  trigger happen in the same boot session).
- One reboot = exactly one new scan. While the PC stays on, the agent does
  nothing. No heartbeats, no 5-second polling, no periodic triggers.
- The report carries both `scannedAt` (collection time) and the server records
  `received_at` (delivery time) — delivery retries never fabricate new scans.

## How local report storage works
- The completed report is written to `state\queue\<reportId>.json` **before**
  the upload is attempted, so a crash or power loss can never lose it.
- On success the file is deleted. On failure it stays; the next run re-sends
  the **same** report first (pending files survive restarts).
- `state\` is ACL-restricted to SYSTEM + Administrators by the install script.
- The server-side `UNIQUE(report_id)` constraint makes duplicate delivery harmless:
  a retry returns `{ ok: true, duplicate: true }` and inserts nothing.

## How fault detection works
All rules use **only real scan values** with admin-configurable thresholds
(Settings page). At each stored scan:

| Rule | Condition | Severity |
|------|-----------|----------|
| HIGH_CPU_USAGE | CPU % ≥ warning (75) / critical (90) | WARNING / CRITICAL |
| HIGH_RAM_USAGE | RAM % ≥ warning (75) / critical (90) | WARNING / CRITICAL |
| LOW_DISK_SPACE | Disk % ≥ warning (80) / critical (90) | WARNING / CRITICAL |
| NETWORK_ISSUE | adapter not connected at scan time | CRITICAL |
| INTERNET_DISCONNECTED | adapter connected, no internet | WARNING |
| KEYBOARD/MOUSE/MONITOR_NOT_DETECTED | Windows did not recognize the device | WARNING |

- A missing/unsupported metric never creates a fault.
- The same unresolved fault is **updated** (last_detected + occurrence count),
  not duplicated. When the condition clears it becomes RECOVERED; a later
  recurrence opens a NEW fault row (history preserved).
- One instantaneous high CPU reading is recorded as such ("at scan time") —
  it is not claimed to be a persistent problem.
- Fault lifecycle: OPEN → IN_PROGRESS → RECOVERED / RESOLVED → CLOSED.

## How the health score works
Start at 100, then subtract penalties from the latest real scan:
CPU/RAM/Disk pressure (−7 warning, −15 mid, −30 critical each), adapter
disconnected −20, no internet −8, keyboard/mouse not detected −10 each, no
monitor −10, each open CRITICAL fault −15, each open WARNING fault −7.
Clamped to 0–100. **If no scan exists the score is empty — never faked.**
The same rules are in `backend/services/health.service.js` and are visible in
the computer details page.

## How QR inspection works
1. Computers page → **QR** button → print the label and stick it on the PC.
2. The QR encodes `<public URL>/inspect.html?pc=<PC_ID>` — no secrets.
3. Scanning with a phone opens the inspection form, which **requires a normal
   LabCare login** (`/api/inspections/by-qr/:pcId` is authenticated).
4. The authorized inspector records keyboard, mouse, monitor, network, power,
   physical damage, observations, notes and an overall result
   (Working / Not Working / Needs Attention / Not Checked).
5. Every submission stores the computer, inspector, timestamp, result and remarks.
   The software records **human observations only** — it never claims to have
   physically tested a device.

## How offline inspection works
- `sw.js` caches the inspection page shell after the first visit, so it opens
  without a network later (a first-ever visit still needs connectivity — the
  service worker cannot cache what it has never seen).
- When the server is unreachable, the report is stored in **IndexedDB** with a
  unique `clientRef` (UUID) and a "pending sync" banner is shown.
- The timestamp is preserved; sync retries automatically (page load or the
  browser `online` event). The server's UNIQUE constraint on `clientRef`
  prevents duplicates. Pending reports survive closing the browser or a
  device restart (subject to normal browser storage rules).

## Backup server configuration
Simple, honest primary/backup design:
- **Primary:** the main backend (Render). **Backup:** a second backend instance
  with its own database (Render persistent disk). The agent tries the primary
  URL first and fails over to `backupServerUrl` per request.
- Each instance validates, stores and de-duplicates independently; there is
  **no automatic replication** — if the primary was down and a report landed on
  the backup, that report exists only on the backup until you restore from its
  backup file or re-configure agents. `SERVER_ROLE` and `PEER_SERVER_URL` record
  the roles; the authoritative store is whichever instance holds the newest
  complete data (compare "Last scan" on both dashboards). This limitation is
  deliberate and documented rather than a fake "auto-replication" claim.
- Both instances can serve the agent (put LabCareAgent.exe in each `backend\uploads`), so the
  backup can distribute the installer when the primary is down.

## Database backups & restore
```
cd backend
npm run backup          :: create a backup into database\backups\
npm run backup list     :: list backups
```
Backups use the better-sqlite3 `.backup()` API — a consistent copy even while
the server is writing. In the dashboard (Settings → SUPER_ADMIN) you can create
and restore backups; restore always creates a safety backup of the current DB
first and requires explicit confirmation. Backup files live outside web-served
folders and are never publicly downloadable.

## Deployment
### Backend on Render (with database persistence)
1. Push this project to GitHub.
2. Render → New → **Web Service** → select the repo.
3. Settings: Root directory `backend`, Build command `npm install`,
   Start command `npm start`.
4. Add a **Persistent Disk** mounted at `/var/data` (this is essential —
   without it Render's filesystem is ephemeral and SQLite data is lost on
   every deploy/restart).
5. Environment variables:
   - `DATABASE_PATH=/var/data/labcare.db` (Render sets `DATABASE_URL` for
     disks; the server uses `DB_FILE`, so set `DB_FILE=/var/data/labcare.db`)
   - `JWT_SECRET=<long random string>`
   - `DEFAULT_ADMIN_USERNAME` / `DEFAULT_ADMIN_PASSWORD` / `DEFAULT_ADMIN_NAME`
   - `PUBLIC_BASE_URL=https://<your-backend>.onrender.com`
   - `SERVER_ROLE=PRIMARY`
6. Verify `https://<backend>/api/ping` returns `{"ok":true}`.

### Frontend on Vercel
1. Vercel → New Project → the same repo.
2. Root directory: `frontend` (it is a static site — no build step).
3. Add `vercel.json` (included) so `inspect.html`, `sw.js` and the JS files are
   served correctly from the static root.
4. Set the backend URL for the browser: add a rewrite or set
   `window.LABCARE_API_BASE = "https://<your-backend>.onrender.com"` — the
   frontend's `js/api.js` reads `window.LABCARE_API_BASE`, so define it before
   `api.js` loads. For the simplest setup, use the backend URL directly (it
   serves the same frontend, and CORS is enabled).
5. Agents and QR codes must use the **Render HTTPS URL**, which works from any
   internet connection — different lab PCs on different networks all reach the
   same central server.

### CORS
The backend enables CORS for all origins (API + static frontend on Vercel).
For stricter setups, restrict the CORS origin to your Vercel domain.

## Troubleshooting
| Problem | Fix |
|---------|-----|
| `npm install` fails on better-sqlite3 | Install Visual Studio Build Tools 2022 (C++ workload) or use Node 18/20 LTS |
| Agent log shows `Authentication failed` | pcId not registered or wrong agentToken; regenerate the token by re-adding the computer |
| Agent log shows `Report kept in queue` | Server unreachable; check the URL and internet; the same report is retried next run |
| Two scans after one boot | You ran the task manually after the startup run — this is expected only if state was cleared; check `state\state.json` |
| Dashboard empty after agent ran | Check the agent log for delivery status and that the pcId matches a registered computer |
| QR page says login required | Normal — QR codes identify only; log in with a LabCare account |
| Render DB resets after deploy | Persistent disk not mounted, or DB_FILE not pointed at `/var/data/...` |
| Restore asks to restart | The restore replaced the DB file; restart the backend to reopen it |

## Known limitations
- CPU is a single reading at scan time (PDH is primed once; this is a snapshot,
  not a sustained load measurement).
- SMART status and CPU temperature are **not collected** (not reliably available
  via the used APIs on typical lab hardware); the schema tolerates their absence.
- "CONNECTED" for keyboard/mouse/monitor means *Windows recognizes the device*,
  never *the physical device works* — use Physical Inspection.
- No automatic cross-server replication (see Backup server configuration).
- No network-wide silent agent deployment; each PC needs one manual install.
- Offline inspection depends on the browser keeping IndexedDB data.
- The default admin password from `.env` must be changed at first login
  (`must_change_password` is set, and the UI warns).

## How to test the project
**Automated (any OS):**
```
cd backend
npm install
node test/e2e-test.js
```
26 checks run against a fresh temporary database (empty-state, roles/authorization,
agent token rejection, duplicate report rejection, real-value faults, QR lookup,
inspection idempotency, exports, backup/restore, validation). It prints
`RESULT: 26 passed, 0 failed` and cleans up after itself.

**On a real Windows PC (not tested in development — verify these yourself):**
1. Build the agent (above) and run `scripts\build-agent.bat`.
2. Start the backend, register `LAB-PC-01`, configure the agent, install the task.
3. Reboot: check `logs\agent.log` shows exactly ONE scan and the dashboard shows
   real values.
4. Leave the PC on for 10 minutes: confirm NO new scans, no heartbeats, no network
   chatter (the agent has exited).
5. Reboot again: exactly one new scan with a new boot ID.
6. Stop the backend, reboot the PC: the log shows the report saved as pending;
   restart the backend, reboot the PC again: the pending report is delivered
   (dashboard "Delivery: RETRY") and no duplicate rows appear.
7. Disconnect the network on a phone with the inspection page already loaded:
   submit an inspection (saved locally), restore the network, reload — it syncs.
