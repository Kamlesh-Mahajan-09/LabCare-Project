// ============================================================
// LabCare - Agent authentication middleware
// ============================================================
const crypto = require('crypto');
const { db } = require('../database/database');

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token).trim()).digest('hex');
}

function requireAgent(req, res, next) {
  const rawPcId = req.headers['x-agent-pc-id'] || (req.body && req.body.pcId);
  const rawToken = req.headers['x-agent-token'] || (req.body && req.body.agentToken);

  const pcId = rawPcId ? String(rawPcId).replace(/^"|"$/g, '').trim() : '';
  const token = rawToken ? String(rawToken).replace(/^"|"$/g, '').trim() : '';

  if (!pcId || !token) {
    console.log('[AUTH DEBUG] Missing credentials:', { pcId, hasToken: Boolean(token) });
    return res.status(401).json({ ok: false, error: 'Missing agent credentials' });
  }

  const row = db.prepare(
    `SELECT a.*, c.id AS cid, c.pc_id, c.is_active, c.status AS cstatus
     FROM agents a JOIN computers c ON c.id = a.computer_id
     WHERE c.pc_id = ?`
  ).get(pcId);

  if (!row) {
    console.log('[AUTH DEBUG] Unknown PC ID received:', pcId);
    return res.status(401).json({ ok: false, error: 'Unknown PC - register it first' });
  }

  const expectedHash = String(row.agent_token_hash || '').trim();
  const providedHash = hashToken(token);

  if (expectedHash !== providedHash && expectedHash !== token) {
    console.log('[AUTH DEBUG] Token mismatch for PC:', pcId, {
      receivedTokenLength: token.length,
      expectedHint: row.agent_token_hint
    });
    return res.status(401).json({ ok: false, error: 'Invalid agent token' });
  }

  if (row.status === 'DISABLED' || row.is_active === 0) {
    return res.status(403).json({ ok: false, error: 'Agent or PC is deactivated' });
  }

  req.agent = row;
  req.computerId = row.cid;
  next();
}

module.exports = { requireAgent, hashToken };
