// ============================================================
// LabCare - Computers page (list, filters, register, detail, QR, delete)
// ============================================================
(function () {
  let cache = [];

  async function render() {
    const el = document.getElementById('view-computers');
    const user = LabCareAuth.user() || {};
    const isSuperAdmin = user.role === 'SUPER_ADMIN';
    try {
      const d = await LabCareAPI.get('/api/computers');
      cache = d.computers;
      let html = `<div class="view-head"><h2>Computers</h2>
        ${isSuperAdmin ? '<button class="btn btn-primary" onclick="LabCareComputers.showRegister()">+ Add Computer</button>' : ''}
      </div>
      <div class="panel"><div class="panel-body">
        <div class="filters">
          <div class="field"><label>Search</label><input id="fSearch" placeholder="PC ID or name" /></div>
          <div class="field"><label>Lab</label><input id="fLab" placeholder="Lab" /></div>
          <div class="field"><label>Room</label><input id="fRoom" placeholder="Room" /></div>
          <div class="field"><label>Status</label>
            <select id="fStatus"><option value="">All</option><option>REPORTED</option><option>REGISTERED</option><option>DEACTIVATED</option></select></div>
          <button class="btn" onclick="LabCareComputers.applyFilters()">Filter</button>
          <button class="btn" onclick="document.getElementById('fSearch').value='';document.getElementById('fLab').value='';document.getElementById('fRoom').value='';document.getElementById('fStatus').value='';LabCareComputers.applyFilters()">Clear</button>
        </div>
      </div></div>`;

      if (!cache.length) {
        html += `<div class="panel"><div class="empty-state">
          <h3>No computers registered.</h3>
          <p>Register a real lab PC, then run the LabCare Agent on it.
             It appears here after its first scan report arrives.</p></div></div>`;
        el.innerHTML = html; return;
      }

      html += `<div class="panel"><div class="table-wrap"><table>
        <thead><tr><th>PC ID</th><th>Name</th><th>Lab</th><th>Room</th><th>IP</th><th>CPU</th><th>RAM</th><th>Disk</th>
        <th>Internet</th><th>Keyboard</th><th>Mouse</th><th>Monitor</th><th>Network</th><th>Agent</th><th>Status</th><th>Health</th><th>Last Scan</th><th>QR</th>${isSuperAdmin ? '<th>Action</th>' : ''}</tr></thead>
        <tbody>${cache.map(rowHtml).join('')}</tbody></table></div></div>`;
      el.innerHTML = html;
    } catch (e) { el.innerHTML = `<div class="alert alert-error">${LabCareUI.esc(e.message)}</div>`; }
  }

  function rowHtml(c) {
    const user = LabCareAuth.user() || {};
    const isSuperAdmin = user.role === 'SUPER_ADMIN';
    const s = c.latest.software, h = c.latest.hardware, n = c.latest.network;
    const pct = v => v === null || v === undefined ? '—' : v.toFixed(1) + '%';
    return `<tr>
      <td><a href="#" onclick="LabCareComputers.openDetail(${c.id});return false;">${LabCareUI.esc(c.pc_id)}</a></td>
      <td>${LabCareUI.esc(c.computer_name || '—')}</td>
      <td>${LabCareUI.esc(c.lab || '—')}</td>
      <td>${LabCareUI.esc(c.room || '—')}</td>
      <td>${LabCareUI.esc(n && n.ip_address || '—')}</td>
      <td>${pct(s && s.cpu_usage)}</td>
      <td>${pct(s && s.ram_usage)}</td>
      <td>${pct(s && s.disk_usage)}</td>
      <td>${n ? LabCareUI.pill(n.internet_status) : '—'}</td>
      <td>${h ? LabCareUI.pill(h.keyboard_status) : '—'}</td>
      <td>${h ? LabCareUI.pill(h.mouse_status) : '—'}</td>
      <td>${h ? LabCareUI.pill((h.monitor_count || 0) > 0 ? 'CONNECTED' : 'NOT DETECTED') : '—'}</td>
      <td>${n ? LabCareUI.pill(n.connection_status) : '—'}</td>
      <td>${(c.agent_version ? LabCareUI.esc(c.agent_version) + ' ' + versionTag(c.update_status) : '—')}</td>
      <td>${LabCareUI.pill(c.status)}</td>
      <td>${LabCareUI.scoreBadge(c.health_score, c.health_status)}</td>
      <td>${LabCareUI.fmtTime(c.last_seen)}</td>
      <td><button class="btn btn-sm" onclick="LabCareComputers.showQr(${c.id}, '${LabCareUI.esc(c.pc_id)}')">QR</button></td>
      ${isSuperAdmin ? `<td><button class="btn btn-sm" style="background:#dc2626;color:#fff;border-color:#dc2626" onclick="LabCareComputers.removeComputer(${c.id}, '${LabCareUI.esc(c.pc_id)}')">Delete</button></td>` : ''}
    </tr>`;
  }
  function versionTag(v) { return v === 'UP TO DATE' ? '<span class="vtag ok">UP TO DATE</span>' : '<span class="vtag warn">UPDATE REQUIRED</span>'; }

  async function removeComputer(id, pcId) {
    if (!confirm(`Delete ${pcId} and all its scan records permanently from the server?`)) return;
    try {
      await LabCareAPI.del('/api/computers/' + id);
      if (window.LabCareDashboard) LabCareDashboard.refresh();
      else render();
    } catch (e) {
      alert(e.message);
    }
  }

  function applyFilters() {
    const q = document.getElementById('fSearch').value.toLowerCase();
    const lab = document.getElementById('fLab').value.toLowerCase();
    const room = document.getElementById('fRoom').value.toLowerCase();
    const status = document.getElementById('fStatus').value;
    const rows = cache.filter(c =>
      (!q || (c.pc_id + ' ' + (c.computer_name || '')).toLowerCase().includes(q)) &&
      (!lab || (c.lab || '').toLowerCase().includes(lab)) &&
      (!room || (c.room || '').toLowerCase().includes(room)) &&
      (!status || c.status === status));
    const tb = document.querySelector('#view-computers tbody');
    if (tb) tb.innerHTML = rows.map(rowHtml).join('');
  }

  function showQr(id, pcId) {
    const t = LabCareAuth.token();
    const base = window.LABCARE_API_BASE || '';
    const html = `
      <div style="text-align:center">
        <img src="${base}/api/qr/${id}?token=${encodeURIComponent(t)}" alt="QR code for ${LabCareUI.esc(pcId)}"
             style="width:260px;height:260px;border:1px solid var(--line);border-radius:8px;padding:.5rem;background:#fff" />
        <p class="small muted">Scanning this QR opens the mobile inspection page for
           <b>${LabCareUI.esc(pcId)}</b>. The QR contains no secrets; the inspection page still
           requires a normal LabCare login.</p>
        <button class="btn btn-primary" onclick="LabCareComputers.printQr(${id}, '${LabCareUI.esc(pcId)}')">Print label</button>
      </div>`;
    LabCareUI.openModal('QR Code · ' + pcId, html);
  }

  function printQr(id, pcId) {
    const t = LabCareAuth.token();
    const base = window.LABCARE_API_BASE || '';
    const w = window.open('', '_blank');
    w.document.write(`<html><head><title>LabCare QR label - ${LabCareUI.esc(pcId)}</title></head>
      <body style="font-family:Segoe UI,Arial;text-align:center;padding:30px">
      <h2 style="margin-bottom:4px">${LabCareUI.esc(pcId)}</h2>
      <p>LabCare physical inspection</p>
      <img src="${base}/api/qr/${id}?token=${encodeURIComponent(t)}" style="width:300px;height:300px" />
      <p class="small">Scan to open the inspection form (login required).</p>
      </body></html>`);
    w.document.close();
    w.focus();
    w.print();
  }

  async function openDetail(id) {
    try {
      const d = await LabCareAPI.get('/api/computers/' + id);
      const c = d.computer, s = d.latest.software, h = d.latest.hardware, n = d.latest.network;
      const kv = (o) => Object.entries(o).map(([k, v]) => `<dt>${LabCareUI.esc(k)}</dt><dd>${LabCareUI.esc(v)}</dd>`).join('');
      const html = `
        <div class="detail-grid">
          <div class="detail-block"><h4>System</h4><dl class="kv">${kv({
            'PC ID': c.pc_id, 'Computer Name': c.computer_name || '—', 'Building': c.building || '—',
            'Floor': c.floor || '—', 'Lab': c.lab || '—', 'Room': c.room || '—',
            'Status': c.status, 'Health': (c.health_score != null ? c.health_score + '/100 ' + c.health_status : 'Not enough data yet'),
            'Agent Version': c.agent_version || '—', 'Update': c.update_status || '—', 'Last Scan': LabCareUI.fmtTime(c.last_seen)
          })}</dl></div>
          <div class="detail-block"><h4>Last Scan - Software</h4><dl class="kv">${kv({
            'CPU Usage': s && s.cpu_usage != null ? s.cpu_usage.toFixed(1) + '%' : '—',
            'CPU Model': s && s.cpu_model || '—', 'CPU Cores/Threads': s ? ((s.cpu_cores || '—') + '/' + (s.cpu_threads || '—')) : '—',
            'RAM Usage': s && s.ram_usage != null ? s.ram_usage.toFixed(1) + '%' : '—',
            'RAM Used/Total': s ? ((s.ram_used || 0).toFixed(0) + '/' + (s.ram_total || 0).toFixed(0) + ' MB') : '—',
            'Disk Usage': s && s.disk_usage != null ? s.disk_usage.toFixed(1) + '%' : '—',
            'Disk Free': s ? (s.disk_free || 0) + ' GB' : '—',
            'OS': s ? ((s.os_name || '') + ' ' + (s.os_version || '')) : '—',
            'Uptime (h)': s ? ((s.uptime_seconds || 0) / 3600).toFixed(1) : '—',
            'Processes': s && s.process_count != null ? s.process_count : '—'
          })}</dl></div>
          <div class="detail-block"><h4>Last Scan - Hardware</h4><dl class="kv">${kv({
            'Keyboard': h ? h.keyboard_status : '—', 'Mouse': h ? h.mouse_status : '—',
            'Monitors': h ? (h.monitor_count || 0) + ' (' + (h.monitor_info || []).join(', ') + ')' : '—',
            'USB Devices': h ? (h.usb_count || 0) : '—'
          })}</dl>
          ${h && h.devices && h.devices.length ? '<div class="chips" style="margin-top:.4rem">' + h.devices.map(dv => `<span class="chip">${LabCareUI.esc(dv.name || dv.type)}: ${LabCareUI.esc(dv.status || '')}</span>`).join('') + '</div>' : ''}
          <p class="muted small" style="margin:.4rem 0 0">"CONNECTED" means Windows recognizes the device. It does not prove the physical device works - use Physical Inspection for that.</p>
          </div>
          <div class="detail-block"><h4>Last Scan - Network</h4><dl class="kv">${kv({
            'Adapter': n && n.adapter_name || '—', 'Connection': n ? n.connection_status : '—',
            'IP Address': n && n.ip_address || '—', 'MAC': n && n.mac_address || '—',
            'Link State': n && n.link_state || '—', 'Internet': n ? n.internet_status : '—',
            'Latency (ms)': n && n.latency_ms != null ? n.latency_ms : '—',
            'Packet Loss (%)': n && n.packet_loss != null ? n.packet_loss : '—'
          })}</dl></div>
        </div>
        <div class="panel" style="margin-top:1rem"><div class="panel-head"><h3>Scan History</h3>
          <span class="muted small">One scan per Windows startup</span></div>
          <div class="table-wrap"><table><thead><tr><th>Report ID</th><th>Scanned At</th><th>Received At</th><th>Delivery</th><th>Agent</th></tr></thead>
          <tbody>${d.scans.length ? d.scans.map(sc => `<tr><td class="small">${LabCareUI.esc(sc.report_id)}</td><td>${LabCareUI.fmtTime(sc.scanned_at)}</td><td>${LabCareUI.fmtTime(sc.received_at)}</td><td>${LabCareUI.pill(sc.delivery === 'RETRY' ? 'WARNING' : 'RESOLVED')} ${sc.delivery}</td><td>${LabCareUI.esc(sc.agent_version || '—')}</td></tr>`).join('') : '<tr><td colspan="5" class="muted">No scans received yet.</td></tr>'}</tbody></table></div></div>
        <div class="panel"><div class="panel-head"><h3>Fault History</h3></div>
          <div class="table-wrap"><table><thead><tr><th>Type</th><th>Severity</th><th>Status</th><th>First</th><th>Last</th></tr></thead>
          <tbody>${d.faults.length ? d.faults.map(f => `<tr><td>${LabCareUI.esc(f.fault_type)}</td><td>${LabCareUI.pill(f.severity)}</td><td>${LabCareUI.pill(f.status)}</td><td>${LabCareUI.fmtTime(f.first_detected)}</td><td>${LabCareUI.fmtTime(f.last_detected)}</td></tr>`).join('') : '<tr><td colspan="5" class="muted">No faults recorded.</td></tr>'}</tbody></table></div></div>
        <div class="panel"><div class="panel-head"><h3>Physical Inspection History</h3></div>
          <div class="table-wrap"><table><thead><tr><th>Date</th><th>Inspector</th><th>Keyboard</th><th>Mouse</th><th>Monitor</th><th>Result</th></tr></thead>
          <tbody>${d.inspections.length ? d.inspections.map(i => `<tr><td>${LabCareUI.fmtTime(i.inspected_at)}</td><td>${LabCareUI.esc(i.inspector_name || '—')}</td><td>${LabCareUI.pill(i.keyboard)}</td><td>${LabCareUI.pill(i.mouse)}</td><td>${LabCareUI.pill(i.monitor)}</td><td>${LabCareUI.pill(i.result)}</td></tr>`).join('') : '<tr><td colspan="6" class="muted">No inspection records.</td></tr>'}</tbody></table></div></div>`;
      LabCareUI.openModal('Computer Details · ' + c.pc_id, html);
      drawChart(id);
    } catch (e) { LabCareUI.openModal('Error', `<div class="alert alert-error">${LabCareUI.esc(e.message)}</div>`); }
  }

  async function drawChart(id) {
    try {
      const d = await LabCareAPI.get('/api/computers/' + id + '/history?hours=168');
      const pts = d.points || [];
      LabCareUI.lineChart(document.getElementById('detailChart'), [
        { label: 'CPU', points: pts.map(p => ({ value: p.cpu_usage, t: p.recorded_at })) },
        { label: 'RAM', points: pts.map(p => ({ value: p.ram_usage, t: p.recorded_at })) },
        { label: 'Disk', points: pts.map(p => ({ value: p.disk_usage, t: p.recorded_at })) }
      ]);
    } catch (e) { /* ignore */ }
  }

  function showRegister() {
    const html = `
      <div class="alert alert-info">Register a real lab computer. After saving, you will receive a one-time
        <b>agent token</b> &mdash; copy it into the agent <code>config.json</code> on that PC.</div>
      <div class="row">
        <div class="field"><label>PC ID *</label><input id="rPcId" placeholder="LAB-PC-01" /></div>
        <div class="field"><label>Computer Name</label><input id="rName" placeholder="Windows name" /></div>
        <div class="field"><label>Building</label><input id="rBuilding" /></div>
        <div class="field"><label>Floor</label><input id="rFloor" /></div>
      </div>
      <div class="row" style="margin-top:.6rem">
        <div class="field"><label>Lab</label><input id="rLab" placeholder="Computer Lab 1" /></div>
        <div class="field"><label>Room</label><input id="rRoom" placeholder="Room 101" /></div>
        <div class="field"><label>Location</label><input id="rLoc" /></div>
      </div>
      <div id="regResult" style="margin-top:1rem"></div>
      <button class="btn btn-primary" style="margin-top:.8rem" onclick="LabCareComputers.doRegister()">Add Computer</button>`;
    LabCareUI.openModal('Add Computer', html);
  }

  async function doRegister() {
    const body = {
      pc_id: val('rPcId'), computer_name: val('rName'), building: val('rBuilding'), floor: val('rFloor'),
      lab: val('rLab'), room: val('rRoom'), location: val('rLoc')
    };
    try {
      const d = await LabCareAPI.post('/api/computers', body);
      document.getElementById('regResult').innerHTML = `
        <div class="alert alert-warn"><b>Agent token for ${LabCareUI.esc(d.computer.pc_id)}:</b><br>
        <code style="word-break:break-all">${LabCareUI.esc(d.agentToken)}</code><br>
        <span class="small">Copy this now &mdash; it is shown only once. Put it in the agent config.json as "agentToken".</span></div>`;
      render();
    } catch (e) {
      document.getElementById('regResult').innerHTML = `<div class="alert alert-error">${LabCareUI.esc(e.message)}</div>`;
    }
  }
  function val(id) { const e = document.getElementById(id); return e ? e.value.trim() : ''; }

  window.LabCareComputers = { render, openDetail, showRegister, doRegister, applyFilters, showQr, printQr, removeComputer };
})();
