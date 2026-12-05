const express = require('express');
const router = express.Router();
const c = require('../controllers/health.controller');
const { requireAuth } = require('../middleware/auth');
router.get('/', requireAuth, c.softwareAll);
router.get('/:id', requireAuth, c.software);
module.exports = router;
