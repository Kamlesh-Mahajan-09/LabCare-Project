// ============================================================
// LabCare - Maintenance controller
// Handles maintenance records AND scheduled maintenance reminders.
// ============================================================
const { db } = require('../database/database');
const audit = require('../services/audit.service');

// ---- Records ----
function listRecords(req, res) {
  const { status, computerId } = req.query;
  let sql = `SELECT m.*, c.pc_id, c.computer_name, u.full_name AS technician_name
             FROM maintenance_records m JOIN computers c ON c.id = m.computer_id
             LEFT JOIN users u ON u.id = m.technician WHERE 1=1`;
  const p = [];
  if (status) { sql += ' AND m.status = ?'; p.push(status); }
  if (computerId) { sql += ' AND m.computer_id = ?'; p.push(computerId); }
  sql += ' ORDER BY m.id DESC LIMIT 300';
  res.json({ ok: true, records: db.prepare(sql).all(...p) });
}

function createRecord(req, res) {
  const { computer_id, fault_id, problem, category, technician, action_taken, repair_details, service_date, status, remarks } = req.body || {};
  if (!computer_id || !problem) return res.status(400).json({ ok: false, error: 'computer_id and problem are required' });
  const info = db.prepare(
    `INSERT INTO maintenance_records (computer_id, fault_id, problem, category, technician, action_taken,
      repair_details, service_date, status, remarks, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`
  ).run(computer_id, fault_id || null, problem, category || null, technician || req.user.id, action_taken || null,
        repair_details || null, service_date || null, status || 'OPEN', remarks || null, req.user.id);
  audit.log({ userId: req.user.id, username: req.user.username, action: 'MAINTENANCE_CREATE',
    targetType: 'maintenance', targetId: info.lastInsertRowid, result: 'SUCCESS' });
  res.status(201).json({ ok: true, id: info.lastInsertRowid });
}

function updateRecord(req, res) {
  const { problem, category, technician, action_taken, repair_details, service_date, status, remarks } = req.body || {};
  const fields = [], p = [];
  const map = { problem, category, technician, action_taken, repair_details, service_date, status, remarks };
  Object.entries(map).forEach(([k, v]) => { if (v !== undefined) { fields.push(`${k} = ?`); p.push(v); } });
  if (!fields.length) return res.status(400).json({ ok: false, error: 'Nothing to update' });
  fields.push("updated_at = datetime('now')"); p.push(req.params.id);
  db.prepare(`UPDATE maintenance_records SET ${fields.join(', ')} WHERE id = ?`).run(...p);
  audit.log({ userId: req.user.id, username: req.user.username, action: 'MAINTENANCE_UPDATE',
    targetType: 'maintenance', targetId: req.params.id, result: 'SUCCESS' });
  res.json({ ok: true });
}

// ---- Schedule / reminders ----
function listSchedule(req, res) {
  const rows = db.prepare(
    `SELECT s.*, c.pc_id, c.computer_name, u.full_name AS technician_name,
       CASE
         WHEN s.status != 'SCHEDULED' THEN s.status
         WHEN date(s.scheduled_date) < date('now') THEN 'OVERDUE'
         WHEN date(s.scheduled_date) = date('now') THEN 'DUE TODAY'
         ELSE 'UPCOMING'
       END AS derived_status
     FROM maintenance_schedule s JOIN computers c ON c.id = s.computer_id
     LEFT JOIN users u ON u.id = s.technician ORDER BY s.scheduled_date ASC`).all();
  res.json({ ok: true, schedule: rows });
}

function createSchedule(req, res) {
  const { computer_id, maintenance_type, scheduled_date, technician, remarks } = req.body || {};
  if (!computer_id || !scheduled_date) return res.status(400).json({ ok: false, error: 'computer_id and scheduled_date are required' });
  const info = db.prepare(
    `INSERT INTO maintenance_schedule (computer_id, maintenance_type, scheduled_date, technician, remarks, created_by)
     VALUES (?,?,?,?,?,?)`
  ).run(computer_id, maintenance_type || 'PREVENTIVE', scheduled_date, technician || req.user.id, remarks || null, req.user.id);
  audit.log({ userId: req.user.id, username: req.user.username, action: 'MAINTENANCE_SCHEDULE',
    targetType: 'schedule', targetId: info.lastInsertRowid, result: 'SUCCESS' });
  res.status(201).json({ ok: true, id: info.lastInsertRowid });
}

function updateSchedule(req, res) {
  const { status, scheduled_date, remarks, maintenance_type, technician } = req.body || {};
  const fields = [], p = [];
  if (status !== undefined) { fields.push('status = ?'); p.push(status); if (status === 'COMPLETED') fields.push("completed_at = datetime('now')"); }
  if (scheduled_date !== undefined) { fields.push('scheduled_date = ?'); p.push(scheduled_date); }
  if (remarks !== undefined) { fields.push('remarks = ?'); p.push(remarks); }
  if (maintenance_type !== undefined) { fields.push('maintenance_type = ?'); p.push(maintenance_type); }
  if (technician !== undefined) { fields.push('technician = ?'); p.push(technician); }
  if (!fields.length) return res.status(400).json({ ok: false, error: 'Nothing to update' });
  p.push(req.params.id);
  db.prepare(`UPDATE maintenance_schedule SET ${fields.join(', ')} WHERE id = ?`).run(...p);
  res.json({ ok: true });
}

module.exports = { listRecords, createRecord, updateRecord, listSchedule, createSchedule, updateSchedule };
