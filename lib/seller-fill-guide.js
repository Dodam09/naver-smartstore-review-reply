/**
 * 답변란 자동 채우기 안내 — 반복 데모 + 판매자센터에서 누를 버튼 표시.
 */
(function initSellerFillGuide() {
  const ROOT_ID = 'ss-fill-howto-root';
  const TOAST_ID = 'ss-fill-guide-toast';
  const STYLE_ID = 'ss-fill-guide-style';
  const HINT_KEY = 'uxGuideHintsDismissed';
  const PULSE_CLASS = 'ss-fill-confirm-pulse';
  const REPLY_PULSE_CLASS = 'ss-fill-reply-pulse';

  let replyPulseTimer = null;
  let demoTimer = null;

  function frameDocs() {
    const docs = [];
    const visit = (doc, depth) => {
      if (!doc || !doc.documentElement || docs.includes(doc)) return;
      docs.push(doc);
      if (depth >= 3) return;
      for (const frame of doc.querySelectorAll('iframe, frame')) {
        let inner = null;
        try {
          inner = frame.contentDocument;
        } catch (_) {}
        visit(inner, depth + 1);
      }
    };
    visit(document, 0);
    return docs;
  }

  function queryAllFrames(selector) {
    return frameDocs().flatMap((doc) => [...doc.querySelectorAll(selector)]);
  }

  function viewOf(el) {
    return el?.ownerDocument?.defaultView || window;
  }

  function topInset(el, px) {
    return el?.ownerDocument === document ? px : 0;
  }

  function ensureStyleEverywhere() {
    frameDocs().forEach((doc) => ensureStyle(doc));
  }

  function ensureStyle(doc = document) {
    if (doc.getElementById(STYLE_ID)) return;
    const style = doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #${ROOT_ID} { position: fixed; inset: 0; z-index: 2147483646; }
      .ss-howto-back { position: absolute; inset: 0; background: rgba(24,24,27,.42); animation: ssHowtoFade .2s ease-out; }
      .ss-howto-card {
        position: absolute; left: 50%; top: 9%; transform: translateX(-50%);
        width: min(420px, calc(100% - 24px)); max-height: calc(100% - 32px); overflow: auto;
        background: #fff; color: #18181b; border-radius: 18px;
        box-shadow: 0 24px 60px rgba(24,24,27,.24);
        padding: 24px 24px 18px;
        font-family: "Pretendard", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", "Segoe UI", sans-serif;
        letter-spacing: -0.01em; word-break: keep-all;
        animation: ssHowtoIn .25s ease-out;
      }
      .ss-howto-kicker { margin: 0 0 6px; font-size: 12px; font-weight: 600; color: #067a3a; }
      .ss-howto-title { margin: 0 0 6px; font-size: 20px; font-weight: 700; letter-spacing: -0.025em; line-height: 1.35; color: #18181b; }
      .ss-howto-body { margin: 0 0 18px; font-size: 13px; line-height: 1.55; color: #71717a; }
      .ss-howto-steps { position: relative; margin: 0 0 20px; padding: 0; list-style: none; display: grid; gap: 4px; }
      .ss-howto-steps::before {
        content: ""; position: absolute; left: 25px; top: 24px; bottom: 24px; width: 2px;
        background: #f0f0f2; border-radius: 2px;
      }
      .ss-howto-step {
        position: relative;
        display: grid; grid-template-columns: 28px 1fr auto; align-items: center; gap: 12px;
        padding: 10px 12px; border: 0; border-radius: 12px; background: transparent;
        transition: background-color .3s ease;
      }
      .ss-howto-step.on { background: #f4fbf7; }
      .ss-howto-num {
        position: relative; z-index: 1;
        width: 28px; height: 28px; border-radius: 999px; background: #fff; color: #71717a;
        box-shadow: inset 0 0 0 1.5px #e4e4e7;
        font-size: 13px; font-weight: 700; display: flex; align-items: center; justify-content: center;
        transition: background-color .3s ease, color .3s ease, box-shadow .3s ease;
      }
      .ss-howto-step.on .ss-howto-num { background: #03c75a; color: #fff; box-shadow: 0 0 0 4px rgba(3,199,90,.16); }
      .ss-howto-step-main { margin: 0; font-size: 15px; font-weight: 600; color: #18181b; line-height: 1.4; }
      .ss-howto-step-sub { margin: 2px 0 0; font-size: 12px; color: #71717a; line-height: 1.45; }
      .ss-howto-step.warn .ss-howto-step-sub { color: #b45309; font-weight: 500; }
      .ss-howto-chip {
        display: inline-flex; align-items: center; height: 28px; padding: 0 10px; border-radius: 7px;
        font-size: 12px; font-weight: 600; white-space: nowrap;
        background: #03c75a; color: #fff;
      }
      .ss-howto-chip.ghost { background: #fff; color: #3f3f46; box-shadow: inset 0 0 0 1px #d4d4d8; }
      .ss-howto-chip.link { background: #fff; color: #2563eb; box-shadow: inset 0 0 0 1px #e4e4e7; text-decoration: underline; text-underline-offset: 3px; }
      .ss-howto-chip.filled { background: #ecfdf3; color: #067a3a; }
      .ss-howto-foot { display: flex; flex-direction: column; align-items: stretch; gap: 6px; }
      .ss-howto-bulk {
        margin: 16px 0 0; padding-top: 14px; border-top: 1px solid #f0f0f2;
        font-size: 12px; color: #71717a; line-height: 1.55; text-align: center;
      }
      .ss-howto-bulk button {
        border: 0; background: none; padding: 0; cursor: pointer; font: inherit;
        font-weight: 600; color: #3f3f46; text-decoration: underline; text-underline-offset: 3px;
      }
      .ss-howto-bulk button:hover { color: #18181b; }
      .ss-howto-alt {
        margin: 0 0 16px; padding: 12px 14px; background: #fafafa; border: 0;
        border-radius: 10px; font-size: 13px; line-height: 1.5; color: #3f3f46;
      }
      .ss-howto-alt.warn { background: #fff7ed; color: #b45309; }
      .ss-howto-card.warn .ss-howto-kicker { color: #b45309; }
      .ss-howto-danger { background: #dc2626; color: #fff; }
      .ss-howto-danger:hover { background: #b91c1c; }
      .ss-howto-btns { display: flex; flex-wrap: wrap; gap: 8px; }
      .ss-howto-btns button {
        border: 0; border-radius: 10px; height: 46px; padding: 0 18px; cursor: pointer;
        font: inherit; font-size: 15px; font-weight: 700;
        transition: background-color .15s ease, color .15s ease;
      }
      .ss-howto-card.warn .ss-howto-btns button { flex: 1; }
      .ss-howto-primary { background: #03c75a; color: #fff; }
      .ss-howto-primary:hover { background: #02b551; }
      .ss-howto-secondary { background: #f1f1f3; color: #3f3f46; }
      .ss-howto-secondary:hover { background: #e4e4e7; }
      .ss-howto-btns button.ss-howto-mute { height: 36px; background: transparent; color: #71717a; font-size: 13px; font-weight: 600; }
      .ss-howto-btns button.ss-howto-mute:hover { color: #18181b; }
      @keyframes ssHowtoIn { from { opacity: 0; transform: translate(-50%, 8px); } to { opacity: 1; transform: translate(-50%, 0); } }
      @keyframes ssHowtoFade { from { opacity: 0; } to { opacity: 1; } }
      @media (prefers-reduced-motion: reduce) {
        .ss-howto-card, .ss-howto-back { animation: none; }
      }
      #${TOAST_ID} {
        position: fixed; right: 20px; bottom: 20px;
        z-index: 2147483647; width: min(360px, calc(100% - 24px));
        background: #18181b; color: #fff; border: 0;
        border-radius: 14px; padding: 14px 16px;
        font-family: "Pretendard", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", "Segoe UI", sans-serif;
        box-shadow: 0 16px 40px rgba(24,24,27,.28);
        transition: opacity .25s ease;
      }
      #${TOAST_ID}.warn { box-shadow: 0 16px 40px rgba(24,24,27,.28), inset 0 0 0 1px #b45309; }
      #${TOAST_ID} .ss-fill-title { margin: 0 0 4px; font-size: 15px; font-weight: 700; }
      #${TOAST_ID} .ss-fill-body { margin: 0; font-size: 13px; line-height: 1.5; color: #a1a1aa; }
      .${PULSE_CLASS}, .${REPLY_PULSE_CLASS} {
        outline: 3px solid #03c75a !important;
        box-shadow: 0 0 0 6px rgba(3,199,90,.35) !important;
        animation: ssFillPulse 1s ease-in-out infinite;
        position: relative; z-index: 2147483000 !important;
      }
      .ss-fill-tip {
        position: absolute; left: 50%; bottom: calc(100% + 8px); transform: translateX(-50%);
        background: #0f172a; color: #fff; font-size: 12px; font-weight: 800;
        padding: 6px 8px; border-radius: 8px; white-space: nowrap; pointer-events: none;
        z-index: 2147483647;
      }
      @keyframes ssFillPulse {
        0%, 100% { transform: scale(1); }
        50% { transform: scale(1.06); }
      }
    `;
    doc.documentElement.appendChild(style);
  }

  function storageGet(keys) {
    return new Promise((resolve) => {
      if (typeof chrome === 'undefined' || !chrome.storage?.local) {
        resolve({});
        return;
      }
      chrome.storage.local.get(keys, (data) => resolve(data || {}));
    });
  }

  function storageSet(obj) {
    return new Promise((resolve) => {
      if (typeof chrome === 'undefined' || !chrome.storage?.local) {
        resolve();
        return;
      }
      chrome.storage.local.set(obj, () => resolve());
    });
  }

  async function isHintDismissed(hintId) {
    if (!hintId) return false;
    const data = await storageGet([HINT_KEY]);
    return !!(data[HINT_KEY] || {})[hintId];
  }

  async function dismissHint(hintId) {
    if (!hintId) return;
    const data = await storageGet([HINT_KEY]);
    const map = { ...(data[HINT_KEY] || {}) };
    map[hintId] = Date.now();
    await storageSet({ [HINT_KEY]: map });
  }

  function isVisible(el) {
    if (!el?.getBoundingClientRect) return false;
    const style = viewOf(el).getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function clearHowto() {
    if (demoTimer) {
      clearInterval(demoTimer);
      demoTimer = null;
    }
    document.getElementById(ROOT_ID)?.remove();
  }

  function startStepCycle(card) {
    const steps = [...card.querySelectorAll('.ss-howto-step')];
    if (!steps.length) return;
    let i = 0;
    const tick = () => {
      if (!card.isConnected) return;
      steps.forEach((step, idx) => step.classList.toggle('on', idx === i));
      i = (i + 1) % steps.length;
    };
    tick();
    demoTimer = setInterval(tick, 1800);
  }

  async function showFillHowto(options = {}) {
    ensureStyle();
    const {
      channel = 'review',
      count = 0,
      hasBulk = false,
      onOpenSeller = null,
      onBulk = null,
      hintId = channel === 'inquiry' ? 'fill-howto-inquiry' : 'fill-howto-review',
    } = options;
    if (hintId && (await isHintDismissed(hintId))) {
      if (typeof onOpenSeller === 'function') onOpenSeller();
      return;
    }

    clearHowto();
    const host = document.createElement('div');
    host.id = ROOT_ID;
    const isInquiry = channel === 'inquiry';
    host.innerHTML = `
      <div class="ss-howto-back"></div>
      <div class="ss-howto-card" role="dialog" aria-modal="true">
        <p class="ss-howto-kicker">판매자센터에서 올리는 방법</p>
        <h2 class="ss-howto-title"></h2>
        <p class="ss-howto-body"></p>
        <ol class="ss-howto-steps">
          <li class="ss-howto-step">
            <span class="ss-howto-num">1</span>
            <div>
              <p class="ss-howto-step-main">${isInquiry ? '문의 옆 [답글] 누르기' : '파란 리뷰내용 누르기'}</p>
              <p class="ss-howto-step-sub">${isInquiry ? '상품문의 목록에서 답변할 글' : '리뷰 목록에서 답변할 글 · 답변 창이 열려요'}</p>
            </div>
            ${
              isInquiry
                ? '<span class="ss-howto-chip ghost">답글</span>'
                : '<span class="ss-howto-chip link">리뷰내용</span>'
            }
          </li>
          <li class="ss-howto-step">
            <span class="ss-howto-num">2</span>
            <div>
              <p class="ss-howto-step-main">답변이 자동으로 채워져요</p>
              <p class="ss-howto-step-sub">읽어보고 필요하면 고치세요</p>
            </div>
            <span class="ss-howto-chip filled">자동 입력</span>
          </li>
          <li class="ss-howto-step warn">
            <span class="ss-howto-num">3</span>
            <div>
              <p class="ss-howto-step-main">[확인] 눌러서 등록</p>
              <p class="ss-howto-step-sub">안 누르고 닫으면 등록되지 않아요</p>
            </div>
            <span class="ss-howto-chip">확인</span>
          </li>
        </ol>
        <div class="ss-howto-foot ss-howto-btns">
          <button type="button" class="ss-howto-primary" data-act="seller">판매자센터 열기</button>
          <button type="button" class="ss-howto-mute" data-act="mute">다시 안 보기</button>
        </div>
        <p class="ss-howto-bulk" ${hasBulk ? '' : 'hidden'}>
          여러 건을 한 번에 올릴 수도 있어요 · <button type="button" data-act="bulk"></button>
          <br />확인 창 없이 바로 등록되니, 답글을 모두 읽은 뒤에만 쓰세요.
        </p>
      </div>
    `;
    const title = host.querySelector('.ss-howto-title');
    const body = host.querySelector('.ss-howto-body');
    title.textContent = count ? `답변 ${count}건, 이렇게 올려요` : '판매자센터에서 답변 올리는 방법';
    body.textContent = '아직 등록 전이에요. 판매자센터에서 한 건씩 이 순서로 올려요.';
    const bulkBtn = host.querySelector('[data-act="bulk"]');
    if (bulkBtn) bulkBtn.textContent = '한 번에 올리기';

    const finish = (next) => {
      clearHowto();
      if (typeof next === 'function') next();
    };
    host.querySelector('.ss-howto-back').addEventListener('click', () => finish(null));
    host.querySelector('[data-act="seller"]').addEventListener('click', () => finish(onOpenSeller));
    host.querySelector('[data-act="bulk"]')?.addEventListener('click', () => finish(onBulk));
    host.querySelector('[data-act="mute"]').addEventListener('click', async () => {
      await dismissHint(hintId);
      finish(onOpenSeller);
    });

    document.documentElement.appendChild(host);
    startStepCycle(host);
  }

  function showBulkConfirm(options = {}) {
    const { count = 0, onConfirm = null, onCancel = null } = options;
    ensureStyle();
    clearHowto();
    const host = document.createElement('div');
    host.id = ROOT_ID;
    const n = Math.max(0, Number(count) || 0);
    host.innerHTML = `
      <div class="ss-howto-back"></div>
      <div class="ss-howto-card warn">
        <p class="ss-howto-kicker">한 번에 올리기 · 확인 필수</p>
        <h2 class="ss-howto-title"></h2>
        <p class="ss-howto-body"></p>
        <div class="ss-howto-alt warn">다시 안 보기 없이, 올릴 때마다 이 확인을 거칩니다.</div>
        <div class="ss-howto-btns">
          <button type="button" class="ss-howto-danger" data-act="go"></button>
          <button type="button" class="ss-howto-secondary" data-act="no">취소</button>
        </div>
      </div>
    `;
    host.querySelector('.ss-howto-title').textContent = `${n}건이 바로 등록됩니다`;
    host.querySelector('.ss-howto-body').textContent =
      '각 답글을 확인·수정한 뒤에만 올리세요. 확인하지 않은 초안이 고객에게 그대로 보일 수 있습니다. 올린 뒤에는 판매자센터에서 고쳐야 합니다.';
    host.querySelector('[data-act="go"]').textContent = `확인했고 ${n}건 올리기`;
    const finish = (next) => {
      clearHowto();
      if (typeof next === 'function') next();
    };
    host.querySelector('.ss-howto-back').addEventListener('click', () => finish(onCancel));
    host.querySelector('[data-act="no"]').addEventListener('click', () => finish(onCancel));
    host.querySelector('[data-act="go"]').addEventListener('click', () => finish(onConfirm));
    document.documentElement.appendChild(host);
  }

  function showFillToast(options = {}) {
    ensureStyle();
    const { title = '', body = '', tone = 'ok', ms = 8000 } = options;
    let toast = document.getElementById(TOAST_ID);
    if (!toast) {
      toast = document.createElement('div');
      toast.id = TOAST_ID;
      document.documentElement.appendChild(toast);
    }
    toast.className = tone === 'warn' ? 'warn' : '';
    toast.innerHTML = `
      <p class="ss-fill-title"></p>
      <p class="ss-fill-body"></p>
    `;
    toast.querySelector('.ss-fill-title').textContent = title;
    toast.querySelector('.ss-fill-body').textContent = body;
    toast.style.opacity = '1';
    clearTimeout(showFillToast._timer);
    showFillToast._timer = setTimeout(() => {
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 300);
    }, ms);
  }

  function clearButtonPulses() {
    queryAllFrames(`.${PULSE_CLASS}, .${REPLY_PULSE_CLASS}`).forEach((el) => {
      el.classList.remove(PULSE_CLASS, REPLY_PULSE_CLASS);
      el.querySelector('.ss-fill-tip')?.remove();
    });
  }

  function addTip(el, text) {
    el.querySelector('.ss-fill-tip')?.remove();
    const tip = el.ownerDocument.createElement('span');
    tip.className = 'ss-fill-tip';
    tip.textContent = text;
    const style = viewOf(el).getComputedStyle(el);
    if (style.position === 'static') el.style.position = 'relative';
    el.appendChild(tip);
  }

  function ownText(el) {
    const tip = el.querySelector?.('.ss-fill-tip');
    const text = el.innerText || '';
    return tip ? text.replace(tip.innerText || tip.textContent || '', '') : text;
  }

  function controlText(el) {
    return `${ownText(el)} ${el.value || ''} ${el.getAttribute('aria-label') || ''}`
      .replace(/\s+/g, ' ')
      .trim();
  }

  function highlightConfirmButton(root) {
    const scope = root?.querySelectorAll ? root : document;
    ensureStyle(scope.ownerDocument || scope);
    const nodes = [
      ...scope.querySelectorAll('button, [role="button"], a, input[type="button"], input[type="submit"]'),
    ];
    const ranked = [];
    for (const el of nodes) {
      if (!isVisible(el)) continue;
      const text = controlText(el);
      if (!text || /취소|닫기|삭제|템플릿|이전/.test(text)) continue;
      let score = 0;
      if (/^(확인|등록|저장|답글 등록)$/.test(text)) score = 20;
      else if (/확인|등록/.test(text) && text.length <= 12) score = 8;
      if (score) ranked.push({ el, score });
    }
    ranked.sort((a, b) => b.score - a.score);
    const target = ranked[0]?.el;
    if (!target) return;
    queryAllFrames(`.${REPLY_PULSE_CLASS}`).forEach((el) => {
      el.classList.remove(REPLY_PULSE_CLASS);
      el.querySelector('.ss-fill-tip')?.remove();
    });
    target.classList.add(PULSE_CLASS);
    addTip(target, '여기를 눌러야 답변이 등록돼요');
    target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    setTimeout(() => {
      target.classList.remove(PULSE_CLASS);
      target.querySelector('.ss-fill-tip')?.remove();
    }, 8000);
  }

  function sellerPageChannel() {
    const hay = `${location.hash} ${location.pathname} ${location.href}`;
    if (/comment|inquiry|상품문의/i.test(hay) && !/review/i.test(location.hash || '')) return 'inquiry';
    if (/review/i.test(hay)) return 'review';
    if (/comment|inquiry/i.test(hay)) return 'inquiry';
    return 'review';
  }

  function isReplyOpenControl(el) {
    const text = controlText(el).replace(/\s+/g, '');
    if (!text || text.length > 8) return false;
    if (/템플릿|관리|설정|취소|삭제|작성/.test(text)) return false;
    return text === '답글' || text === '답글쓰기' || text === '답변수정' || text === '답변하기';
  }

  function headerLabel(el) {
    return (el.innerText || '').replace(/\s+/g, '');
  }

  function pickClickable(cell) {
    const link = cell.querySelector?.('a, button, [role="button"]');
    if (link && isVisible(link)) return link;
    return cell;
  }

  function findReviewContentTargets() {
    const tables = queryAllFrames('table');
    for (const table of tables) {
      const headerRow = table.querySelector('thead tr') || table.querySelector('tr');
      if (!headerRow) continue;
      const headerCells = [...headerRow.children];
      const colIndex = headerCells.findIndex((th) => headerLabel(th).includes('리뷰내용'));
      if (colIndex < 0) continue;
      const bodyRows = table.querySelectorAll('tbody tr');
      const rows = bodyRows.length ? bodyRows : [...table.querySelectorAll('tr')].slice(1);
      const hits = [];
      for (const row of rows) {
        const cell = row.children[colIndex];
        if (!cell || !isVisible(cell)) continue;
        const target = pickClickable(cell);
        const text = (target.innerText || '').trim();
        if (!text || text === '-') continue;
        const rect = target.getBoundingClientRect();
        if (rect.width < 8 || rect.height < 8) continue;
        if (rect.top < topInset(target, 70) || rect.bottom > viewOf(target).innerHeight - 24) continue;
        hits.push(target);
        if (hits.length >= 5) break;
      }
      if (hits.length) return hits;
    }
    for (const doc of frameDocs()) {
      const hits = findTargetsUnderHeader(doc, '리뷰내용');
      if (hits.length) return hits;
    }
    return [];
  }

  function findTargetsUnderHeader(doc, label) {
    const compact = String(label || '').replace(/\s+/g, '');
    const viewH = doc.defaultView?.innerHeight || window.innerHeight;
    const header = [...doc.querySelectorAll('th, [role="columnheader"], thead td, thead div, thead span')].find(
      (el) => isVisible(el) && headerLabel(el).includes(compact)
    );
    if (!header) return [];
    const hr = header.getBoundingClientRect();
    if (hr.width < 24 || hr.height > 80) return [];
    const hits = [];
    const seen = new Set();
    const candidates = doc.querySelectorAll('td a, td, [role="gridcell"] a, [role="gridcell"]');
    for (const el of candidates) {
      if (!isVisible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.top < hr.bottom + 2) continue;
      if (r.top < topInset(el, 70) || r.bottom > viewH - 24) continue;
      const cx = r.left + r.width / 2;
      if (cx < hr.left - 10 || cx > hr.right + 10) continue;
      const text = (el.innerText || '').trim();
      if (!text || text === '-' || text.length < 2) continue;
      const target = pickClickable(el);
      if (seen.has(target)) continue;
      seen.add(target);
      hits.push(target);
      if (hits.length >= 5) break;
    }
    return hits;
  }

  function highlightReplyOpenButtons() {
    ensureStyleEverywhere();
    if (queryAllFrames(`.${PULSE_CLASS}`).length) return;
    const dialogOpen = queryAllFrames('[role="dialog"], .modal, [class*="Modal"], textarea').some(
      (el) => {
        if (!isVisible(el)) return false;
        if (el.tagName === 'TEXTAREA' || el.getAttribute?.('contenteditable') === 'true') {
          const rect = el.getBoundingClientRect();
          return rect.height > 40;
        }
        return !!el.querySelector?.('textarea, [contenteditable="true"]');
      }
    );
    if (dialogOpen) return;

    clearButtonPulses();
    const channel = sellerPageChannel();
    if (channel === 'review') {
      const hits = findReviewContentTargets();
      hits.forEach((el, i) => {
        el.classList.add(REPLY_PULSE_CLASS);
        if (i === 0) addTip(el, '이 리뷰내용을 누르세요');
      });
      return;
    }

    const nodes = queryAllFrames('button, a, [role="button"], span, em');
    const hits = [];
    for (const el of nodes) {
      if (!isVisible(el) || !isReplyOpenControl(el)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.top < topInset(el, 80) || rect.bottom > viewOf(el).innerHeight - 40) continue;
      hits.push(el);
      if (hits.length >= 4) break;
    }
    hits.forEach((el, i) => {
      el.classList.add(REPLY_PULSE_CLASS);
      if (i === 0) addTip(el, '이 글의 [답글]을 누르세요');
    });
  }

  function startReplyPulseWatch() {
    stopReplyPulseWatch();
    highlightReplyOpenButtons();
    replyPulseTimer = setInterval(highlightReplyOpenButtons, 1800);
  }

  function stopReplyPulseWatch() {
    if (replyPulseTimer) {
      clearInterval(replyPulseTimer);
      replyPulseTimer = null;
    }
    queryAllFrames(`.${REPLY_PULSE_CLASS}`).forEach((el) => {
      el.classList.remove(REPLY_PULSE_CLASS);
      el.querySelector('.ss-fill-tip')?.remove();
    });
  }

  window.ssShowFillHowto = showFillHowto;
  window.ssHideFillHowto = clearHowto;
  window.ssConfirmBulkUpload = showBulkConfirm;
  window.ssShowFillBanner = (opts) =>
    showFillHowto({
      channel: opts?.channel || 'review',
      count: opts?.count || 0,
      hasBulk: false,
    });
  window.ssShowFillToast = showFillToast;
  window.ssHighlightConfirmButton = highlightConfirmButton;
  window.ssStartReplyPulseWatch = startReplyPulseWatch;
  window.ssStopReplyPulseWatch = stopReplyPulseWatch;
})();
