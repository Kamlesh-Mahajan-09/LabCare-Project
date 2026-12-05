// ============================================================
// LabCare - Lightweight input validation helpers
// ============================================================
function isNonEmptyString(v) { return typeof v === 'string' && v.trim().length > 0; }

function requireFields(fields) {
  return (req, res, next) => {
    const missing = [];
    for (const f of fields) {
      const v = req.body ? req.body[f] : undefined;
      if (v === undefined || v === null || v === '') missing.push(f);
    }
    if (missing.length) {
      return res.status(400).json({ ok: false, error: `Missing required fields: ${missing.join(', ')}` });
    }
    next();
  };
}

// Agent payload: sane numeric ranges only (guards against corrupt data)
function validateHealthPayload(payload) {
  const errs = [];
  const pct = (v) => v === undefined || v === null || (typeof v === 'number' && v >= 0 && v <= 100);
  if (payload.software) {
    const s = payload.software;
    if (!pct(s.cpu_usage)) errs.push('cpu_usage out of range');
    if (!pct(s.ram_usage)) errs.push('ram_usage out of range');
    if (!pct(s.disk_usage)) errs.push('disk_usage out of range');
  }
  if (payload.network && payload.network.latency_ms != null && typeof payload.network.latency_ms !== 'number') {
    errs.push('latency_ms must be a number');
  }
  return errs;
}

module.exports = { isNonEmptyString, requireFields, validateHealthPayload };
