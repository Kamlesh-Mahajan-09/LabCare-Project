// ============================================================
// LabCare - QR code controller
// Generates a QR code that identifies a registered computer.
// The QR contains ONLY the inspection page URL + pc_id - never
// passwords, tokens or secrets. Opening the inspection page still
// requires a normal authenticated login.
// ============================================================
const { db } = require('../database/database');
const QRCode = require('qrcode');

// GET /api/qr/:computerId  -> PNG image (requires dashboard auth)
async function computerQr(req, res) {
  const c = db.prepare('SELECT id, pc_id FROM computers WHERE id = ?').get(req.params.id || req.params.computerId);
  if (!c) return res.status(404).json({ ok: false, error: 'Computer not found' });

  // Base URL: prefer PUBLIC_BASE_URL (deployment), fall back to request origin.
  const base = process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.get('host')}`;
  const inspectUrl = `${base}/inspect.html?pc=${encodeURIComponent(c.pc_id)}`;

  try {
    const png = await QRCode.toBuffer(inspectUrl, { width: 320, margin: 2 });
    res.type('image/png');
    res.setHeader('Content-Disposition', `inline; filename="qr-${c.pc_id}.png"`);
    res.send(png);
  } catch (e) {
    res.status(500).json({ ok: false, error: 'QR generation failed' });
  }
}

module.exports = { computerQr };
