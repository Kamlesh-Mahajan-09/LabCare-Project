// ============================================================
// LabCare - Faults page (list, filter, update status/assignee/resolution)
// ============================================================
(function () {
  let faults = [];
  let techs = [];

  async function loadTechs() {
    try { const u = await LabCareAPI.get('/api/users'); techs = u.users.filter(x => x.role !== 'SUPER_ADMIN' || true); }
    catch (e) { techs = []; }
  }

  async function render() {
    const el = document.getElementById('view-faults');
    try {
      const d = await LabCareAPI.get('/api/faults');
      faults = d.faults;
      if (!techs.length) loadTechs();
      let html = `<div class="view-head"><h2>Faults</h2>
        <div class="filters">
          <div class="field"><label>Status</label>
            <select id="ftStatus" onchange="LabCareFaults.applyFilter()">
              <option value="">All</option><option>OPEN</option><option>IN_PROGRESS</option><option>RECOVERED</option><option>RESOLVED</option><option>CLOSED</option>
            </select></div>
          <div class="field"><label>Severity</label>
            <select id="ftSeverity" onchange="LabCareFaults.applyFilter()">
              <option value="">All</option><option>INFO</option><option>WARNING</option><option>CRITICAL</option>
            </select></div>
        </div></div>`;
      if (!faults.length) { html += `<div class="panel"><div class="empty-state"><p>No faults recorded. Faults are created only from real monitored conditions.</p></div></div>`; el.innerHTML = html; return; }
      html += `<div class="panel"><div class="table-wrap"><table>
        <thead><tr><th>ID</th><th>PC</th><th>Type</th><th>Severity</th><th>Status</th><th>First Detected</th><th>Last Detected</th><th>Recovered</th><th>Count</th><th>Technician</th><th></th></tr></thead>
        <tbody>${rowsHtml(faults)}</tbody></table></div></div>`;
      el.innerHTML = html;
    } catch (e) { el.innerHTML = `<div class="alert alert-error">${LabCareUI.esc(e.message)}</div>`; }
  }

  function rowsHtml(rows) {
    if (!rows.length) return '<tr><td colspan="11" class="muted">No matching faults.</td></tr>';
    return rows.map(f => `<tr>
      <td>${f.id}</td><td>${LabCareUI.esc(f.pc_id)}</td><td>${LabCareUI.esc(f.fault_type)}</td>
      <td>${LabCareUI.pill(f.severity)}</td><td>${LabCareUI.pill(f.status)}</td>
      <td>${LabCareUI.fmtTime(f.first_detected)}</td><td>${LabCareUI.fmtTime(f.last_detected)}</td>
      <td>${LabCareUI.fmtTime(f.recovered_at)}</td><td>${f.occurrence_count}</td>
      <td>${LabCareUI.esc(f.technician_name || '—')}</td>
      <td><button class="btn btn-sm" onclick="LabCareFaults.edit(${f.id})">Manage</button></td></tr>`).join('');
  }

  async function applyFilter() {
    const status = document.getElementById('ftStatus').value;
    const severity = document.getElementById('ftSeverity').value;
    const q = [];
    if (status) q.push('status=' + status);
    if (severity) q.push('severity=' + severity);
    const d = await LabCareAPI.get('/api/faults' + (q.length ? '?' + q.join('&') : ''));
    document.querySelector('#view-faults tbody').innerHTML = rowsHtml(d.faults);
  }

  function edit(id) {
    const f = faults.find(x => x.id === id);
    if (!f) return;
    const techOpts = techs.map(t => `<option value="${t.id}">${LabCareUI.esc(t.full_name || t.username)} (${t.role})</option>`).join('');
    LabCareUI.openModal('Fault #' + id, `
      <dl class="kv">${Object.entries({ PC: f.pc_id, Type: f.fault_type, Description: f.description || '—', Severity: f.severity, Status: f.status }).map(([k,v]) => `<dt>${k}</dt><dd>${LabCareUI.esc(v)}</dd>`).join('')}</dl>
      <div class="row" style="margin-top:1rem">
        <div class="field"><label>Status</label>
          <select id="fStat"><option ${f.status==='OPEN'?'selected':''}>OPEN</option><option ${f.status==='IN_PROGRESS'?'selected':''}>IN_PROGRESS</option><option ${f.status==='RESOLVED'?'selected':''}>RESOLVED</option><option ${f.status==='CLOSED'?'selected':''}>CLOSED</option></select></div>
        <div class="field"><label>Assign technician</label><select id="fTech"><option value="">—</option>${techOpts}</select></div>
      </div>
      <div class="field" style="margin-top:.6rem"><label>Resolution</label><textarea id="fRes">${LabCareUI.esc(f.resolution || '')}</textarea></div>
      <button class="btn btn-primary" style="margin-top:.8rem" onclick="LabCareFaults.save(${id})">Save</button>`);
  }

  async function save(id) {
    try {
      await LabCareAPI.patch('/api/faults/' + id, {
        status: document.getElementById('fStat').value,
        assigned_technician: document.getElementById('fTech').value || null,
        resolution: document.getElementById('fRes').value
      });
      LabCareUI.closeModal();
      render();
    } catch (e) { alert(e.message); }
  }

  window.LabCareFaults = { render, edit, save, applyFilter };
})();
