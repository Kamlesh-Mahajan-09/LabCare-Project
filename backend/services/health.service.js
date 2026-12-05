// ============================================================
// LabCare - Health processing service
// - stores one REAL scan report per agent submission (idempotent)
// - evaluates configurable thresholds (documented rules)
// - computes a data-driven Health Score (0-100)
//
// SCAN MODEL: the agent scans ONCE per Windows boot session and
// uploads ONE report. There are no heartbeats and no periodic
// samples. "last_seen" on a computer = time of its last scan.
// ============================================================
const { db } = require('../database/database');
const settings = require('./settings.service');
const faultSvc = require('./fault.service');
const notification = require('./notification.service');
const logger = require('../utils/logger');

// ---- Health score: derived ONLY from real measured values ----
// Rules (documented in the README):
//   - Start at 100.
//   - CPU / RAM / Disk pressure at scan time: -7 if at/above the warning
//     threshold, -15 if at/above the midpoint, -30 if at/above critical.
//   - Network adapter not connected: -20. Adapter connected but no
//     internet: -8.
//   - Keyboard/mouse not detected by Windows: -10 each. No monitor: -10.
//   - Each open CRITICAL fault: -15. Each open WARNING fault: -7.
//   - Missing metrics simply contribute no penalty (never fake data).
function computeHealthScore(m) {
  let score = 100;
  const s = settings;

  const pressure = (value, warn, crit) => {
    if (value === null || value === undefined) return 0;
    if (value >= crit) return 30;
    if (value >= warn) return 15;
    if (value >= (warn + crit) / 2) return 7;
    return 0;
  };
  score -= pressure(m.cpu, s.getNumber('cpu_warning_threshold', 75), s.getNumber('cpu_critical_threshold', 90));
  score -= pressure(m.ram, s.getNumber('ram_warning_threshold', 75), s.getNumber('ram_critical_threshold', 90));
  score -= pressure(m.disk, s.getNumber('disk_warning_threshold', 80), s.getNumber('disk_critical_threshold', 90));

  if (m.networkConnected === false) score -= 20;
  else if (m.internetOk === false) score -= 8;

  if (m.keyboard === 'NOT DETECTED') score -= 10;
  if (m.mouse === 'NOT DETECTED') score -= 10;
  if (m.monitorCount === 0) score -= 10;

  score -= (m.criticalFaults || 0) * 15;
  score -= (m.warningFaults || 0) * 7;

  score = Math.max(0, Math.min(100, Math.round(score)));
  const status = score >= 80 ? 'HEALTHY' : score >= 60 ? 'WARNING' : 'CRITICAL';
  return { score, status };
}

// ---- Fault rules (documented in the README) ----
// A fault is only created from REAL measured values in the scan.
// Missing/unsupported metrics never create faults.
function evaluateThresholdFaults(computerId, pcId, sw, hw, net) {
  const cpuW = settings.getNumber('cpu_warning_threshold', 75);
  const cpuC = settings.getNumber('cpu_critical_threshold', 90);
  const ramW = settings.getNumber('ram_warning_threshold', 75);
  const ramC = settings.getNumber('ram_critical_threshold', 90);
  const diskW = settings.getNumber('disk_warning_threshold', 80);
  const diskC = settings.getNumber('disk_critical_threshold', 90);

  const sev = (v, warn, crit) => (v >= crit ? 'CRITICAL' : 'WARNING');
  const conds = [];

  if (sw && sw.cpu_usage !== null && sw.cpu_usage !== undefined && sw.cpu_usage >= cpuW) {
    conds.push({ type: 'HIGH_CPU_USAGE', active: true, severity: sev(sw.cpu_usage, cpuW, cpuC),
      description: `CPU usage was ${Number(sw.cpu_usage).toFixed(1)}% at scan time (warning ${cpuW}%, critical ${cpuC}%)` });
  } else conds.push({ type: 'HIGH_CPU_USAGE', active: false });

  if (sw && sw.ram_usage !== null && sw.ram_usage !== undefined && sw.ram_usage >= ramW) {
    conds.push({ type: 'HIGH_RAM_USAGE', active: true, severity: sev(sw.ram_usage, ramW, ramC),
      description: `RAM usage was ${Number(sw.ram_usage).toFixed(1)}% at scan time` });
  } else conds.push({ type: 'HIGH_RAM_USAGE', active: false });

  if (sw && sw.disk_usage !== null && sw.disk_usage !== undefined && sw.disk_usage >= diskW) {
    conds.push({ type: 'LOW_DISK_SPACE', active: true, severity: sev(sw.disk_usage, diskW, diskC),
      description: `Disk usage was ${Number(sw.disk_usage).toFixed(1)}% at scan time (only ${sw.disk_free} GB free)` });
  } else conds.push({ type: 'LOW_DISK_SPACE', active: false });

  if (net && net.connection_status) {
    const netConnected = net.connection_status === 'CONNECTED';
    conds.push({ type: 'NETWORK_ISSUE', active: !netConnected, severity: 'CRITICAL',
      description: 'Network adapter was not connected at scan time' });
    conds.push({ type: 'INTERNET_DISCONNECTED', active: netConnected && net.internet_status === 'NO INTERNET',
      severity: 'WARNING', description: 'Adapter connected but internet was not reachable at scan time' });
  }
  if (hw && hw.keyboard_status) {
    conds.push({ type: 'KEYBOARD_NOT_DETECTED', active: hw.keyboard_status !== 'CONNECTED', severity: 'WARNING',
      description: 'Windows did not recognize a keyboard at scan time' });
  }
  if (hw && hw.mouse_status) {
    conds.push({ type: 'MOUSE_NOT_DETECTED', active: hw.mouse_status !== 'CONNECTED', severity: 'WARNING',
      description: 'Windows did not recognize a pointing device at scan time' });
  }
  if (hw && hw.monitor_count !== null && hw.monitor_count !== undefined) {
    conds.push({ type: 'MONITOR_NOT_DETECTED', active: (hw.monitor_count || 0) === 0, severity: 'WARNING',
      description: 'No display device was detected at scan time' });
  }
  return conds;
}

// ---- Process one COMPLETE scan report from a real agent ----
// Idempotent: if this reportId was already stored, nothing is inserted
// again and { duplicate: true } is returned. This makes offline retries
// (the same report sent more than once) completely safe.
function processScan(computerId, pcId, payload, delivery) {
  const sw = payload.software || null;
  const hw = payload.hardware || null;
  const net = payload.network || null;

  // 1) Idempotency: try to claim this report_id first.
  try {
    db.prepare(
      `INSERT INTO scan_reports (report_id, boot_id, computer_id, agent_version, scanned_at, delivery, payload_json)
       VALUES (?,?,?,?,?,?,?)`
    ).run(payload.reportId, payload.bootId || null, computerId, payload.agentVersion || null,
          payload.scannedAt || null, delivery || 'DIRECT', JSON.stringify(payload));
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) {
      logger.info('Duplicate scan report ignored', { pc: pcId, reportId: payload.reportId });
      return { duplicate: true };
    }
    throw e;
  }
  const scanRow = db.prepare('SELECT id FROM scan_reports WHERE report_id = ?').get(payload.reportId);

  // 2) Store the real samples.
  let swId = null, hwId = null, netId = null;
  if (sw) {
    swId = db.prepare(`INSERT INTO software_health
      (computer_id, cpu_usage, cpu_model, cpu_cores, cpu_threads, ram_total, ram_used, ram_available,
       ram_usage, disk_total, disk_used, disk_free, disk_usage, os_name, os_version, architecture,
       uptime_seconds, process_count, recorded_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,COALESCE(?, datetime('now')))`).run(
      computerId, sw.cpu_usage ?? null, sw.cpu_model ?? null, sw.cpu_cores ?? null, sw.cpu_threads ?? null,
      sw.ram_total ?? null, sw.ram_used ?? null, sw.ram_available ?? null, sw.ram_usage ?? null,
      sw.disk_total ?? null, sw.disk_used ?? null, sw.disk_free ?? null, sw.disk_usage ?? null,
      sw.os_name ?? null, sw.os_version ?? null, sw.architecture ?? null,
      sw.uptime_seconds ?? null, sw.process_count ?? null, payload.scannedAt ?? null).lastInsertRowid;
  }
  if (hw) {
    hwId = db.prepare(`INSERT INTO hardware_health
      (computer_id, keyboard_status, mouse_status, monitor_count, monitor_info, usb_count, usb_info, devices_json, recorded_at)
      VALUES (?,?,?,?,?,?,?,?,COALESCE(?, datetime('now')))`).run(
      computerId, hw.keyboard_status ?? null, hw.mouse_status ?? null, hw.monitor_count ?? null,
      JSON.stringify(hw.monitor_info || []), hw.usb_count ?? null,
      JSON.stringify(hw.usb_info || []), JSON.stringify(hw.devices || []),
      payload.scannedAt ?? null).lastInsertRowid;
  }
  if (net) {
    netId = db.prepare(`INSERT INTO network_health
      (computer_id, adapter_name, connection_status, ip_address, mac_address, link_state,
       internet_status, latency_ms, packet_loss, recorded_at)
      VALUES (?,?,?,?,?,?,?,?,?,COALESCE(?, datetime('now')))`).run(
      computerId, net.adapter_name ?? null, net.connection_status ?? null, net.ip_address ?? null,
      net.mac_address ?? null, net.link_state ?? null, net.internet_status ?? null,
      net.latency_ms ?? null, net.packet_loss ?? null, payload.scannedAt ?? null).lastInsertRowid;
  }

  // 3) Link the stored samples back to the scan report row.
  db.prepare('UPDATE scan_reports SET software_health_id = ?, hardware_health_id = ?, network_health_id = ? WHERE id = ?')
    .run(swId, hwId, netId, scanRow.id);

  // 4) Threshold faults (duplicate prevention / recovery handled inside).
  const conditions = evaluateThresholdFaults(computerId, pcId, sw, hw, net);
  const results = conditions.map(c => faultSvc.applyCondition(computerId, pcId, c));

  // 5) Recompute the health score from the freshest real values.
  const activeFaults = db.prepare(
    `SELECT severity, COUNT(*) c FROM faults WHERE computer_id = ? AND status IN ('OPEN','IN_PROGRESS') GROUP BY severity`
  ).all(computerId).reduce((a, r) => { a[r.severity] = r.c; return a; }, {});

  const health = computeHealthScore({
    cpu: sw ? sw.cpu_usage : null,
    ram: sw ? sw.ram_usage : null,
    disk: sw ? sw.disk_usage : null,
    networkConnected: net ? (net.connection_status === 'CONNECTED') : null,
    internetOk: net ? (net.internet_status === 'INTERNET ACCESSIBLE') : null,
    keyboard: hw ? hw.keyboard_status : null,
    mouse: hw ? hw.mouse_status : null,
    monitorCount: hw ? hw.monitor_count : null,
    criticalFaults: activeFaults.CRITICAL || 0,
    warningFaults: activeFaults.WARNING || 0
  });

  // 6) Update the computer record from real data.
  //    status becomes REPORTED and last_seen = the scan time (NOT a
  //    heartbeat - the server never claims the PC is live right now).
  db.prepare(`UPDATE computers SET os_name = COALESCE(?, os_name), os_version = COALESCE(?, os_version),
              architecture = COALESCE(?, architecture), health_score = ?, health_status = ?,
              last_seen = COALESCE(?, last_seen), status = 'REPORTED' WHERE id = ?`)
    .run(sw ? sw.os_name : null, sw ? sw.os_version : null, sw ? sw.architecture : null,
         health.score, health.status, payload.scannedAt ?? null, computerId);

  db.prepare(`INSERT INTO health_logs (computer_id, log_type, severity, message) VALUES (?,?,?,?)`)
    .run(computerId, 'AGENT', 'INFO',
         `Scan report ${payload.reportId} stored (delivery: ${delivery || 'DIRECT'})`);

  return { duplicate: false, health, faults: results };
}

module.exports = { computeHealthScore, evaluateThresholdFaults, processScan };
