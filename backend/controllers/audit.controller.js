// ============================================================
// LabCare - Audit log controller (read-only)
// ============================================================
const audit = require('../services/audit.service');
function list(req, res) {
  const { limit, action, username } = req.query;
  res.json({ ok: true, logs: audit.list({ limit: limit ? parseInt(limit, 10) : 300, action, username }) });
}
module.exports = { list };
