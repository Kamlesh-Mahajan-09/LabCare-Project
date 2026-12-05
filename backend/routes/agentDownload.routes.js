// ============================================================
// LabCare - Agent download routes
// Mounted at /api/agent-download in server.js
//   GET /        download LabCareAgent.exe (SUPER_ADMIN, LAB_ADMIN)
//   GET /check   tells the dashboard whether the file exists
// ============================================================
const express = require('express');
const router = express.Router();
const c = require('../controllers/agentDownload.controller');
const { requireAuth, requireRole } = require('../middleware/auth');

router.get('/', requireAuth, requireRole('SUPER_ADMIN', 'LAB_ADMIN'), c.download);
router.get('/check', requireAuth, requireRole('SUPER_ADMIN', 'LAB_ADMIN'), c.check);

module.exports = router;
