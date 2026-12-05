// ============================================================
// LabCare - End-to-end test (run on Linux or Windows)
// Exercises the REAL backend against a FRESH temporary database.
// Usage:  cd backend && node test/e2e-test.js
// ============================================================
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');

const BACKEND = path.resolve(__dirname, '..');
const TEST_DB = path.join(BACKEND, 'database', 'test-e2e.db');
const PORT = 8091;
const BASE = `http://127.0.0.1:${PORT}`;

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; console.log(`  FAIL  ${name}${extra ? ' - ' + extra : ''}`); }
}

function req(method, p, body, headers = {}) {
  return new Promise((resolve) => {
    const data = body ? JSON.stringify(body) : null;
    const r = http.request(BASE + p, {
      method,
      headers: {
        ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}),
        ...headers
      }
    }, (res) => {
      let out = '';
      res.on('data', c => out += c);
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(out); } catch (e) {}
        resolve({ status: res.statusCode, json });
      });
    });
    r.on('error', (e) => resolve({ status: 0, json: null, error: e.message }));
    if (data) r.write(data);
    r.end();
  });
}

async function waitUp(retries = 30) {
  for (let i = 0; i < retries; i++) {
    const r = await req('GET', '/api/ping');
    if (r.status === 200) return true;
    await new Promise(r2 => setTimeout(r2, 500));
  }
  return false;
}

async function main() {
  // Fresh database for this test run
  for (const f of [TEST_DB, TEST_DB + '-wal', TEST_DB + '-shm']) {
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
  fs.writeFileSync(path.join(BACKEND, '.env'),
    `PORT=${PORT}\nHOST=127.0.0.1\nDB_FILE=./database/test-e2e.db\nJWT_SECRET=test-secret-e2e-0123456789\nDEFAULT_ADMIN_USERNAME=e2eadmin\nDEFAULT_ADMIN_PASSWORD=E2ePass@123\nDEFAULT_ADMIN_NAME=E2E Tester\n`);

  console.log('=== LabCare end-to-end test (fresh DB, real HTTP) ===');
  const server = spawn(process.execPath, ['server.js'], { cwd: BACKEND, stdio: 'ignore' });
  try {
    check('TEST 22: server starts with documented commands', await waitUp());

    // ---- TEST 1/2: fresh database is empty ----
    let admin = await req('POST', '/api/auth/login', { username: 'e2eadmin', password: 'E2ePass@123' });
    check('TEST 4a: login works', admin.status === 200 && admin.json && admin.json.token);
    const H = { Authorization: 'Bearer ' + admin.json.token };

    const sum0 = await req('GET', '/api/dashboard/summary', null, H);
    check('TEST 1: fresh DB has ZERO computers', sum0.json.empty === true && sum0.json.totals.total === 0);
    check('TEST 2: no fake faults inserted', sum0.json.totals.openFaults === 0);

    // ---- TEST 4b/21: roles & unauthorized access ----
    const noAuth = await req('GET', '/api/computers');
    check('TEST 21a: API without token rejected (401)', noAuth.status === 401);
    await req('POST', '/api/users', { username: 'tech1', password: 'TechPass@123', role: 'TECHNICIAN' }, H);
    const tech = await req('POST', '/api/auth/login', { username: 'tech1', password: 'TechPass@123' });
    const TH = { Authorization: 'Bearer ' + tech.json.token };
    check('TEST 4b: technician can log in', tech.status === 200);
    const techAdmin = await req('POST', '/api/users', { username: 'hacker', password: 'x'.repeat(8), role: 'SUPER_ADMIN' }, TH);
    check('TEST 21b: technician CANNOT create users (403)', techAdmin.status === 403);
    const techSettings = await req('GET', '/api/settings', null, TH);
    check('TEST 21c: technician CANNOT read settings (403)', techSettings.status === 403);

    // ---- Register a computer (SUPER_ADMIN) ----
    const reg = await req('POST', '/api/computers', { pc_id: 'LAB-PC-01', lab: 'Lab 1', room: '101' }, H);
    check('Computer registration returns one-time agent token', reg.status === 201 && !!reg.json.agentToken);
    const agentToken = reg.json.agentToken;
    const AH = { 'X-Agent-PC-Id': 'LAB-PC-01', 'X-Agent-Token': agentToken };

    // ---- TEST 5: agent collects real data? (can't on Linux) - but validate acceptance path ----
    // Windows-only: agent build + real collection. Here we test the API contract.
    await req('POST', '/api/agent/register', { agentVersion: '1.0.0' }, AH);

    const badAgent = await req('POST', '/api/agent/report', { reportId: 'X', software: {} },
      { 'X-Agent-PC-Id': 'LAB-PC-01', 'X-Agent-Token': 'wrong-token' });
    check('Agent auth: wrong token rejected (401)', badAgent.status === 401);

    // ---- TEST 12: duplicate report storage ----
    const report = {
      reportId: 'LAB-PC-01_boot-001',
      bootId: 'boot-001',
      scannedAt: '2026-10-15 08:00:00',
      agentVersion: '1.0.0',
      software: { cpu_usage: 92, cpu_model: 'Test Real CPU', ram_usage: 55, disk_usage: 88, disk_free: 20, os_name: 'Windows 11', os_version: '10.0.22631' },
      hardware: { keyboard_status: 'CONNECTED', mouse_status: 'CONNECTED', monitor_count: 1 },
      network: { connection_status: 'CONNECTED', internet_status: 'INTERNET ACCESSIBLE', ip_address: '10.0.0.5' }
    };
    const r1 = await req('POST', '/api/agent/report', report, AH);
    check('First report accepted', r1.status === 200 && r1.json.duplicate === false);
    const r2 = await req('POST', '/api/agent/report', report, AH);
    check('TEST 12: SAME report re-submitted => duplicate:true, no second row', r2.status === 200 && r2.json.duplicate === true);

    // ---- TEST 13: faults from genuine scan values ----
    const faults = await req('GET', '/api/faults', null, H);
    const types = faults.json.faults.map(f => f.fault_type);
    check('TEST 13a: HIGH_CPU_USAGE fault created from real scan value', types.includes('HIGH_CPU_USAGE'));
    check('TEST 13b: LOW_DISK_SPACE fault created from real scan value', types.includes('LOW_DISK_SPACE'));
    const cpuFault = faults.json.faults.find(f => f.fault_type === 'HIGH_CPU_USAGE');
    check('TEST 13c: fault severity is CRITICAL (cpu 92 >= 90 threshold)', cpuFault && cpuFault.severity === 'CRITICAL');

    // health score updated from real data
    const det = await req('GET', '/api/computers/1', null, H);
    check('TEST 14a: dashboard/computer shows real DB values', det.json.computer.pc_id === 'LAB-PC-01' && det.json.computer.status === 'REPORTED');
    check('TEST 14b: health score present and 0-100', det.json.computer.health_score >= 0 && det.json.computer.health_score <= 100);
    check('TEST 14c: scan history has exactly 1 report', det.json.scans.length === 1);

    // ---- TEST 3: website loads ----
    const page = await new Promise((resolve) => {
      http.get(BASE + '/dashboard.html', res => { resolve(res.statusCode); });
    });
    check('TEST 3: dashboard page served', page === 200);

    // ---- Inspections ----
    const qrResolve = await req('GET', '/api/inspections/by-qr/LAB-PC-01', null, H);
    check('TEST 15: QR lookup resolves correct computer', qrResolve.status === 200 && qrResolve.json.computer.pc_id === 'LAB-PC-01');
    const insp1 = await req('POST', '/api/inspections',
      { computerId: 1, keyboard: 'WORKING', mouse: 'NOT WORKING', result: 'ISSUES FOUND', clientRef: 'insp-ref-1' }, TH);
    check('TEST 16: technician can submit physical inspection', insp1.status === 201);
    const insp2 = await req('POST', '/api/inspections',
      { computerId: 1, keyboard: 'WORKING', result: 'PASS', clientRef: 'insp-ref-1' }, TH);
    check('TEST 17b: offline inspection retry with same clientRef => duplicate, no second row', insp2.status === 200 && insp2.json.duplicate === true);

    // ---- TEST 18: CSV export contains real rows ----
    const exp = await req('GET', '/api/reports/export?type=computers', null, H);
    check('TEST 18: export returns the real registered row', exp.json.rows.length === 1 && exp.json.rows[0].pc_id === 'LAB-PC-01');

    // ---- TEST 19: backup & restore ----
    const bk = await req('POST', '/api/settings/backups', { note: 'e2e backup' }, H);
    check('TEST 19a: backup created', bk.status === 201 && fs.existsSync(path.join(BACKEND, 'database', 'backups', bk.json.backup.filename)));
    const noConfirm = await req('POST', `/api/settings/backups/${bk.json.backup.id}/restore`, { confirm: false }, H);
    check('TEST 19b: restore without confirm rejected', noConfirm.status === 400);

    // ---- input validation ----
    const badPc = await req('POST', '/api/computers', { pc_id: 'bad pc id! with spaces;DROP TABLE users;' }, H);
    check('Input validation: hostile pc_id rejected', badPc.status === 400);

    console.log(`\n=== RESULT: ${pass} passed, ${fail} failed ===`);
  } finally {
    server.kill();
    await new Promise(r => setTimeout(r, 300));
    for (const f of [TEST_DB, TEST_DB + '-wal', TEST_DB + '-shm']) {
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
    fs.unlinkSync(path.join(BACKEND, '.env'));
  }
  process.exit(fail ? 1 : 0);
}

main().catch(e => { console.error('Test runner error:', e.message); process.exit(1); });
