// ============================================================
// LabCare - Settings page (SUPER_ADMIN): fault thresholds,
// agent version target, and database backup/restore.
// ============================================================
(function () {
  async function render() {
    const el = document.getElementById('view-settings');
    try {
      const [d, b, dl] = await Promise.all([
        LabCareAPI.get('/api/settings'),
        LabCareAPI.get('/api/settings/backups'),
        LabCareAPI.get('/api/agent-download/check')
      ]);
      const map = {};
      d.settings.forEach(s => { map[s.key] = s.value; });
      const input = (k, label) => `<div class="field"><label>${label}</label><input id="set_${k}" value="${LabCareUI.esc(map[k] || '')}" /></div>`;
      el.innerHTML = `
        <div class="view-head"><h2>Settings</h2></div>
        <div class="panel"><div class="panel-head"><h3>Fault thresholds</h3></div>
          <div class="panel-body">
            <div class="row">${input('cpu_warning_threshold','CPU warning %')}${input('cpu_critical_threshold','CPU critical %')}${input('ram_warning_threshold','RAM warning %')}${input('ram_critical_threshold','RAM critical %')}</div>
            <div class="row" style="margin-top:.6rem">${input('disk_warning_threshold','Disk warning %')}${input('disk_critical_threshold','Disk critical %')}${input('latest_agent_version','Latest agent version')}</div>
            <div class="row" style="margin-top:.6rem">
              <div class="field"><label>Auto backup</label><select id="set_auto_backup_enabled">
                <option value="false" ${map.auto_backup_enabled!=='true'?'selected':''}>Disabled</option>
                <option value="true" ${map.auto_backup_enabled==='true'?'selected':''}>Enabled (hourly)</option></select></div>
            </div>
            <button class="btn btn-primary" style="margin-top:.9rem" onclick="LabCareSettings.save()">Save settings</button>
          </div></div>
        <div class="panel"><div class="panel-head"><h3>Windows Agent</h3></div>
          <div class="panel-body">
            ${dl.available
              ? '<span class="pill pill-online">READY</span> <button class="btn btn-primary" onclick="LabCareSettings.downloadAgent()">Download LabCareAgent.exe</button>'
              : '<span class="pill pill-warning">NOT ON SERVER</span> <span class="muted small">Run scripts\\build-agent.bat on the server PC, or copy LabCareAgent.exe into backend\\uploads, then reload.</span>'}
            <p class="muted small" style="margin-top:.5rem">Download the agent here instead of using a pendrive. Place a config.json next to the exe on the lab computer, then run scripts\\install-agent-service.bat once as Administrator.</p>
          </div></div>
        <div class="panel"><div class="panel-head"><h3>Database backup &amp; restore</h3>
          <button class="btn btn-primary" onclick="LabCareSettings.backup()">Create backup</button></div>
          <div class="table-wrap"><table>
            <thead><tr><th>ID</th><th>File</th><th>Size</th><th>Kind</th><th>Note</th><th>Created</th><th></th></tr></thead>
            <tbody>${b.backups.length ? b.backups.map(x => `<tr><td>${x.id}</td><td>${LabCareUI.esc(x.filename)}</td>
              <td>${(x.size_bytes/1024).toFixed(1)} KB</td><td>${LabCareUI.esc(x.kind)}</td><td>${LabCareUI.esc(x.note||'—')}</td>
              <td>${LabCareUI.fmtTime(x.created_at)}</td>
              <td><button class="btn btn-sm btn-danger" onclick="LabCareSettings.restore(${x.id})">Restore</button></td></tr>`).join('')
              : '<tr><td colspan="7" class="muted">No backups yet.</td></tr>'}</tbody></table></div>
          <div class="panel-body"><div class="alert alert-info small">Restoring requires confirmation and automatically creates a safety backup of the current database first. Backup files are stored outside the web-served folders and are never exposed publicly.</div></div>
        </div>`;
    } catch (e) { el.innerHTML = `<div class="alert alert-error">${LabCareUI.esc(e.message)}</div>`; }
  }

  async function save() {
    const keys = ['cpu_warning_threshold','cpu_critical_threshold','ram_warning_threshold','ram_critical_threshold',
      'disk_warning_threshold','disk_critical_threshold','latest_agent_version','auto_backup_enabled'];
    const body = {};
    keys.forEach(k => { const e = document.getElementById('set_' + k); if (e) body[k] = e.value; });
    try { await LabCareAPI.put('/api/settings', body); alert('Settings saved.'); render(); }
    catch (e) { alert(e.message); }
  }
  async function backup() {
    try { await LabCareAPI.post('/api/settings/backups', { note: 'Manual backup' }); render(); }
    catch (e) { alert(e.message); }
  }
  async function restore(id) {
    if (!confirm('Restore this backup? A safety backup of the current database will be created first.')) return;
    try {
      const r = await LabCareAPI.post('/api/settings/backups/' + id + '/restore', { confirm: true });
      alert('Restored: ' + r.restored + '\n' + (r.note || ''));
    } catch (e) { alert(e.message); }
  }
  async function downloadAgent() {
    try { await LabCareAgentDownload.start(); }
    catch (e) { alert(e.message); }
  }

  window.LabCareSettings = { render, save, backup, restore, downloadAgent };
})();
