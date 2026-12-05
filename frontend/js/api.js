// ============================================================
// LabCare - Frontend API helper
// Central place for all backend calls. No secrets/tokens are stored here
// beyond the dashboard session token.
// ============================================================
(function () {
  // When served by the LabCare backend, the API is on the same origin.
  // Change this only if the frontend is hosted separately from the backend.
  const API_BASE = window.LABCARE_API_BASE || '';

  function token() { return localStorage.getItem('labcare_token') || ''; }

  async function request(method, path, body) {
    const headers = { 'Content-Type': 'application/json' };
    const t = token();
    if (t) headers['Authorization'] = 'Bearer ' + t;

    let res;
    try {
      res = await fetch(API_BASE + path, {
        method, headers,
        body: body ? JSON.stringify(body) : undefined
      });
    } catch (e) {
      throw new Error('Cannot reach the LabCare server. Check that it is running and reachable on the LAN.');
    }

    let data = {};
    try { data = await res.json(); } catch (e) { /* empty body */ }

    if (res.status === 401) {
      localStorage.removeItem('labcare_token');
      // Only redirect if we are on a protected page.
      if (!/login\.html/.test(location.pathname) && location.pathname.indexOf('dashboard') !== -1) {
        location.href = 'login.html';
      }
      throw new Error(data.error || 'Session expired. Please sign in again.');
    }
    if (!res.ok || data.ok === false) {
      throw new Error(data.error || ('Request failed (' + res.status + ')'));
    }
    return data;
  }

  window.LabCareAPI = {
    request,
    get:  (p)    => request('GET', p),
    post: (p, b) => request('POST', p, b),
    put:  (p, b) => request('PUT', p, b),
    patch:(p, b) => request('PATCH', p, b),

    // Public
    ping: () => request('GET', '/api/ping'),

    // Auth
    login: (username, password) => request('POST', '/api/auth/login', { username, password }),
    logout: () => request('POST', '/api/auth/logout'),
    me: () => request('GET', '/api/auth/me'),

    // Dashboard
    summary: () => request('GET', '/api/dashboard/summary'),
    status: () => request('GET', '/api/dashboard/status'),
    notifications: () => request('GET', '/api/dashboard/notifications'),
    markNotifRead: (id) => request('PATCH', '/api/dashboard/notifications/' + id + '/read'),
    markAllNotifRead: () => request('PATCH', '/api/dashboard/notifications/read-all')
  };
})();
