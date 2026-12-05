-- ============================================================
-- LabCare - SQLite Database Schema
-- Smart Computer Laboratory Monitoring, Fault Detection & Maintenance
-- ============================================================
-- NOTE: This schema creates STRUCTURE ONLY. It inserts NO computers and
-- NO monitoring records. The system starts completely empty and populates
-- itself exclusively from real LabCare Agents running on real Windows PCs.
-- ============================================================

PRAGMA foreign_keys = ON;

-- ------------------------------------------------------------
-- ROLES
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS roles (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL UNIQUE,      -- SUPER_ADMIN | LAB_ADMIN | TECHNICIAN
  description TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ------------------------------------------------------------
-- USERS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  username             TEXT NOT NULL UNIQUE,
  password_hash        TEXT NOT NULL,
  full_name            TEXT,
  email                TEXT,
  role_id              INTEGER NOT NULL,
  status               TEXT NOT NULL DEFAULT 'ACTIVE',   -- ACTIVE | DISABLED
  must_change_password INTEGER NOT NULL DEFAULT 0,
  last_login           TEXT,
  created_at           TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at           TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (role_id) REFERENCES roles(id)
);

-- ------------------------------------------------------------
-- COMPUTERS  (one row per real registered Lab PC)
-- status is REPORT-based (the agent scans once per boot, it does not
-- send heartbeats, so the server never claims a PC is "live"):
--   REGISTERED  - added by an admin, no scan received yet
--   REPORTED    - at least one scan report received
--   DEACTIVATED - retired / disabled by an admin
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS computers (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  pc_id         TEXT NOT NULL UNIQUE,                    -- e.g. LAB-PC-01 (admin assigned)
  computer_name TEXT,                                    -- real Windows computer name
  building      TEXT,
  floor         TEXT,
  lab           TEXT,
  room          TEXT,
  location      TEXT,
  os_name       TEXT,
  os_version    TEXT,
  architecture  TEXT,
  status        TEXT NOT NULL DEFAULT 'REGISTERED',      -- REGISTERED | REPORTED | DEACTIVATED
  health_score  INTEGER,                                 -- 0-100 computed from real data
  health_status TEXT,                                    -- HEALTHY | WARNING | CRITICAL
  last_seen     TEXT,                                    -- time of the LAST SCAN RECEIVED
  is_active     INTEGER NOT NULL DEFAULT 1,
  registered_by INTEGER,
  registered_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (registered_by) REFERENCES users(id)
);

-- ------------------------------------------------------------
-- AGENTS  (authentication + version tracking for each PC agent)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS agents (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  computer_id      INTEGER NOT NULL,
  agent_token_hash TEXT NOT NULL,                        -- hashed, never plain
  agent_token_hint TEXT,                                 -- short non-secret hint for admins
  agent_version    TEXT,                                 -- reported by the real agent
  latest_version   TEXT,                                 -- configured by the server
  update_status    TEXT,                                 -- UP TO DATE | UPDATE REQUIRED | UNKNOWN
  install_date     TEXT,
  last_seen        TEXT,                                 -- last successful agent contact
  status           TEXT NOT NULL DEFAULT 'PENDING',      -- PENDING | ACTIVE | DISABLED
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (computer_id) REFERENCES computers(id) ON DELETE CASCADE
);

-- ------------------------------------------------------------
-- SCAN REPORTS  (one row per agent scan; idempotent by report_id)
-- The agent performs ONE scan per Windows boot session and uses a
-- stable reportId (pcId + bootId). Re-submitting the SAME report
-- (e.g. an offline retry) can NOT create a second row because of the
-- UNIQUE constraint below.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS scan_reports (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  report_id          TEXT NOT NULL UNIQUE,
  boot_id            TEXT,
  computer_id        INTEGER NOT NULL,
  agent_version      TEXT,
  scanned_at         TEXT,                               -- when the agent collected the data
  received_at        TEXT NOT NULL DEFAULT (datetime('now')),
  software_health_id INTEGER,
  hardware_health_id INTEGER,
  network_health_id  INTEGER,
  delivery           TEXT,                               -- DIRECT | RETRY
  payload_json       TEXT,
  FOREIGN KEY (computer_id) REFERENCES computers(id) ON DELETE CASCADE
);

-- ------------------------------------------------------------
-- SOFTWARE HEALTH  (CPU / RAM / Disk / OS / uptime per scan)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS software_health (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  computer_id   INTEGER NOT NULL,
  cpu_usage     REAL,
  cpu_model     TEXT,
  cpu_cores     INTEGER,
  cpu_threads   INTEGER,
  ram_total     REAL,                                    -- MB
  ram_used      REAL,                                    -- MB
  ram_available REAL,                                    -- MB
  ram_usage     REAL,                                    -- %
  disk_total    REAL,                                    -- GB
  disk_used     REAL,                                    -- GB
  disk_free     REAL,                                    -- GB
  disk_usage    REAL,                                    -- %
  os_name       TEXT,
  os_version    TEXT,
  architecture  TEXT,
  uptime_seconds INTEGER,
  process_count INTEGER,
  recorded_at   TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (computer_id) REFERENCES computers(id) ON DELETE CASCADE
);

-- ------------------------------------------------------------
-- HARDWARE HEALTH  (devices detected by Windows)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS hardware_health (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  computer_id     INTEGER NOT NULL,
  keyboard_status TEXT,                                  -- CONNECTED | NOT DETECTED
  mouse_status    TEXT,
  monitor_count   INTEGER,
  monitor_info    TEXT,                                  -- JSON array of names
  usb_count       INTEGER,
  usb_info        TEXT,                                  -- JSON array
  devices_json    TEXT,                                  -- JSON array of {name,type,status,manufacturer,deviceId}
  recorded_at     TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (computer_id) REFERENCES computers(id) ON DELETE CASCADE
);

-- ------------------------------------------------------------
-- NETWORK HEALTH
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS network_health (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  computer_id       INTEGER NOT NULL,
  adapter_name      TEXT,
  connection_status TEXT,                                -- CONNECTED | DISCONNECTED
  ip_address        TEXT,
  mac_address       TEXT,
  link_state        TEXT,                                -- UP | DOWN
  internet_status   TEXT,                                -- INTERNET ACCESSIBLE | NO INTERNET
  latency_ms        REAL,
  packet_loss       REAL,
  recorded_at       TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (computer_id) REFERENCES computers(id) ON DELETE CASCADE
);

-- ------------------------------------------------------------
-- HEALTH LOGS  (per-PC event trail)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS health_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  computer_id INTEGER,
  log_type    TEXT,                                      -- AGENT | SYSTEM | NETWORK | HARDWARE
  severity    TEXT,                                      -- INFO | WARNING | CRITICAL
  message     TEXT,
  recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (computer_id) REFERENCES computers(id) ON DELETE CASCADE
);

-- ------------------------------------------------------------
-- FAULTS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS faults (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  computer_id           INTEGER NOT NULL,
  fault_type            TEXT NOT NULL,                   -- HIGH_CPU_USAGE, LOW_DISK_SPACE, ...
  description           TEXT,
  severity              TEXT NOT NULL,                   -- INFO | WARNING | CRITICAL
  status                TEXT NOT NULL DEFAULT 'OPEN',    -- OPEN | IN_PROGRESS | RECOVERED | RESOLVED | CLOSED
  first_detected        TEXT NOT NULL DEFAULT (datetime('now')),
  last_detected         TEXT NOT NULL DEFAULT (datetime('now')),
  recovered_at          TEXT,
  assigned_technician   INTEGER,
  resolution            TEXT,
  resolved_at           TEXT,
  occurrence_count      INTEGER NOT NULL DEFAULT 1,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (computer_id) REFERENCES computers(id) ON DELETE CASCADE,
  FOREIGN KEY (assigned_technician) REFERENCES users(id)
);

-- ------------------------------------------------------------
-- MAINTENANCE RECORDS  (completed / active maintenance work)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS maintenance_records (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  computer_id   INTEGER NOT NULL,
  fault_id      INTEGER,
  problem       TEXT NOT NULL,
  category      TEXT,                                    -- HARDWARE | SOFTWARE | NETWORK | OTHER
  technician    INTEGER,
  action_taken  TEXT,
  repair_details TEXT,
  service_date  TEXT,
  status        TEXT NOT NULL DEFAULT 'OPEN',            -- OPEN | IN_PROGRESS | COMPLETED
  remarks       TEXT,
  created_by    INTEGER,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (computer_id) REFERENCES computers(id) ON DELETE CASCADE,
  FOREIGN KEY (fault_id) REFERENCES faults(id),
  FOREIGN KEY (technician) REFERENCES users(id)
);

-- ------------------------------------------------------------
-- MAINTENANCE SCHEDULE  (upcoming / due / overdue reminders)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS maintenance_schedule (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  computer_id      INTEGER NOT NULL,
  maintenance_type TEXT,                                 -- PREVENTIVE | CORRECTIVE | INSPECTION
  scheduled_date   TEXT NOT NULL,
  technician       INTEGER,
  remarks          TEXT,
  status           TEXT NOT NULL DEFAULT 'SCHEDULED',    -- SCHEDULED | COMPLETED | CANCELLED
  completed_at     TEXT,
  created_by       INTEGER,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (computer_id) REFERENCES computers(id) ON DELETE CASCADE,
  FOREIGN KEY (technician) REFERENCES users(id)
);

-- ------------------------------------------------------------
-- PHYSICAL INSPECTIONS
-- Human observations recorded by Lab Admins / Technicians from the
-- mobile inspection page (opened by scanning the PC's QR code).
-- These are REAL human observations - the software never claims to
-- have physically tested a keyboard, mouse, monitor or cable.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS inspections (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  client_ref         TEXT UNIQUE,                        -- generated on the phone; enables offline idempotency
  computer_id        INTEGER NOT NULL,
  inspector_id       INTEGER,
  inspector_name     TEXT,
  keyboard           TEXT,                               -- WORKING | NOT WORKING | NEEDS ATTENTION | NOT CHECKED
  mouse              TEXT,
  monitor            TEXT,
  network            TEXT,
  power_cables       TEXT,
  physical_damage    TEXT,
  other_observations TEXT,
  notes              TEXT,
  result             TEXT,                               -- PASS | ISSUES FOUND | NEEDS ATTENTION
  inspected_at       TEXT NOT NULL,                      -- when the inspection physically happened
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (computer_id) REFERENCES computers(id) ON DELETE CASCADE,
  FOREIGN KEY (inspector_id) REFERENCES users(id)
);

-- ------------------------------------------------------------
-- NOTIFICATIONS  (generated from real events only)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  type        TEXT,                                      -- FAULT | MAINTENANCE | AGENT
  title       TEXT,
  message     TEXT,
  severity    TEXT,                                      -- INFO | WARNING | CRITICAL
  computer_id INTEGER,
  is_read     INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (computer_id) REFERENCES computers(id) ON DELETE CASCADE
);

-- ------------------------------------------------------------
-- AUDIT LOGS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER,
  username    TEXT,
  action      TEXT NOT NULL,                             -- LOGIN, LOGOUT, PC_REGISTER, ...
  target_type TEXT,
  target_id   TEXT,
  related_pc  TEXT,
  result      TEXT,                                      -- SUCCESS | FAILURE
  details     TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ------------------------------------------------------------
-- SYSTEM SETTINGS  (key/value, admin configurable)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS system_settings (
  key        TEXT PRIMARY KEY,
  value      TEXT,
  category   TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ------------------------------------------------------------
-- BACKUPS  (metadata for database backup/restore)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS backups (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  filename   TEXT NOT NULL,
  size_bytes INTEGER,
  kind       TEXT,                                       -- MANUAL | AUTO | SAFETY
  note       TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ------------------------------------------------------------
-- INDEXES
-- ------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_sw_computer_time   ON software_health(computer_id, recorded_at);
CREATE INDEX IF NOT EXISTS idx_hw_computer_time   ON hardware_health(computer_id, recorded_at);
CREATE INDEX IF NOT EXISTS idx_net_computer_time  ON network_health(computer_id, recorded_at);
CREATE INDEX IF NOT EXISTS idx_logs_computer_time ON health_logs(computer_id, recorded_at);
CREATE INDEX IF NOT EXISTS idx_faults_computer    ON faults(computer_id, status);
CREATE INDEX IF NOT EXISTS idx_faults_type        ON faults(computer_id, fault_type, status);
CREATE INDEX IF NOT EXISTS idx_agents_computer    ON agents(computer_id);
CREATE INDEX IF NOT EXISTS idx_audit_time         ON audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_scans_computer     ON scan_reports(computer_id, scanned_at);
