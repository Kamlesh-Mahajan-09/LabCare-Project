// ============================================================
// LabCare - System settings service (admin-configurable, DB backed)
// ============================================================
const { db } = require('../database/database');
const defaultSettings = require('../database/default-settings');

function getAll() {
  seedIfEmpty();
  return db.prepare('SELECT key, value, category, updated_at FROM system_settings ORDER BY category, key').all();
}
function getMap() {
  const m = {};
  getAll().forEach(r => { m[r.key] = r.value; });
  return m;
}
function get(key, def) {
  const r = db.prepare('SELECT value FROM system_settings WHERE key = ?').get(key);
  return r ? r.value : def;
}
function getNumber(key, def) {
  const n = parseFloat(get(key));
  return Number.isNaN(n) ? def : n;
}
function set(key, value) {
  db.prepare(
    `INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  ).run(key, String(value));
}
function seedIfEmpty() {
  const ins = db.prepare('INSERT OR IGNORE INTO system_settings (key, value, category) VALUES (?, ?, ?)');
  defaultSettings.forEach(s => ins.run(s.key, s.value, s.category));
}
module.exports = { getAll, getMap, get, getNumber, set, seedIfEmpty };
