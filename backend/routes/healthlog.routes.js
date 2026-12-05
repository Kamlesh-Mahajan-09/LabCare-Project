// Health logs viewer (per computer trail)
const express = require('express');
const router = express.Router();
const { db } = require('../database/database');
const { requireAuth } = require('../middleware/auth');
router.get('/', requireAuth, (req, res) => {
  const { computerId, limit } = req.query;
  let sql = 'SELECT * FROM health_logs';
  const p = [];
  if (computerId) { sql += ' WHERE computer_id = ?'; p.push(computerId); }
  sql += ' ORDER BY id DESC LIMIT ?';
  p.push(limit ? parseInt(limit, 10) : 300);
  res.json({ ok: true, logs: db.prepare(sql).all(...p) });
});
module.exports = router;
