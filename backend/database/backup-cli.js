// ============================================================
// LabCare - Database backup CLI
// Usage:  node database/backup-cli.js            -> create a manual backup
//         node database/backup-cli.js list       -> list known backups
// Backups are written to backend/database/backups/ (NOT web-served).
// ============================================================
require('./database'); // opens the shared DB connection
const backup = require('../services/backup.service');

const cmd = process.argv[2] || 'create';

if (cmd === 'list') {
  const rows = backup.list();
  if (!rows.length) console.log('No backups found.');
  else rows.forEach(b => console.log(`#${b.id}  ${b.filename}  ${(b.size_bytes/1024).toFixed(1)} KB  ${b.kind}  ${b.created_at}`));
  process.exit(0);
} else {
  backup.createBackup('MANUAL', 'CLI backup').then(b => {
    console.log(`Backup created: #${b.id} ${b.filename} (${(b.size_bytes/1024).toFixed(1)} KB)`);
    process.exit(0);
  }).catch(e => { console.error('Backup failed:', e.message); process.exit(1); });
}
