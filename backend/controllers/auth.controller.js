// ============================================================
// LabCare - Authentication controller (dashboard users)
// ============================================================
const bcrypt = require('bcryptjs');
const { db } = require('../database/database');
const auth = require('../middleware/auth');
const audit = require('../services/audit.service');
const validate = require('../middleware/validate');

function login(req, res) {
  const { username, password } = req.body || {};
  if (!validate.isNonEmptyString(username) || !validate.isNonEmptyString(password)) {
    return res.status(400).json({ ok: false, error: 'Username and password required' });
  }
  const user = db.prepare(
    `SELECT u.*, r.name AS role FROM users u JOIN roles r ON r.id = u.role_id WHERE u.username = ?`
  ).get(username);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    audit.log({ username, action: 'LOGIN', result: 'FAILURE', details: 'Invalid credentials' });
    return res.status(401).json({ ok: false, error: 'Invalid username or password' });
  }
  if (user.status !== 'ACTIVE') {
    audit.log({ userId: user.id, username, action: 'LOGIN', result: 'FAILURE', details: 'Disabled account' });
    return res.status(403).json({ ok: false, error: 'Account is disabled' });
  }
  db.prepare("UPDATE users SET last_login = datetime('now') WHERE id = ?").run(user.id);
  const token = auth.sign({ id: user.id, username: user.username, role: user.role });
  audit.log({ userId: user.id, username, action: 'LOGIN', result: 'SUCCESS' });
  res.json({
    ok: true,
    token,
    user: { id: user.id, username: user.username, fullName: user.full_name, role: user.role,
            mustChangePassword: !!user.must_change_password }
  });
}

function logout(req, res) {
  audit.log({ userId: req.user.id, username: req.user.username, action: 'LOGOUT', result: 'SUCCESS' });
  res.json({ ok: true });
}

function me(req, res) {
  const u = db.prepare(
    `SELECT u.id, u.username, u.full_name, u.email, u.must_change_password, u.last_login, r.name AS role
     FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?`
  ).get(req.user.id);
  res.json({ ok: true, user: u });
}

function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body || {};
  if (!newPassword || newPassword.length < 6) {
    return res.status(400).json({ ok: false, error: 'New password must be at least 6 characters' });
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!bcrypt.compareSync(currentPassword || '', user.password_hash)) {
    return res.status(400).json({ ok: false, error: 'Current password is incorrect' });
  }
  const hash = bcrypt.hashSync(newPassword, 10);
  db.prepare("UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = datetime('now') WHERE id = ?")
    .run(hash, req.user.id);
  audit.log({ userId: req.user.id, username: req.user.username, action: 'CHANGE_PASSWORD', result: 'SUCCESS' });
  res.json({ ok: true });
}

module.exports = { login, logout, me, changePassword };
