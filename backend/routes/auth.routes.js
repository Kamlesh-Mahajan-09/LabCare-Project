const express = require('express');
const router = express.Router();
const c = require('../controllers/auth.controller');
const { requireAuth } = require('../middleware/auth');
const { requireFields } = require('../middleware/validate');

router.post('/login', requireFields(['username', 'password']), c.login);
router.post('/logout', requireAuth, c.logout);
router.get('/me', requireAuth, c.me);
router.post('/change-password', requireAuth, c.changePassword);
module.exports = router;
