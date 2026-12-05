// ============================================================
// LabCare - SQLite connection (better-sqlite3, synchronous)
// Exposes the shared database handle plus small query helpers.
// ============================================================
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const config = require('../config/config');
const logger = require('../utils/logger');

const dbDir = path.dirname(config.db.file);
if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });

let db;
try {
  db = new Database(config.db.file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  logger.info('Database opened', { file: config.db.file });
} catch (err) {
  logger.error('Database unavailable', { error: err.message });
  throw err;
}

// Run the schema file (CREATE TABLE IF NOT EXISTS ...). Safe to run every boot.
function applySchema() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  db.exec(sql);
  logger.info('Schema applied');
}

module.exports = { db, applySchema };
