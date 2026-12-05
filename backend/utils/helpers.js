// ============================================================
// LabCare - Shared helpers
// ============================================================

// Return current timestamp as "YYYY-MM-DD HH:MM:SS" (matches SQLite datetime('now'), UTC)
function now() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

// UTC "now" from SQLite for consistent comparisons
function safeJsonParse(str, fallback) {
  if (!str) return fallback;
  try { return JSON.parse(str); } catch (e) { return fallback; }
}

function toInt(v, def) {
  const n = parseInt(v, 10);
  return Number.isNaN(n) ? def : n;
}

function toFloat(v, def) {
  const n = parseFloat(v);
  return Number.isNaN(n) ? def : n;
}

// Format a byte count into a human readable string
function humanBytes(bytes) {
  if (bytes === null || bytes === undefined) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0, n = Number(bytes);
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

module.exports = { now, safeJsonParse, toInt, toFloat, humanBytes };
