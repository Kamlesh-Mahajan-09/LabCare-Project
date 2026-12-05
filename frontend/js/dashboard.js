// ============================================================
// LabCare - Dashboard controller (shell, nav, KPIs, server status)
// All numbers come from the backend. Zero computers => zero counters.
//
// SCAN MODEL: agents scan once per Windows boot, so there is no live
// online/offline state. Views refresh only on user navigation or
// manual action - there is NO periodic polling.
// ============================================================
(function () {
  const viewRenderers = {
    dashboard: renderDashboard,
    computers: () => LabCareComputers.render(),
    software: () => LabCareSoftware.render(),
    hardware: () => LabCareHardware.render(),
    network: () => LabCareNetwork.render(),
    faults: () => LabCareFaults.render(),
    maintenance: () => LabCareMaintenance.render(),
    inspections: () => LabCareInspections.render(),
    healthlogs: renderHealthLogs,
    reports: () => LabCareReports.render(),
    users: () => LabCareUsers.render(),
    settings: () => LabCareSettings.render()
  };

  const titles = {
    dashboard: 'Dashboard', computers: 'Computers', software: 'Software Health',
    hardware: 'Hardware Health', network: 'Network', faults: 'Faults',
    maintenance: 'Maintenance', inspections: 'Physical Inspection', healthlogs: 'Health Logs',
    reports: 'Reports', users: 'Users', settings: 'Settings'
  };

  let current = 'dashboard';

  function show(view) {
    if (!viewRenderers[view]) return;
    current = view;
    document.querySelectorAll('.nav-link').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById('view-' + view).classList.add('active');
    document.getElementById('pageTitle').textContent = titles[view];
    viewRenderers[view]();
  }

  function initials(name) {
    if (!name) return '?';
    const parts = String(name).trim().split(/\s+/);
    const a = (parts[0] || '')[0] || '';
    const b = parts.length > 1 ? ((parts[parts.length - 1] || '')[0] || '') : '';
    return (a + b).toUpperCase() || '?';
  }

  async function renderDashboard() {
    const el = document.getElementById('view-dashboard');
    const user = LabCareAuth.user() || {};
    const isSuperAdmin = user.role === 'SUPER_ADMIN';
    try {
      const [s, st] = await Promise.all([LabCareAPI.summary(), LabCareAPI.status()]);
      paintServerStrip(st);
      const t = s.totals;
      let html = `
        <div class="kpis">
          <div class="kpi k-total"><div class="label">Total Computers</div><div class="value">${t.total}</div></div>
          <div class="kpi k-online"><div class="label">Reported</div><div class="value">${t.reported}</div></div>
          <div class="kpi k-offline"><div class="label">Awaiting First Scan</div><div class="value">${t.awaitingScan}</div></div>
          <div class="kpi k-healthy"><div class="label">Healthy</div><div class="value">${t.healthy}</div></div>
          <div class="kpi k-warning"><div class="label">Warning</div><div class="value">${t.warning}</div></div>
          <div class="kpi k-critical"><div class="label">Critical</div><div class="value">${t.critical}</div></div>
        </div>`;

      if (s.empty) {
        html += `
          <div class="panel"><div class="empty-state">
            <h3>No computers registered.</h3>
            <p>The dashboard shows only real data. Register a lab computer, then run the LabCare
               Agent on it - it appears here after its first scan report arrives.</p>
          </div></div>`;
      } else {
        html += `
          <div class="panel">
            <div class="panel-head"><h3>Registered computers</h3>
              <span class="muted small">Last scan received: ${LabCareUI.fmtTime(s.lastScan)}</span></div>
            <div class="table-wrap"><table>
              <thead><tr><th>PC ID</th><th>Name</th><th>Lab</th><th>Room</th><th>Status</th><th>Health</th><th>Last Scan</th>${isSuperAdmin ? '<th>Action</th>' : ''}</tr></thead>
              <tbody>${s.computers.map(c => `
                <tr>
                  <td><a href="#" onclick="LabCareComputers.openDetail(${c.id});return false;">${LabCareUI.esc(c.pc_id)}</a></td>
                  <td>${LabCareUI.esc(c.computer_name || '—')}</td>
                  <td>${LabCareUI.esc(c.lab || '—')}</td>
                  <td>${LabCareUI.esc(c.room || '—')}</td>
                  <td>${LabCareUI.pill(c.status)}</td>
                  <td>${LabCareUI.scoreBadge(c.health_score, c.health_status)}</td>
                  <td>${LabCareUI.fmtTime(c.last_seen)}</td>
                  ${isSuperAdmin ? `<td><button class="btn btn-sm" style="background:#dc2626;color:#fff;border-color:#dc2626" onclick="LabCareComputers.removeComputer(${c.id}, '${LabCareUI.esc(c.pc_id)}')">Delete</button></td>` : ''}
                </tr>`).join('')}</tbody>
            </table></div>
          </div>`;
        html += `
          <div class="panel"><div class="panel-body server-strip">
            <span><b>${t.openFaults}</b> open faults</span>
            <span><b>${t.pendingMaintenance}</b> pending maintenance</span>
            <span>Agent version target: <b>${LabCareUI.esc(st.latestAgentVersion)}</b></span>
          </div></div>`;
      }
      el.innerHTML = html;
    } catch (e) {
      el.innerHTML = `<div class="alert alert-error">${LabCareUI.esc(e.message)}</div>`;
    }
  }

  function paintServerStrip(st) {
    document.getElementById('serverStrip').innerHTML =
      `<span><span class="dot on"></span>Server: <b>${LabCareUI.esc(st.server)}</b></span>
       <span><span class="dot ${st.database === 'ONLINE' ? 'on' : 'off'}"></span>Database: <b>${LabCareUI.esc(st.database)}</b></span>
       <span>Scans stored: <b>${st.totalScans}</b></span>
       <span>Last scan: <b>${LabCareUI.fmtTime(st.lastScan)}</b></span>`;
  }

  async function renderHealthLogs() {
    const el = document.getElementById('view-healthlogs');
    try {
      const d = await LabCareAPI.get('/api/health-logs');
      if (!d.logs.length) {
        el.innerHTML = emptyBlock('Health Logs', 'No health events stored yet.');
        return;
      }
      el.innerHTML = `
        <div class="view-head"><h2>Health Logs</h2></div>
        <div class="panel"><div class="table-wrap"><table>
          <thead><tr><th>Time</th><th>PC</th><th>Type</th><th>Severity</th><th>Message</th></tr></thead>
          <tbody>${d.logs.map(l => `<tr>
            <td>${LabCareUI.fmtTime(l.recorded_at)}</td>
            <td>${l.computer_id || '—'}</td>
            <td>${LabCareUI.esc(l.log_type)}</td>
            <td>${LabCareUI.pill(l.severity)}</td>
            <td>${LabCareUI.esc(l.message)}</td></tr>`).join('')}</tbody>
        </table></div></div>`;
    } catch (e) { el.innerHTML = `<div class="alert alert-error">${LabCareUI.esc(e.message)}</div>`; }
  }

  function emptyBlock(title, msg) {
    return `<div class="view-head"><h2>${title}</h2></div>
      <div class="panel"><div class="empty-state"><p>${msg}</p></div></div>`;
  }
  window.LabCareEmpty = emptyBlock;

  async function loadNotifications() {
    try {
      const d = await LabCareAPI.notifications();
      const dot = document.getElementById('notifDot');
      if (d.unread > 0) { dot.hidden = false; dot.textContent = d.unread; } else { dot.hidden = true; }
      const panel = document.getElementById('notifPanel');
      panel.innerHTML = `<div class="notif-head"><span>Notifications</span>
        <button class="btn btn-sm" onclick="LabCareDashboard.markAll()">Mark all read</button></div>` +
        (d.notifications.length ? d.notifications.map(n => `
          <div class="notif-item">
            <div class="t">${LabCareUI.esc(n.title)}</div>
            <div class="m">${LabCareUI.esc(n.message || '')}</div>
            <div class="m">${LabCareUI.fmtTime(n.created_at)}</div>
          </div>`).join('') : '<div class="notif-item muted">No notifications.</div>');
    } catch (e) { /* silent */ }
  }

  window.LabCareDashboard = {
    show,
    refresh: () => viewRenderers[current](),
    markAll: async () => { await LabCareAPI.markAllNotifRead(); loadNotifications(); },
    loadNotifications
  };

  document.addEventListener('DOMContentLoaded', function () {
    if (!LabCareAuth.requireLogin()) return;
    const user = LabCareAuth.user();
    if (user) {
      const name = user.fullName || user.username;
      document.getElementById('sideUser').innerHTML =
        `<span class="avatar-sm">${LabCareUI.esc(initials(name))}</span> ${LabCareUI.esc(name)}`;
      document.querySelectorAll('.nav-link[data-role]').forEach(b => {
        if (b.dataset.role !== user.role) b.style.display = 'none';
      });
    }
    document.getElementById('nav').addEventListener('click', (e) => {
      const btn = e.target.closest('.nav-link');
      if (btn) show(btn.dataset.view);
    });
    document.getElementById('notifBtn').addEventListener('click', () => {
      const p = document.getElementById('notifPanel');
      p.hidden = !p.hidden;
      if (!p.hidden) loadNotifications();
    });
    document.getElementById('modalBack').addEventListener('click', (e) => {
      if (e.target.id === 'modalBack') LabCareUI.closeModal();
    });
    show('dashboard');
    loadNotifications();
  });
})();
