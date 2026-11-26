/**
 * 스마트스토어 판매자센터 리뷰 상세/답글 팝업에서
 * 글번호를 인식해 chrome.storage 에 저장된 답변을 textarea 에 채웁니다.
 */
(function () {
  if (globalThis.__ssReviewContentLoaded) return;
  globalThis.__ssReviewContentLoaded = true;

  const STORAGE_KEY = 'smartstoreReviewReplies';
  const APPLY_ENABLED_KEY = 'smartstoreReviewApplyEnabled';
  const FILLED_ATTR = 'data-ss-reply-filled';
  const FILLED_ID_ATTR = 'data-ss-reply-id';
  const TOAST_ID = 'ss-review-reply-toast';

  let cachedReplies = null;
  let applyEnabled = false;
  let scanTimer = null;
  let clickWatchAttached = false;
  let readyBannerShown = false;
  let frameWatchTimer = null;
  const watchedDocs = new Map();
  const missingReplyToasted = new Set();

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes[STORAGE_KEY]) {
      cachedReplies = changes[STORAGE_KEY].newValue || {};
    }
    if (changes[APPLY_ENABLED_KEY]) {
      applyEnabled = !!changes[APPLY_ENABLED_KEY].newValue;
      if (applyEnabled && !changes[APPLY_ENABLED_KEY].oldValue) {
        readyBannerShown = false;
        showApplyReadyBanner();
        scheduleScan(200);
      }
    }
    syncWatchState();
  });

  chrome.storage.local.get([STORAGE_KEY, APPLY_ENABLED_KEY], (data) => {
    cachedReplies = data[STORAGE_KEY] || {};
    applyEnabled = !!data[APPLY_ENABLED_KEY];
    syncWatchState();
  });

  function syncWatchState() {
    const active =
      applyEnabled && cachedReplies && Object.keys(cachedReplies).length > 0;
    if (active) {
      ensureClickWatching();
      if (typeof ssStartReplyPulseWatch === 'function') ssStartReplyPulseWatch();
    } else {
      teardownWatching();
      if (typeof ssStopReplyPulseWatch === 'function') ssStopReplyPulseWatch();
    }
  }

  /** 판매자센터 리뷰 화면은 같은 출처 iframe(/mg/...) 안에 그려집니다. */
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

  function attachDocWatch(doc) {
    if (watchedDocs.has(doc)) return;
    doc.addEventListener('click', onDocumentClick, true);
    const mo = new MutationObserver(() => scheduleScan(250));
    mo.observe(doc.documentElement, { childList: true, subtree: true });
    watchedDocs.set(doc, mo);
  }

  function ensureClickWatching() {
    frameDocs().forEach(attachDocWatch);
    if (clickWatchAttached) return;
    window.addEventListener('popstate', onPopState);
    frameWatchTimer = setInterval(() => {
      const live = frameDocs();
      for (const [doc, mo] of watchedDocs) {
        if (!live.includes(doc)) {
          mo.disconnect();
          watchedDocs.delete(doc);
        }
      }
      live.forEach(attachDocWatch);
    }, 1000);
    clickWatchAttached = true;
  }

  function teardownWatching() {
    if (clickWatchAttached) {
      window.removeEventListener('popstate', onPopState);
      clearInterval(frameWatchTimer);
      frameWatchTimer = null;
      for (const [doc, mo] of watchedDocs) {
        try {
          doc.removeEventListener('click', onDocumentClick, true);
          mo.disconnect();
        } catch (_) {}
      }
      watchedDocs.clear();
      clickWatchAttached = false;
    }
    clearTimeout(scanTimer);
    scanTimer = null;
  }

  function onPopState() {
    scheduleScan(300);
  }

  function scheduleScan(delay) {
    if (!applyEnabled) return;
    clearTimeout(scanTimer);
    scanTimer = setTimeout(scanPopups, delay);
  }

  function onDocumentClick() {
    scheduleScan(200);
    setTimeout(scanPopups, 500);
    setTimeout(scanPopups, 1200);
  }

  function scanPopups() {
    if (!applyEnabled) return;
    if (!cachedReplies || !Object.keys(cachedReplies).length) return;

    const open = findOpenReplyEditor();
    if (open) {
      tryFill(open.panel, open.editor, open.reviewId);
      return;
    }
    const replyBodies = frameDocs()
      .map((doc) => doc.body)
      .filter((body) => body && /판매자답글/.test((body.innerText || '').replace(/\s+/g, '')));
    const roots = collectPopupRoots(replyBodies);
    for (const root of roots) {
      if (!/판매자답글|답글내용/.test((root.innerText || '').replace(/\s+/g, ''))) continue;
      tryFill(root);
    }
  }

  function collectPopupRoots(replyBodies) {
    const selectors = [
      '[role="dialog"]',
      '.modal',
      '.popup',
      '.layer_popup',
      '[class*="modal"]',
      '[class*="Modal"]',
      '[class*="popup"]',
      '[class*="Popup"]',
      '[class*="layer"]',
      '[class*="Layer"]',
      '[class*="dialog"]',
      '[class*="Dialog"]',
    ];

    const found = new Set();
    for (const sel of selectors) {
      queryAllFrames(sel).forEach((el) => {
        if (isVisible(el)) found.add(el);
      });
    }

    if (found.size === 0) {
      replyBodies.forEach((body) => found.add(body));
    }

    return [...found];
  }

  function findOpenReplyEditor() {
    const editors = queryAllFrames('textarea, [contenteditable="true"], [role="textbox"]').filter(
      isVisible
    );
    const preferred = editors.filter((el) =>
      /정성|반복적인|답글|답변/.test(
        `${el.placeholder || ''} ${el.getAttribute('aria-label') || ''} ${el.title || ''}`
      )
    );
    for (const editor of preferred) {
      const hit = reviewIdNearEditor(editor);
      if (hit) return { panel: hit.panel, editor, reviewId: hit.reviewId };
    }
    const ranked = editors
      .map((editor) => ({ editor, panel: panelForEditor(editor) }))
      .filter((item) => item.panel)
      .sort((a, b) => (a.panel.innerText || '').length - (b.panel.innerText || '').length);
    for (const { editor, panel } of ranked) {
      const reviewId = extractReviewId(panel);
      if (!reviewId) continue;
      return { panel, editor, reviewId };
    }
    return null;
  }

  function reviewIdNearEditor(editor) {
    const doc = editor.ownerDocument;
    let node = editor.parentElement;
    while (node && node !== doc.body && node !== doc.documentElement) {
      const text = node.innerText || '';
      const ids = [...text.matchAll(/글\s*번\s*호\s*[:：]?\s*(\d{8,})/g)].map((m) => m[1]);
      const unique = [...new Set(ids)];
      if (unique.length === 1) return { panel: node, reviewId: unique[0] };
      if (unique.length > 1) return null;
      node = node.parentElement;
    }
    return null;
  }

  function panelForEditor(editor) {
    const doc = editor.ownerDocument;
    let node = editor.parentElement;
    while (node && node !== doc.body && node !== doc.documentElement) {
      const text = node.innerText || '';
      const compact = text.replace(/\s+/g, '');
      const isReplyPanel = compact.includes('판매자답글') || compact.includes('답글내용');
      if (isReplyPanel) {
        const ids = [...text.matchAll(/#\s*(\d{8,})/g)].map((m) => m[1]);
        const unique = new Set(ids);
        if (unique.size > 1) return null;
        const labeled = text.match(/글\s*번\s*호\s*[:：]?\s*(\d{8,})/);
        if (unique.size === 1 || labeled) return node;
      }
      node = node.parentElement;
    }
    return null;
  }

  function tryFill(root, editor, knownId) {
    const reviewId = knownId || extractReviewId(root);
    if (!reviewId) return;

    if (
      root.getAttribute(FILLED_ATTR) === '1' &&
      root.getAttribute(FILLED_ID_ATTR) === reviewId
    ) {
      return;
    }

    const reply = lookupReply(reviewId);
    if (!reply) {
      if (!missingReplyToasted.has(reviewId)) {
        missingReplyToasted.add(reviewId);
        showToast(`글번호 ${reviewId} 저장 답변 없음`, 'warn');
      }
      return;
    }

    const textarea = editor || findReplyTextarea(root);
    if (!textarea) return;

    if (readEditorValue(textarea).trim() === reply.trim()) {
      root.setAttribute(FILLED_ATTR, '1');
      root.setAttribute(FILLED_ID_ATTR, reviewId);
      return;
    }

    setTextareaValue(textarea, reply);
    if (readEditorValue(textarea).trim() !== reply.trim()) return;
    root.setAttribute(FILLED_ATTR, '1');
    root.setAttribute(FILLED_ID_ATTR, reviewId);
    if (typeof ssShowFillToast === 'function') {
      ssShowFillToast({
        title: '답변이 채워졌어요',
        body: '아직 등록 전입니다. 초록으로 깜빡이는 [확인]을 눌러야 답글이 올라갑니다.',
      });
    } else {
      showToast(`글번호 ${reviewId} 답변 자동 입력 완료`, 'ok');
    }
    if (typeof ssHighlightConfirmButton === 'function') {
      ssHighlightConfirmButton(root);
    }
  }

  window.addEventListener('hashchange', () => {
    if (applyEnabled) showApplyReadyBanner();
  });

  function showApplyReadyBanner() {
    if (!isReviewPage() || readyBannerShown) return;
    readyBannerShown = true;
    const count = uniqueReplyCount(cachedReplies);
    if (typeof ssStartReplyPulseWatch === 'function') ssStartReplyPulseWatch();
    if (typeof ssShowFillToast === 'function') {
      ssShowFillToast({
        title: count ? `답변 ${count}건 준비됨 · 리뷰내용을 누르세요` : '자동 채우기가 켜졌어요',
        body: '초록으로 깜빡이는 파란 「리뷰내용」을 누르면 창이 열리고 채워집니다. 그다음 [확인]을 눌러야 등록됩니다.',
        ms: 9000,
      });
    }
  }

  function isReviewPage() {
    return /review/i.test(`${location.hash} ${location.pathname} ${location.href}`);
  }

  function uniqueReplyCount(map) {
    const ids = new Set();
    for (const key of Object.keys(map || {})) {
      ids.add(String(key).replace(/[^\d]/g, '') || key);
    }
    return ids.size;
  }

  function extractReviewId(root) {
    const text = root.innerText || '';
    const patterns = [
      /리뷰\s*글번호\s*[:：]?\s*(\d+)/i,
      /리뷰\s*글\s*번\s*호\s*[:：]?\s*(\d+)/i,
      /글\s*번\s*호\s*[:：]?\s*(\d+)/i,
      /리뷰\s*번\s*호\s*[:：]?\s*(\d+)/i,
      /review\s*(?:no|id|#)?\s*[:：]?\s*(\d+)/i,
      /#\s*(\d{8,})/,
    ];

    for (const re of patterns) {
      const m = text.match(re);
      if (m) return normalizeId(m[1]);
    }

    const candidates = root.querySelectorAll(
      'th, dt, label, span, strong, div, p, li, td, [class*="label"], [class*="title"]'
    );
    for (const el of candidates) {
      const blockText = (el.innerText || '').trim();
      if (!blockText || !/글|번호|리뷰/i.test(blockText)) continue;
      const num = blockText.match(/(\d{8,})/);
      if (num) return normalizeId(num[1]);
    }

    const dataEl = root.querySelector(
      '[data-review-id], [data-review-no], [data-id][class*="review"]'
    );
    if (dataEl) {
      const raw =
        dataEl.dataset.reviewId ||
        dataEl.dataset.reviewNo ||
        dataEl.dataset.id;
      if (raw) return normalizeId(raw);
    }

    return null;
  }

  function lookupReply(reviewId) {
    const id = normalizeId(reviewId);
    return (
      cachedReplies[reviewId] ||
      cachedReplies[id] ||
      cachedReplies[String(reviewId)] ||
      null
    );
  }

  function findReplyTextarea(root) {
    const preferred =
      root.querySelector('textarea[placeholder*="정성"], textarea[title*="답글"]') ||
      findTextareaNearText(root, '판매자답글') ||
      findTextareaNearText(root, '판매자 답글') ||
      findTextareaNearText(root, '답글 내용') ||
      findTextareaNearText(root, '답글내용');
    if (preferred && isVisible(preferred)) return preferred;

    const candidates = [
      ...root.querySelectorAll('textarea'),
      ...root.querySelectorAll('[contenteditable="true"]'),
    ];

    const scored = candidates
      .filter(isVisible)
      .map((el) => ({ el, score: scoreReplyField(el, root) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score);

    return scored[0]?.el || null;
  }

  function scoreReplyField(el, root) {
    let score = 1;
    const ph = (el.placeholder || '').toLowerCase();
    const name = (el.name || '').toLowerCase();
    const id = (el.id || '').toLowerCase();
    const aria = (el.getAttribute('aria-label') || '').toLowerCase();
    const labelText = findAssociatedLabel(el, root).toLowerCase();

    const keywords = ['답글', '답변', '댓글', 'reply', 'comment', '판매자'];
    for (const kw of keywords) {
      if (
        ph.includes(kw) ||
        name.includes(kw) ||
        id.includes(kw) ||
        aria.includes(kw) ||
        labelText.includes(kw)
      ) {
        score += 5;
      }
    }

    if (el.tagName === 'TEXTAREA') score += 2;
    if (el.closest('form')) score += 1;
    if ((el.value || '').includes('반복적인 답글이 아닌')) score += 6;

    return score;
  }

  function findAssociatedLabel(el, root) {
    if (el.id) {
      const label = root.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (label) return label.innerText;
    }
    const wrap = el.closest('label, .form-group, .input-group, tr, dl, td, th, div, section');
    return wrap ? wrap.innerText.slice(0, 120) : '';
  }

  function findTextareaNearText(root, labelText) {
    const nodes = root.querySelectorAll('div, p, span, strong, label, td, th');
    for (const node of nodes) {
      const text = (node.innerText || '').replace(/\s+/g, ' ').trim();
      const compact = text.replace(/\s+/g, '');
      const wanted = String(labelText || '').replace(/\s+/g, '');
      if (!text.includes(labelText) && !compact.includes(wanted)) continue;

      const sameBlock = node.parentElement;
      if (sameBlock) {
        const localTextarea = sameBlock.querySelector('textarea');
        if (localTextarea) return localTextarea;
      }

      let next = node.nextElementSibling;
      while (next) {
        const localTextarea = next.querySelector?.('textarea') || (next.tagName === 'TEXTAREA' ? next : null);
        if (localTextarea) return localTextarea;
        next = next.nextElementSibling;
      }
    }
    return null;
  }

  function readEditorValue(el) {
    if (!el) return '';
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') return el.value || '';
    return el.innerText || el.textContent || '';
  }

  function setTextareaValue(el, value) {
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      try {
        el.focus({ preventScroll: true });
      } catch (_) {
        el.focus();
      }
      const view = el.ownerDocument.defaultView || window;
      const proto =
        el.tagName === 'TEXTAREA'
          ? view.HTMLTextAreaElement.prototype
          : view.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      const prev = el.value;
      if (setter) setter.call(el, value);
      else el.value = value;
      const tracker = el._valueTracker;
      if (tracker && typeof tracker.setValue === 'function') {
        tracker.setValue(prev == null ? '' : String(prev));
      }
      el.dispatchEvent(new view.Event('input', { bubbles: true }));
      el.dispatchEvent(new view.Event('change', { bubbles: true }));
      if ((el.value || '') !== value) {
        try {
          el.focus();
          el.select();
          el.ownerDocument.execCommand('insertText', false, value);
        } catch (_) {}
      }
      try {
        const len = String(el.value || value || '').length;
        el.setSelectionRange(len, len);
      } catch (_) {}
      return;
    }

    if (el.isContentEditable) {
      el.focus();
      el.textContent = value;
      const view = el.ownerDocument.defaultView || window;
      el.dispatchEvent(new view.InputEvent('input', { bubbles: true, data: value }));
    }
  }

  function isVisible(el) {
    if (!el || !el.getBoundingClientRect) return false;
    const style = (el.ownerDocument?.defaultView || window).getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function normalizeId(id) {
    return String(id).replace(/[^\d]/g, '');
  }

  function showToast(message, type = 'ok') {
    let toast = document.getElementById(TOAST_ID);
    if (!toast) {
      toast = document.createElement('div');
      toast.id = TOAST_ID;
      Object.assign(toast.style, {
        position: 'fixed',
        bottom: '24px',
        right: '24px',
        zIndex: '2147483647',
        padding: '10px 14px',
        borderRadius: '8px',
        fontSize: '13px',
        fontFamily: 'sans-serif',
        boxShadow: '0 4px 16px rgba(0,0,0,.15)',
        maxWidth: '320px',
        lineHeight: '1.4',
        transition: 'opacity .3s',
      });
      document.body.appendChild(toast);
    }

    toast.textContent = `[리뷰답글] ${message}`;
    toast.style.background = type === 'ok' ? '#e8f8ef' : '#fff4e5';
    toast.style.color = type === 'ok' ? '#0a7a3f' : '#9a6700';
    toast.style.border = `1px solid ${type === 'ok' ? '#b8e6cc' : '#f0d9a8'}`;
    toast.style.opacity = '1';

    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      toast.style.opacity = '0';
    }, 3500);
  }
})();
