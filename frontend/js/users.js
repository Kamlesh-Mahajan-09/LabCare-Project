// ============================================================
// LabCare - Users page (SUPER_ADMIN only)
// ============================================================
(function () {
  let users = [];
  let roles = [];

  async function render() {
    const el = document.getElementById('view-users');
    try {
      const d = await LabCareAPI.get('/api/users');
      users = d.users; roles = d.roles;
      el.innerHTML = `
        <div class="view-head"><h2>Users</h2>
          <button class="btn btn-primary" onclick="LabCareUsers.showCreate()">+ New User</button></div>
        <div class="panel"><div class="table-wrap"><table>
          <thead><tr><th>ID</th><th>Username</th><th>Full Name</th><th>Email</th><th>Role</th><th>Status</th><th>Last Login</th><th></th></tr></thead>
          <tbody>${users.map(u => `<tr>
            <td>${u.id}</td><td>${LabCareUI.esc(u.username)}</td><td>${LabCareUI.esc(u.full_name || '—')}</td>
            <td>${LabCareUI.esc(u.email || '—')}</td><td>${LabCareUI.esc(u.role)}</td><td>${LabCareUI.pill(u.status)}</td>
            <td>${LabCareUI.fmtTime(u.last_login)}</td>
            <td>
              <button class="btn btn-sm" onclick="LabCareUsers.toggle(${u.id}, '${u.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE'}')">${u.status === 'ACTIVE' ? 'Disable' : 'Enable'}</button>
              <button class="btn btn-sm" onclick="LabCareUsers.reset(${u.id})">Reset PW</button>
            </td></tr>`).join('')}</tbody></table></div></div>`;
    } catch (e) { el.innerHTML = `<div class="alert alert-error">${LabCareUI.esc(e.message)}</div>`; }
  }

  function showCreate() {
    LabCareUI.openModal('New User', `
      <div class="row">
        <div class="field"><label>Username</label><input id="uName" /></div>
        <div class="field"><label>Password</label><input id="uPass" type="password" /></div>
      </div>
      <div class="row" style="margin-top:.6rem">
        <div class="field"><label>Full Name</label><input id="uFull" /></div>
        <div class="field"><label>Email</label><input id="uEmail" /></div>
        <div class="field"><label>Role</label><select id="uRole">${roles.map(r => `<option>${r.name}</option>`).join('')}</select></div>
      </div>
      <button class="btn btn-primary" style="margin-top:.8rem" onclick="LabCareUsers.create()">Create</button>`);
  }

  async function create() {
    try {
      await LabCareAPI.post('/api/users', {
        username: document.getElementById('uName').value.trim(),
        password: document.getElementById('uPass').value,
        full_name: document.getElementById('uFull').value.trim(),
        email: document.getElementById('uEmail').value.trim(),
        role: document.getElementById('uRole').value
      });
      LabCareUI.closeModal(); render();
    } catch (e) { alert(e.message); }
  }
  async function toggle(id, status) {
    try { await LabCareAPI.patch('/api/users/' + id + '/status', { status }); render(); } catch (e) { alert(e.message); }
  }
  async function reset(id) {
    const pw = prompt('Enter new password (min 6 chars):');
    if (!pw) return;
    try { await LabCareAPI.patch('/api/users/' + id + '/reset-password', { newPassword: pw }); alert('Password reset. User must change it on next login.'); }
    catch (e) { alert(e.message); }
  }

  window.LabCareUsers = { render, showCreate, create, toggle, reset };
})();
