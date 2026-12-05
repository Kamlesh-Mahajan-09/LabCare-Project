// ============================================================
// LabCare - Database backup & restore service (admin only via routes)
// Uses the better-sqlite3 built-in .backup() API, which produces a
// consistent copy even while the database is in use (no manual file
// copy of a live DB).
// Backup files are stored OUTSIDE the web-served folders and are
// never exposed through an unrestricted public URL.
// ============================================================
const fs = require('fs');
const path = require('path');
const { db } = require('../database/database');
const config = require('../config/config');
const logger = require('../utils/logger');

function ensureDir() { if (!fs.existsSync(config.db.backupsDir)) fs.mkdirSync(config.db.backupsDir, { recursive: true }); }

function createBackup(kind = 'MANUAL', note = '', userId = null) {
  ensureDir();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `labcare-${kind.toLowerCase()}-${stamp}.db`;
  const dest = path.join(config.db.backupsDir, filename);
  // Async .backup() API copies the database safely (WAL-aware).
  return db.backup(dest).then(() => {
    const size = fs.statSync(dest).size;
    const info = db.prepare('INSERT INTO backups (filename, size_bytes, kind, note, created_by) VALUES (?,?,?,?,?)')
      .run(filename, size, kind, note, userId);
    logger.info('Backup created', { filename, size });
    return { id: info.lastInsertRowid, filename, size_bytes: size, kind, note };
  });
}

function list() {
  return db.prepare('SELECT * FROM backups ORDER BY id DESC').all();
}

function restore(id, confirm) {
  if (confirm !== true) throw new Error('Restore requires explicit confirmation');
  const b = db.prepare('SELECT * FROM backups WHERE id = ?').get(id);
  if (!b) throw new Error('Backup not found');
  const src = path.join(config.db.backupsDir, b.filename);
  if (!fs.existsSync(src)) throw new Error('Backup file missing on disk');
  if (b.filename.includes('..') || path.resolve(src) !== path.resolve(config.db.backupsDir, b.filename)) {
    throw new Error('Invalid backup path');
  }
  // Safety backup of the CURRENT database before replacing it.
  return createBackup('SAFETY', `Auto safety backup before restoring ${b.filename}`).then(() => {
    db.close();
    fs.copyFileSync(src, config.db.file);
    logger.warn('Database restored', { filename: b.filename });
    return { restored: b.filename, note: 'Server must be restarted to reopen the restored database.' };
  });
}

module.exports = { createBackup, list, restore };
