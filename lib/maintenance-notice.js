/**
 * 점검 공지 — 확장을 켜면 서버(/api/maintenance)에 물어보고,
 * 점검 중이면 화면 전체를 덮어 이용을 막는다.
 */
(function () {
  const base = String((typeof CONFIG !== 'undefined' && CONFIG.API_BASE_URL) || '')
    .trim()
    .replace(/\/$/, '');
  if (!base) return;

  function show(message) {
    if (document.getElementById('maintenanceOverlay')) return;
    const overlay = document.createElement('div');
    overlay.id = 'maintenanceOverlay';
    overlay.setAttribute('role', 'alertdialog');
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;' +
      'padding:24px;background:#0f1115;color:#fff;text-align:center;';
    const box = document.createElement('div');
    box.style.cssText = 'max-width:320px;font-size:15px;line-height:1.6;';
    const title = document.createElement('div');
    title.textContent = '🔧 점검 안내';
    title.style.cssText = 'font-size:18px;font-weight:700;margin-bottom:12px;';
    const body = document.createElement('div');
    body.textContent = message;
    body.style.whiteSpace = 'pre-line';
    box.append(title, body);
    overlay.appendChild(box);
    const attach = () => document.body.appendChild(overlay);
    if (document.body) attach();
    else document.addEventListener('DOMContentLoaded', attach, { once: true });
  }

  fetch(`${base}/api/maintenance`, { cache: 'no-store', signal: AbortSignal.timeout(8000) })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (data?.maintenance && data.message) show(String(data.message));
    })
    .catch(() => {});
})();
