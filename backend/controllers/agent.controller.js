// ============================================================
// LabCare - Agent controller
// Handles agent registration and ONE-SHOT scan report upload.
// There are NO heartbeats: the agent scans once per Windows boot
// session and POSTs one complete report. Re-sending the SAME
// report (offline retry) is detected by report_id and ignored.
// Every request is authenticated with the per-PC agent token.
// ============================================================
const { db } = require('../database/database');
const { hashToken } = require('../middleware/agentAuth');
const health = require('../services/health.service');
const settings = require('../services/settings.service');
const logger = require('../utils/logger');
const { now } = require('../utils/helpers');

// POST /api/agent/register - the agent presents its PC ID + token.
// The server activates the agent and binds the install date.
function register(req, res) {
  const row = req.agent;
  const version = (req.body && req.body.agentVersion) || null;
  const latest = settings.get('latest_agent_version', '1.0.0');
  const updateStatus = version ? (version === latest ? 'UP TO DATE' : 'UPDATE REQUIRED') : 'UNKNOWN';

  db.prepare(
    `UPDATE agents SET status = 'ACTIVE', agent_version = COALESCE(?, agent_version),
     latest_version = ?, update_status = ?, last_seen = datetime('now'),
     install_date = COALESCE(install_date, datetime('now')) WHERE id = ?`
  ).run(version, latest, updateStatus, row.id);

  db.prepare(`INSERT INTO health_logs (computer_id, log_type, severity, message) VALUES (?,?,?,?)`)
    .run(row.cid, 'AGENT', 'INFO', `Agent registered (version ${version || 'unknown'})`);
  logger.info('Agent registered', { pc: row.pc_id, version });
  res.json({ ok: true, pcId: row.pc_id, latestVersion: latest, updateStatus });
}

// POST /api/agent/report - ONE complete scan report.
// Body: { reportId, bootId, scannedAt, agentVersion, software{}, hardware{}, network{} }
// A report whose report_id is already stored is answered with
// ok:true + duplicate:true (so the agent can safely delete its
// pending copy) WITHOUT creating a second record.
function submitReport(req, res) {
  const row = req.agent;
  const payload = req.body || {};

  if (!payload.reportId || typeof payload.reportId !== 'string' || payload.reportId.length > 200) {
    return res.status(400).json({ ok: false, error: 'reportId is required' });
  }
  if (payload.scannedAt && !/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}/.test(payload.scannedAt)) {
    return res.status(400).json({ ok: false, error: 'scannedAt must be an ISO/UTC timestamp' });
  }
  const validate = require('../middleware/validate');
  const errs = validate.validateHealthPayload(payload);
  if (errs.length) return res.status(400).json({ ok: false, error: errs.join('; ') });

  try {
    const result = health.processScan(row.cid, row.pc_id, payload, 'DIRECT');
    if (!result.duplicate) {
      // keep agent metadata fresh
      const latest = settings.get('latest_agent_version', '1.0.0');
      if (payload.agentVersion) {
        const updateStatus = payload.agentVersion === latest ? 'UP TO DATE' : 'UPDATE REQUIRED';
        db.prepare(`UPDATE agents SET agent_version = ?, latest_version = ?, update_status = ?,
                    last_seen = datetime('now'), status = 'ACTIVE' WHERE id = ?`)
          .run(payload.agentVersion, latest, updateStatus, row.id);
      }
    }
    // 200 in both cases: the server HAS this report, so the agent may
    // delete its local pending copy either way.
    res.json({ ok: true, duplicate: result.duplicate, health: result.duplicate ? undefined : result.health });
  } catch (e) {
    logger.error('Scan report failed', { pc: row.pc_id, error: e.message });
    res.status(500).json({ ok: false, error: 'Failed to store scan report' });
  }
}

module.exports = { register, submitReport };
