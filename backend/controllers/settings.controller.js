// ============================================================
// LabCare - Settings controller (SUPER_ADMIN)
// ============================================================
const settings = require('../services/settings.service');
const audit = require('../services/audit.service');
const backup = require('../services/backup.service');

function get(req, res) { res.json({ ok: true, settings: settings.getAll() }); }

function update(req, res) {
  const updates = req.body || {};
  Object.entries(updates).forEach(([k, v]) => settings.set(k, v));
  audit.log({ userId: req.user.id, username: req.user.username, action: 'SETTINGS_UPDATE',
    result: 'SUCCESS', details: Object.keys(updates).join(',') });
  res.json({ ok: true, settings: settings.getAll() });
}

// ---- Backups (admin only; files stored outside web folders) ----
function listBackups(req, res) { res.json({ ok: true, backups: backup.list() }); }

async function createBackup(req, res) {
  try {
    const b = await backup.createBackup('MANUAL', (req.body && req.body.note) || 'Manual backup', req.user.id);
    audit.log({ userId: req.user.id, username: req.user.username, action: 'BACKUP_CREATE', result: 'SUCCESS', details: b.filename });
    res.status(201).json({ ok: true, backup: b });
  } catch (e) {
    res.status(500).json({ ok: false, error: 'Backup failed' });
  }
}

async function restoreBackup(req, res) {
  try {
    const result = await backup.restore(parseInt(req.params.id, 10), req.body && req.body.confirm === true);
    audit.log({ userId: req.user.id, username: req.user.username, action: 'BACKUP_RESTORE', result: 'SUCCESS', details: result.restored });
    res.json({ ok: true, ...result });
  } catch (e) {
    audit.log({ userId: req.user.id, username: req.user.username, action: 'BACKUP_RESTORE', result: 'FAILURE', details: e.message });
    res.status(400).json({ ok: false, error: e.message });
  }
}

module.exports = { get, update, listBackups, createBackup, restoreBackup };
