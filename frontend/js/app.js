// ============================================================
// LabCare - Shared UI helpers (formatting, escaping, small widgets)
// ============================================================
(function () {
  window.LabCareUI = {
    esc(s) {
      if (s === null || s === undefined) return '';
      return String(s).replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      }[c]));
    },
    // Format a UTC SQLite timestamp into a readable local string.
    fmtTime(ts) {
      if (!ts) return '—';
      const d = new Date(ts.replace(' ', 'T') + 'Z');
      if (isNaN(d)) return ts;
      return d.toLocaleString();
    },
    pill(status) {
      const s = String(status || '').toUpperCase();
      let cls = 'pill-grey';
      if (['ONLINE', 'CONNECTED', 'HEALTHY', 'ACTIVE', 'INTERNET ACCESSIBLE', 'UP TO DATE', 'COMPLETED', 'RESOLVED'].includes(s)) cls = 'pill-online';
      else if (['WARNING', 'IN PROGRESS', 'IN_PROGRESS', 'UPDATE REQUIRED', 'DUE TODAY'].includes(s)) cls = 'pill-warning';
      else if (['CRITICAL', 'OFFLINE', 'NOT DETECTED', 'DISCONNECTED', 'DEACTIVATED', 'OVERDUE', 'OPEN'].includes(s)) cls = 'pill-critical';
      else if (['REGISTERED', 'REPORTED', 'INFO', 'SCHEDULED', 'UPCOMING', 'RECOVERED'].includes(s)) cls = 'pill-info';
      return '<span class="pill ' + cls + '">' + this.esc(status || '—') + '</span>';
    },
    scoreBadge(score, status) {
      if (score === null || score === undefined) return '<span class="muted">—</span>';
      let cls = 'good';
      if (score < 60) cls = 'bad'; else if (score < 80) cls = 'mid';
      return '<span class="score ' + cls + '"><span class="bar"><i style="width:' + score + '%"></i></span> ' +
        score + '/100</span>';
    },
    // Draw a simple line chart on a canvas from real points.
    lineChart(canvas, series, options) {
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const W = canvas.width = canvas.clientWidth || 600;
      const H = canvas.height = 240;
      ctx.clearRect(0, 0, W, H);
      const pad = { l: 38, r: 12, t: 14, b: 24 };
      const colors = ['#1f6feb', '#1a9c62', '#d98a00'];
      // grid
      ctx.strokeStyle = '#e3e8ef'; ctx.fillStyle = '#98a2b3'; ctx.font = '11px Segoe UI';
      for (let i = 0; i <= 4; i++) {
        const y = pad.t + (H - pad.t - pad.b) * i / 4;
        ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W - pad.r, y); ctx.stroke();
        ctx.fillText(String(100 - i * 25), 6, y + 4);
      }
      const n = series.length ? series[0].points.length : 0;
      if (!n) {
        ctx.fillStyle = '#98a2b3'; ctx.fillText('No stored data for this period', pad.l + 8, H / 2);
        return;
      }
      series.forEach((s, si) => {
        const pts = s.points;
        ctx.strokeStyle = colors[si % colors.length];
        ctx.lineWidth = 2; ctx.beginPath();
        pts.forEach((p, i) => {
          const x = pad.l + (W - pad.l - pad.r) * (i / Math.max(1, pts.length - 1));
          const v = Math.max(0, Math.min(100, p.value));
          const y = pad.t + (H - pad.t - pad.b) * (1 - v / 100);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();
        // legend
        ctx.fillStyle = colors[si % colors.length];
        ctx.fillRect(pad.l + si * 90, 2, 10, 8);
        ctx.fillStyle = '#475467';
        ctx.fillText(s.label, pad.l + 14 + si * 90, 10);
      });
    }
  };
})();
