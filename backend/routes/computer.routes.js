const express = require('express');
const router = express.Router();
const c = require('../controllers/computer.controller');
const { requireAuth, requireRole } = require('../middleware/auth');

router.get('/', requireAuth, c.list);
router.get('/:id', requireAuth, c.detail);
router.get('/:id/history', requireAuth, c.history);
router.post('/', requireAuth, requireRole('SUPER_ADMIN'), c.register);
router.patch('/:id/deactivate', requireAuth, requireRole('SUPER_ADMIN'), c.deactivate);
router.delete('/:id', requireAuth, requireRole('SUPER_ADMIN'), c.remove);
module.exports = router;
