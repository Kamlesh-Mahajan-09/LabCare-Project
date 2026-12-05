// ============================================================
// LabCare - First-run database initialiser
// Creates the schema (empty) and seeds ONLY:
//   - the three roles
//   - default system settings (thresholds, config)
//   - one default Super Admin user (from .env)
//
// It deliberately inserts ZERO computers, ZERO agents and ZERO
// monitoring records. The system starts at TOTAL COMPUTERS = 0.
// ============================================================
const bcrypt = require('bcryptjs');
const { db, applySchema } = require('./database');
const defaultSettings = require('./default-settings');
const config = require('../config/config');
const logger = require('../utils/logger');

function init() {
  applySchema();

  // ---- ROLES (fixed, structural) ----
  const roles = [
    ['SUPER_ADMIN', 'Full system control: users, PCs, faults, maintenance, reports, settings, backups'],
    ['LAB_ADMIN', 'Views all PCs and data; manages faults, maintenance and reports'],
    ['TECHNICIAN', 'Views assigned PCs and faults; updates maintenance with remarks']
  ];
  const insRole = db.prepare('INSERT OR IGNORE INTO roles (name, description) VALUES (?, ?)');
  roles.forEach(r => insRole.run(r[0], r[1]));

  // ---- DEFAULT SETTINGS (config only, no monitoring data) ----
  const insSetting = db.prepare('INSERT OR IGNORE INTO system_settings (key, value, category) VALUES (?, ?, ?)');
  defaultSettings.forEach(s => insSetting.run(s.key, s.value, s.category));

  // ---- DEFAULT SUPER ADMIN (only if there are NO users yet) ----
  const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (userCount === 0) {
    const adminRole = db.prepare('SELECT id FROM roles WHERE name = ?').get('SUPER_ADMIN');
    const hash = bcrypt.hashSync(config.defaultAdmin.password, 10);
    db.prepare(
      `INSERT INTO users (username, password_hash, full_name, role_id, status, must_change_password)
       VALUES (?, ?, ?, ?, 'ACTIVE', 1)`
    ).run(config.defaultAdmin.username, hash, config.defaultAdmin.fullName, adminRole.id);
    logger.info('Default Super Admin created', { username: config.defaultAdmin.username });
  } else {
    logger.info('Users already exist - default admin not created');
  }

  // ---- REPORT: prove ZERO monitoring data ----
  const tables = ['computers','agents','software_health','hardware_health','network_health',
                  'health_logs','faults','maintenance_records','maintenance_schedule','notifications','backups'];
  const counts = {};
  tables.forEach(t => { counts[t] = db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get().c; });
  logger.info('Initialisation complete - monitoring tables row counts', counts);

  console.log('\n=== LabCare database initialised ===');
  console.log(JSON.stringify(counts, null, 2));
  console.log(`Super Admin username: ${config.defaultAdmin.username}`);
  console.log('(Change the password on first login.)\n');
  return counts;
}

if (require.main === module) init();
module.exports = { init };
