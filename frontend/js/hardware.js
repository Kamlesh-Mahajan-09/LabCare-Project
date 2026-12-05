// ============================================================
// LabCare - Hardware Health page
// ============================================================
(function () {
  async function render() {
    const el = document.getElementById('view-hardware');
    try {
      const d = await LabCareAPI.get('/api/hardware');
      if (!d.rows.length) { el.innerHTML = LabCareEmpty('Hardware Health', 'No computers connected. Device status appears when an agent reports data.'); return; }
      el.innerHTML = `
        <div class="view-head"><h2>Hardware Health</h2><span class="muted small">Device recognition reported by Windows</span></div>
        <div class="panel"><div class="table-wrap"><table>
          <thead><tr><th>PC ID</th><th>Keyboard</th><th>Mouse</th><th>Monitors</th><th>USB Devices</th><th>Detected Devices</th><th>Status</th></tr></thead>
          <tbody>${d.rows.map(r => `<tr>
            <td>${LabCareUI.esc(r.pc_id)}</td>
            <td>${r.keyboard_status ? LabCareUI.pill(r.keyboard_status) : '—'}</td>
            <td>${r.mouse_status ? LabCareUI.pill(r.mouse_status) : '—'}</td>
            <td>${r.monitor_count != null ? r.monitor_count : '—'}</td>
            <td>${r.usb_count != null ? r.usb_count : '—'}</td>
            <td><div class="chips">${(r.devices || []).slice(0, 6).map(dv => `<span class="chip">${LabCareUI.esc(dv.name || dv.type)}</span>`).join('') || '—'}</div></td>
            <td>${LabCareUI.pill(r.status)}</td></tr>`).join('')}</tbody></table></div></div>
        <div class="alert alert-info small">Note: "CONNECTED" confirms that Windows recognizes a device. It does not prove every key/button physically works.</div>`;
    } catch (e) { el.innerHTML = `<div class="alert alert-error">${LabCareUI.esc(e.message)}</div>`; }
  }
  window.LabCareHardware = { render };
})();
