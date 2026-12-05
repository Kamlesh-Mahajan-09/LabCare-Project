// ============================================================
// LabCare - Agent download button
// Fetches the packaged LabCareClient.zip from /api/agent-download
// using the active admin session token and triggers browser download.
// ============================================================
(function () {
  const FILE_NAME = 'LabCareClient.zip';
  const ALLOWED_ROLES = ['SUPER_ADMIN', 'LAB_ADMIN'];

  async function start() {
    const res = await fetch((window.LABCARE_API_BASE || '') + '/api/agent-download', {
      headers: { 'Authorization': 'Bearer ' + LabCareAuth.token() }
    });

    if (!res.ok) {
      let message = 'Download failed (' + res.status + ')';
      try { message = (await res.json()).error || message; } catch (e) { /* not JSON */ }
      throw new Error(message);
    }

    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = FILE_NAME;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  document.addEventListener('DOMContentLoaded', function () {
    const btn = document.getElementById('agentDownloadBtn');
    if (!btn) return;

    // Technicians cannot use this route, so hide the button for them.
    const user = LabCareAuth.user();
    if (user && ALLOWED_ROLES.indexOf(user.role) === -1) {
      btn.hidden = true;
      return;
    }

    btn.addEventListener('click', async function (e) {
      e.preventDefault();
      btn.classList.add('busy');
      try { await start(); }
      catch (err) { alert(err.message); }
      btn.classList.remove('busy');
    });
  });

  window.LabCareAgentDownload = { start };
})();
