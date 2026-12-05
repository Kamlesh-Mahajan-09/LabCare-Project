// ============================================================
// LabCare - Computer controller (registration + listing + detail + delete)
// ============================================================
const crypto = require('crypto');
const { db } = require('../database/database');
const { hashToken } = require('../middleware/agentAuth');
const settings = require('../services/settings.service');
const audit = require('../services/audit.service');
const validate = require('../middleware/validate');
const { safeJsonParse } = require('../utils/helpers');

// GET /api/computers  (with filters: lab, room, status, search)
function list(req, res) {
  const { lab, room, status, search, building } = req.query;
  let sql = `SELECT c.*, a.agent_version, a.update_status
             FROM computers c LEFT JOIN agents a ON a.computer_id = c.id WHERE 1=1`;
  const p = [];
  if (lab) { sql += ' AND c.lab = ?'; p.push(lab); }
  if (room) { sql += ' AND c.room = ?'; p.push(room); }
  if (building) { sql += ' AND c.building = ?'; p.push(building); }
  if (status) { sql += ' AND c.status = ?'; p.push(status); }
  if (search) { sql += ' AND (c.pc_id LIKE ? OR c.computer_name LIKE ?)'; p.push(`%${search}%`, `%${search}%`); }
  sql += ' ORDER BY c.pc_id ASC';
  const rows = db.prepare(sql).all(...p);

  const lastHw = db.prepare('SELECT * FROM hardware_health WHERE computer_id = ? ORDER BY id DESC LIMIT 1');
  const lastNet = db.prepare('SELECT * FROM network_health WHERE computer_id = ? ORDER BY id DESC LIMIT 1');
  const lastSw = db.prepare('SELECT * FROM software_health WHERE computer_id = ? ORDER BY id DESC LIMIT 1');
  const out = rows.map(c => ({
    ...c,
    latest: {
      software: lastSw.get(c.id) || null,
      hardware: lastHw.get(c.id) || null,
      network: lastNet.get(c.id) || null
    }
  }));
  res.json({ ok: true, count: out.length, computers: out });
}

// GET /api/computers/:id
function detail(req, res) {
  const c = db.prepare(`SELECT c.*, a.agent_version, a.latest_version, a.update_status, a.install_date, a.status AS agent_status
                        FROM computers c LEFT JOIN agents a ON a.computer_id = c.id WHERE c.id = ?`).get(req.params.id);
  if (!c) return res.status(404).json({ ok: false, error: 'Computer not found' });
  const latest = {
    software: db.prepare('SELECT * FROM software_health WHERE computer_id = ? ORDER BY id DESC LIMIT 1').get(c.id) || null,
    hardware: db.prepare('SELECT * FROM hardware_health WHERE computer_id = ? ORDER BY id DESC LIMIT 1').get(c.id) || null,
    network: db.prepare('SELECT * FROM network_health WHERE computer_id = ? ORDER BY id DESC LIMIT 1').get(c.id) || null
  };
  if (latest.hardware) {
    latest.hardware.monitor_info = safeJsonParse(latest.hardware.monitor_info, []);
    latest.hardware.usb_info = safeJsonParse(latest.hardware.usb_info, []);
    latest.hardware.devices = safeJsonParse(latest.hardware.devices_json, []);
  }
  const faults = db.prepare(`SELECT * FROM faults WHERE computer_id = ? ORDER BY id DESC LIMIT 50`).all(c.id);
  const scans = db.prepare(`SELECT id, report_id, boot_id, agent_version, scanned_at, received_at, delivery
                            FROM scan_reports WHERE computer_id = ? ORDER BY id DESC LIMIT 50`).all(c.id);
  const inspections = db.prepare(
    `SELECT id, inspector_name, keyboard, mouse, monitor, network, power_cables, physical_damage,
            other_observations, notes, result, inspected_at FROM inspections
     WHERE computer_id = ? ORDER BY id DESC LIMIT 50`).all(c.id);
  res.json({ ok: true, computer: c, latest, faults, scans, inspections });
}

// GET /api/computers/:id/history
function history(req, res) {
  const hours = parseInt(req.query.hours || '24', 10);
  const rows = db.prepare(
    `SELECT cpu_usage, ram_usage, disk_usage, recorded_at FROM software_health
     WHERE computer_id = ? AND recorded_at >= datetime('now', ?) ORDER BY recorded_at ASC LIMIT 500`
  ).all(req.params.id, `-${hours} hours`);
  res.json({ ok: true, hours, points: rows });
}

// POST /api/computers
function register(req, res) {
  const { pc_id, computer_name, building, floor, lab, room, location } = req.body || {};
  if (!validate.isNonEmptyString(pc_id)) return res.status(400).json({ ok: false, error: 'pc_id is required' });
  if (!/^[A-Za-z0-9._-]{2,64}$/.test(pc_id)) {
    return res.status(400).json({ ok: false, error: 'pc_id may only contain letters, numbers, dot, dash and underscore (max 64)' });
  }
  const exists = db.prepare('SELECT id FROM computers WHERE pc_id = ?').get(pc_id);
  if (exists) return res.status(409).json({ ok: false, error: `${pc_id} is already registered` });

  const info = db.prepare(
    `INSERT INTO computers (pc_id, computer_name, building, floor, lab, room, location, status, registered_by)
     VALUES (?,?,?,?,?,?,?, 'REGISTERED', ?)`
  ).run(pc_id, computer_name || null, building || null, floor || null, lab || null, room || null,
        location || null, req.user.id);

  const token = crypto.randomBytes(24).toString('hex');
  const latest = settings.get('latest_agent_version', '1.0.0');
  db.prepare(
    `INSERT INTO agents (computer_id, agent_token_hash, agent_token_hint, latest_version, status)
     VALUES (?,?,?,?, 'PENDING')`
  ).run(info.lastInsertRowid, hashToken(token), token.slice(0, 6) + '...', latest);

  audit.log({ userId: req.user.id, username: req.user.username, action: 'PC_REGISTER',
    targetType: 'computer', targetId: pc_id, relatedPc: pc_id, result: 'SUCCESS' });
  res.status(201).json({
    ok: true,
    computer: { id: info.lastInsertRowid, pc_id },
    agentToken: token,
    note: 'Store this agentToken in the agent config.json on the PC. It will not be shown again.'
  });
}

// PATCH /api/computers/:id/deactivate
function deactivate(req, res) {
  const c = db.prepare('SELECT * FROM computers WHERE id = ?').get(req.params.id);
  if (!c) return res.status(404).json({ ok: false, error: 'Computer not found' });
  db.prepare("UPDATE computers SET is_active = 0, status = 'DEACTIVATED' WHERE id = ?").run(c.id);
  db.prepare("UPDATE agents SET status = 'DISABLED' WHERE computer_id = ?").run(c.id);
  audit.log({ userId: req.user.id, username: req.user.username, action: 'PC_DEACTIVATE',
    targetType: 'computer', targetId: c.pc_id, relatedPc: c.pc_id, result: 'SUCCESS' });
  res.json({ ok: true });
}

// DELETE /api/computers/:id  (SUPER_ADMIN permanently removes a PC and its records)
function remove(req, res) {
  const c = db.prepare('SELECT * FROM computers WHERE id = ?').get(req.params.id);
  if (!c) return res.status(404).json({ ok: false, error: 'Computer not found' });

  const childTables = [
    'agents',
    'software_health',
    'hardware_health',
    'network_health',
    'scan_reports',
    'health_logs',
    'faults',
    'maintenance_records',
    'maintenance_schedule',
    'inspections'
  ];

  const tx = db.transaction(() => {
    for (const table of childTables) {
      try {
        db.prepare(`DELETE FROM ${table} WHERE computer_id = ?`).run(c.id);
      } catch (_) {
        // Ignore if optional table does not exist
      }
    }
    db.prepare('DELETE FROM computers WHERE id = ?').run(c.id);
  });

  tx();

  audit.log({
    userId: req.user.id,
    username: req.user.username,
    action: 'PC_DELETE',
    targetType: 'computer',
    targetId: c.pc_id,
    relatedPc: c.pc_id,
    result: 'SUCCESS'
  });

  res.json({ ok: true, deletedPcId: c.pc_id });
}

module.exports = { list, detail, history, register, deactivate, remove };
