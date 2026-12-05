// ============================================================
// LabCare - QR code routes (authorized dashboard users only)
// ============================================================
const express = require('express');
const router = express.Router();
const c = require('../controllers/qr.controller');
const { requireAuth } = require('../middleware/auth');
router.get('/:id', requireAuth, c.computerQr);
module.exports = router;
