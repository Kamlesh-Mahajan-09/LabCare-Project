const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const path = require('path');

const config = require('./config/config');
const logger = require('./utils/logger');
const { db, applySchema } = require('./database/database');
const settings = require('./services/settings.service');
const backup = require('./services/backup.service');
const { init } = require('./database/init');

const app = express();
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Custom morgan token for Indian Standard Time (IST) configuration
morgan.token('local-date', () => {
  return new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' });
});
app.use(morgan(':local-date :method :url :status :res[content-length] - :response-time ms', {
  stream: { write: (m) => logger.info(m.trim()) }
}));

// Route root POST requests from LabCare-Agent directly to the agent report endpoint
app.post('/', (req, res, next) => {
  const ua = req.headers['user-agent'] || '';
  if (ua.includes('LabCare-Agent') || req.headers['x-agent-token']) {
    req.url = '/api/agent/report';
  }
  next();
});

const limiter = rateLimit({ windowMs: 60 * 1000, max: 300, standardHeaders: true, legacyHeaders: false });
app.use('/api/', limiter);

app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/agent', require('./routes/agent.routes'));
app.use('/api/computers', require('./routes/computer.routes'));
app.use('/api/dashboard', require('./routes/dashboard.routes'));
app.use('/api/faults', require('./routes/fault.routes'));
app.use('/api/maintenance', require('./routes/maintenance.routes'));
app.use('/api/reports', require('./routes/report.routes'));
app.use('/api/users', require('./routes/user.routes'));
app.use('/api/audit-logs', require('./routes/audit.routes'));
app.use('/api/settings', require('./routes/settings.routes'));
app.use('/api/health-logs', require('./routes/healthlog.routes'));
app.use('/api/inspections', require('./routes/inspection.routes'));
app.use('/api/agent-download', require('./routes/agentDownload.routes'));
app.use('/api/qr', require('./routes/qr.routes'));
app.use('/api/software', require('./routes/software.routes'));
app.use('/api/hardware', require('./routes/hardware.routes'));
app.use('/api/network', require('./routes/network.routes'));

const healthCtrl = require('./controllers/health.controller');
const { requireAuth } = require('./middleware/auth');
app.get('/api/computers/:id/software', requireAuth, healthCtrl.software);
app.get('/api/computers/:id/hardware', requireAuth, healthCtrl.hardware);
app.get('/api/computers/:id/network', requireAuth, healthCtrl.network);
app.get('/api/computers/:id/inspections', requireAuth, healthCtrl.inspections);
app.get('/api/computers/:id/scans', requireAuth, healthCtrl.scans);

app.get('/api/ping', (req, res) => res.json({ ok: true, service: 'LabCare', time: new Date().toISOString() }));

const FRONTEND = path.resolve(__dirname, '..', 'frontend');
app.use(express.static(FRONTEND));
app.get('/', (req, res) => res.sendFile(path.join(FRONTEND, 'index.html')));

app.use('/api', (req, res) => res.status(404).json({ ok: false, error: 'Endpoint not found' }));

app.use((err, req, res, next) => {
  logger.error('Unhandled error', { error: err.message });
  res.status(500).json({ ok: false, error: 'Internal server error' });
});

function start() {
  applySchema();
  settings.seedIfEmpty();
  init();

  const server = app.listen(config.port, config.host, () => {
    logger.info('LabCare server started on http://' + config.host + ':' + config.port);
    console.log('\n  LabCare Central Server running');
    console.log('  Local:   http://localhost:' + config.port);
    console.log('  LAN:     http://<THIS-PC-LAN-IP>:' + config.port + '\n');
  });
  process.on('unhandledRejection', (e) => logger.error('Unhandled rejection', { error: String(e) }));
  process.on('uncaughtException', (e) => logger.error('Uncaught exception', { error: e.message }));
  return server;
}

if (require.main === module) start();
module.exports = { app, start };
