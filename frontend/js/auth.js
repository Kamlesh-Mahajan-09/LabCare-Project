// ============================================================
// LabCare - Authentication helper (dashboard session)
// ============================================================
(function () {
  function token() { return localStorage.getItem('labcare_token') || ''; }
  function currentUser() {
    try { return JSON.parse(localStorage.getItem('labcare_user') || 'null'); }
    catch (e) { return null; }
  }

  window.LabCareAuth = {
    async login(username, password) {
      const data = await LabCareAPI.login(username, password);
      localStorage.setItem('labcare_token', data.token);
      localStorage.setItem('labcare_user', JSON.stringify(data.user));
      return data.user;
    },
    async logout() {
      try { await LabCareAPI.logout(); } catch (e) { /* ignore */ }
      localStorage.removeItem('labcare_token');
      localStorage.removeItem('labcare_user');
      location.href = 'login.html';
    },
    // Guard a protected page. Call at the top of dashboard.html.
    requireLogin() {
      if (!token()) { location.href = 'login.html'; return false; }
      return true;
    },
    user: currentUser,
    token
  };
})();
