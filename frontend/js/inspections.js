// ============================================================
// LabCare - Physical Inspection page (authorized users)
// Each row is a REAL human inspection submitted from the mobile
// inspection page (opened by scanning the PC's QR code).
// ============================================================
(function () {
  async function render() {
    const el = document.getElementById('view-inspections');
    try {
      const d = await LabCareAPI.get('/api/inspections');
      let html = `<div class="view-head"><h2>Physical Inspection</h2>
        <span class="muted small">Human observations recorded from the mobile inspection page</span></div>`;
      if (!d.inspections.length) {
        html += `<div class="panel"><div class="empty-state">
          <h3>No inspection records.</h3>
          <p>Print a computer's QR label (Computers page), scan it with a phone, and submit
             the inspection form. Records appear here after they are saved.</p></div></div>`;
        el.innerHTML = html; return;
      }
      html += `<div class="panel"><div class="table-wrap"><table>
        <thead><tr><th>Date</th><th>PC</th><th>Inspector</th><th>Keyboard</th><th>Mouse</th><th>Monitor</th>
        <th>Network</th><th>Power/Cables</th><th>Damage</th><th>Result</th></tr></thead>
        <tbody>${d.inspections.map(i => `<tr>
          <td>${LabCareUI.fmtTime(i.inspected_at)}</td>
          <td>${LabCareUI.esc(i.pc_id)}</td>
          <td>${LabCareUI.esc(i.inspector_name || '—')}</td>
          <td>${LabCareUI.pill(i.keyboard)}</td>
          <td>${LabCareUI.pill(i.mouse)}</td>
          <td>${LabCareUI.pill(i.monitor)}</td>
          <td>${LabCareUI.pill(i.network)}</td>
          <td>${LabCareUI.pill(i.power_cables)}</td>
          <td>${LabCareUI.pill(i.physical_damage)}</td>
          <td>${LabCareUI.pill(i.result)}</td></tr>`).join('')}</tbody></table></div></div>`;
      el.innerHTML = html;
    } catch (e) { el.innerHTML = `<div class="alert alert-error">${LabCareUI.esc(e.message)}</div>`; }
  }
  window.LabCareInspections = { render };
})();
