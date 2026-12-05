// ============================================================
// LabCare - Reports page (real data + CSV / PDF export)
// ============================================================
(function () {
  let lastRows = [];
  let lastType = 'health';

  async function render() {
    const el = document.getElementById('view-reports');
    try {
      const [s, h] = await Promise.all([LabCareAPI.get('/api/reports/summary'), LabCareAPI.get('/api/reports/health')]);
      const t = s.totals;
      el.innerHTML = `
        <div class="view-head"><h2>Reports</h2>
          <div class="filters">
            <div class="field"><label>Report type</label>
              <select id="repType">
                <option value="health">PC Health Report</option>
                <option value="faults">Fault Report</option>
                <option value="maintenance">Maintenance History</option>
                <option value="network">Network Report</option>
                <option value="inspections">Physical Inspection Report</option>
                <option value="scans">Scan History Report</option>
                <option value="computers">Computer Inventory</option>
              </select></div>
            <div class="field"><label>From</label><input id="repFrom" type="date" /></div>
            <div class="field"><label>To</label><input id="repTo" type="date" /></div>
            <button class="btn" onclick="LabCareReports.load()">Load</button>
            <button class="btn" onclick="LabCareReports.exportCSV()">Export CSV</button>
            <button class="btn" onclick="LabCareReports.exportPDF()">Export PDF</button>
          </div></div>
        <div class="kpis">
          <div class="kpi"><div class="label">Computers</div><div class="value">${t.computers}</div></div>
          <div class="kpi"><div class="label">Scan Reports</div><div class="value">${t.totalScans}</div></div>
          <div class="kpi"><div class="label">Open Faults</div><div class="value">${t.openFaults}</div></div>
          <div class="kpi"><div class="label">Inspections</div><div class="value">${t.inspections}</div></div>
          <div class="kpi"><div class="label">Active Agents</div><div class="value">${t.agentsActive}</div></div>
        </div>
        <div class="panel"><div class="panel-head"><h3>Computer health</h3></div>
          <div class="table-wrap"><table>
            <thead><tr><th>PC</th><th>Name</th><th>Lab</th><th>Room</th><th>Status</th><th>Health</th><th>Last Seen</th></tr></thead>
            <tbody>${h.rows.length ? h.rows.map(r => `<tr><td>${LabCareUI.esc(r.pc_id)}</td><td>${LabCareUI.esc(r.computer_name||'—')}</td>
              <td>${LabCareUI.esc(r.lab||'—')}</td><td>${LabCareUI.esc(r.room||'—')}</td><td>${LabCareUI.pill(r.status)}</td>
              <td>${LabCareUI.scoreBadge(r.health_score, r.health_status)}</td><td>${LabCareUI.fmtTime(r.last_seen)}</td></tr>`).join('')
              : '<tr><td colspan="7" class="muted">No computers registered.</td></tr>'}</tbody></table></div></div>
        <div class="panel"><div class="panel-head"><h3>Report preview</h3></div>
          <div class="table-wrap" id="repPreview"><div class="empty-state"><p>Choose a report type and press Load.</p></div></div></div>`;
    } catch (e) { el.innerHTML = `<div class="alert alert-error">${LabCareUI.esc(e.message)}</div>`; }
  }

  async function load() {
    const type = document.getElementById('repType').value;
    const from = document.getElementById('repFrom').value;
    const to = document.getElementById('repTo').value;
    lastType = type;
    try {
      const d = await LabCareAPI.get('/api/reports/export?type=' + type + (from ? '&from=' + from : '') + (to ? '&to=' + to : ''));
      lastRows = d.rows || [];
      const box = document.getElementById('repPreview');
      if (!lastRows.length) { box.innerHTML = '<div class="empty-state"><p>No stored data for this report.</p></div>'; return; }
      const cols = Object.keys(lastRows[0]);
      box.innerHTML = `<table><thead><tr>${cols.map(c => `<th>${LabCareUI.esc(c)}</th>`).join('')}</tr></thead>
        <tbody>${lastRows.slice(0, 200).map(r => `<tr>${cols.map(c => `<td>${LabCareUI.esc(r[c])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    } catch (e) { document.getElementById('repPreview').innerHTML = `<div class="alert alert-error">${LabCareUI.esc(e.message)}</div>`; }
  }

  function exportCSV() {
    if (!lastRows.length) return alert('Load a report first.');
    const cols = Object.keys(lastRows[0]);
    const esc = v => `"${String(v === null || v === undefined ? '' : v).replace(/"/g, '""')}"`;
    const csv = [cols.join(',')].concat(lastRows.map(r => cols.map(c => esc(r[c])).join(','))).join('\r\n');
    downloadBlob(new Blob([csv], { type: 'text/csv' }), 'labcare-' + lastType + '.csv');
  }

  function exportPDF() {
    if (!lastRows.length) return alert('Load a report first.');
    const cols = Object.keys(lastRows[0]);
    const w = window.open('', '_blank');
    w.document.write(`<html><head><title>LabCare ${lastType} report</title>
      <style>body{font-family:Segoe UI,Arial;padding:20px} h1{font-size:18px} table{border-collapse:collapse;width:100%;font-size:11px}
      th,td{border:1px solid #ccc;padding:4px;text-align:left} th{background:#f0f0f0}</style></head><body>
      <h1>LabCare - ${lastType} report</h1><p>Generated: ${new Date().toLocaleString()}</p>
      <table><thead><tr>${cols.map(c => `<th>${LabCareUI.esc(c)}</th>`).join('')}</tr></thead>
      <tbody>${lastRows.map(r => `<tr>${cols.map(c => `<td>${LabCareUI.esc(r[c])}</td>`).join('')}</tr>`).join('')}</tbody></table></body></html>`);
    w.document.close();
    w.focus();
    w.print();
  }

  function downloadBlob(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  window.LabCareReports = { render, load, exportCSV, exportPDF };
})();
