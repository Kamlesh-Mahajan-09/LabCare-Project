// ============================================================
// LabCare - Physical inspection controller
// Inspections are REAL human observations recorded by authorized
// users (Lab Admin / Technician / Super Admin) from the mobile
// inspection page. The software never claims to have physically
// tested a device - it only stores what the inspector observed.
// ============================================================
const { db } = require('../database/database');
const audit = require('../services/audit.service');

const DEVICE_VALUES = ['WORKING', 'NOT WORKING', 'NEEDS ATTENTION', 'NOT CHECKED'];
const RESULT_VALUES = ['PASS', 'ISSUES FOUND', 'NEEDS ATTENTION'];

// GET /api/inspections  (list, optionally by computer)
function list(req, res) {
  const { computerId, limit } = req.query;
  let sql = `SELECT i.*, c.pc_id, c.computer_name FROM inspections i
             JOIN computers c ON c.id = i.computer_id WHERE 1=1`;
  const p = [];
  if (computerId) { sql += ' AND i.computer_id = ?'; p.push(computerId); }
  sql += ' ORDER BY i.id DESC LIMIT ?';
  p.push(limit ? parseInt(limit, 10) : 300);
  res.json({ ok: true, inspections: db.prepare(sql).all(...p) });
}

// GET /api/inspections/by-qr/:pcId - resolve a scanned QR code to
// the computer record the inspector needs. Requires authentication:
// a QR code only identifies the PC, it never grants access by itself.
function byQr(req, res) {
  const c = db.prepare('SELECT id, pc_id, computer_name, lab, room, status, health_score, health_status FROM computers WHERE pc_id = ?')
    .get(req.params.pcId);
  if (!c) return res.status(404).json({ ok: false, error: 'Unknown computer code' });
  res.json({ ok: true, computer: c });
}

// POST /api/inspections - record one inspection.
// Body: { computerId, clientRef?, keyboard, mouse, monitor, network,
//         powerCables, physicalDamage, otherObservations, notes, result, inspectedAt? }
// clientRef makes offline submissions idempotent: a phone that retries
// an offline inspection sends the SAME clientRef, and the UNIQUE
// constraint prevents a second record.
function create(req, res) {
  const b = req.body || {};
  // Resolve the computer by id, or by pcId (used when a phone syncs an
  // inspection that was saved offline from a QR code scan).
  const computer = b.computerId
    ? db.prepare('SELECT id, pc_id FROM computers WHERE id = ?').get(b.computerId)
    : (b.pcId ? db.prepare('SELECT id, pc_id FROM computers WHERE pc_id = ?').get(b.pcId) : null);
  if (!computer) return res.status(404).json({ ok: false, error: 'Computer not found' });

  const devices = { keyboard: b.keyboard, mouse: b.mouse, monitor: b.monitor,
                    network: b.network, powerCables: b.powerCables, physicalDamage: b.physicalDamage };
  for (const [k, v] of Object.entries(devices)) {
    if (v !== undefined && v !== null && !DEVICE_VALUES.includes(v)) {
      return res.status(400).json({ ok: false, error: `Invalid value for ${k}` });
    }
  }
  if (b.result && !RESULT_VALUES.includes(b.result)) {
    return res.status(400).json({ ok: false, error: 'Invalid inspection result' });
  }
  const clientRef = b.clientRef || null;

  // Idempotent insert (offline retry safety)
  try {
    const info = db.prepare(
      `INSERT INTO inspections (client_ref, computer_id, inspector_id, inspector_name, keyboard, mouse,
        monitor, network, power_cables, physical_damage, other_observations, notes, result, inspected_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,COALESCE(?, datetime('now')))`
    ).run(clientRef, computer.id, req.user.id, req.user.full_name || req.user.username,
          b.keyboard || 'NOT CHECKED', b.mouse || 'NOT CHECKED', b.monitor || 'NOT CHECKED',
          b.network || 'NOT CHECKED', b.powerCables || 'NOT CHECKED', b.physicalDamage || 'NOT CHECKED',
          b.otherObservations || null, b.notes || null, b.result || 'NEEDS ATTENTION',
          b.inspectedAt || null);
    audit.log({ userId: req.user.id, username: req.user.username, action: 'INSPECTION_CREATE',
      targetType: 'inspection', targetId: info.lastInsertRowid, relatedPc: computer.pc_id, result: 'SUCCESS' });
    res.status(201).json({ ok: true, id: info.lastInsertRowid, duplicate: false });
  } catch (e) {
    if (clientRef && String(e.message).includes('UNIQUE')) {
      return res.json({ ok: true, duplicate: true });
    }
    throw e;
  }
}

module.exports = { list, byQr, create };
