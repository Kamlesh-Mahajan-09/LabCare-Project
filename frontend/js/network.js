// ============================================================
// LabCare - Network page (with ONLINE / OFFLINE / NETWORK ISSUE filter)
// ============================================================
(function () {
  async function render() {
    const el = document.getElementById('view-network');
    try {
      const d = await LabCareAPI.get('/api/network');
      let html = `<div class="view-head"><h2>Network</h2>
        <div class="filters">
          <div class="field"><label>Filter</label>
            <select id="netFilter" onchange="LabCareNetwork.setFilter(this.value)">
              <option value="">All</option><option>NETWORK ISSUE</option><option>NO INTERNET</option>
            </select></div>
        </div></div>`;
      if (!d.rows.length) { html += `<div class="panel"><div class="empty-state"><p>No computers connected.</p></div></div>`; el.innerHTML = html; return; }
      html += `<div class="panel"><div class="table-wrap"><table>
        <thead><tr><th>PC</th><th>IP</th><th>Adapter</th><th>Connection</th><th>Internet</th><th>Latency (ms)</th><th>Packet Loss (%)</th><th>Last Update</th></tr></thead>
        <tbody>${rowsHtml(d.rows)}</tbody></table></div></div>`;
      el.innerHTML = html;
    } catch (e) { el.innerHTML = `<div class="alert alert-error">${LabCareUI.esc(e.message)}</div>`; }
  }
  function rowsHtml(rows) {
    if (!rows.length) return '<tr><td colspan="8" class="muted">No matching computers.</td></tr>';
    return rows.map(r => `<tr>
      <td>${LabCareUI.esc(r.pc_id)}</td>
      <td>${LabCareUI.esc(r.ip_address || '—')}</td>
      <td>${LabCareUI.esc(r.adapter_name || '—')}</td>
      <td>${r.connection_status ? LabCareUI.pill(r.connection_status) : '—'}</td>
      <td>${r.internet_status ? LabCareUI.pill(r.internet_status) : '—'}</td>
      <td>${r.latency_ms != null ? r.latency_ms : '—'}</td>
      <td>${r.packet_loss != null ? r.packet_loss : '—'}</td>
      <td>${LabCareUI.fmtTime(r.recorded_at)}</td></tr>`).join('');
  }
  async function setFilter(f) {
    try {
      const d = await LabCareAPI.get('/api/network' + (f ? '?filter=' + encodeURIComponent(f) : ''));
      const tb = document.querySelector('#view-network tbody');
      if (tb) tb.innerHTML = rowsHtml(d.rows);
    } catch (e) { /* ignore */ }
  }
  window.LabCareNetwork = { render, setFilter };
})();
