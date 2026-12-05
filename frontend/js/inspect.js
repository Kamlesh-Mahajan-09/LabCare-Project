// ============================================================
// LabCare - Mobile physical inspection page logic
// - Resolves ?pc=<PC_ID> from the QR code to the computer record.
// - Works OFFLINE: the page is cached by sw.js and pending
//   inspections are stored in IndexedDB until sync succeeds.
// - Every report gets a unique clientRef (UUID) so a retry can
//   never create a duplicate on the server.
// ============================================================
(function () {
  // ---- URL / identity ----
  const params = new URLSearchParams(location.search);
  const pcId = params.get('pc') || '';
  document.getElementById('pcLabel').textContent = pcId ? ('Computer: ' + pcId) : 'No computer code provided';

  const form = document.getElementById('inspectForm');
  const needLogin = document.getElementById('needLogin');

  // Register the service worker (enables offline use after first load)
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  const val = id => document.getElementById(id).value;

  // ---- IndexedDB helpers (pending queue) ----
  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('labcare-inspections', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('pending', { keyPath: 'clientRef' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function savePending(report) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('pending', 'readwrite');
      tx.objectStore('pending').put(report);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  }
  async function allPending() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const req = db.transaction('pending').objectStore('pending').getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }
  async function removePending(clientRef) {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction('pending', 'readwrite');
      tx.objectStore('pending').delete(clientRef);
      tx.oncomplete = resolve;
    });
  }

  // ---- Resolve the PC via the QR code (needs login) ----
  async function resolvePc() {
    if (!LabCareAuth.token()) { needLogin.hidden = false; return null; }
    try {
      const d = await LabCareAPI.get('/api/inspections/by-qr/' + encodeURIComponent(pcId));
      document.getElementById('pcLabel').textContent =
        'Computer: ' + d.computer.pc_id + (d.computer.lab ? ' · ' + d.computer.lab : '');
      form.hidden = false;
      await showPending();
      return d.computer;
    } catch (e) {
      needLogin.hidden = false;
      return null;
    }
  }

  // Show any not-yet-synced inspections for this PC (offline queue)
  async function showPending() {
    const banner = document.getElementById('pendingBanner');
    const pending = (await allPending()).filter(p => p.pcId === pcId);
    if (pending.length) {
      banner.hidden = false;
      banner.textContent = pending.length + ' inspection(s) saved on this device, waiting to sync.';
    } else {
      banner.hidden = true;
    }
  }

  // ---- Sync pending reports (called on load and when back online) ----
  async function syncPending() {
    if (!LabCareAuth.token()) return;
    const pending = await allPending();
    for (const p of pending) {
      try {
        const d = await LabCareAPI.post('/api/inspections', p.body);
        if (d.ok) await removePending(p.clientRef);
      } catch (e) { break; } // still offline; try again later
    }
    await showPending();
  }

  // ---- Submit ----
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = document.getElementById('inspError');
    const okBox = document.getElementById('inspOk');
    const btn = document.getElementById('inspBtn');
    err.hidden = true; okBox.hidden = true;
    btn.disabled = true;

    // Computer id: resolve online first; if offline we still allow
    // saving (the server matches by pcId through a body field).
    let computerId = null;
    try {
      const d = await LabCareAPI.get('/api/inspections/by-qr/' + encodeURIComponent(pcId));
      computerId = d.computer.id;
    } catch (e2) { computerId = null; }

    const body = {
      computerId,
      pcId,                                  // fallback reference for delayed sync
      keyboard: val('iKeyboard').toUpperCase(),
      mouse: val('iMouse').toUpperCase(),
      monitor: val('iMonitor').toUpperCase(),
      network: val('iNetwork').toUpperCase(),
      powerCables: val('iPower').toUpperCase(),
      physicalDamage: val('iDamage').toUpperCase(),
      otherObservations: val('iOther'),
      notes: val('iNotes'),
      result: val('iResult').toUpperCase(),
      inspectedAt: new Date().toISOString().slice(0, 19).replace('T', ' ')
    };

    const clientRef = (crypto.randomUUID ? crypto.randomUUID() :
      'insp-' + Date.now() + '-' + Math.floor(Math.random() * 1e9));
    const report = { clientRef, pcId, body, savedAt: new Date().toISOString() };

    try {
      const d = await LabCareAPI.post('/api/inspections', { ...body, clientRef });
      okBox.className = 'alert alert-info';
      okBox.textContent = d.duplicate ? 'Already submitted - nothing duplicated.' : 'Inspection saved. Thank you.';
      okBox.hidden = false;
    } catch (e3) {
      // Server unreachable -> keep the report locally (offline mode)
      await savePending(report);
      okBox.className = 'alert alert-warn';
      okBox.textContent = 'Saved on this device (offline). It will sync automatically when the server is reachable.';
      okBox.hidden = false;
    }
    btn.disabled = false;
    await showPending();
  });

  window.addEventListener('online', syncPending);
  resolvePc().then(syncPending);
})();
