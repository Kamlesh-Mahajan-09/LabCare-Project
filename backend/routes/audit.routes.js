const express = require('express');
const router = express.Router();
const c = require('../controllers/audit.controller');
const { requireAuth, requireRole } = require('../middleware/auth');
router.get('/', requireAuth, requireRole('SUPER_ADMIN'), c.list);
module.exports = router;
