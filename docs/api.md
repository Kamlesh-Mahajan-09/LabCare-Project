# LabCare - API Reference

Base URL: `http://<SERVER-LAN-IP>:8080` (local) or `https://<your-backend>.onrender.com` (deployed)
All dashboard endpoints require `Authorization: Bearer <jwt>`.
All agent endpoints require `X-Agent-PC-Id: <pcId>` and `X-Agent-Token: <token>` headers.
Responses are JSON and always include `ok: true|false`.

## Auth
| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| POST | `/api/auth/login` | public | Returns JWT + user profile |
| POST | `/api/auth/logout` | any | Audit logout |
| GET  | `/api/auth/me` | any | Current user |
| POST | `/api/auth/change-password` | any | Change own password |

## Agent (no heartbeats - one report per Windows boot)
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/agent/register` | Bind agent, return latest version |
| POST | `/api/agent/report` | ONE complete scan report (idempotent by `reportId`) |

Agent report payload shape:
```json
{
  "reportId": "LAB-PC-01_2026-10-15_07-12-44",
  "bootId": "2026-10-15_07-12-44",
  "scannedAt": "2026-10-15 07:13:02",
  "agentVersion": "1.0.0",
  "software": { "cpu_usage": 37.4, "ram_usage": 51.2, "disk_usage": 63.0, "os_name": "Windows 11", "...": "..." },
  "hardware": { "keyboard_status": "CONNECTED", "mouse_status": "CONNECTED", "monitor_count": 1, "usb_count": 4, "devices": [] },
  "network":  { "connection_status": "CONNECTED", "ip_address": "192.168.1.42", "internet_status": "INTERNET ACCESSIBLE", "latency_ms": 12, "packet_loss": 0 }
}
```

Idempotency: if `reportId` was already stored the server answers
`200 { "ok": true, "duplicate": true }` and inserts nothing. This is what
makes offline retries safe - the agent re-sends the SAME report and the
server never stores it twice.

## Computers
| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| GET | `/api/computers` | any signed-in | List (filters: `lab`, `room`, `status`, `search`) |
| GET | `/api/computers/:id` | any signed-in | Detail incl. scans, faults, inspections |
| GET | `/api/computers/:id/history?hours=168` | any signed-in | Real time series |
| POST | `/api/computers` | SUPER_ADMIN | Register PC, returns one-time agent token |
| PATCH | `/api/computers/:id/deactivate` | SUPER_ADMIN | Deactivate PC + agent |

## Inspections
| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| GET | `/api/inspections` | any signed-in | List (filter: `computerId`) |
| GET | `/api/inspections/by-qr/:pcId` | any signed-in | Resolve a QR code to a PC record |
| POST | `/api/inspections` | SUPER_ADMIN, LAB_ADMIN, TECHNICIAN | Record one inspection (idempotent by `clientRef`) |

## QR codes
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/qr/:computerId` | PNG QR label (auth via bearer token or `?token=`) |

## Reports / export
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/reports/summary` | Totals from real rows |
| GET | `/api/reports/health` | Per-PC health rows |
| GET | `/api/reports/faults` | Fault rows (filters) |
| GET | `/api/reports/maintenance` | Maintenance rows |
| GET | `/api/reports/export?type=...` | Raw rows for CSV/PDF (types: `computers`, `faults`, `maintenance`, `inspections`, `scans`, `network`, `health`) |

## Settings & backups (SUPER_ADMIN)
| Method | Path | Description |
|--------|------|-------------|
| GET/PUT | `/api/settings` | Read/update thresholds |
| GET/POST | `/api/settings/backups` | List / create a backup (better-sqlite3 `.backup()`) |
| POST | `/api/settings/backups/:id/restore` | Restore (needs `confirm: true`; safety backup first) |

## Agent download
| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| GET | `/api/agent-download` | SUPER_ADMIN, LAB_ADMIN | Downloads `backend/uploads/LabCareAgent.exe` (404 with instructions if the file is missing) |
| GET | `/api/agent-download/check` | SUPER_ADMIN, LAB_ADMIN | `{ available, fileName, sizeBytes }` |

## Misc
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/ping` | Public reachability check |
| GET | `/api/dashboard/summary` | KPI totals + computer list |
| GET | `/api/dashboard/status` | Server/DB status, scan counts |
| GET | `/api/health-logs` | Event trail |
| GET | `/api/faults` | Fault list (filters) |
| GET/POST/PATCH | `/api/maintenance` | Maintenance records + schedule |
| GET | `/api/audit-logs` | SUPER_ADMIN only |
