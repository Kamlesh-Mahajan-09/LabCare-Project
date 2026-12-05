// ============================================================
// LabCare - Reports controller
// ALL reports are computed from REAL stored rows only.
// ============================================================
const { db } = require('../database/database');

function summary(req, res) {
  const computers = db.prepare(`SELECT COUNT(*) c FROM computers WHERE is_active = 1`).get().c;
  const reported = db.prepare(`SELECT COUNT(*) c FROM computers WHERE status='REPORTED' AND is_active=1`).get().c;
  const healthy = db.prepare(`SELECT COUNT(*) c FROM computers WHERE health_status='HEALTHY' AND is_active=1`).get().c;
  const warning = db.prepare(`SELECT COUNT(*) c FROM computers WHERE health_status='WARNING' AND is_active=1`).get().c;
  const critical = db.prepare(`SELECT COUNT(*) c FROM computers WHERE health_status='CRITICAL' AND is_active=1`).get().c;
  const openFaults = db.prepare(`SELECT COUNT(*) c FROM faults WHERE status IN ('OPEN','IN_PROGRESS')`).get().c;
  const agentsActive = db.prepare(`SELECT COUNT(*) c FROM agents WHERE status='ACTIVE'`).get().c;
  const totalScans = db.prepare(`SELECT COUNT(*) c FROM scan_reports`).get().c;
  const inspections = db.prepare(`SELECT COUNT(*) c FROM inspections`).get().c;
  res.json({ ok: true, totals: { computers, reported, healthy, warning, critical, openFaults, agentsActive, totalScans, inspections } });
}

function health(req, res) {
  const rows = db.prepare(
    `SELECT pc_id, computer_name, lab, room, status, health_score, health_status, last_seen FROM computers
     WHERE is_active = 1 ORDER BY health_score ASC`).all();
  res.json({ ok: true, rows });
}

function faultsReport(req, res) {
  const { from, to, severity, status } = req.query;
  let sql = `SELECT f.*, c.pc_id FROM faults f JOIN computers c ON c.id = f.computer_id WHERE 1=1`;
  const p = [];
  if (from) { sql += ' AND f.first_detected >= ?'; p.push(from); }
  if (to) { sql += ' AND f.first_detected <= ?'; p.push(to); }
  if (severity) { sql += ' AND f.severity = ?'; p.push(severity); }
  if (status) { sql += ' AND f.status = ?'; p.push(status); }
  sql += ' ORDER BY f.id DESC LIMIT 1000';
  const rows = db.prepare(sql).all(...p);
  const byType = db.prepare(`SELECT fault_type, COUNT(*) c FROM faults GROUP BY fault_type`).all();
  res.json({ ok: true, rows, byType });
}

function maintenanceReport(req, res) {
  const rows = db.prepare(
    `SELECT m.*, c.pc_id FROM maintenance_records m JOIN computers c ON c.id = m.computer_id
     ORDER BY m.id DESC LIMIT 1000`).all();
  res.json({ ok: true, rows });
}

// Raw rows for CSV/PDF export (actual data, filterable)
function exportData(req, res) {
  const { type, from, to } = req.query;
  let rows = [];
  if (type === 'computers') {
    rows = db.prepare(`SELECT pc_id, computer_name, building, floor, lab, room, os_name, os_version,
      architecture, status, health_score, health_status, last_seen FROM computers ORDER BY pc_id`).all();
  } else if (type === 'faults') {
    let sql = `SELECT f.id, c.pc_id, f.fault_type, f.severity, f.status, f.first_detected, f.last_detected,
      f.recovered_at, f.occurrence_count FROM faults f JOIN computers c ON c.id = f.computer_id WHERE 1=1`;
    const p = [];
    if (from) { sql += ' AND f.first_detected >= ?'; p.push(from); }
    if (to) { sql += ' AND f.first_detected <= ?'; p.push(to); }
    sql += ' ORDER BY f.id DESC';
    rows = db.prepare(sql).all(...p);
  } else if (type === 'maintenance') {
    rows = db.prepare(`SELECT m.id, c.pc_id, m.problem, m.category, m.action_taken, m.service_date, m.status
      FROM maintenance_records m JOIN computers c ON c.id = m.computer_id ORDER BY m.id DESC`).all();
  } else if (type === 'inspections') {
    rows = db.prepare(`SELECT i.id, c.pc_id, i.inspector_name, i.keyboard, i.mouse, i.monitor, i.network,
      i.power_cables, i.physical_damage, i.result, i.inspected_at FROM inspections i
      JOIN computers c ON c.id = i.computer_id ORDER BY i.id DESC`).all();
  } else if (type === 'scans') {
    let sql = `SELECT s.id, c.pc_id, s.report_id, s.boot_id, s.agent_version, s.scanned_at, s.received_at, s.delivery
      FROM scan_reports s JOIN computers c ON c.id = s.computer_id WHERE 1=1`;
    const p = [];
    if (from) { sql += ' AND s.received_at >= ?'; p.push(from); }
    if (to) { sql += ' AND s.received_at <= ?'; p.push(to); }
    sql += ' ORDER BY s.id DESC LIMIT 2000';
    rows = db.prepare(sql).all(...p);
  } else if (type === 'network') {
    rows = db.prepare(`SELECT c.pc_id, n.adapter_name, n.connection_status, n.ip_address, n.mac_address,
      n.internet_status, n.latency_ms, n.recorded_at FROM network_health n JOIN computers c ON c.id = n.computer_id
      ORDER BY n.id DESC LIMIT 2000`).all();
  } else {
    rows = db.prepare(`SELECT c.pc_id, s.cpu_usage, s.ram_usage, s.disk_usage, s.recorded_at
      FROM software_health s JOIN computers c ON c.id = s.computer_id ORDER BY s.id DESC LIMIT 2000`).all();
  }
  res.json({ ok: true, type: type || 'health', rows });
}

module.exports = { summary, health, faultsReport, maintenanceReport, exportData };
