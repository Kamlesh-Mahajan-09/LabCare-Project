// ============================================================
// LabCare - Agent routes (authenticated with per-PC agent token)
// No heartbeat endpoint: the agent submits ONE scan report per
// Windows boot session.
// ============================================================
const express = require('express');
const router = express.Router();
const c = require('../controllers/agent.controller');
const { requireAgent } = require('../middleware/agentAuth');

router.post('/register', requireAgent, c.register);
router.post('/report', requireAgent, c.submitReport);
module.exports = router;
