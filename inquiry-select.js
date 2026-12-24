const PARSE_CACHE_KEY = CONFIG.INQUIRY_PARSE_CACHE_KEY || 'smartstoreInquiryParseCache';
const DRAFT_KEY = CONFIG.INQUIRY_DRAFT_KEY || 'smartstoreInquiryDraft';
const STORAGE_KEY = CONFIG.INQUIRY_STORAGE_KEY || 'smartstoreInquiryReplies';
const APPLY_KEY = CONFIG.INQUIRY_APPLY_ENABLED_KEY || 'smartstoreInquiryApplyEnabled';
const PROGRESS_KEY = CONFIG.INQUIRY_PROGRESS_KEY || 'smartstoreInquiryJobProgress';
const SETTINGS_KEY = CONFIG.SETTINGS_KEY;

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
  footerCount: document.getElementById('footerCount'),
  footerSelect: document.getElementById('footerSelect'),
  footerReview: document.getElementById('footerReview'),
  reviewSummary: document.getElementById('reviewSummary'),
  generateBtn: document.getElementById('generateBtn'),
  stopBtn: document.getElementById('stopBtn'),
  saveDraftBtn: document.getElementById('saveDraftBtn'),
  confirmBtn: document.getElementById('confirmBtn'),
  genProgress: document.getElementById('genProgress'),
  genStatusText: document.getElementById('genStatusText'),
  genCountText: document.getElementById('genCountText'),
  genProgressFill: document.getElementById('genProgressFill'),
  genSubText: document.getElementById('genSubText'),
  usageNotice: document.getElementById('usageNotice'),
  searchInput: document.getElementById('searchInput'),
  selectAllBtn: document.getElementById('selectAllBtn'),
  selectNoneBtn: document.getElementById('selectNoneBtn'),
  inquiryStyleLabel: document.getElementById('inquiryStyleLabel'),
  inquiryStyleHint: document.getElementById('inquiryStyleHint'),
  inquiryStyleRow: document.getElementById('inquiryStyleRow'),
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
let saveTimer = null;
let activeTab = 'select';
let replyUsageCache = null;
let replyUsageLoading = false;
let replyUsageNoLogin = false;

/** 답글 고치기(lib/reply-revise.js)가 이 화면에서 쓰는 것 */
const revisePage = {
  messageType: 'REGENERATE_INQUIRY_DRAFT',
  maxLength: 2000,
  /** 비어 있는 답글은 고칠 것이 없다 */
  canRevise: (item) => !!String(findReviewCard(item.id)?.querySelector('.reply-input').value ?? item.reply ?? '').trim(),
  async prepare() {
    const settings = (await storageGet(SETTINGS_KEY))[SETTINGS_KEY] || {};
    return { apiKey: settings.apiKey || '', systemPrompt: resolveInquirySystemPrompt(settings) };
  },
  save: () =>
    storageSet({
      [DRAFT_KEY]: { items: draftItems, updatedAt: stampDraft() },
      [APPLY_KEY]: false,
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

  chrome.storage.onChanged.addListener(onStorageChanged);
  document.addEventListener('focusout', (event) => {
    if (!event.target?.classList?.contains('reply-input')) return;
    setTimeout(async () => {
      if (!draftReloadPending || isEditingReply()) return;
      clearTimeout(saveTimer);
      await saveDraft(false);
      draftReloadPending = false;
      loadDraftAndRender();
    }, 0);
  });
  await loadData();
  await loadReplyUsageCache();
  refreshJobStatus();
  setInterval(refreshJobStatus, 2000);

  if (location.hash === '#review' && draftItems.length) switchTab('review');
  else els.tabReview.classList.toggle('locked', !draftItems.length);
}

function switchTab(tab) {
  if (tab === 'review' && !draftItems.length) {
    showBanner('먼저 ①에서 문의를 고르고 「AI로 답글 만들기」를 누르세요.', 'warn');
    return;
  }

  activeTab = tab;
  const isSelect = tab === 'select';

  els.tabSelect.classList.toggle('active', isSelect);
  els.tabReview.classList.toggle('active', !isSelect);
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
    loadDraftAndRender().then(() => updateReviewBanner());
  }
}

async function loadData() {
  const data = await storageGet([PARSE_CACHE_KEY, SETTINGS_KEY, DRAFT_KEY, APPLY_KEY]);
  const cache = data[PARSE_CACHE_KEY];
  const settings = data[SETTINGS_KEY] || {};

  draftItems = data[DRAFT_KEY]?.items || [];
  applyEnabled = !!data[APPLY_KEY];
  updateReviewBadge();
  els.tabReview.classList.toggle('locked', !draftItems.length);
  updateInquiryStyleLabel(settings);

  if (!cache?.inquiryRows?.length) {
    els.selectList.innerHTML =
      '<div class="empty">아직 문의가 없어요.<br>확장 아이콘(사이드 패널) → <strong>상품문의</strong>에서 「가져오기」를 먼저 하세요.</div>';
    updateSelectCounts();
    return;
  }

  parsedRows = cache.inquiryRows;
  parseMeta = {
    fileName: cache.sourceLabel || cache.statusMessage || '판매자센터',
  };
  selectedIds = new Set(cache.selectedIds || parsedRows.map((r) => r.id));
  renderSelect();
}

async function loadDraftAndRender() {
  const data = await storageGet([DRAFT_KEY, APPLY_KEY]);
  draftItems = data[DRAFT_KEY]?.items || [];
  applyEnabled = !!data[APPLY_KEY];
  updateReviewBadge();
  els.tabReview.classList.toggle('locked', !draftItems.length);
  renderReview();
}

function getFilteredRows() {
  if (!filterText) return parsedRows;
  return parsedRows.filter((row) => {
    const haystack = [row.id, row.content, row.product, row.writer].join(' ').toLowerCase();
    return haystack.includes(filterText);
  });
}

function renderSelect() {
  const rows = getFilteredRows();

  if (!parsedRows.length) {
    els.selectList.innerHTML =
      '<div class="empty">아직 문의가 없어요.<br>확장 아이콘(사이드 패널) → <strong>상품문의</strong>에서 「가져오기」를 먼저 하세요.</div>';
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
              ${inquiryMetaHtml(row)}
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

/** 작성자 · 비밀글 · 날짜 · 글번호 한 줄 */
function inquiryMetaHtml(row) {
  const parts = [];
  if (row.writer) parts.push(`<span>${escapeHtml(row.writer)}</span>`);
  if (row.secret) parts.push('<span class="meta-secret">비밀글</span>');
  if (row.date) parts.push(`<span>${escapeHtml(row.date)}</span>`);
  parts.push(`<span class="card-id">#${escapeHtml(row.id)}</span>`);
  return `<div class="card-meta">${parts.join('<span class="dot-sep" aria-hidden="true">·</span>')}</div>`;
}

function renderKnowledgePanelHtml(item) {
  const api = globalThis.InquiryKnowledgeUi;
  if (!api?.buildKnowledgePanelModel) return '';
  const model = api.buildKnowledgePanelModel(item);
  if (model.primary === 'none' && !model.hasUsedKnowledge && !model.judgment) return '';

  const secondary = (model.secondaryBadges || [])
    .map(
      (b) =>
        `<span class="badge ${escapeHtml(b.className)}">${escapeHtml(b.label)}</span>`
    )
    .join('');
  const reasonBlock =
    model.primary === 'realtime'
      ? `<div class="realtime-hint">${escapeHtml(
          model.confirmReason ||
            '주문·출고·송장·재고는 실시간 확인이 필요합니다. 추측해서 답하지 마세요.'
        )}</div>`
      : model.primary === 'seller_confirm'
        ? `<div class="confirm-hint">${escapeHtml(
            model.confirmReason || '판매자 확인이 필요한 초안입니다. 검토한 뒤 올려 주세요.'
          )}</div>`
        : model.primary === 'manual'
          ? `<div class="manual-hint">${escapeHtml(
              item.manualReason || '비슷한 과거 답변이 없어 직접 작성해 주세요.'
            )}</div>`
          : '';

  const missing =
    model.missingFields?.length > 0
      ? `이 정보가 있으면 더 정확해요: ${model.missingFields.join(', ')}`
      : '';

  const used = globalThis.InquiryKnowledgeUi?.pickUsedKnowledge?.(item) || [];
  const listHtml = used.length
    ? `<ul class="knowledge-panel-list">${used
        .slice(0, 20)
        .map((u) => `<li>${escapeHtml(friendlyKnowledgeLine(u))}</li>`)
        .join('')}</ul>`
    : `<div class="knowledge-panel-empty">저장된 상품·정책 정보는 쓰지 않은 답변이에요.</div>`;

  const actions = model.primary === 'answerable'
    ? ''
    : (model.actions || []).map((a) => `<div>${escapeHtml(a)}</div>`).join('');

  return `
    ${reasonBlock}
    <div class="knowledge-panel" data-inquiry-id="${escapeHtml(String(item.id))}" data-judgment="${escapeHtml(model.judgment || '')}">
      <div class="knowledge-panel-head">
        <span class="knowledge-panel-title">참고한 정보</span>
        ${secondary ? `<span class="card-badges">${secondary}</span>` : ''}
      </div>
      ${listHtml}
      ${missing ? `<div class="knowledge-panel-meta">${escapeHtml(missing)}</div>` : ''}
      ${actions ? `<div class="knowledge-panel-actions">${actions}</div>` : ''}
    </div>`;
}

const KNOWLEDGE_TYPE_LABELS = {
  product: '상품 정보',
  product_knowledge: '상품 정보',
  policy: '배송·교환 정책',
  store_policy: '배송·교환 정책',
  store_policies: '배송·교환 정책',
  faq: '승인한 답변',
  official: '공식 정보',
};

const KNOWLEDGE_FIELD_LABELS = {
  detail: '상품 소개',
  summary: '상품 소개',
  specs: '크기·용량·성분',
  spec: '크기·용량·성분',
  usage: '사용 방법',
  options: '옵션',
  cautions: '주의사항',
  caution: '주의사항',
  extra: '자주 묻는 것',
  shipping: '배송',
  exchange: '교환·반품',
  refund: '환불',
  cs: '고객센터',
};

/** 서버가 준 근거(usedKnowledge) 한 건을 판매자가 읽을 수 있는 말로 */
function friendlyKnowledgeLine(u) {
  const type = KNOWLEDGE_TYPE_LABELS[u?.type] || '저장된 정보';
  const field = u?.field ? KNOWLEDGE_FIELD_LABELS[u.field] || u.field : '';
  const parts = [field ? `${type} · ${field}` : type];
  if (u?.productNo) parts.push(`상품번호 ${u.productNo}`);
  if (u?.trustStatus && u.trustStatus !== 'approved') parts.push('확인 필요');
  return parts.join(' · ');
}

function renderReview() {
  if (!draftItems.length) {
    els.reviewList.innerHTML =
      '<div class="empty">아직 만든 답글이 없어요.<br>① 「AI로 답글 만들기」를 먼저 누르세요.</div>';
    els.confirmBtn.disabled = true;
    updateReviewStats();
    syncRevise();
    return;
  }

  const sorted = [...draftItems].sort((a, b) => {
    const aManual = a.needsManual && !String(a.reply || '').trim() ? 0 : 1;
    const bManual = b.needsManual && !String(b.reply || '').trim() ? 0 : 1;
    if (aManual !== bManual) return aManual - bManual;
    const rank = (item) => {
      const j = globalThis.InquiryKnowledgeUi?.pickJudgment?.(item) || '';
      if (j === 'REALTIME_REQUIRED') return 0;
      if (item.needsConfirm || j === 'SELLER_CONFIRM') return 1;
      return 2;
    };
    return rank(a) - rank(b);
  });

  els.reviewList.innerHTML = sorted
    .map((item) => {
      const needsManual = !!item.needsManual && !String(item.reply || '').trim();
      const model = globalThis.InquiryKnowledgeUi?.buildKnowledgePanelModel?.(item) || null;
      const cardClass = model?.cardClass ? ` ${model.cardClass}` : needsManual ? ' needs-manual' : '';
      const primaryBadge =
        model?.badgeLabel
          ? `<span class="badge ${escapeHtml(model.badgeClass || '')}">${escapeHtml(
              model.badgeLabel
            )}</span>`
          : '';
      return `
    <article class="card review-card${cardClass}" data-id="${escapeHtml(item.id)}">
      <div class="rc-source">
        <div class="card-top">
          <input type="checkbox" class="card-check" aria-label="이 답글 고르기" />
          ${inquiryMetaHtml(item)}
          <div class="card-badges">${primaryBadge}</div>
        </div>
        ${item.product ? `<div class="card-product">${escapeHtml(item.product)}</div>` : ''}
        <div class="inquiry-box">${escapeHtml(item.inquiryContent || '')}</div>
        ${renderKnowledgePanelHtml(item)}
      </div>
      <div class="rc-reply">
        <div class="reply-label">${needsManual ? '직접 답글 작성' : '판매자 답글'}</div>
        <textarea class="reply-input" data-id="${escapeHtml(item.id)}" maxlength="2000" placeholder="${
          needsManual ? '여기에 직접 답글을 적어 주세요' : ''
        }">${escapeHtml(item.reply || '')}</textarea>
        <div class="reply-foot">
          <button type="button" class="regen-btn" data-id="${escapeHtml(item.id)}">다시 만들기</button>
          <button type="button" class="regen-btn revise-btn">답글 고치기</button>
          <button type="button" class="regen-btn undo-btn" hidden>이전 답글로</button>
          <span class="char-count">${(item.reply || '').length} / 2000</span>
        </div>
      </div>
    </article>`;
    })
    .join('');

  els.reviewList.querySelectorAll('.reply-input').forEach((ta) => {
    ta.addEventListener('input', () => {
      ta.closest('.card').querySelector('.char-count').textContent = `${ta.value.length} / 2000`;
      scheduleSaveDraft();
      updateReviewStatsFromUi();
      syncRevise();
    });
  });

  els.reviewList.querySelectorAll('.regen-btn[data-id]').forEach((btn) => {
    btn.addEventListener('click', () => onRegenerateDraftItem(btn.dataset.id, btn));
  });
  bindReviseCards();

  updateReviewStats();
  updateReviewBanner();
}

function toggleId(id, forceChecked) {
  const shouldSelect = forceChecked !== undefined ? forceChecked : !selectedIds.has(id);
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
  els.fileName.textContent =
    parseMeta.fileName && parseMeta.fileName.length > 18
      ? `${parseMeta.fileName.slice(0, 16)}…`
      : parseMeta.fileName || '-';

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
  const manualPending = draftItems.filter(
    (i) => i.needsManual && !String(i.reply || '').trim()
  ).length;
  els.draftTotal.textContent = String(total);
  els.draftFilled.textContent = String(filled);
  els.applyStatus.textContent = applyEnabled ? '켜짐' : '꺼짐';
  els.applyStatus.style.color = applyEnabled ? 'var(--ss-green-strong)' : '';

  const pickJ = (i) => globalThis.InquiryKnowledgeUi?.pickJudgment?.(i) || '';
  const realtimePending = draftItems.filter(
    (i) => pickJ(i) === 'REALTIME_REQUIRED' && String(i.reply || '').trim()
  ).length;
  const confirmPending = draftItems.filter((i) => {
    if (!String(i.reply || '').trim()) return false;
    const j = pickJ(i);
    if (j === 'REALTIME_REQUIRED') return false;
    return !!i.needsConfirm || j === 'SELLER_CONFIRM';
  }).length;

  if (applyEnabled) {
    els.reviewSummary.textContent = '준비됐어요. 판매자센터 상품문의에서 [답글]만 누르면 자동으로 채워집니다.';
  } else if (manualPending > 0) {
    els.reviewSummary.textContent = `직접 작성 ${manualPending}건이 남았어요. 빨간 카드를 먼저 채워 주세요.`;
  } else if (realtimePending > 0) {
    els.reviewSummary.textContent = `실시간 조회 필요 ${realtimePending}건이 있어요. 보라색 카드의 재고·주문 정보를 확인하세요.`;
  } else if (confirmPending > 0) {
    els.reviewSummary.textContent = `확인 필요 ${confirmPending}건이 있어요. 노란 카드의 지식 근거를 검토해 주세요.`;
  } else if (filled === total && total > 0) {
    els.reviewSummary.textContent = '답글 확인이 끝났어요. 「판매자센터에서 직접 올리기」를 누르세요.';
  } else {
    els.reviewSummary.textContent = '답글을 읽고 필요하면 고친 뒤, 「판매자센터에서 직접 올리기」를 누르세요.';
  }

  updateConfirmButton(filled, total);
}

function updateConfirmButton(filled, total) {
  if (!els.confirmBtn) return;
  if (applyEnabled) {
    els.confirmBtn.disabled = false;
    els.confirmBtn.textContent = '판매자센터에서 직접 올리기';
    els.confirmBtn.classList.add('is-ready');
    return;
  }
  els.confirmBtn.classList.remove('is-ready');
  const ready = total > 0 && filled === total;
  els.confirmBtn.disabled = !ready;
  const empty = Math.max(0, total - filled);
  els.confirmBtn.textContent =
    total > 0 && empty > 0 ? `빈 답글 ${empty}건을 채우면 올릴 수 있어요` : '판매자센터에서 직접 올리기';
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
    const id = String(ta.dataset.id);
    if (!map.has(id)) return;
    const prev = map.get(id);
    const nextReply = ta.value.trim();
    const api = globalThis.InquiryKnowledgeUi;
    const item = api?.applyKnowledgeOnEdit
      ? api.applyKnowledgeOnEdit(prev, nextReply)
      : { ...prev, reply: nextReply, needsManual: nextReply ? false : prev.needsManual };
    if (shouldLearnEditedInquiryReply(item)) item.learnAsGuideline = true;
    map.set(id, item);
  });
  return [...map.values()];
}

async function onRegenerateDraftItem(id, buttonEl) {
  const targetId = String(id || '');
  if (!targetId) return;
  draftItems = collectItemsFromUi();
  const item = draftItems.find((row) => String(row.id) === targetId);
  if (!item) {
    showBanner('해당 초안을 찾을 수 없습니다.', 'warn');
    return;
  }

  const settingsData = await storageGet(SETTINGS_KEY);
  const settings = settingsData[SETTINGS_KEY] || {};
  const apiKey = settings.apiKey || '';
  if (!(await hasAiCredentialsAsync(apiKey))) {
    showBanner(LOGIN_NEEDED_MESSAGE, 'warn');
    return;
  }
  if (!isInquiryStyleConfigured(settings)) {
    showBanner('응대 지침이 없습니다. 말투 설정에서 지침서를 먼저 만들어 주세요.', 'warn');
    return;
  }

  const systemPrompt = resolveInquirySystemPrompt(settings);
  if (buttonEl) {
    buttonEl.disabled = true;
    buttonEl.dataset.busy = '1';
    buttonEl.textContent = '다시 만드는 중…';
  }
  showBanner(`#${targetId} 답글을 다시 만드는 중…`, 'info');

  chrome.runtime.sendMessage(
    {
      type: 'REGENERATE_INQUIRY_DRAFT',
      payload: {
        id: targetId,
        apiKey,
        systemPrompt,
        model: CONFIG.GEMINI_MODEL,
        productNo: item.productNo || '',
      },
    },
    async (response) => {
      if (chrome.runtime.lastError || !response?.ok) {
        if (buttonEl) {
          buttonEl.disabled = false;
          buttonEl.dataset.busy = '';
          buttonEl.textContent = '다시 만들기';
        }
        showBanner(
          response?.error || chrome.runtime.lastError?.message || '재생성 실패',
          'warn'
        );
        return;
      }
      const next = response.item;
      draftItems = draftItems.map((row) =>
        String(row.id) === targetId ? replaceReply(row, next) : row
      );
      applyEnabled = false;
      await storageSet({
        [DRAFT_KEY]: { items: draftItems, updatedAt: stampDraft() },
        [APPLY_KEY]: false,
      });
      renderReview();
      const judgment = next?.judgment || response.judgment || '';
      showBanner(
        judgment
          ? `#${targetId} 재생성 완료 · 판정 ${judgment} · 근거 갱신됨`
          : `#${targetId} 재생성 완료 · 근거 갱신됨`,
        'info'
      );
    }
  );
}

async function persistLearnedInquiryGuidelines(items) {
  const learnItems = (items || []).filter((item) => shouldLearnEditedInquiryReply(item));
  if (!learnItems.length) return 0;

  const data = await storageGet(SETTINGS_KEY);
  const settings = data[SETTINGS_KEY] || {};
  const next = upsertUserInquiryGuidelines(settings.inquiryUserGuidelines, learnItems);

  await storageSet({
    [SETTINGS_KEY]: {
      ...settings,
      inquiryUserGuidelines: next,
    },
  });
  return learnItems.length;
}

async function saveDraft(showMessage = false) {
  if (!draftItems.length) return;
  draftItems = collectItemsFromUi();
  const replies = {};
  for (const item of draftItems) {
    replies[item.id] = item.reply || '';
    replies[normalizeId(item.id)] = item.reply || '';
  }

  const updates = {
    [DRAFT_KEY]: { items: draftItems, updatedAt: stampDraft() },
    [STORAGE_KEY]: replies,
  };

  if (applyEnabled) {
    updates[APPLY_KEY] = false;
    applyEnabled = false;
    if (!showMessage) {
      showBanner('답글을 고쳤어요. 다시 「판매자센터에서 직접 올리기」를 눌러 주세요.', 'warn');
    }
  }

  await storageSet(updates);
  const learned = await persistLearnedInquiryGuidelines(draftItems);
  updateReviewStats();
  updateReviewBadge();
  if (showMessage) {
    showBanner(
      learned > 0
        ? `잠깐 저장했어요. 수정·직접 작성 ${learned}건은 다음 비슷한 문의 지침으로도 저장됩니다.`
        : '잠깐 저장했어요.',
      'info'
    );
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

function scheduleSaveDraft() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveDraft(false), 500);
}

async function syncInquiryApplyFromDraft() {
  const data = await storageGet([DRAFT_KEY]);
  const items = data[DRAFT_KEY]?.items || draftItems;
  if (!items.length) return;

  const replies = {};
  for (const item of items) {
    const text = String(item.reply || '').trim();
    if (!text) continue;
    replies[item.id] = text;
    replies[normalizeId(item.id)] = text;
  }
  if (!Object.keys(replies).length) return;

  await storageSet({
    [STORAGE_KEY]: replies,
    [APPLY_KEY]: true,
  });
  applyEnabled = true;
  updateReviewStats();
}

async function onConfirmAll() {
  draftItems = collectItemsFromUi();

  const empty = draftItems.filter((item) => !item.reply?.trim());
  if (empty.length) {
    showBanner(`답글이 비어 있는 항목이 ${empty.length}건 있습니다.`, 'warn');
    return;
  }

  await storageSet({
    [DRAFT_KEY]: { items: draftItems, updatedAt: stampDraft() },
  });
  const learned = await persistLearnedInquiryGuidelines(draftItems);
  await syncInquiryApplyFromDraft();
  updateReviewStats();
  showBanner(
    `${draftItems.length}건 준비됐어요.` +
      (learned > 0 ? ` 수정·직접 작성 ${learned}건은 다음 비슷한 문의 지침으로 저장했습니다.` : '') +
      `\n판매자센터 상품문의에서 [답글] → [확인]을 눌러 등록하세요.`,
    'info'
  );
  if (typeof ssShowFillHowto === 'function') {
    ssShowFillHowto({
      channel: 'inquiry',
      count: draftItems.length,
      hasBulk: false,
      onOpenSeller: () => openOrFocusSellerPage('inquiry'),
    });
  } else {
    openOrFocusSellerPage('inquiry');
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

function updateReviewBanner() {
  if (activeTab !== 'review') return;
  const manualPending = draftItems.filter(
    (i) => i.needsManual && !String(i.reply || '').trim()
  ).length;
  const pickJ = (i) => globalThis.InquiryKnowledgeUi?.pickJudgment?.(i) || '';
  const realtimePending = draftItems.filter(
    (i) => pickJ(i) === 'REALTIME_REQUIRED' && String(i.reply || '').trim()
  ).length;
  const confirmPending = draftItems.filter((i) => {
    if (!String(i.reply || '').trim()) return false;
    const j = pickJ(i);
    if (j === 'REALTIME_REQUIRED') return false;
    return !!i.needsConfirm || j === 'SELLER_CONFIRM';
  }).length;
  if (applyEnabled) {
    showBanner('준비됐어요. 판매자센터에서 [답글]만 누르면 자동으로 채워집니다.', 'info');
  } else if (manualPending > 0) {
    showBanner(
      `직접 작성 ${manualPending}건이 있어요. 빨간 「직접 작성」 카드에 답글을 적어 주세요.`,
      'warn'
    );
  } else if (realtimePending > 0) {
    showBanner(
      `실시간 조회 필요 ${realtimePending}건이 있어요. 보라색 카드의 재고·주문 정보를 확인한 뒤 올려 주세요.`,
      'warn'
    );
  } else if (confirmPending > 0) {
    showBanner(
      `확인 필요 ${confirmPending}건이 있어요. 노란 「확인 필요」 초안을 검토한 뒤 올려 주세요.`,
      'warn'
    );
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
  const data = await storageGet(PARSE_CACHE_KEY);
  const cache = data[PARSE_CACHE_KEY];
  if (!cache) return;
  await storageSet({
    [PARSE_CACHE_KEY]: {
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

  const settingsData = await storageGet(SETTINGS_KEY);
  const settings = settingsData[SETTINGS_KEY] || {};
  const apiKey = settings.apiKey || '';

  if (!(await hasAiCredentialsAsync(apiKey))) {
    showProgress(LOGIN_NEEDED_MESSAGE, true);
    return;
  }

  if (!isInquiryStyleConfigured(settings)) {
    if (typeof showUxToast === 'function') {
      showUxToast({
        title: '먼저 응대 지침을 만들어 주세요',
        body: '사이드 패널의 말투 설정으로 이동했어요. 기존 답변 2건만 고르면 됩니다.',
        actionLabel: '스타일 설정 보기',
        onAction: () => typeof requestStyleSetup === 'function' && requestStyleSetup('inquiry'),
        ms: 10000,
      });
    } else {
      showProgress(
        '응대 지침이 없습니다. 사이드 패널 「상품문의」→ 답변 스타일에서 기존 답글로 지침서를 먼저 만들어 주세요.',
        true
      );
    }
    if (typeof requestStyleSetup === 'function') requestStyleSetup('inquiry');
    return;
  }

  if (useAiProxy()) {
    try {
      const estimatedAiCount = selectedRows.filter((row) => !isLogisticsInquiry(row)).length;
      const check = await ensureReplyGenerationAllowed(estimatedAiCount);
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

  const jobResponse = await getInquiryJobStatus();
  if (jobResponse?.job?.status === 'running' && jobResponse?.isRunning) {
    const job = jobResponse.job;
    showRunningProgress(job.current || 0, job.total || 0, job.currentId || '', job.message || '이미 생성 중입니다.');
    return;
  }

  isGenerating = true;
  updateSelectCounts();
  showRunningProgress(0, selectedRows.length, '', '답글 만들기 시작…');

  const systemPrompt = resolveInquirySystemPrompt(settings);

  chrome.runtime.sendMessage(
    {
      type: 'START_GENERATE_INQUIRIES',
      payload: {
        rows: selectedRows,
        apiKey,
        systemPrompt,
        model: CONFIG.GEMINI_MODEL,
        useReference: true,
        referenceDays: 90,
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
  chrome.runtime.sendMessage({ type: 'STOP_GENERATE_INQUIRIES' }, (response) => {
    if (chrome.runtime.lastError || !response?.ok) {
      els.stopBtn.disabled = false;
      els.stopBtn.textContent = '멈추기';
      showProgress(response?.error || chrome.runtime.lastError?.message || '중지 실패', true);
      return;
    }
    refreshJobStatus();
  });
}

function resetGenProgressUi() {
  els.genProgress.classList.add('hidden');
  els.genProgress.classList.remove('success', 'error', 'stopped');
  els.genStatusText.textContent = '답글 만드는 중';
  els.genCountText.textContent = '0 / 0';
  els.genProgressFill.style.width = '0%';
  els.genSubText.textContent = '';
}

function refreshJobStatus() {
  chrome.runtime.sendMessage({ type: 'GET_INQUIRY_JOB_STATUS' }, async (response) => {
    if (chrome.runtime.lastError) return;
    const job = response?.job;
    const activelyRunning = response?.isRunning;

    if (!job) {
      if (!isGenerating) updateSelectCounts();
      return;
    }

    if (job.status === 'running' && activelyRunning) {
      isGenerating = true;
      showRunningProgress(
        job.current || 0,
        job.total || 0,
        job.currentId || '',
        job.message || '답글 만드는 중...'
      );
      els.generateBtn.textContent = `생성 중 (${job.current || 0}/${job.total || '?'})`;
      els.generateBtn.disabled = true;
      els.stopBtn.hidden = false;
      els.stopBtn.disabled = false;
      return;
    }

    if (job.status === 'running' && !activelyRunning) {
      isGenerating = false;
      updateSelectCounts();
      if (job.finishedAt !== lastHandledFinishedAt) {
        lastHandledFinishedAt = job.finishedAt;
        showProgress(job.message || '생성 작업이 중단되었습니다. 다시 시도해 주세요.', true);
      }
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
          await syncInquiryApplyFromDraft();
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
          if (success > 0 || (job.manual ?? 0) > 0) {
            await loadDraftAndRender();
            await syncInquiryApplyFromDraft();
            switchTab('review');
          }
          return;
        }

        if (success === 0 && failed > 0 && (job.manual ?? 0) === 0) {
          showProgress(job.message || job.lastError || '답글 만들기에 실패했어요.', true);
          return;
        }

        showDoneProgress(job);
        if (typeof showUxToast === 'function') {
          showUxToast({
            title: `답글 ${success}건 완성`,
            body: '내용을 확인한 뒤 「판매자센터에서 직접 올리기」를 누르면, [답글] → [확인]으로 올리는 방법을 보여 드려요.',
            actionLabel: '검토하기',
            onAction: () => switchTab('review'),
            ms: 7000,
          });
        }
        await loadDraftAndRender();
        await syncInquiryApplyFromDraft();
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
  if (changes[PARSE_CACHE_KEY]) loadData();
  const draftChange = changes[DRAFT_KEY];
  const ownDraftWrite = draftChange && ownDraftStamps.has(draftChange.newValue?.updatedAt);
  // 내가 저장한 것이면 화면이 이미 최신이다. 다시 읽으면 그새 고친 글이 옛 글로 돌아간다
  if (!ownDraftWrite && (draftChange || changes[APPLY_KEY])) {
    if (isEditingReply()) draftReloadPending = true;
    else loadDraftAndRender();
  }
  if (changes[PROGRESS_KEY]) refreshJobStatus();
  if (changes[AUTH_STORAGE_KEY]) syncReplyUsageFromStorage();
  if (changes[SETTINGS_KEY]) {
    const settings = changes[SETTINGS_KEY].newValue || {};
    updateInquiryStyleLabel(settings);
  }
}

function showRunningProgress(current, total, currentId, message) {
  els.genProgress.classList.remove('hidden', 'success', 'error', 'stopped');
  els.genStatusText.textContent = '답글 만드는 중';
  els.genCountText.textContent = `${current} / ${total}`;
  els.genProgressFill.style.width = `${total > 0 ? Math.round((current / total) * 100) : 0}%`;
  els.genSubText.textContent = currentId ? `문의번호 ${currentId} 처리 중...` : message;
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
  const manual = job.manual ?? 0;
  const confirm = job.confirm ?? 0;
  const total = job.total ?? 0;
  const aiCount = Math.max(0, success - manual);

  els.genProgress.classList.remove('hidden', 'error', 'stopped');
  els.genProgress.classList.add(manual > 0 || confirm > 0 ? 'error' : 'success');
  els.genStatusText.textContent =
    manual > 0 ? '직접 작성 필요' : confirm > 0 ? '일부 확인 필요' : '생성 완료';
  els.genCountText.textContent = `${success} / ${total}`;
  els.genProgressFill.style.width = '100%';
  const parts = [`AI ${aiCount}건`];
  if (manual > 0) parts.push(`직접 작성 ${manual}건`);
  if (confirm > 0) parts.push(`확인 필요 ${confirm}건`);
  if (failed > 0) parts.push(`실패 ${failed}건`);
  els.genSubText.textContent = `${parts.join(' · ')} · 검토 탭에서 확인하세요`;
}

function showStoppedProgress(job) {
  els.genProgress.classList.remove('hidden', 'error', 'success');
  els.genProgress.classList.add('stopped');
  els.genStatusText.textContent = '멈추기됨';
  els.genCountText.textContent = `${job.success ?? 0} / ${job.total ?? 0}`;
  const manual = job.manual ?? 0;
  const confirm = job.confirm ?? 0;
  const aiCount = Math.max(0, (job.success ?? 0) - manual);
  const parts = [`AI ${aiCount}건`];
  if (manual > 0) parts.push(`직접 작성 ${manual}건`);
  if (confirm > 0) parts.push(`확인 필요 ${confirm}건`);
  els.genSubText.textContent = `${parts.join(' · ')} — 검토 탭에서 확인하세요`;
}

function showProgress(message, isError = false) {
  els.genProgress.classList.remove('hidden', 'success', 'error', 'stopped');
  els.genProgress.classList.add(isError ? 'error' : 'success');
  els.genStatusText.textContent = isError ? '오류' : '알림';
  els.genCountText.textContent = '';
  els.genProgressFill.style.width = isError ? '0%' : '100%';
  els.genSubText.textContent = message;
}

function getInquiryJobStatus() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: 'GET_INQUIRY_JOB_STATUS' }, (response) => {
      if (chrome.runtime.lastError) resolve(null);
      else resolve(response);
    });
  });
}

function resolveInquirySystemPrompt(settings = {}) {
  const saved = String(settings.inquirySystemPrompt || '').trim();
  if (saved && !isLegacyBuiltinPrompt(saved)) return saved;

  const presetId = settings.inquiryTonePresetId || '';
  if (presetId === CUSTOM_PRESET_ID) return '';

  const customPresets = settings.inquiryCustomPresets || [];
  const preset = findInquiryPreset(presetId, customPresets);
  if (preset?.prompt && !isLegacyBuiltinPrompt(preset.prompt)) return preset.prompt;

  return '';
}

function getInquiryStyleLabel(settings = {}) {
  const presetId = settings.inquiryTonePresetId || '';
  if (presetId === CUSTOM_PRESET_ID) {
    return String(settings.inquirySystemPrompt || '').trim() ? '직접 입력' : '지침 미설정';
  }
  if (presetId === INQUIRY_LEARNED_PRESET_ID) return '내 스타일 (학습)';

  const preset = findInquiryPreset(presetId, settings.inquiryCustomPresets || []);
  return preset?.name || '지침 미설정';
}

function isInquiryStyleConfigured(settings = {}) {
  return !!resolveInquirySystemPrompt(settings);
}

function getInquiryStyleHint(settings = {}) {
  if (isInquiryStyleConfigured(settings)) return '';
  return '사이드 패널에서 응대 지침서를 먼저 만들어 주세요';
}

function updateInquiryStyleLabel(settings = {}) {
  if (!els.inquiryStyleLabel) return;
  els.inquiryStyleLabel.textContent = getInquiryStyleLabel(settings);
  if (els.inquiryStyleHint) {
    const hint = getInquiryStyleHint(settings);
    els.inquiryStyleHint.textContent = hint;
    els.inquiryStyleHint.hidden = !hint;
  }
  if (els.inquiryStyleRow) {
    els.inquiryStyleRow.classList.toggle('is-ready', isInquiryStyleConfigured(settings));
  }
}

function getJobStatus() {
  return getInquiryJobStatus().then((response) => response?.job || null);
}

function sendRuntimeMessage(message) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, (response) => {
      if (chrome.runtime.lastError) {
        const raw = chrome.runtime.lastError.message || '';
        if (/message port closed/i.test(raw)) {
          reject(
            new Error(
              '확장 프로그램과 판매자센터 탭 연결이 끊어졌습니다.\n' +
                'chrome://extensions 에서 확장 새로고침 → 상품문의 페이지 F5 후 다시 시도하세요.'
            )
          );
          return;
        }
        reject(new Error(raw));
        return;
      }
      if (!response?.ok) {
        reject(new Error(response?.error || '요청 실패'));
        return;
      }
      resolve(response);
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
