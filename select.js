const els = {
  tabSelect: document.getElementById('tabSelect'),
  tabReview: document.getElementById('tabReview'),
  reviewBadge: document.getElementById('reviewBadge'),
  panelSelect: document.getElementById('panelSelect'),
  panelReview: document.getElementById('panelReview'),
  selectToolbar: document.getElementById('selectToolbar'),
  reviewToolbar: document.getElementById('reviewToolbar'),
  selectList: document.getElementById('selectList'),
  reviewList: document.getElementById('reviewList'),
  banner: document.getElementById('banner'),
  totalCount: document.getElementById('totalCount'),
  selectedCount: document.getElementById('selectedCount'),
  fileName: document.getElementById('fileName'),
  draftTotal: document.getElementById('draftTotal'),
  draftFilled: document.getElementById('draftFilled'),
  applyStatus: document.getElementById('applyStatus'),
  applyStatBox: document.getElementById('applyStatBox'),
  footerCount: document.getElementById('footerCount'),
  footerSelect: document.getElementById('footerSelect'),
  footerReview: document.getElementById('footerReview'),
  reviewSummary: document.getElementById('reviewSummary'),
  generateBtn: document.getElementById('generateBtn'),
  stopBtn: document.getElementById('stopBtn'),
  saveDraftBtn: document.getElementById('saveDraftBtn'),
  confirmBtn: document.getElementById('confirmBtn'),
  bulkSubmitBtn: document.getElementById('bulkSubmitBtn'),
  genProgress: document.getElementById('genProgress'),
  genStatusText: document.getElementById('genStatusText'),
  genCountText: document.getElementById('genCountText'),
  genProgressFill: document.getElementById('genProgressFill'),
  genSubText: document.getElementById('genSubText'),
  usageNotice: document.getElementById('usageNotice'),
  searchInput: document.getElementById('searchInput'),
  selectAllBtn: document.getElementById('selectAllBtn'),
  selectNoneBtn: document.getElementById('selectNoneBtn'),
};

let parsedRows = [];
let selectedIds = new Set();
let parseMeta = {};
let filterText = '';
let isGenerating = false;
let generateStarting = false;
const ownDraftStamps = new Set();
let draftReloadPending = false;
let lastHandledFinishedAt = null;

let draftItems = [];
let applyEnabled = false;
let liveRepliedIds = new Set();
let statusKnown = false;
let statusCheckRunning = false;
const recentSubmitAt = new Map();
let saveTimer = null;
let activeTab = 'select';
let isBulkSubmitting = false;
let submittedIds = new Set();
let replyUsageCache = null;
let replyUsageLoading = false;
let replyUsageNoLogin = false;

/** 답글 고치기(lib/reply-revise.js)가 이 화면에서 쓰는 것 */
const revisePage = {
  messageType: 'REGENERATE_REVIEW_DRAFT',
  maxLength: 1000,
  isAnswered: (id) => isAnswered(id),
  canRevise: (item) => !isAnswered(item.id),
  isBusy: () => isBulkSubmitting,
  async prepare() {
    const settings = (await storageGet(CONFIG.SETTINGS_KEY))[CONFIG.SETTINGS_KEY] || {};
    return { apiKey: settings.apiKey || '', systemPrompt: settings.systemPrompt || '' };
  },
  save: () =>
    storageSet({
      [CONFIG.DRAFT_KEY]: { items: draftItems, submittedIds: [...submittedIds], updatedAt: stampDraft() },
      [CONFIG.APPLY_ENABLED_KEY]: false,
    }),
};

init();

async function init() {
  els.selectAllBtn.addEventListener('click', () => {
    selectedIds = new Set(parsedRows.map((r) => r.id));
    renderSelect();
    saveSelection();
  });
  els.selectNoneBtn.addEventListener('click', () => {
    selectedIds.clear();
    renderSelect();
    saveSelection();
  });
  els.searchInput.addEventListener('input', () => {
    filterText = els.searchInput.value.trim().toLowerCase();
    renderSelect();
  });
  els.generateBtn.addEventListener('click', onGenerate);
  els.stopBtn.addEventListener('click', onStopGenerate);
  els.tabSelect.addEventListener('click', () => switchTab('select'));
  els.tabReview.addEventListener('click', () => switchTab('review'));
  els.saveDraftBtn.addEventListener('click', () => saveDraft(true));
  els.confirmBtn.addEventListener('click', onConfirmAll);
  els.bulkSubmitBtn.addEventListener('click', onBulkSubmit);

  chrome.storage.onChanged.addListener(onStorageChanged);
  document.addEventListener('focusout', (event) => {
    if (!event.target?.classList?.contains('reply-input')) return;
    setTimeout(async () => {
      if (!draftReloadPending || isEditingReply()) return;
      clearTimeout(saveTimer);
      await saveDraft(false);
      flushPendingDraftReload();
    }, 0);
  });
  await loadData();
  await loadReplyUsageCache();
  refreshJobStatus();
  setInterval(refreshJobStatus, 2000);
  refreshReplyStatus();
  setInterval(refreshReplyStatus, 20000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshReplyStatus();
  });

  if (location.hash === '#review' && draftItems.length) {
    switchTab('review');
  } else {
    els.tabReview.classList.toggle('locked', !draftItems.length);
  }
}

function switchTab(tab) {
  if (tab === 'review' && !draftItems.length) {
    showBanner('먼저 ①에서 리뷰를 고르고 「AI로 답글 만들기」를 누르세요.', 'warn');
    return;
  }

  activeTab = tab;
  const isSelect = tab === 'select';

  els.tabSelect.classList.toggle('active', isSelect);
  els.tabReview.classList.toggle('active', !isSelect);
  els.tabSelect.setAttribute('aria-selected', String(isSelect));
  els.tabReview.setAttribute('aria-selected', String(!isSelect));
  els.tabReview.classList.toggle('locked', !draftItems.length);

  els.panelSelect.classList.toggle('active', isSelect);
  els.panelReview.classList.toggle('active', !isSelect);
  els.selectToolbar.hidden = !isSelect;
  els.reviewToolbar.hidden = isSelect;
  els.footerSelect.classList.toggle('hidden', !isSelect);
  els.footerReview.classList.toggle('active', !isSelect);
  els.banner.hidden = isSelect;

  if (isSelect) {
    location.hash = '';
    renderSelect();
    syncRevise();
  } else {
    location.hash = 'review';
    loadDraftAndRender();
  }
}

async function loadData() {
  const data = await storageGet([
    CONFIG.PARSE_CACHE_KEY,
    CONFIG.SETTINGS_KEY,
    CONFIG.DRAFT_KEY,
    CONFIG.APPLY_ENABLED_KEY,
  ]);
  const cache = data[CONFIG.PARSE_CACHE_KEY];

  draftItems = data[CONFIG.DRAFT_KEY]?.items || [];
  applyEnabled = !!data[CONFIG.APPLY_ENABLED_KEY];
  updateReviewBadge();
  els.tabReview.classList.toggle('locked', !draftItems.length);

  if (!cache?.parsedRows?.length) {
    els.selectList.innerHTML =
      '<div class="empty">아직 리뷰가 없어요.<br>확장 아이콘(사이드 패널) → <strong>리뷰</strong>에서 「가져오기」를 먼저 하세요.</div>';
    updateSelectCounts();
    return;
  }

  parsedRows = cache.parsedRows;
  parseMeta = {
    fileName: cache.fileName || '',
    skippedReplied: cache.skippedReplied || 0,
    lookupDays: cache.lookupDays,
  };
  selectedIds = new Set(cache.selectedIds || []);
  renderSelect();
}

async function loadDraftAndRender() {
  const data = await storageGet([CONFIG.DRAFT_KEY, CONFIG.APPLY_ENABLED_KEY]);
  draftItems = data[CONFIG.DRAFT_KEY]?.items || [];
  submittedIds = new Set(data[CONFIG.DRAFT_KEY]?.submittedIds || []);
  applyEnabled = !!data[CONFIG.APPLY_ENABLED_KEY];
  updateReviewBadge();
  els.tabReview.classList.toggle('locked', !draftItems.length);
  renderReview();
}

function getFilteredRows() {
  if (!filterText) return parsedRows;
  return parsedRows.filter((row) => {
    const haystack = [row.id, row.content, row.product, row.writer, row.reviewType, row.rating]
      .join(' ')
      .toLowerCase();
    return haystack.includes(filterText);
  });
}

function renderSelect() {
  const rows = getFilteredRows();

  if (!parsedRows.length) {
    els.selectList.innerHTML =
      '<div class="empty">아직 리뷰가 없어요.<br>확장 아이콘(사이드 패널) → <strong>리뷰</strong>에서 「가져오기」를 먼저 하세요.</div>';
    updateSelectCounts();
    return;
  }

  if (!rows.length) {
    els.selectList.innerHTML = '<div class="empty">검색 결과가 없습니다.</div>';
    updateSelectCounts();
    return;
  }

  els.selectList.innerHTML = rows
    .map((row) => {
      const selected = selectedIds.has(row.id);
      return `
        <article class="card selectable ${selected ? 'selected' : ''}" data-id="${escapeHtml(row.id)}">
          <input type="checkbox" class="card-check" data-id="${escapeHtml(row.id)}" ${selected ? 'checked' : ''} />
          <div class="card-body">
            <div class="card-top">
              ${reviewMetaHtml(row)}
              <div class="card-badges">${replyStatusBadge(row.id)}</div>
            </div>
            ${row.product ? `<div class="card-product">${escapeHtml(row.product)}</div>` : ''}
            <div class="card-content">${escapeHtml(row.content)}</div>
          </div>
        </article>`;
    })
    .join('');

  els.selectList.querySelectorAll('.card').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.classList.contains('card-check')) return;
      toggleId(card.dataset.id);
    });
  });

  els.selectList.querySelectorAll('.card-check').forEach((cb) => {
    cb.addEventListener('click', (e) => e.stopPropagation());
    cb.addEventListener('change', () => toggleId(cb.dataset.id, cb.checked));
  });

  updateSelectCounts();
}

function ratingNumber(rating) {
  const n = Number(String(rating ?? '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.min(5, Math.round(n)) : 0;
}

/** 별점 · 작성자 · 리뷰 종류 · 글번호 한 줄 */
function reviewMetaHtml(row) {
  const n = ratingNumber(row.rating);
  const parts = [];
  if (n) {
    parts.push(
      `<span class="stars" role="img" aria-label="별점 ${n}점">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>`
    );
  } else if (row.rating) {
    parts.push(`<span>${escapeHtml(row.rating)}</span>`);
  }
  if (row.writer) parts.push(`<span>${escapeHtml(row.writer)}</span>`);
  if (row.reviewType) parts.push(`<span>${escapeHtml(row.reviewType)}</span>`);
  parts.push(`<span class="card-id">#${escapeHtml(row.id)}</span>`);
  return `<div class="card-meta">${parts.join('<span class="dot-sep" aria-hidden="true">·</span>')}</div>`;
}

/** 별점 3점 이하는 불만이 섞였을 수 있어 한 번 더 읽어 보라고 표시 */
function needsCareful(item) {
  const n = ratingNumber(item.rating);
  return n > 0 && n <= 3;
}

function renderReview() {
  if (!draftItems.length) {
    els.reviewList.innerHTML =
      '<div class="empty">아직 만든 답글이 없어요.<br>① 「AI로 답글 만들기」를 먼저 누르세요.</div>';
    els.confirmBtn.disabled = true;
    els.bulkSubmitBtn.disabled = true;
    updateReviewStats();
    syncRevise();
    return;
  }

  els.reviewList.innerHTML = draftItems
    .map((item) => {
      const isSubmitted = isAnswered(item.id);
      return `
    <article class="card review-card ${isSubmitted ? 'submitted' : ''}" data-id="${escapeHtml(item.id)}">
      <div class="rc-source">
        <div class="card-top">
          <input type="checkbox" class="card-check" aria-label="이 답글 고르기" />
          ${reviewMetaHtml(item)}
          <div class="card-badges">${replyStatusBadge(item.id)}</div>
        </div>
        ${item.product ? `<div class="card-product">${escapeHtml(item.product)}</div>` : ''}
        <div class="review-box">${escapeHtml(item.reviewContent || '')}</div>
      </div>
      <div class="rc-reply">
        <div class="reply-label">판매자 답글${needsCareful(item) ? '<span class="badge careful">꼼꼼히 확인</span>' : ''}</div>
        <textarea class="reply-input" data-id="${escapeHtml(item.id)}" maxlength="1000" ${isSubmitted ? 'disabled' : ''}>${escapeHtml(item.reply || '')}</textarea>
        <div class="reply-foot">
          <button type="button" class="regen-btn" data-id="${escapeHtml(item.id)}" ${isSubmitted ? 'disabled' : ''}>다시 만들기</button>
          <button type="button" class="regen-btn revise-btn">답글 고치기</button>
          <button type="button" class="regen-btn undo-btn" hidden>이전 답글로</button>
          <span class="char-count">${(item.reply || '').length} / 1000</span>
        </div>
      </div>
    </article>`;
    })
    .join('');

  els.reviewList.querySelectorAll('.reply-input').forEach((ta) => {
    ta.addEventListener('input', () => {
      const card = ta.closest('.card');
      card.querySelector('.char-count').textContent = `${ta.value.length} / 1000`;
      scheduleSaveDraft();
      updateReviewStatsFromUi();
    });
  });

  els.reviewList.querySelectorAll('.regen-btn[data-id]').forEach((btn) => {
    btn.addEventListener('click', () => onRegenerateReviewItem(btn.dataset.id, btn));
  });
  bindReviseCards();

  updateReviewStats();
  updateReviewBanner();
}

/* ---------- 리뷰 답글 한 건 다시 만들기 ---------- */
async function onRegenerateReviewItem(id, buttonEl) {
  const targetId = String(id || '');
  const item = draftItems.find((row) => String(row.id) === targetId);
  if (!item) {
    showBanner('해당 초안을 찾을 수 없습니다.', 'warn');
    return;
  }
  if (isAnswered(targetId)) return;

  const settingsData = await storageGet(CONFIG.SETTINGS_KEY);
  const settings = settingsData[CONFIG.SETTINGS_KEY] || {};
  const apiKey = settings.apiKey || '';
  if (!(await hasAiCredentialsAsync(apiKey))) {
    showBanner(LOGIN_NEEDED_MESSAGE, 'warn');
    return;
  }

  const setBusy = (busy) => {
    if (!buttonEl) return;
    buttonEl.disabled = busy;
    buttonEl.dataset.busy = busy ? '1' : '';
    buttonEl.textContent = busy ? '다시 만드는 중…' : '다시 만들기';
  };
  setBusy(true);
  showBanner(`#${targetId} 답글을 다시 만드는 중…`, 'info');

  chrome.runtime.sendMessage(
    {
      type: 'REGENERATE_REVIEW_DRAFT',
      payload: {
        id: targetId,
        apiKey,
        systemPrompt: settings.systemPrompt || '',
        model: CONFIG.GEMINI_MODEL,
      },
    },
    async (response) => {
      if (chrome.runtime.lastError || !response?.ok) {
        setBusy(false);
        showBanner(
          response?.error || chrome.runtime.lastError?.message || '다시 만들지 못했어요.',
          'warn'
        );
        return;
      }
      // 다른 카드에서 고치던 내용은 지키고, 이 카드만 새 답글로 바꾼다.
      draftItems = collectItemsFromUi().map((row) =>
        String(row.id) === targetId ? replaceReply(row, { reply: response.reply }) : row
      );
      applyEnabled = false;
      await storageSet({
        [CONFIG.DRAFT_KEY]: {
          items: draftItems,
          submittedIds: [...submittedIds],
          updatedAt: stampDraft(),
        },
        [CONFIG.APPLY_ENABLED_KEY]: false,
      });
      renderReview();
      if (response.usage) replyUsageCache = response.usage;
      showBanner(`#${targetId} 답글을 다시 만들었어요.`, 'info');
    }
  );
}

function resolveLookupDays() {
  const stored = Number(parseMeta.lookupDays);
  if (Number.isFinite(stored)) return stored;
  const name = parseMeta.fileName || '';
  const presets = [
    ['3개월', 90],
    ['1개월', 30],
    ['2주일', 14],
    ['1주일', 7],
    ['3일', 2],
    ['2일', 1],
    ['당일', 0],
  ];
  for (const [label, days] of presets) {
    if (name.includes(label)) return days;
  }
  const matched = name.match(/최근\s*(\d+)일/);
  if (matched) return Number(matched[1]);
  return 7;
}

function isAnswered(id) {
  const keys = [...new Set([String(id), normalizeId(id)])].filter(Boolean);
  for (const key of keys) {
    if (liveRepliedIds.has(key)) return true;
    const submittedAt = recentSubmitAt.get(key);
    if (submittedAt && Date.now() - submittedAt < 60000) return true;
    if (!statusKnown && submittedIds.has(key)) return true;
  }
  return false;
}

function replyStatusBadge(id) {
  const key = escapeHtml(String(id));
  if (isAnswered(id)) {
    return `<span class="badge done" data-reply-status="${key}">답변 완료</span>`;
  }
  return `<span class="badge unanswered" data-reply-status="${key}">미답변</span>`;
}

function paintReplyBadges() {
  document.querySelectorAll('[data-reply-status]').forEach((el) => {
    const id = el.dataset.replyStatus;
    if (isAnswered(id)) {
      el.textContent = '답변 완료';
      el.className = 'badge done';
    } else {
      el.textContent = '미답변';
      el.className = 'badge unanswered';
    }
    const card = el.closest('.review-card');
    if (card) {
      const answered = isAnswered(id);
      card.classList.toggle('submitted', answered);
      const input = card.querySelector('.reply-input');
      if (input) input.disabled = answered;
    }
  });
  if (activeTab === 'review') {
    updateReviewStats();
    syncRevise();
  }
}

async function refreshReplyStatus() {
  if (statusCheckRunning || document.hidden) return;
  const ids = [
    ...new Set(
      [...parsedRows.map((row) => String(row.id)), ...draftItems.map((item) => String(item.id))].filter(Boolean)
    ),
  ];
  if (!ids.length) return;

  statusCheckRunning = true;
  try {
    const response = await sendTabMessage(null, {
      type: 'CHECK_REVIEW_STATUS',
      payload: { days: resolveLookupDays(), ids },
    });
    liveRepliedIds = new Set((response.replied || []).map(String));
    statusKnown = true;
    paintReplyBadges();
  } catch (_) {
    paintReplyBadges();
  } finally {
    statusCheckRunning = false;
  }
}

function getPendingSubmitItems() {
  const items = els.reviewList.querySelectorAll('.reply-input').length
    ? collectItemsFromUi()
    : draftItems;
  return items.filter((item) => item.reply?.trim() && !isAnswered(item.id));
}

function toggleId(id, forceChecked) {
  const shouldSelect =
    forceChecked !== undefined ? forceChecked : !selectedIds.has(id);
  if (shouldSelect) selectedIds.add(id);
  else selectedIds.delete(id);
  renderSelect();
  saveSelection();
}

function updateSelectCounts() {
  const selected = selectedIds.size;
  els.totalCount.textContent = String(parsedRows.length);
  els.selectedCount.textContent = String(selected);
  els.footerCount.textContent = String(selected);
  els.fileName.textContent = parseMeta.fileName
    ? parseMeta.fileName.length > 18
      ? parseMeta.fileName.slice(0, 16) + '…'
      : parseMeta.fileName
    : '-';

  let overLimit = false;
  let limitHint = '';
  if (useAiProxy() && replyUsageCache && selected > 0 && !isGenerating) {
    const remaining = getReplyRemaining(replyUsageCache);
    if (remaining != null) {
      if (remaining <= 0) {
        overLimit = true;
        limitHint = '이번 달 한도를 모두 사용했습니다';
      } else if (selected > remaining) {
        overLimit = true;
        limitHint = `남은 ${remaining}건 · 선택 ${selected}건`;
      }
    }
  }

  els.generateBtn.textContent = selected > 0 ? `AI로 답글 만들기 (${selected}건)` : 'AI로 답글 만들기';
  els.generateBtn.disabled = isGenerating || generateStarting || selected === 0 || overLimit;
  els.generateBtn.title = overLimit ? limitHint : '';
  els.stopBtn.hidden = !isGenerating;
  els.stopBtn.disabled = !isGenerating;
  updateUsageNotice(selected);
}

function updateUsageNotice(selected = selectedIds.size) {
  const el = els.usageNotice;
  if (!el) return;

  if (!useAiProxy() || isGenerating) {
    el.hidden = true;
    el.textContent = '';
    return;
  }

  const notice = renderUsageMeterHtml(replyUsageCache, selected, {
    loading: replyUsageLoading,
    noLogin: replyUsageNoLogin,
  });
  el.hidden = false;
  el.className = `usage-notice ${notice.level}`;
  el.innerHTML = notice.html;
}

async function syncReplyUsageFromStorage() {
  if (!useAiProxy()) return;
  const session = await loadAuthSession();
  if (!session?.token) {
    replyUsageCache = null;
    replyUsageNoLogin = true;
  } else {
    replyUsageNoLogin = false;
    if (session.usage) replyUsageCache = session.usage;
  }
  if (!isGenerating) updateSelectCounts();
}

async function loadReplyUsageCache(options = {}) {
  const showLoading = options.showLoading !== false;
  if (!useAiProxy()) {
    replyUsageCache = null;
    replyUsageLoading = false;
    replyUsageNoLogin = false;
    updateSelectCounts();
    return;
  }

  const session = await loadAuthSession();
  if (!session?.token) {
    replyUsageCache = null;
    replyUsageLoading = false;
    replyUsageNoLogin = true;
    updateSelectCounts();
    return;
  }

  replyUsageNoLogin = false;
  if (showLoading) {
    replyUsageLoading = true;
    updateSelectCounts();
  }

  try {
    await refreshAccountUsage({ force: true });
    const latest = await loadAuthSession();
    replyUsageCache = latest?.usage || null;
  } catch (_) {
    replyUsageCache = session?.usage || null;
  } finally {
    replyUsageLoading = false;
    if (!isGenerating) updateSelectCounts();
  }
}

function showGenerationBlocked(message, total = selectedIds.size) {
  if (isReplyGenerationBlockedMessage(message)) {
    showLimitProgress({ success: 0, total, message });
  } else {
    showProgress(message, true);
  }
}

function updateReviewBadge() {
  const count = draftItems.length;
  els.reviewBadge.textContent = String(count);
  els.reviewBadge.hidden = count === 0;
}

function updateReviewStats() {
  const total = draftItems.length;
  const filled = draftItems.filter((i) => i.reply?.trim()).length;
  const registered = draftItems.filter((item) => isAnswered(item.id)).length;
  const pending = getPendingSubmitItems().length;

  els.draftTotal.textContent = String(total);
  els.draftFilled.textContent = String(filled);
  els.applyStatus.textContent = `${registered}건`;
  els.applyStatus.style.color = registered ? 'var(--ss-green-strong)' : '';
  els.applyStatBox.classList.toggle('selected', registered > 0);

  if (isBulkSubmitting) {
    els.reviewSummary.textContent = '판매자센터에 올리는 중…';
  } else if (registered === total && total > 0) {
    els.reviewSummary.textContent = '모든 답글을 올렸어요.';
  } else if (pending > 0) {
    els.reviewSummary.textContent = `${pending}건을 한 번에 올릴 수 있어요. 각 답글을 확인한 뒤에만 올리세요.`;
  } else {
    els.reviewSummary.textContent = '답글을 읽고 필요하면 고친 뒤 올리세요.';
  }

  els.bulkSubmitBtn.disabled = isBulkSubmitting || pending === 0;
  els.bulkSubmitBtn.textContent =
    pending > 0 ? `한 번에 올리기 (${pending}건)` : '한 번에 올리기';

  updateConfirmButton(filled, total);
}

function updateConfirmButton(filled, total) {
  if (!els.confirmBtn) return;
  const ready = total > 0 && filled === total;
  els.confirmBtn.disabled = applyEnabled ? false : !ready;
  const empty = Math.max(0, total - filled);
  els.confirmBtn.textContent =
    !applyEnabled && total > 0 && empty > 0
      ? `빈 답글 ${empty}건을 채우면 올릴 수 있어요`
      : '판매자센터에서 직접 올리기';
}

function updateReviewStatsFromUi() {
  const inputs = els.reviewList.querySelectorAll('.reply-input');
  const filled = [...inputs].filter((ta) => ta.value.trim()).length;
  els.draftFilled.textContent = String(filled);
  updateConfirmButton(filled, draftItems.length);
}

function collectItemsFromUi() {
  const map = new Map(draftItems.map((item) => [String(item.id), { ...item }]));
  els.reviewList.querySelectorAll('.reply-input').forEach((ta) => {
    const id = ta.dataset.id;
    if (map.has(id)) {
      map.get(id).reply = ta.value.trim();
    }
  });
  return [...map.values()];
}

async function saveDraft(showMessage = false) {
  if (!draftItems.length) return;
  draftItems = collectItemsFromUi();
  const updates = {
    [CONFIG.DRAFT_KEY]: {
      items: draftItems,
      submittedIds: [...submittedIds],
      updatedAt: stampDraft(),
    },
  };

  if (applyEnabled) {
    updates[CONFIG.APPLY_ENABLED_KEY] = false;
    applyEnabled = false;
    if (!showMessage) {
      showBanner('답글을 고쳤어요. 다시 「판매자센터에서 직접 올리기」를 눌러 주세요.', 'warn');
    }
  }

  await storageSet(updates);
  updateReviewStats();
  updateReviewBadge();

  if (showMessage) {
    showBanner('잠깐 저장했어요.', 'info');
  }
}

function stampDraft() {
  // 여러 건을 함께 고치면 저장이 겹치므로 내가 쓴 시각을 모두 기억한다 (마지막 것만 보면 앞의 저장을 남의 것으로 착각한다)
  const stamp = Date.now();
  ownDraftStamps.add(stamp);
  if (ownDraftStamps.size > 50) ownDraftStamps.delete(ownDraftStamps.values().next().value);
  return stamp;
}

function isEditingReply() {
  const active = document.activeElement;
  return !!(active && active.classList?.contains('reply-input'));
}

function flushPendingDraftReload() {
  if (!draftReloadPending || isEditingReply()) return;
  draftReloadPending = false;
  loadDraftAndRender();
}

function scheduleSaveDraft() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveDraft(false), 500);
}

async function onConfirmAll() {
  draftItems = collectItemsFromUi();

  const empty = draftItems.filter((item) => !item.reply?.trim());
  if (empty.length) {
    showBanner(
      `답글이 비어 있는 항목이 ${empty.length}건 있습니다. 모두 작성하거나 해당 항목을 수정하세요.`,
      'warn'
    );
    return;
  }

  const short = draftItems.filter((item) => item.reply.trim().length < 5);
  if (short.length) {
    showBanner(
      `답글이 5자 미만인 항목이 ${short.length}건 있습니다. 스마트스토어 최소 글자 수를 맞춰주세요.`,
      'warn'
    );
    return;
  }

  const replies = {};
  for (const item of draftItems) {
    replies[item.id] = item.reply.trim();
    replies[normalizeId(item.id)] = item.reply.trim();
  }

  await storageSet({
    [CONFIG.STORAGE_KEY]: replies,
    [CONFIG.DRAFT_KEY]: {
      items: draftItems,
      submittedIds: [...submittedIds],
      updatedAt: stampDraft(),
    },
    [CONFIG.APPLY_ENABLED_KEY]: true,
  });

  applyEnabled = true;
  updateReviewStats();
  showBanner(
    `${draftItems.length}건 준비됐어요. 판매자센터에서 파란 「리뷰내용」을 눌러 창을 연 뒤 [확인]을 눌러 등록하세요.\n한 번에 올리기는 확인한 뒤에만 쓰세요.`,
    'info'
  );
  if (typeof ssShowFillHowto === 'function') {
    ssShowFillHowto({
      channel: 'review',
      count: draftItems.length,
      hasBulk: true,
      onOpenSeller: () => openOrFocusSellerPage('review'),
      onBulk: () => onBulkSubmit(),
    });
  } else {
    openOrFocusSellerPage('review');
  }
}

function openOrFocusSellerPage(kind) {
  const url =
    kind === 'inquiry'
      ? 'https://sell.smartstore.naver.com/#/comment'
      : 'https://sell.smartstore.naver.com/#/review/search';
  chrome.tabs.query({ url: 'https://sell.smartstore.naver.com/*' }, (tabs) => {
    if (chrome.runtime.lastError) {
      chrome.tabs.create({ url });
      return;
    }
    const needle = kind === 'inquiry' ? /comment|inquiry/i : /review/i;
    const match = (tabs || []).find((t) => needle.test(t.url || '')) || (tabs || [])[0];
    if (match?.id) {
      const patch = { active: true };
      if (!needle.test(match.url || '')) patch.url = url;
      chrome.tabs.update(match.id, patch);
      if (match.windowId != null) chrome.windows.update(match.windowId, { focused: true });
      return;
    }
    chrome.tabs.create({ url });
  });
}

async function onBulkSubmit() {
  if (isBulkSubmitting) return;
  draftItems = collectItemsFromUi();
  const pending = getPendingSubmitItems();

  if (!pending.length) {
    showBanner('올릴 답글이 없어요. 답글을 먼저 확인해 주세요.', 'warn');
    return;
  }

  const empty = draftItems.filter((item) => !item.reply?.trim());
  if (empty.length) {
    showBanner(`답글이 비어 있는 항목이 ${empty.length}건 있습니다.`, 'warn');
    return;
  }

  if (typeof ssConfirmBulkUpload === 'function') {
    ssConfirmBulkUpload({
      count: pending.length,
      onConfirm: () => executeBulkSubmit(pending),
    });
    return;
  }
  const ok = window.confirm(
    `${pending.length}건이 바로 등록됩니다.\n각 답글을 확인한 뒤에만 올리세요.`
  );
  if (!ok) return;
  await executeBulkSubmit(pending);
}

async function executeBulkSubmit(candidates) {
  if (isBulkSubmitting) return;
  const pending = candidates.filter((item) => !isAnswered(item.id));
  if (!pending.length) return;
  isBulkSubmitting = true;
  updateReviewStats();
  showSubmitProgress(0, pending.length, '일괄 등록 준비 중...');

  try {
    const response = await sendTabMessage(null, {
      type: 'BULK_SUBMIT_REPLIES',
      payload: {
        items: pending.map((item) => ({ id: item.id, reply: item.reply.trim() })),
      },
    });

    if (!response?.ok) {
      throw new Error(response?.error || '일괄 등록 실패');
    }

    for (const id of response.success || []) {
      for (const key of new Set([String(id), normalizeId(id)])) {
        if (!key) continue;
        submittedIds.add(key);
        recentSubmitAt.set(key, Date.now());
      }
    }
    paintReplyBadges();
    setTimeout(refreshReplyStatus, 3000);

    await storageSet({
      [CONFIG.DRAFT_KEY]: {
        items: draftItems,
        submittedIds: [...submittedIds],
        updatedAt: stampDraft(),
      },
      [CONFIG.APPLY_ENABLED_KEY]: false,
    });
    applyEnabled = false;

    renderReview();

    const ok = (response.success || []).length;
    const fail = (response.failed || []).length;
    let msg = `${ok}건 등록 완료`;
    if (fail > 0) {
      const firstErr = response.failed[0]?.error || '';
      msg += ` · 실패 ${fail}건${firstErr ? `\n${firstErr}` : ''}`;
    }
    showBanner(msg, fail > 0 && ok === 0 ? 'warn' : 'success');
    showSubmitProgress(ok + fail, pending.length, msg, fail > 0 && ok === 0);
  } catch (err) {
    const msg = err.message || String(err);
    if (/Receiving end does not exist|Could not establish connection/i.test(msg)) {
      showBanner('판매자센터 페이지를 새로고침(F5)한 뒤 다시 시도하세요.', 'warn');
    } else {
      showBanner(msg, 'warn');
    }
    showSubmitProgress(0, pending.length, msg, true);
  } finally {
    isBulkSubmitting = false;
    updateReviewStats();
  }
}

function sendTabMessage(_tabId, message) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(
      {
        type: 'RELAY_SELLER_TAB',
        payload: {
          messageType: message.type,
          payload: message.payload || {},
        },
      },
      (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        if (!response?.ok) {
          reject(new Error(response?.error || '요청 실패'));
          return;
        }
        resolve(response);
      }
    );
  });
}

function showSubmitProgress(current, total, message, isError = false) {
  els.genProgress.classList.remove('hidden', 'success', 'error', 'stopped');
  if (isError) els.genProgress.classList.add('error');
  else els.genProgress.classList.add('success');

  els.genStatusText.textContent = '한 번에 올리는 중';
  els.genCountText.textContent = total ? `${current} / ${total}` : '';
  const pct = total > 0 ? Math.round((current / total) * 100) : 0;
  els.genProgressFill.style.width = `${pct}%`;
  els.genSubText.textContent = message;
}

function updateReviewBanner() {
  if (activeTab !== 'review') return;
  if (submittedIds.size === draftItems.length && draftItems.length) {
    showBanner('모든 답글을 판매자센터에 올렸어요.', 'success');
  } else if (applyEnabled) {
    showBanner('답글 칸을 열면 자동으로 채워집니다.', 'info');
  } else {
    els.banner.hidden = true;
  }
}

function showBanner(message, type = 'info') {
  els.banner.hidden = false;
  els.banner.className = `banner ${type}`;
  els.banner.textContent = message;
}

async function saveSelection() {
  const data = await storageGet(CONFIG.PARSE_CACHE_KEY);
  const cache = data[CONFIG.PARSE_CACHE_KEY];
  if (!cache) return;
  await storageSet({
    [CONFIG.PARSE_CACHE_KEY]: {
      ...cache,
      selectedIds: [...selectedIds],
    },
  });
}

async function onGenerate() {
  if (isGenerating || generateStarting) return;
  generateStarting = true;
  updateSelectCounts();
  try {
    await startGenerate();
  } finally {
    generateStarting = false;
    updateSelectCounts();
  }
}

async function startGenerate() {
  const selectedRows = parsedRows.filter((row) => selectedIds.has(row.id));
  if (!selectedRows.length) return;

  const settingsData = await storageGet(CONFIG.SETTINGS_KEY);
  const settings = settingsData[CONFIG.SETTINGS_KEY] || {};
  const apiKey = settings.apiKey || '';

  if (!(await hasAiCredentialsAsync(apiKey))) {
    showProgress(LOGIN_NEEDED_MESSAGE, true);
    return;
  }

  const reviewPrompt = String(settings.systemPrompt || '').trim();
  if (!reviewPrompt || (typeof isLegacyBuiltinPrompt === 'function' && isLegacyBuiltinPrompt(reviewPrompt))) {
    if (typeof showUxToast === 'function') {
      showUxToast({
        title: '먼저 답변 스타일을 만들어 주세요',
        body: '사이드 패널의 말투 설정으로 이동했어요. 기존 답글 2~3개만 고르면 됩니다.',
        actionLabel: '스타일 설정 보기',
        onAction: () => typeof requestStyleSetup === 'function' && requestStyleSetup('review'),
        ms: 10000,
      });
    } else {
      showProgress(
        '답글 지침이 없습니다. 사이드 패널 「리뷰」→ 답변 스타일에서 기존 답글로 말투를 먼저 만들어 주세요.',
        true
      );
    }
    if (typeof requestStyleSetup === 'function') requestStyleSetup('review');
    return;
  }

  if (useAiProxy()) {
    try {
      const check = await ensureReplyGenerationAllowed(selectedRows.length);
      replyUsageCache = check.usage || (await loadAuthSession())?.usage || replyUsageCache;
      updateSelectCounts();
      if (!check.ok) {
        showGenerationBlocked(check.message, selectedRows.length);
        return;
      }
    } catch (err) {
      showProgress(err.message || '사용량 확인에 실패했습니다.', true);
      return;
    }
  }

  const job = await getJobStatus();
  if (job?.status === 'running') {
    showRunningProgress(
      job.current || 0,
      job.total || 0,
      job.currentId || '',
      job.message || '이미 생성 중입니다.'
    );
    return;
  }

  isGenerating = true;
  updateSelectCounts();
  showRunningProgress(0, selectedRows.length, '', '답글 만들기 시작…');

  chrome.runtime.sendMessage(
    {
      type: 'START_GENERATE',
      payload: {
        rows: selectedRows,
        apiKey,
        systemPrompt: settings.systemPrompt || '',
        model: CONFIG.GEMINI_MODEL,
      },
    },
    (response) => {
      if (chrome.runtime.lastError || !response?.ok) {
        isGenerating = false;
        updateSelectCounts();
        showGenerationBlocked(
          response?.error || chrome.runtime.lastError?.message || '시작 실패',
          selectedRows.length
        );
        return;
      }
      refreshJobStatus();
    }
  );
}

function onStopGenerate() {
  if (!isGenerating) return;
  els.stopBtn.disabled = true;
  els.stopBtn.textContent = '중지 중...';
  els.genSubText.textContent = '현재 항목 처리 후 중지합니다. 완료된 답글은 저장됩니다.';

  chrome.runtime.sendMessage({ type: 'STOP_GENERATE' }, (response) => {
    if (chrome.runtime.lastError || !response?.ok) {
      els.stopBtn.disabled = false;
      els.stopBtn.textContent = '멈추기';
      showProgress(response?.error || chrome.runtime.lastError?.message || '중지 실패', true);
      return;
    }
    refreshJobStatus();
  });
}

function refreshJobStatus() {
  chrome.runtime.sendMessage({ type: 'GET_JOB_STATUS' }, async (response) => {
    if (chrome.runtime.lastError) return;
    const job = response?.job;
    const activelyRunning = response?.isRunning;

    if (!job) {
      isGenerating = false;
      updateSelectCounts();
      return;
    }

    if (job.status === 'running' && activelyRunning) {
      isGenerating = true;
      const current = job.current || 0;
      const total = job.total || 0;
      showRunningProgress(
        current,
        total,
        job.currentId || '',
        job.message || '답글 만드는 중...'
      );
      els.generateBtn.textContent = `생성 중 (${current}/${total})`;
      els.generateBtn.disabled = true;
      els.stopBtn.hidden = false;
      els.stopBtn.disabled = false;
      els.stopBtn.textContent = '멈추기';
      return;
    }

    isGenerating = false;
    els.stopBtn.hidden = true;
    els.stopBtn.disabled = false;
    els.stopBtn.textContent = '멈추기';
    updateSelectCounts();

    if (job.status === 'limit_reached') {
      if (job.finishedAt !== lastHandledFinishedAt) {
        lastHandledFinishedAt = job.finishedAt;
        showLimitProgress(job);
        await loadReplyUsageCache({ showLoading: false });
        if ((job.success ?? 0) > 0) {
          await loadDraftAndRender();
          switchTab('review');
        }
      }
      return;
    }

    if (job.status === 'done' || job.status === 'stopped') {
      if (job.finishedAt !== lastHandledFinishedAt) {
        lastHandledFinishedAt = job.finishedAt;
        await loadReplyUsageCache({ showLoading: false });
        const success = job.success ?? 0;
        const failed = job.failed ?? 0;

        if (job.status === 'stopped') {
          showStoppedProgress(job);
        } else if (success === 0 && failed > 0) {
          showProgress(job.message || job.lastError || '답글 만들기에 실패했어요.', true);
          return;
        } else {
          showDoneProgress(job);
          if (typeof showUxToast === 'function') {
            showUxToast({
              title: `답글 ${success}건 완성`,
              body: '내용을 확인한 뒤 「판매자센터에서 직접 올리기」를 누르면 올리는 방법을 보여 드려요. 「한 번에 올리기」는 확인한 뒤에만 쓰세요.',
              actionLabel: '검토하기',
              onAction: () => switchTab('review'),
              ms: 8000,
            });
          }
        }
        await loadDraftAndRender();
        switchTab('review');
      }
    } else if (job.status === 'error') {
      if (job.finishedAt !== lastHandledFinishedAt) {
        lastHandledFinishedAt = job.finishedAt;
        showProgress(job.message || job.lastError || '오류가 발생했습니다.', true);
      }
    }
  });
}

function onStorageChanged(changes, area) {
  if (area !== 'local') return;
  if (changes[CONFIG.PARSE_CACHE_KEY]) {
    loadData();
  }
  const draftChange = changes[CONFIG.DRAFT_KEY];
  const ownDraftWrite =
    draftChange && ownDraftStamps.has(draftChange.newValue?.updatedAt);
  // 내가 저장한 것이면 화면이 이미 최신이다. 다시 읽으면 그새 고친 글이 옛 글로 돌아간다
  if (!ownDraftWrite && (draftChange || changes[CONFIG.APPLY_ENABLED_KEY])) {
    if (isEditingReply()) {
      draftReloadPending = true;
    } else {
      loadDraftAndRender();
    }
  }
  if (changes[CONFIG.PROGRESS_KEY]) {
    refreshJobStatus();
  }
  if (changes[AUTH_STORAGE_KEY]) {
    syncReplyUsageFromStorage();
  }
}

function showRunningProgress(current, total, currentId, message) {
  els.genProgress.classList.remove('hidden', 'success', 'error', 'stopped');
  els.genStatusText.textContent = '답글 만드는 중';
  els.genCountText.textContent = `${current} / ${total}`;

  const pct = total > 0 ? Math.round((current / total) * 100) : 0;
  els.genProgressFill.style.width = `${pct}%`;

  els.genSubText.textContent = currentId
    ? `글번호 ${currentId} 처리 중...`
    : message;
  updateUsageNotice();
}

function showLimitProgress(job) {
  const success = job.success ?? 0;
  const total = job.total ?? 0;

  els.genProgress.classList.remove('hidden', 'success', 'stopped');
  els.genProgress.classList.add('error');
  els.genStatusText.textContent = '사용 한도 도달';
  els.genCountText.textContent = success > 0 && total > 0 ? `${success} / ${total}` : '';
  const pct = success > 0 && total > 0 ? Math.round((success / total) * 100) : 0;
  els.genProgressFill.style.width = `${pct}%`;
  els.genSubText.textContent =
    job.message || job.lastError || '이번 달 답글 생성 한도에 도달했습니다.';
}

function showDoneProgress(job) {
  const success = job.success ?? 0;
  const failed = job.failed ?? 0;
  const total = job.total ?? 0;

  els.genProgress.classList.remove('hidden', 'error', 'stopped');
  els.genProgress.classList.add('success');
  els.genStatusText.textContent = '생성 완료';
  els.genCountText.textContent = `${success} / ${total}`;
  els.genProgressFill.style.width = '100%';
  els.genSubText.textContent =
    failed > 0
      ? `성공 ${success}건 · 실패 ${failed}건 · 검토 탭으로 이동합니다`
      : `${success}건 완료 · 검토 탭에서 확인·수정하세요`;
}

function showStoppedProgress(job) {
  const success = job.success ?? 0;
  const failed = job.failed ?? 0;
  const total = job.total ?? 0;
  const processed = job.current ?? success + failed;

  els.genProgress.classList.remove('hidden', 'error', 'success');
  els.genProgress.classList.add('stopped');
  els.genStatusText.textContent = '멈추기됨';
  els.genCountText.textContent = `${success} / ${total}`;
  const pct = total > 0 ? Math.round((processed / total) * 100) : 0;
  els.genProgressFill.style.width = `${pct}%`;
  els.genSubText.textContent =
    failed > 0
      ? `저장 ${success}건 · 실패 ${failed}건 · 검토 탭에서 확인하세요`
      : `저장된 ${success}건 — 검토 탭에서 확인·수정할 수 있습니다`;
}

function showProgress(message, isError = false) {
  els.genProgress.classList.remove('hidden', 'success', 'error', 'stopped');
  if (isError) els.genProgress.classList.add('error');
  else els.genProgress.classList.add('success');

  els.genStatusText.textContent = isError ? '오류' : '알림';
  els.genCountText.textContent = '';
  els.genProgressFill.style.width = isError ? '0%' : '100%';
  els.genSubText.textContent = message;
}

function getJobStatus() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: 'GET_JOB_STATUS' }, (response) => {
      resolve(response?.job || null);
    });
  });
}

function normalizeId(id) {
  return String(id).replace(/[^\d]/g, '');
}

function storageGet(keys) {
  return new Promise((resolve) => chrome.storage.local.get(keys, resolve));
}

function storageSet(data) {
  return new Promise((resolve) => chrome.storage.local.set(data, resolve));
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
