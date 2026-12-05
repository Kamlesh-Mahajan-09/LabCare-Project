// ============================================================
// LabCare - Dashboard controller
// Combined summary + notifications + server status.
// When there are ZERO computers it returns ZERO counters (no demo data).
//
// SCAN MODEL: the agent reports once per boot, so there is no live
// "online/offline" state. Computers are REGISTERED (no scan yet) or
// REPORTED (at least one scan stored). The dashboard shows
// "Last Scan" times instead of pretending a PC is live right now.
// ============================================================
const { db } = require('../database/database');
const settings = require('../services/settings.service');
const notification = require('../services/notification.service');
const config = require('../config/config');

function summary(req, res) {
  const total = db.prepare('SELECT COUNT(*) c FROM computers WHERE is_active = 1').get().c;
  const reported = db.prepare("SELECT COUNT(*) c FROM computers WHERE status='REPORTED' AND is_active=1").get().c;
  const awaitingScan = db.prepare("SELECT COUNT(*) c FROM computers WHERE status='REGISTERED' AND is_active=1").get().c;
  const healthy = db.prepare("SELECT COUNT(*) c FROM computers WHERE health_status='HEALTHY' AND is_active=1").get().c;
  const warning = db.prepare("SELECT COUNT(*) c FROM computers WHERE health_status='WARNING' AND is_active=1").get().c;
  const critical = db.prepare("SELECT COUNT(*) c FROM computers WHERE health_status='CRITICAL' AND is_active=1").get().c;
  const openFaults = db.prepare("SELECT COUNT(*) c FROM faults WHERE status IN ('OPEN','IN_PROGRESS')").get().c;
  const pendingMaintenance = db.prepare("SELECT COUNT(*) c FROM maintenance_schedule WHERE status='SCHEDULED'").get().c;

  const computers = db.prepare(
    `SELECT id, pc_id, computer_name, lab, room, status, health_score, health_status, last_seen
     FROM computers WHERE is_active = 1 ORDER BY pc_id`).all();

  const lastScan = db.prepare('SELECT MAX(received_at) m FROM scan_reports').get().m;

  res.json({
    ok: true,
    empty: total === 0,
    totals: { total, reported, awaitingScan, healthy, warning, critical, openFaults, pendingMaintenance },
    computers,
    lastScan
  });
}

function notifications(req, res) {
  const listed = notification.list({ limit: 50 });
  res.json({ ok: true, unread: notification.unreadCount(), notifications: listed });
}
function markRead(req, res) { notification.markRead(parseInt(req.params.id, 10)); res.json({ ok: true }); }
function markAllRead(req, res) { notification.markAllRead(); res.json({ ok: true }); }

// Server / database status. Primary/Backup role is configuration-based
// (this deployment is the "primary" unless configured as backup).
function status(req, res) {
  let dbOk = true;
  try { db.prepare('SELECT 1').get(); } catch (e) { dbOk = false; }
  res.json({
    ok: true,
    server: 'ONLINE',
    database: dbOk ? 'ONLINE' : 'OFFLINE',
    role: process.env.SERVER_ROLE || 'PRIMARY',
    peerServerUrl: process.env.PEER_SERVER_URL || null,
    totalScans: db.prepare('SELECT COUNT(*) c FROM scan_reports').get().c,
    lastScan: db.prepare('SELECT MAX(received_at) m FROM scan_reports').get().m,
    latestAgentVersion: settings.get('latest_agent_version', config.agent.latestVersion)
  });
}

module.exports = { summary, notifications, markRead, markAllRead, status };
