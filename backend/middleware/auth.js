// ============================================================
// LabCare - Authentication & role-based authorization middleware
// ============================================================
const jwt = require('jsonwebtoken');
const config = require('../config/config');
const { db } = require('../database/database');

function sign(user) {
  return jwt.sign(
    { uid: user.id, username: user.username, role: user.role },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn }
  );
}

// Require a valid dashboard session token.
// Accepts "Authorization: Bearer <token>" or (for direct image links
// such as QR codes) a "?token=" query parameter on GET requests.
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  let token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token && req.method === 'GET' && req.query.token) token = req.query.token;
  if (!token) return res.status(401).json({ ok: false, error: 'Authentication required' });
  try {
    const payload = jwt.verify(token, config.jwt.secret);
    const user = db.prepare(
      `SELECT u.id, u.username, u.full_name, u.status, r.name AS role
       FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?`
    ).get(payload.uid);
    if (!user || user.status !== 'ACTIVE') {
      return res.status(401).json({ ok: false, error: 'Account disabled or removed' });
    }
    req.user = user;
    next();
  } catch (e) {
    return res.status(401).json({ ok: false, error: 'Invalid or expired session' });
  }
}

// Require one of the given roles
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ ok: false, error: 'Authentication required' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ ok: false, error: 'Insufficient permissions' });
    }
    next();
  };
}

module.exports = { sign, requireAuth, requireRole };
