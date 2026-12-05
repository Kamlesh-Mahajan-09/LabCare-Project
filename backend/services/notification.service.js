// ============================================================
// LabCare - Notifications service
// Notifications are ONLY created from real system events.
// Duplicate events within a short window are suppressed.
// ============================================================
const { db } = require('../database/database');

function create({ type, title, message, severity = 'INFO', computerId = null }) {
  try {
    // suppress identical unread notification for the same PC/type in last 5 minutes
    const recent = db.prepare(
      `SELECT id FROM notifications WHERE type = ? AND IFNULL(computer_id,0) = IFNULL(?,0)
       AND title = ? AND is_read = 0 AND created_at > datetime('now','-5 minutes') LIMIT 1`
    ).get(type, computerId, title);
    if (recent) return recent.id;
    const info = db.prepare(
      `INSERT INTO notifications (type, title, message, severity, computer_id) VALUES (?, ?, ?, ?, ?)`
    ).run(type, title, message, severity, computerId);
    return info.lastInsertRowid;
  } catch (e) { return null; }
}
function list({ limit = 50, unreadOnly = false } = {}) {
  let sql = 'SELECT * FROM notifications';
  if (unreadOnly) sql += ' WHERE is_read = 0';
  sql += ' ORDER BY id DESC LIMIT ?';
  return db.prepare(sql).all(limit);
}
function markRead(id) { db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(id); }
function markAllRead() { db.prepare('UPDATE notifications SET is_read = 1 WHERE is_read = 0').run(); }
function unreadCount() { return db.prepare('SELECT COUNT(*) AS c FROM notifications WHERE is_read = 0').get().c; }
module.exports = { create, list, markRead, markAllRead, unreadCount };
