const express = require('express');
const router = express.Router();
const c = require('../controllers/maintenance.controller');
const { requireAuth, requireRole } = require('../middleware/auth');

// records
router.get('/', requireAuth, c.listRecords);
router.post('/', requireAuth, requireRole('SUPER_ADMIN', 'LAB_ADMIN', 'TECHNICIAN'), c.createRecord);
router.patch('/:id', requireAuth, requireRole('SUPER_ADMIN', 'LAB_ADMIN', 'TECHNICIAN'), c.updateRecord);

// schedule / reminders
router.get('/schedule', requireAuth, c.listSchedule);
router.post('/schedule', requireAuth, requireRole('SUPER_ADMIN', 'LAB_ADMIN'), c.createSchedule);
router.patch('/schedule/:id', requireAuth, requireRole('SUPER_ADMIN', 'LAB_ADMIN', 'TECHNICIAN'), c.updateSchedule);
module.exports = router;
