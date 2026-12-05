// ============================================================
// LabCare - Software / Hardware / Network / Scans / Inspections reads
// These return ONLY real stored rows (no synthetic data).
// ============================================================
const { db } = require('../database/database');
const { safeJsonParse } = require('../utils/helpers');

function software(req, res) {
  const latest = db.prepare('SELECT * FROM software_health WHERE computer_id = ? ORDER BY id DESC LIMIT 1').get(req.params.id) || null;
  const series = db.prepare(
    `SELECT cpu_usage, ram_usage, disk_usage, recorded_at FROM software_health
     WHERE computer_id = ? ORDER BY id DESC LIMIT 100`).all(req.params.id).reverse();
  res.json({ ok: true, latest, series });
}

function hardware(req, res) {
  const latest = db.prepare('SELECT * FROM hardware_health WHERE computer_id = ? ORDER BY id DESC LIMIT 1').get(req.params.id) || null;
  if (latest) {
    latest.monitor_info = safeJsonParse(latest.monitor_info, []);
    latest.usb_info = safeJsonParse(latest.usb_info, []);
    latest.devices = safeJsonParse(latest.devices_json, []);
  }
  res.json({ ok: true, latest });
}

function network(req, res) {
  const latest = db.prepare('SELECT * FROM network_health WHERE computer_id = ? ORDER BY id DESC LIMIT 1').get(req.params.id) || null;
  const recent = db.prepare('SELECT * FROM network_health WHERE computer_id = ? ORDER BY id DESC LIMIT 50').all(req.params.id);
  res.json({ ok: true, latest, recent });
}

// Scan history for one computer (one row per Windows boot session)
function scans(req, res) {
  const rows = db.prepare(
    `SELECT id, report_id, boot_id, agent_version, scanned_at, received_at, delivery
     FROM scan_reports WHERE computer_id = ? ORDER BY id DESC LIMIT 200`).all(req.params.id);
  res.json({ ok: true, scans: rows });
}

// Inspection history for one computer (human observations)
function inspections(req, res) {
  const rows = db.prepare(
    `SELECT id, inspector_name, keyboard, mouse, monitor, network, power_cables, physical_damage,
            other_observations, notes, result, inspected_at
     FROM inspections WHERE computer_id = ? ORDER BY id DESC LIMIT 200`).all(req.params.id);
  res.json({ ok: true, inspections: rows });
}

// Aggregate views across all computers (for the Software/Hardware/Network pages)
function softwareAll(req, res) {
  const rows = db.prepare(
    `SELECT c.id, c.pc_id, c.computer_name, c.status, s.* FROM computers c
     LEFT JOIN software_health s ON s.id = (
        SELECT id FROM software_health WHERE computer_id = c.id ORDER BY id DESC LIMIT 1)
     ORDER BY c.pc_id`).all();
  res.json({ ok: true, rows });
}
function hardwareAll(req, res) {
  const rows = db.prepare(
    `SELECT c.id, c.pc_id, c.computer_name, c.status, h.* FROM computers c
     LEFT JOIN hardware_health h ON h.id = (
        SELECT id FROM hardware_health WHERE computer_id = c.id ORDER BY id DESC LIMIT 1)
     ORDER BY c.pc_id`).all();
  rows.forEach(r => { if (r.devices_json) r.devices = safeJsonParse(r.devices_json, []); });
  res.json({ ok: true, rows });
}
function networkAll(req, res) {
  const { filter } = req.query;
  let rows = db.prepare(
    `SELECT c.id AS cid, c.pc_id, c.computer_name, c.status AS pc_status, n.* FROM computers c
     LEFT JOIN network_health n ON n.id = (
        SELECT id FROM network_health WHERE computer_id = c.id ORDER BY id DESC LIMIT 1)
     ORDER BY c.pc_id`).all();
  if (filter === 'NETWORK ISSUE') rows = rows.filter(r => r.connection_status && r.connection_status !== 'CONNECTED');
  if (filter === 'NO INTERNET') rows = rows.filter(r => r.internet_status === 'NO INTERNET');
  res.json({ ok: true, rows });
}

module.exports = { software, hardware, network, scans, inspections, softwareAll, hardwareAll, networkAll };
