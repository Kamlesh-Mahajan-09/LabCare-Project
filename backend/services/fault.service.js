// ============================================================
// LabCare - Fault service
// Duplicate prevention + recovery tracking are implemented here.
// A fault row is created ONCE while its condition is true; while it
// stays true we only update last_detected / occurrence_count. When the
// condition clears it becomes RECOVERED, and a later recurrence opens a
// NEW fault row (so history is preserved).
// ============================================================
const { db } = require('../database/database');
const notification = require('./notification.service');

const ACTIVE_STATES = ['OPEN', 'IN_PROGRESS'];

function findActive(computerId, faultType) {
  return db.prepare(
    `SELECT * FROM faults WHERE computer_id = ? AND fault_type = ?
     AND status IN ('OPEN','IN_PROGRESS') ORDER BY id DESC LIMIT 1`
  ).get(computerId, faultType);
}

// condition: { type, active, severity, description }
function applyCondition(computerId, pcId, condition) {
  const existing = findActive(computerId, condition.type);

  if (condition.active) {
    if (existing) {
      // Same fault still present -> update, do NOT create a duplicate.
      db.prepare(
        `UPDATE faults SET last_detected = datetime('now'),
         occurrence_count = occurrence_count + 1, severity = ?, description = ?,
         updated_at = datetime('now') WHERE id = ?`
      ).run(condition.severity, condition.description, existing.id);
      return { action: 'UPDATED', faultId: existing.id };
    }
    // New fault event
    const info = db.prepare(
      `INSERT INTO faults (computer_id, fault_type, description, severity, status)
       VALUES (?, ?, ?, ?, 'OPEN')`
    ).run(computerId, condition.type, condition.description, condition.severity);
    notification.create({
      type: 'FAULT', computerId,
      title: `${condition.type.replace(/_/g, ' ')} on ${pcId}`,
      message: condition.description,
      severity: condition.severity
    });
    return { action: 'CREATED', faultId: info.lastInsertRowid };
  }

  // condition is NOT active
  if (existing) {
    db.prepare(
      `UPDATE faults SET status = 'RECOVERED', recovered_at = datetime('now'),
       updated_at = datetime('now') WHERE id = ?`
    ).run(existing.id);
    return { action: 'RECOVERED', faultId: existing.id };
  }
  return { action: 'NONE' };
}

function list({ status, severity, computerId, limit = 200 } = {}) {
  let sql = `SELECT f.*, c.pc_id, c.computer_name, c.lab, c.room,
             u.full_name AS technician_name
             FROM faults f JOIN computers c ON c.id = f.computer_id
             LEFT JOIN users u ON u.id = f.assigned_technician WHERE 1=1`;
  const p = [];
  if (status) { sql += ' AND f.status = ?'; p.push(status); }
  if (severity) { sql += ' AND f.severity = ?'; p.push(severity); }
  if (computerId) { sql += ' AND f.computer_id = ?'; p.push(computerId); }
  sql += ' ORDER BY f.id DESC LIMIT ?';
  p.push(limit);
  return db.prepare(sql).all(...p);
}

function update(id, { status, assigned_technician, resolution }) {
  const f = db.prepare('SELECT * FROM faults WHERE id = ?').get(id);
  if (!f) return null;
  const fields = [], p = [];
  if (status !== undefined) {
    fields.push('status = ?'); p.push(status);
    if (status === 'RESOLVED' || status === 'CLOSED') { fields.push("resolved_at = datetime('now')"); }
  }
  if (assigned_technician !== undefined) { fields.push('assigned_technician = ?'); p.push(assigned_technician); }
  if (resolution !== undefined) { fields.push('resolution = ?'); p.push(resolution); }
  fields.push("updated_at = datetime('now')");
  p.push(id);
  db.prepare(`UPDATE faults SET ${fields.join(', ')} WHERE id = ?`).run(...p);
  return db.prepare('SELECT * FROM faults WHERE id = ?').get(id);
}
module.exports = { applyCondition, findActive, list, update, ACTIVE_STATES };
