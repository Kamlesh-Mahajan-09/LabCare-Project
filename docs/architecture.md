# LabCare - Architecture

## Layer diagram

```
                 REAL WINDOWS PC  (LAB-PC-01 … LAB-PC-N)
                        │
                 LABCARE C++ AGENT
        (system_monitor, software_monitor, hardware_monitor,
         network_monitor, device_monitor, api_client)
        collects REAL software / hardware / network data
                        │
                        ▼
                  LOCAL LAN / WIFI          (no internet needed)
        ┌───────────────┼────────────────┐
        ▼               ▼                ▼
     PC-01           PC-02            PC-03   … (each runs one agent)
        └───────────────┼────────────────┘
                        ▼
                 CENTRAL SERVER  (Node.js + Express + SQLite)
        ┌───────────────┴────────────────┐
        │                                │
   REST API (routes/controllers)   SERVICES (fault, health, offline, backup, audit)
        │                                │
        └───────────────┬────────────────┘
                        ▼
                   SQLITE DATABASE
                        │
                        ▼
                LABCARE WEB DASHBOARD (Admin)
        Monitoring · Faults · Maintenance · Reports
```

## Request lifecycle (ONE report per Windows boot - no polling)

1. Windows starts the agent (Task Scheduler, ONSTART trigger, no repetition).
2. The agent computes a boot-session ID from the real boot time and checks its
   protected local state - if this boot session already produced a report, it exits.
3. Otherwise it collects REAL data once using Windows APIs and POSTs ONE complete
   report to `/api/agent/report`, authenticated by `X-Agent-PC-Id` + `X-Agent-Token`.
4. `health.service.processScan()` stores the report row (idempotent by `reportId`)
   plus software/hardware/network rows.
5. `fault.service.applyCondition()` creates/updates/recovers faults with de-duplication.
6. The health score is recomputed from the freshest real values and stored on `computers`.
7. If the server is unreachable, the completed report is kept in `state/queue/` and
   the SAME report is retried on a later run - never re-scanned.

## Backend modules

| Module | File(s) | Responsibility |
|--------|---------|----------------|
| Entry | `server.js` | Express app, static frontend, cron jobs, error handling |
| Config | `config/config.js` | Reads `.env` |
| Auth | `middleware/auth.js` | JWT session + role checks |
| Agent auth | `middleware/agentAuth.js` | Per-PC token hash verification |
| Validation | `middleware/validate.js` | Required fields + payload range checks |
| Fault | `services/fault.service.js` | De-duplication + recovery tracking |
| Health | `services/health.service.js` | Threshold evaluation + Health Score |
| Notification | `services/notification.service.js` | Real-event notifications |
| Audit | `services/audit.service.js` | Security-relevant action log |
| Backup | `services/backup.service.js` | Create / list / restore (safety-first) |

## Data model (SQLite)

- **roles** — SUPER_ADMIN, LAB_ADMIN, TECHNICIAN
- **users** — dashboard accounts (bcrypt hashes)
- **computers** — one row per registered PC (location, status, health score)
- **agents** — per-PC token hash, version, update status, last seen
- **software_health** — CPU/RAM/disk/OS/uptime/process samples
- **hardware_health** — keyboard/mouse/monitor/USB + device JSON
- **network_health** — adapter/IP/MAC/link/internet/latency/loss
- **health_logs** — per-PC event trail
- **faults** — type, severity, status, first/last detected, recovered_at, occurrence count
- **maintenance_records** — completed/work-in-progress maintenance
- **maintenance_schedule** — scheduled reminders
- **notifications** — generated from real events
- **audit_logs** — who did what, when, result
- **system_settings** — configurable thresholds/intervals
- **backups** — backup metadata

All monitoring tables start **empty**; rows only appear from real agents.
