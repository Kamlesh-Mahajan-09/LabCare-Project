// ============================================================
// LabCare - Software Health page
// ============================================================
(function () {
  async function render() {
    const el = document.getElementById('view-software');
    try {
      const d = await LabCareAPI.get('/api/software');
      if (!d.rows.length) { el.innerHTML = LabCareEmpty('Software Health', 'No computers connected. Software metrics appear when an agent reports data.'); return; }
      el.innerHTML = `
        <div class="view-head"><h2>Software Health</h2><span class="muted small">Real values from the most recent scan on each computer</span></div>
        <div class="panel"><div class="table-wrap"><table>
          <thead><tr><th>PC ID</th><th>CPU %</th><th>CPU Model</th><th>Cores/Threads</th><th>RAM %</th><th>RAM Used/Total</th>
          <th>Disk %</th><th>Disk Free</th><th>OS</th><th>Uptime (h)</th><th>Processes</th><th>Status</th></tr></thead>
          <tbody>${d.rows.map(r => {
            const f = (v, s) => v == null ? '—' : v.toFixed(1) + (s || '');
            return `<tr>
              <td>${LabCareUI.esc(r.pc_id)}</td>
              <td>${f(r.cpu_usage, '%')}</td>
              <td>${LabCareUI.esc(r.cpu_model || '—')}</td>
              <td>${(r.cpu_cores || '—') + '/' + (r.cpu_threads || '—')}</td>
              <td>${f(r.ram_usage, '%')}</td>
              <td>${r.ram_used != null ? (r.ram_used.toFixed(0) + '/' + (r.ram_total || 0).toFixed(0) + ' MB') : '—'}</td>
              <td>${f(r.disk_usage, '%')}</td>
              <td>${r.disk_free != null ? r.disk_free + ' GB' : '—'}</td>
              <td>${LabCareUI.esc((r.os_name || '—') + ' ' + (r.os_version || ''))}</td>
              <td>${r.uptime_seconds != null ? (r.uptime_seconds / 3600).toFixed(1) : '—'}</td>
              <td>${r.process_count != null ? r.process_count : '—'}</td>
              <td>${LabCareUI.pill(r.status)}</td></tr>`;
          }).join('')}</tbody></table></div></div>`;
    } catch (e) { el.innerHTML = `<div class="alert alert-error">${LabCareUI.esc(e.message)}</div>`; }
  }
  window.LabCareSoftware = { render };
})();
