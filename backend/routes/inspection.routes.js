// ============================================================
// LabCare - Physical inspection routes (authorized users only)
// ============================================================
const express = require('express');
const router = express.Router();
const c = require('../controllers/inspection.controller');
const { requireAuth, requireRole } = require('../middleware/auth');

router.get('/', requireAuth, c.list);
router.get('/by-qr/:pcId', requireAuth, c.byQr);
router.post('/', requireAuth, requireRole('SUPER_ADMIN', 'LAB_ADMIN', 'TECHNICIAN'), c.create);
module.exports = router;
