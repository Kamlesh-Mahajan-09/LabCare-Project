// ============================================================
// LabCare - Maintenance page (records + scheduled reminders)
// ============================================================
(function () {
  let computers = [];
  let records = [];
  let schedule = [];
  let tab = 'records';

  async function loadComputers() {
    try { const d = await LabCareAPI.get('/api/computers'); computers = d.computers; } catch (e) { computers = []; }
  }

  async function render() {
    const el = document.getElementById('view-maintenance');
    if (!computers.length) await loadComputers();
    try {
      const [r, s] = await Promise.all([
        LabCareAPI.get('/api/maintenance'),
        LabCareAPI.get('/api/maintenance/schedule')
      ]);
      records = r.records; schedule = s.schedule;
      const user = LabCareAuth.user() || {};
      const canEdit = ['SUPER_ADMIN', 'LAB_ADMIN', 'TECHNICIAN'].includes(user.role);
      el.innerHTML = `
        <div class="view-head"><h2>Maintenance</h2>
          ${canEdit ? '<button class="btn btn-primary" onclick="LabCareMaintenance.showCreate()">+ New Record</button>' : ''}
        </div>
        <div class="panel"><div class="panel-body">
          <button class="btn btn-sm ${tab==='records'?'btn-primary':''}" onclick="LabCareMaintenance.setTab('records')">Records</button>
          <button class="btn btn-sm ${tab==='schedule'?'btn-primary':''}" onclick="LabCareMaintenance.setTab('schedule')">Schedule &amp; Reminders</button>
        </div></div>
        <div id="maintBody"></div>`;
      paint();
    } catch (e) { el.innerHTML = `<div class="alert alert-error">${LabCareUI.esc(e.message)}</div>`; }
  }

  function paint() {
    const body = document.getElementById('maintBody');
    if (tab === 'records') {
      body.innerHTML = records.length ? `
        <div class="panel"><div class="table-wrap"><table>
          <thead><tr><th>ID</th><th>PC</th><th>Problem</th><th>Category</th><th>Technician</th><th>Action Taken</th><th>Date</th><th>Status</th><th></th></tr></thead>
          <tbody>${records.map(r => `<tr>
            <td>${r.id}</td><td>${LabCareUI.esc(r.pc_id)}</td><td>${LabCareUI.esc(r.problem)}</td>
            <td>${LabCareUI.esc(r.category || '—')}</td><td>${LabCareUI.esc(r.technician_name || '—')}</td>
            <td>${LabCareUI.esc(r.action_taken || '—')}</td><td>${LabCareUI.fmtTime(r.service_date)}</td>
            <td>${LabCareUI.pill(r.status)}</td>
            <td><button class="btn btn-sm" onclick="LabCareMaintenance.editRecord(${r.id})">Edit</button></td></tr>`).join('')}</tbody>
        </table></div></div>` : `<div class="panel"><div class="empty-state"><p>No maintenance records yet.</p></div></div>`;
    } else {
      body.innerHTML = schedule.length ? `
        <div class="panel"><div class="table-wrap"><table>
          <thead><tr><th>PC</th><th>Type</th><th>Scheduled Date</th><th>Technician</th><th>Remarks</th><th>Status</th><th></th></tr></thead>
          <tbody>${schedule.map(s => {
            const cls = s.derived_status === 'OVERDUE' ? 'st-OVERDUE' : s.derived_status === 'DUE TODAY' ? 'st-DUE' : s.derived_status === 'COMPLETED' ? 'st-COMPLETED' : 'st-UPCOMING';
            return `<tr><td>${LabCareUI.esc(s.pc_id)}</td><td>${LabCareUI.esc(s.maintenance_type || '—')}</td>
              <td>${LabCareUI.fmtTime(s.scheduled_date)}</td><td>${LabCareUI.esc(s.technician_name || '—')}</td>
              <td>${LabCareUI.esc(s.remarks || '—')}</td><td><span class="${cls}">${LabCareUI.esc(s.derived_status)}</span></td>
              <td><button class="btn btn-sm" onclick="LabCareMaintenance.completeSchedule(${s.id})">Mark done</button></td></tr>`;
          }).join('')}</tbody></table></div></div>` : `<div class="panel"><div class="empty-state"><p>No scheduled maintenance. Reminders are created from real records only.</p></div></div>`;
    }
  }

  function setTab(t) { tab = t; render(); }

  function showCreate() {
    const opts = computers.map(c => `<option value="${c.id}">${LabCareUI.esc(c.pc_id)}</option>`).join('');
    LabCareUI.openModal('New Maintenance Record', `
      <div class="row">
        <div class="field"><label>PC</label><select id="mPc">${opts}</select></div>
        <div class="field"><label>Type</label>
          <select id="mKind"><option value="record">Maintenance Record</option><option value="schedule">Scheduled Reminder</option></select></div>
      </div>
      <div class="row" style="margin-top:.6rem">
        <div class="field"><label>Problem / Reason</label><input id="mProb" /></div>
        <div class="field"><label>Category</label>
          <select id="mCat"><option>HARDWARE</option><option>SOFTWARE</option><option>NETWORK</option><option>OTHER</option></select></div>
      </div>
      <div class="row" style="margin-top:.6rem">
        <div class="field"><label>Date</label><input id="mDate" type="date" /></div>
        <div class="field"><label>Action Taken</label><input id="mAction" /></div>
        <div class="field"><label>Repair Details</label><input id="mRepair" /></div>
      </div>
      <div class="field" style="margin-top:.6rem"><label>Remarks</label><textarea id="mRemarks"></textarea></div>
      <button class="btn btn-primary" style="margin-top:.8rem" onclick="LabCareMaintenance.create()">Save</button>`);
  }

  async function create() {
    const kind = document.getElementById('mKind').value;
    const pc = document.getElementById('mPc').value;
    try {
      if (kind === 'schedule') {
        await LabCareAPI.post('/api/maintenance/schedule', {
          computer_id: pc, scheduled_date: document.getElementById('mDate').value,
          maintenance_type: document.getElementById('mCat').value, remarks: document.getElementById('mRemarks').value
        });
      } else {
        const problem = document.getElementById('mProb').value.trim();
        if (!problem) return alert('Problem is required');
        await LabCareAPI.post('/api/maintenance', {
          computer_id: pc, problem, category: document.getElementById('mCat').value,
          action_taken: document.getElementById('mAction').value,
          repair_details: document.getElementById('mRepair').value,
          service_date: document.getElementById('mDate').value || null,
          remarks: document.getElementById('mRemarks').value
        });
      }
      LabCareUI.closeModal(); render();
    } catch (e) { alert(e.message); }
  }

  function editRecord(id) {
    const r = records.find(x => x.id === id);
    if (!r) return;
    LabCareUI.openModal('Edit Maintenance #' + id, `
      <div class="field"><label>Problem</label><input id="eProb" value="${LabCareUI.esc(r.problem)}" /></div>
      <div class="field" style="margin-top:.5rem"><label>Action Taken</label><input id="eAction" value="${LabCareUI.esc(r.action_taken || '')}" /></div>
      <div class="field" style="margin-top:.5rem"><label>Repair Details</label><input id="eRepair" value="${LabCareUI.esc(r.repair_details || '')}" /></div>
      <div class="field" style="margin-top:.5rem"><label>Status</label>
        <select id="eStatus"><option ${r.status==='OPEN'?'selected':''}>OPEN</option><option ${r.status==='IN_PROGRESS'?'selected':''}>IN_PROGRESS</option><option ${r.status==='COMPLETED'?'selected':''}>COMPLETED</option></select></div>
      <div class="field" style="margin-top:.5rem"><label>Remarks</label><textarea id="eRemarks">${LabCareUI.esc(r.remarks || '')}</textarea></div>
      <button class="btn btn-primary" style="margin-top:.8rem" onclick="LabCareMaintenance.saveRecord(${id})">Save</button>`);
  }
  async function saveRecord(id) {
    try {
      await LabCareAPI.patch('/api/maintenance/' + id, {
        problem: document.getElementById('eProb').value,
        action_taken: document.getElementById('eAction').value,
        repair_details: document.getElementById('eRepair').value,
        status: document.getElementById('eStatus').value,
        remarks: document.getElementById('eRemarks').value
      });
      LabCareUI.closeModal(); render();
    } catch (e) { alert(e.message); }
  }
  async function completeSchedule(id) {
    try { await LabCareAPI.patch('/api/maintenance/schedule/' + id, { status: 'COMPLETED' }); render(); }
    catch (e) { alert(e.message); }
  }

  window.LabCareMaintenance = { render, setTab, showCreate, create, editRecord, saveRecord, completeSchedule };
})();
