// ============================================================
// LabCare - User management controller (SUPER_ADMIN)
// ============================================================
const bcrypt = require('bcryptjs');
const { db } = require('../database/database');
const audit = require('../services/audit.service');

function list(req, res) {
  const rows = db.prepare(
    `SELECT u.id, u.username, u.full_name, u.email, u.status, u.last_login, u.created_at, r.name AS role
     FROM users u JOIN roles r ON r.id = u.role_id ORDER BY u.id`).all();
  res.json({ ok: true, users: rows, roles: db.prepare('SELECT id, name, description FROM roles').all() });
}

function create(req, res) {
  const { username, password, full_name, email, role } = req.body || {};
  if (!username || !password || !role) return res.status(400).json({ ok: false, error: 'username, password and role are required' });
  if (password.length < 6) return res.status(400).json({ ok: false, error: 'Password must be at least 6 characters' });
  const roleRow = db.prepare('SELECT id FROM roles WHERE name = ?').get(role);
  if (!roleRow) return res.status(400).json({ ok: false, error: 'Invalid role' });
  if (db.prepare('SELECT id FROM users WHERE username = ?').get(username)) {
    return res.status(409).json({ ok: false, error: 'Username already exists' });
  }
  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare(
    `INSERT INTO users (username, password_hash, full_name, email, role_id, status, must_change_password)
     VALUES (?,?,?,?,?, 'ACTIVE', 1)`).run(username, hash, full_name || null, email || null, roleRow.id);
  audit.log({ userId: req.user.id, username: req.user.username, action: 'USER_CREATE',
    targetType: 'user', targetId: info.lastInsertRowid, result: 'SUCCESS', details: `role=${role}` });
  res.status(201).json({ ok: true, id: info.lastInsertRowid });
}

function update(req, res) {
  const { full_name, email, role } = req.body || {};
  const fields = [], p = [];
  if (full_name !== undefined) { fields.push('full_name = ?'); p.push(full_name); }
  if (email !== undefined) { fields.push('email = ?'); p.push(email); }
  if (role !== undefined) {
    const roleRow = db.prepare('SELECT id FROM roles WHERE name = ?').get(role);
    if (!roleRow) return res.status(400).json({ ok: false, error: 'Invalid role' });
    fields.push('role_id = ?'); p.push(roleRow.id);
  }
  if (!fields.length) return res.status(400).json({ ok: false, error: 'Nothing to update' });
  fields.push("updated_at = datetime('now')"); p.push(req.params.id);
  db.prepare(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`).run(...p);
  audit.log({ userId: req.user.id, username: req.user.username, action: 'USER_UPDATE',
    targetType: 'user', targetId: req.params.id, result: 'SUCCESS' });
  res.json({ ok: true });
}

function setStatus(req, res) {
  const { status } = req.body || {};   // ACTIVE | DISABLED
  if (!['ACTIVE', 'DISABLED'].includes(status)) return res.status(400).json({ ok: false, error: 'Invalid status' });
  if (parseInt(req.params.id, 10) === req.user.id) return res.status(400).json({ ok: false, error: 'You cannot disable your own account' });
  db.prepare("UPDATE users SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, req.params.id);
  audit.log({ userId: req.user.id, username: req.user.username, action: 'USER_STATUS',
    targetType: 'user', targetId: req.params.id, result: 'SUCCESS', details: status });
  res.json({ ok: true });
}

function resetPassword(req, res) {
  const { newPassword } = req.body || {};
  if (!newPassword || newPassword.length < 6) return res.status(400).json({ ok: false, error: 'Password must be at least 6 characters' });
  const hash = bcrypt.hashSync(newPassword, 10);
  db.prepare("UPDATE users SET password_hash = ?, must_change_password = 1, updated_at = datetime('now') WHERE id = ?")
    .run(hash, req.params.id);
  audit.log({ userId: req.user.id, username: req.user.username, action: 'USER_RESET_PASSWORD',
    targetType: 'user', targetId: req.params.id, result: 'SUCCESS' });
  res.json({ ok: true });
}

module.exports = { list, create, update, setStatus, resetPassword };
