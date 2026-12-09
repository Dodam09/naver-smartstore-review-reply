/**
 * 점검 공지 — 확장을 켜면 서버(/api/maintenance)에 물어보고,
 * 점검 중이면 화면 전체를 덮어 이용을 막는다. 1분마다 다시 확인해 끝나면 저절로 걷힌다.
 */
(function () {
  const base = String((typeof CONFIG !== 'undefined' && CONFIG.API_BASE_URL) || '')
    .trim()
    .replace(/\/$/, '');
  if (!base) return;

  const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
  const STYLE = `
#maintenanceOverlay{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;
  padding:20px;background:rgba(247,247,248,.96);backdrop-filter:blur(6px);
  font-family:"Pretendard",-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic","Segoe UI",sans-serif;
  color:#18181b;animation:mnFade .25s ease-out}
#maintenanceOverlay .mn-card{width:100%;max-width:340px;background:#fff;border-radius:16px;padding:28px 24px 22px;text-align:center;
  box-shadow:0 12px 32px rgba(24,24,27,.10),0 0 0 1px rgba(24,24,27,.06)}
#maintenanceOverlay .mn-icon{width:56px;height:56px;margin:0 auto 16px;border-radius:50%;display:flex;align-items:center;justify-content:center;
  background:#fff7ed;color:#b45309;box-shadow:0 0 0 6px #fffbf5}
#maintenanceOverlay .mn-badge{display:inline-block;margin-bottom:10px;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;
  color:#b45309;background:#fff7ed;border:1px solid #fcd9a8}
#maintenanceOverlay .mn-title{margin:0 0 8px;font-size:19px;font-weight:700;letter-spacing:-.01em}
#maintenanceOverlay .mn-msg{margin:0;font-size:14px;line-height:1.6;color:#3f3f46;white-space:pre-line;word-break:keep-all}
#maintenanceOverlay .mn-period{margin:18px 0 0;padding:12px 14px;border-radius:10px;background:#fafafa;border:1px solid #f0f0f2;text-align:left}
#maintenanceOverlay .mn-row{display:flex;justify-content:space-between;gap:12px;font-size:13px;line-height:1.9}
#maintenanceOverlay .mn-row span{color:#71717a}
#maintenanceOverlay .mn-row b{font-weight:600;color:#18181b;font-variant-numeric:tabular-nums}
#maintenanceOverlay .mn-foot{margin:16px 0 0;font-size:12px;color:#a1a1aa}
@keyframes mnFade{from{opacity:0}to{opacity:1}}`;

  function formatKst(iso) {
    const t = Date.parse(iso);
    if (!Number.isFinite(t)) return '';
    const d = new Date(t + 9 * 3600 * 1000);
    const hh = String(d.getUTCHours()).padStart(2, '0');
    const mm = String(d.getUTCMinutes()).padStart(2, '0');
    return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일(${WEEKDAYS[d.getUTCDay()]}) ${hh}:${mm}`;
  }

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function hide() {
    document.getElementById('maintenanceOverlay')?.remove();
  }

  let shownKey = '';

  function show(data) {
    const key = JSON.stringify([data.notice, data.message, data.startAt, data.endAt]);
    if (key === shownKey && document.getElementById('maintenanceOverlay')) return;
    shownKey = key;
    hide();
    if (!document.getElementById('maintenanceStyle')) {
      const style = el('style');
      style.id = 'maintenanceStyle';
      style.textContent = STYLE;
      document.head.appendChild(style);
    }
    const overlay = el('div');
    overlay.id = 'maintenanceOverlay';
    overlay.setAttribute('role', 'alertdialog');
    overlay.setAttribute('aria-modal', 'true');

    const card = el('div', 'mn-card');
    const icon = el('div', 'mn-icon');
    icon.innerHTML =
      '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>';
    card.append(icon, el('div', 'mn-badge', '점검 중'), el('h2', 'mn-title', '잠시 서비스를 점검하고 있어요'));
    card.appendChild(el('p', 'mn-msg', String(data.notice || data.message || '')));

    const start = data.startAt ? formatKst(data.startAt) : '';
    const end = data.endAt ? formatKst(data.endAt) : '';
    if (start || end) {
      const period = el('div', 'mn-period');
      const row = (label, value) => {
        const r = el('div', 'mn-row');
        r.append(el('span', '', label), el('b', '', value));
        return r;
      };
      if (start) period.appendChild(row('시작', start));
      if (end) period.appendChild(row('종료 예정', end));
      card.appendChild(period);
    }
    card.appendChild(el('p', 'mn-foot', '점검이 끝나면 이 화면은 저절로 사라져요.'));
    overlay.appendChild(card);
    document.body.appendChild(overlay);
  }

  function check() {
    fetch(`${base}/api/maintenance`, { cache: 'no-store', signal: AbortSignal.timeout(8000) })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        if (data.maintenance && (data.notice || data.message)) show(data);
        else hide();
      })
      .catch(() => {});
  }

  function start() {
    check();
    setInterval(check, 60000);
  }

  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start, { once: true });
})();
