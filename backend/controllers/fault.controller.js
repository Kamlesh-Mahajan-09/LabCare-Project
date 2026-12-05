// ============================================================
// LabCare - Fault controller
// ============================================================
const faultSvc = require('../services/fault.service');
const audit = require('../services/audit.service');
const { db } = require('../database/database');

function list(req, res) {
  const { status, severity, computerId } = req.query;
  const faults = faultSvc.list({ status, severity, computerId: computerId ? parseInt(computerId, 10) : undefined });
  res.json({ ok: true, count: faults.length, faults });
}

function update(req, res) {
  const { status, assigned_technician, resolution } = req.body || {};
  const before = db.prepare('SELECT * FROM faults WHERE id = ?').get(req.params.id);
  const updated = faultSvc.update(req.params.id, { status, assigned_technician, resolution });
  if (!updated) return res.status(404).json({ ok: false, error: 'Fault not found' });
  audit.log({ userId: req.user.id, username: req.user.username, action: 'FAULT_UPDATE',
    targetType: 'fault', targetId: req.params.id, result: 'SUCCESS',
    details: `status ${before ? before.status : '?'} -> ${status || '?'}` });
  res.json({ ok: true, fault: updated });
}

module.exports = { list, update };
