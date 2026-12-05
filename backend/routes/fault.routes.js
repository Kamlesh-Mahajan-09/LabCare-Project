const express = require('express');
const router = express.Router();
const c = require('../controllers/fault.controller');
const { requireAuth, requireRole } = require('../middleware/auth');
router.get('/', requireAuth, c.list);
router.patch('/:id', requireAuth, requireRole('SUPER_ADMIN', 'LAB_ADMIN', 'TECHNICIAN'), c.update);
module.exports = router;
