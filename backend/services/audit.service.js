// ============================================================
// LabCare - Audit log service
// Records security-relevant actions. Never stores passwords/tokens.
// ============================================================
const { db } = require('../database/database');

function log({ userId = null, username = null, action, targetType = null, targetId = null,
               relatedPc = null, result = 'SUCCESS', details = null }) {
  try {
    db.prepare(
      `INSERT INTO audit_logs (user_id, username, action, target_type, target_id, related_pc, result, details)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(userId, username, action, targetType, targetId, relatedPc, result, details);
  } catch (e) { /* audit must never break the request */ }
}
function list({ limit = 200, action, username } = {}) {
  let sql = 'SELECT * FROM audit_logs WHERE 1=1';
  const p = [];
  if (action) { sql += ' AND action = ?'; p.push(action); }
  if (username) { sql += ' AND username = ?'; p.push(username); }
  sql += ' ORDER BY id DESC LIMIT ?';
  p.push(limit);
  return db.prepare(sql).all(...p);
}
module.exports = { log, list };
