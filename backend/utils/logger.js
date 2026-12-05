// ============================================================
// LabCare - Simple file + console logger
// Logs are written to backend/logs/. Passwords/tokens are NEVER logged.
// ============================================================
const fs = require('fs');
const path = require('path');

const LOG_DIR = path.resolve(__dirname, '..', 'logs');
if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true });

const LOG_FILE = path.join(LOG_DIR, 'server.log');

// Values that must never be written to the log file.
const SECRET_KEYS = ['password', 'token', 'agentToken', 'agent_token', 'authorization'];

function scrubbed(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const copy = Array.isArray(obj) ? [] : {};
  for (const [k, v] of Object.entries(obj)) {
    if (SECRET_KEYS.includes(k)) copy[k] = '***redacted***';
    else if (typeof v === 'object') copy[k] = scrubbed(v);
    else copy[k] = v;
  }
  return copy;
}

function write(level, message, meta) {
  const line = `[${new Date().toISOString()}] [${level}] ${message}` +
    (meta ? ' ' + JSON.stringify(scrubbed(meta)) : '');
  // eslint-disable-next-line no-console
  console.log(line);
  fs.appendFile(LOG_FILE, line + '\n', () => {});
}

module.exports = {
  info: (m, meta) => write('INFO', m, meta),
  warn: (m, meta) => write('WARN', m, meta),
  error: (m, meta) => write('ERROR', m, meta),
  LOG_FILE
};
