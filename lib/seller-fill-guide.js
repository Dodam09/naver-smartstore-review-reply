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
      .ss-howto-back { position: absolute; inset: 0; background: rgba(15,23,42,.5); }
      .ss-howto-card {
        position: absolute; left: 50%; top: 8%; transform: translateX(-50%);
        width: min(440px, calc(100% - 20px)); max-height: calc(100% - 24px); overflow: auto;
        background: #fff; color: #0f172a; border-radius: 16px;
        box-shadow: 0 20px 50px rgba(15,23,42,.3);
        padding: 16px 16px 14px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      }
      .ss-howto-kicker { margin: 0 0 4px; font-size: 11px; font-weight: 800; color: #047857; letter-spacing: .04em; }
      .ss-howto-title { margin: 0 0 8px; font-size: 18px; font-weight: 800; line-height: 1.35; }
      .ss-howto-body { margin: 0 0 12px; font-size: 13px; line-height: 1.55; color: #475569; }
      .ss-howto-steps { margin: 0 0 14px; padding: 0; list-style: none; display: grid; gap: 8px; }
      .ss-howto-step {
        display: grid; grid-template-columns: 26px 1fr auto; align-items: center; gap: 12px;
        padding: 12px 14px; border: 1px solid #e2e8f0; border-radius: 12px; background: #fff;
        transition: border-color .25s ease, background-color .25s ease, box-shadow .25s ease;
      }
      .ss-howto-step.on {
        border-color: #03c75a; background: #f0fdf4; box-shadow: 0 0 0 3px rgba(3,199,90,.12);
      }
      .ss-howto-num {
        width: 26px; height: 26px; border-radius: 999px; background: #e2e8f0; color: #475569;
        font-size: 13px; font-weight: 800; display: flex; align-items: center; justify-content: center;
        transition: background-color .25s ease, color .25s ease;
      }
      .ss-howto-step.on .ss-howto-num { background: #03c75a; color: #fff; }
      .ss-howto-step-main { margin: 0; font-size: 15px; font-weight: 800; color: #0f172a; line-height: 1.35; }
      .ss-howto-step-sub { margin: 2px 0 0; font-size: 12px; color: #64748b; line-height: 1.45; }
      .ss-howto-step.warn .ss-howto-step-sub { color: #b45309; font-weight: 700; }
      .ss-howto-chip {
        display: inline-block; border-radius: 8px; padding: 6px 12px; font-size: 13px; font-weight: 800;
        background: #03c75a; color: #fff; white-space: nowrap;
      }
      .ss-howto-chip.ghost { background: #f1f5f9; color: #334155; border: 1px solid #cbd5e1; }
      .ss-howto-chip.link {
        background: transparent; color: #2563eb; padding: 6px 4px;
        text-decoration: underline; text-underline-offset: 3px;
      }
      .ss-howto-chip.filled {
        background: #ecfdf5; color: #047857; border: 1px solid #86efac; font-weight: 700;
      }
      .ss-howto-foot {
        display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
      }
      .ss-howto-bulk {
        margin: 12px 0 0; padding-top: 12px; border-top: 1px solid #e2e8f0;
        font-size: 12px; color: #64748b; line-height: 1.5;
      }
      .ss-howto-bulk button {
        border: 0; background: none; padding: 0; cursor: pointer;
        font-size: 12px; font-weight: 700; color: #b45309; text-decoration: underline; text-underline-offset: 2px;
      }
      .ss-howto-alt {
        margin: 0 0 12px; padding: 10px 12px; background: #eff6ff; border: 1px solid #bfdbfe;
        border-radius: 12px; font-size: 13px; line-height: 1.5; color: #1e3a8a;
      }
      .ss-howto-alt.warn {
        background: #fff7ed; border-color: #fdba74; color: #9a3412;
      }
      .ss-howto-card.warn .ss-howto-kicker { color: #c2410c; }
      .ss-howto-danger { background: #c2410c; color: #fff; }
      .ss-howto-btns { display: flex; flex-wrap: wrap; gap: 8px; }
      .ss-howto-btns button {
        border: 0; border-radius: 10px; padding: 10px 14px; font-size: 14px; font-weight: 800; cursor: pointer;
      }
      .ss-howto-primary { background: #03c75a; color: #fff; }
      .ss-howto-secondary { background: #e2e8f0; color: #334155; }
      .ss-howto-mute { background: transparent; color: #64748b; font-weight: 600; }
      #${TOAST_ID} {
        position: fixed; right: 20px; bottom: 20px;
        z-index: 2147483647; width: min(360px, calc(100% - 24px));
        background: #0f172a; color: #fff; border: 0; border-left: 4px solid #03c75a;
        border-radius: 12px; padding: 12px 14px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        box-shadow: 0 12px 32px rgba(15,23,42,.35);
        transition: opacity .25s ease;
      }
      #${TOAST_ID}.warn { border-left-color: #f59e0b; }
      #${TOAST_ID} .ss-fill-title { margin: 0 0 4px; font-size: 15px; font-weight: 800; }
      #${TOAST_ID} .ss-fill-body { margin: 0; font-size: 13px; line-height: 1.5; color: #cbd5e1; }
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
              <p class="ss-howto-step-sub">안 누르고 닫으면 올라가지 않아요</p>
            </div>
            <span class="ss-howto-chip">확인</span>
          </li>
        </ol>
        <div class="ss-howto-foot ss-howto-btns">
          <button type="button" class="ss-howto-primary" data-act="seller">판매자센터 열기</button>
          <button type="button" class="ss-howto-mute" data-act="mute">다시 안 보기</button>
        </div>
        <p class="ss-howto-bulk" ${hasBulk ? '' : 'hidden'}>
          하나씩 확인하기 번거롭다면 <button type="button" data-act="bulk"></button>
          <br />확인 창 없이 바로 등록되니, 답글을 모두 읽은 뒤에만 쓰세요.
        </p>
      </div>
    `;
    const title = host.querySelector('.ss-howto-title');
    const body = host.querySelector('.ss-howto-body');
    title.textContent = count ? `답변 ${count}건, 이렇게 올려요` : '판매자센터에서 답변 올리는 방법';
    body.textContent = '아직 등록 전이에요. 판매자센터에서 한 건씩 아래 순서로 올립니다.';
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
