const els = {
  daysSelect: document.getElementById('daysSelect'),
  reloadBtn: document.getElementById('reloadBtn'),
  searchInput: document.getElementById('searchInput'),
  selectAllBtn: document.getElementById('selectAllBtn'),
  clearBtn: document.getElementById('clearBtn'),
  banner: document.getElementById('banner'),
  list: document.getElementById('list'),
  totalCount: document.getElementById('totalCount'),
  readableCount: document.getElementById('readableCount'),
  selectedCount: document.getElementById('selectedCount'),
  footerCount: document.getElementById('footerCount'),
  analyzeBtn: document.getElementById('analyzeBtn'),
  progressPanel: document.getElementById('progressPanel'),
  progressFill: document.getElementById('progressFill'),
  progressLabel: document.getElementById('progressLabel'),
  progressPct: document.getElementById('progressPct'),
  stepList: document.getElementById('stepList'),
  stepAnalyze: document.getElementById('stepAnalyze'),
  stepDone: document.getElementById('stepDone'),
  autoCreateBtn: document.getElementById('autoCreateBtn'),
  autoProgressHost: document.getElementById('autoProgressHost'),
};

let catalog = [];
let selectedIds = new Set();
let filterText = '';
let isLoading = false;
let isAnalyzing = false;
let isAutoCreating = false;
let analyzeTick = null;
let analyzePct = 70;

init();

async function init() {
  // 답변이 드문 스토어가 많아 1주일로는 거의 안 나온다
  renderLookupDayOptions(els.daysSelect, { includeLong: true, selected: 90 });

  els.reloadBtn.addEventListener('click', loadCatalog);
  els.daysSelect.addEventListener('change', loadCatalog);
  els.searchInput.addEventListener('input', () => {
    filterText = els.searchInput.value.trim().toLowerCase();
    renderList();
  });
  els.selectAllBtn.addEventListener('click', selectAllReadable);
  els.clearBtn.addEventListener('click', clearSelection);
  els.analyzeBtn.addEventListener('click', onAnalyzeSelected);
  els.autoCreateBtn?.addEventListener('click', onAutoCreate);
  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === 'INQUIRY_CATALOG_PROGRESS_UI') {
      applyCatalogProgress(message.payload || {});
    }
  });

  if (typeof showUxToast === 'function') {
    showUxToast({
      title: '이 화면은 응대 지침만 만들어요',
      body: '「자동으로 만들기」를 누르면 예전 문의 답변을 알아서 골라 만들어요. 직접 고르고 싶으면 아래에서 답변 목록을 불러오세요.',
      actionLabel: '자동으로 만들기',
      onAction: () => els.autoCreateBtn?.click(),
      hintId: 'inquiry-style-pick-why',
      ms: 12000,
    });
  }
}

function setProgress(percent, label, stage) {
  const pct = Math.max(0, Math.min(100, Math.round(percent)));
  if (els.progressPanel) els.progressPanel.classList.add('visible');
  if (els.progressFill) els.progressFill.style.width = `${pct}%`;
  if (els.progressPct) els.progressPct.textContent = `${pct}%`;
  if (els.progressLabel && label) els.progressLabel.textContent = label;
  const order = ['list', 'analyze', 'done'];
  const stageIdx = order.indexOf(stage);
  const mark = (el, name) => {
    if (!el) return;
    const idx = order.indexOf(name);
    el.classList.toggle('active', stage === name);
    el.classList.toggle('done', stageIdx > idx || (stage === 'done' && name === 'done'));
  };
  mark(els.stepList, 'list');
  mark(els.stepAnalyze, 'analyze');
  mark(els.stepDone, 'done');
}

function hideProgress() {
  if (els.progressPanel) els.progressPanel.classList.remove('visible');
}

function applyCatalogProgress(payload) {
  const stage = payload.stage || 'list';
  const current = Number(payload.current) || 0;
  const total = Math.max(1, Number(payload.total) || 1);
  if (stage === 'list') {
    const pct = 5 + (current / total) * 35;
    setProgress(pct, payload.label || `문의 목록 검색 중 ${current}/${total}`, 'list');
    return;
  }
  if (stage === 'enrich') {
    const pct = 40 + (current / total) * 30;
    setProgress(pct, payload.label || `답변 본문 읽는 중 ${current}/${total}`, 'list');
  }
}

function startAnalyzeProgress(count) {
  stopAnalyzeProgress();
  analyzePct = 70;
  setProgress(analyzePct, `${count}건 답변으로 지침서 작성 중...`, 'analyze');
  analyzeTick = setInterval(() => {
    if (analyzePct < 94) analyzePct += 1;
    setProgress(analyzePct, `${count}건 답변으로 지침서 작성 중...`, 'analyze');
  }, 800);
}

function stopAnalyzeProgress() {
  if (analyzeTick) {
    clearInterval(analyzeTick);
    analyzeTick = null;
  }
}

function getAnswerText(item) {
  return String(item.answer || item.reply || '').trim();
}

function hasReadableAnswer(item) {
  return !!item.hasAnswer && getAnswerText(item).length >= 8;
}

async function loadCatalog() {
  if (isLoading) return;
  isLoading = true;
  els.reloadBtn.disabled = true;
  els.reloadBtn.textContent = '불러오는 중...';
  setBanner('판매자센터에서 답변 완료 상품문의를 불러오는 중...', 'info');
  setProgress(4, '판매자센터 연결 중...', 'list');

  const days = clampLookupDays(els.daysSelect.value, { min: 0, max: 365, fallback: 7 });

  try {
    const response = await sendRuntimeMessage({
      type: 'FETCH_INQUIRY_REPLY_CATALOG_JOB',
      payload: { days, maxItems: 100 },
    });

    catalog = (response.catalog || []).map((item) => ({
      ...item,
      id: String(item.id),
      hasAnswer: hasReadableAnswer(item) || !!getAnswerText(item),
    }));
    selectedIds.clear();

    const readable = catalog.filter((item) => hasReadableAnswer(item));

    setBanner(
      `답변 완료 ${catalog.length}건 · 분석 가능 ${readable.length}건 (${formatLookupDaysLabel(days)})\n` +
        (readable.length
          ? '원하는 답변 2개 이상을 고른 뒤, 아래 [지침서 만들기]를 누르세요.'
          : `${formatLookupDaysLabel(days)} 내 답변 완료 문의가 없습니다.\n상품문의 페이지에서 답변 완료 목록을 연 뒤 다시 시도하세요.`),
      readable.length ? 'success' : 'warn'
    );
    renderList();
    if (readable.length) {
      setProgress(100, '목록 불러오기 완료 · 답변을 선택해 주세요', 'list');
    } else {
      hideProgress();
    }
  } catch (err) {
    catalog = [];
    selectedIds.clear();
    renderList();
    setBanner(formatFetchError(err.message), 'error');
    hideProgress();
  } finally {
    isLoading = false;
    els.reloadBtn.disabled = false;
    els.reloadBtn.textContent = '답글 목록 불러오기';
  }
}

function renderList() {
  const rows = getFilteredRows();
  els.totalCount.textContent = String(catalog.length);
  els.readableCount.textContent = String(catalog.filter((item) => hasReadableAnswer(item)).length);
  updateCounts();

  if (!catalog.length) {
    els.list.innerHTML =
      '<div class="empty">답글 목록이 없습니다.<br>[답글 목록 불러오기]를 눌러 주세요.</div>';
    return;
  }

  if (!rows.length) {
    els.list.innerHTML = '<div class="empty">검색 결과가 없습니다.</div>';
    return;
  }

  els.list.innerHTML = rows
    .map((item) => {
      const selected = selectedIds.has(item.id);
      const disabled = !hasReadableAnswer(item);
      const question = item.question || item.content || '';
      const answer = getAnswerText(item);
      return `
        <article class="card ${selected ? 'selected' : ''} ${disabled ? 'disabled' : ''}" data-id="${escapeHtml(item.id)}">
          <input type="checkbox" class="card-check" data-id="${escapeHtml(item.id)}" ${selected ? 'checked' : ''} ${disabled ? 'disabled' : ''} />
          <div class="card-body">
            <div class="card-top">
              <div class="card-id">#${escapeHtml(item.id)}</div>
            </div>
            ${item.product ? `<div class="product">${escapeHtml(item.product)}</div>` : ''}
            <div class="q-label">고객 문의</div>
            <div class="q-text">${escapeHtml(question)}</div>
            <div class="reply-label">판매자 답변</div>
            <div class="reply-text">${escapeHtml(disabled ? '답변 본문을 사용할 수 없습니다.' : answer)}</div>
          </div>
        </article>`;
    })
    .join('');

  els.list.querySelectorAll('.card:not(.disabled)').forEach((card) => {
    card.addEventListener('click', (event) => {
      if (event.target.classList.contains('card-check')) return;
      toggleId(card.dataset.id);
    });
  });

  els.list.querySelectorAll('.card-check:not(:disabled)').forEach((cb) => {
    cb.addEventListener('click', (event) => event.stopPropagation());
    cb.addEventListener('change', () => toggleId(cb.dataset.id, cb.checked));
  });
}

function getFilteredRows() {
  if (!filterText) return catalog;
  return catalog.filter((item) => {
    const hay = `${getAnswerText(item)} ${item.question || item.content || ''} ${item.product || ''} ${item.id}`.toLowerCase();
    return hay.includes(filterText);
  });
}

function toggleId(id, forceChecked) {
  const item = catalog.find((row) => row.id === id);
  if (!hasReadableAnswer(item)) return;

  if (forceChecked === true) selectedIds.add(id);
  else if (forceChecked === false) selectedIds.delete(id);
  else if (selectedIds.has(id)) selectedIds.delete(id);
  else selectedIds.add(id);

  renderList();
}

function selectAllReadable() {
  getFilteredRows()
    .filter((item) => hasReadableAnswer(item))
    .forEach((item) => selectedIds.add(item.id));
  renderList();
}

function clearSelection() {
  selectedIds.clear();
  renderList();
}

function updateCounts() {
  const selectedReadable = catalog.filter((item) => selectedIds.has(item.id) && hasReadableAnswer(item));
  const uniqueCount = normalizeSamples(selectedReadable.map((item) => getAnswerText(item))).length;
  els.selectedCount.textContent = String(selectedReadable.length);
  els.footerCount.textContent =
    uniqueCount < selectedReadable.length
      ? `${selectedReadable.length}개 선택 · 고유 ${uniqueCount}개`
      : `${selectedReadable.length}개 선택`;
  els.analyzeBtn.disabled = isAnalyzing || isAutoCreating || uniqueCount < 2;
  els.analyzeBtn.textContent = isAnalyzing
    ? '지침서 만드는 중...'
    : `선택한 ${selectedReadable.length}개로 지침서 만들기`;
}

async function onAnalyzeSelected() {
  if (isAnalyzing) return;

  const selected = catalog.filter((item) => selectedIds.has(item.id) && hasReadableAnswer(item));
  const pairs = selected.map((item) => ({
    question: item.question || item.content || '',
    answer: getAnswerText(item),
    productNo: item.productNo || '',
    productName: item.product || item.productName || '',
  }));
  const samples = normalizeSamples(pairs.map((item) => item.answer));
  if (samples.length < 2 && pairs.length < 2) {
    setBanner(
      selected.length >= 2
        ? '선택한 답글 내용이 너무 비슷합니다. 표현이 다른 답글을 2개 이상 골라 주세요.'
        : '답변 본문이 있는 항목을 2개 이상 선택해 주세요.',
      'warn'
    );
    return;
  }

  const settings = (await storageGet([CONFIG.SETTINGS_KEY]))[CONFIG.SETTINGS_KEY] || {};
  const apiKey = settings.apiKey || '';
  if (!(await hasAiCredentialsAsync(apiKey))) {
    setBanner('AI 연결이 필요해요.\n[계정]에서 로그인하거나 API 키를 확인해 주세요.', 'warn');
    return;
  }

  isAnalyzing = true;
  updateCounts();
  setBanner(`불러온 ${pairs.length}건 문의/답변으로 응대 지침서를 만드는 중...`, 'info');
  startAnalyzeProgress(pairs.length);

  try {
    const response = await sendRuntimeMessage({
      type: 'ANALYZE_TONE_SAMPLES_JOB',
      payload: {
        apiKey,
        samples,
        pairs,
        model: CONFIG.GEMINI_MODEL,
        context: 'inquiry',
        skipPersist: true,
      },
    });

    stopAnalyzeProgress();
    setProgress(100, `지침서 작성 완료 · ${response.sampleCount || pairs.length}건 · 확인 대기`, 'done');
    await applyInquiryAnalysis(samples, pairs.length, response, {
      source: 'seller-pick',
      sourceLabel: `판매자센터 문의 지침서 (${pairs.length}건)`,
      showProgress: true,
    });
  } catch (err) {
    setBanner(`분석 오류: ${err.message}`, 'error');
    stopAnalyzeProgress();
    hideProgress();
  } finally {
    isAnalyzing = false;
    updateCounts();
  }
}

/**
 * 분석 결과를 "만든 말투 확인" 창으로 보여 주고, 저장을 고르면 적용한다.
 * 이미 지침이 있어도 덮어쓰기 전에 물어본다. 저장했으면 true.
 */
async function applyInquiryAnalysis(samples, pairCount, response, { source, sourceLabel, showProgress }) {
  const count = response.sampleCount || pairCount;
  const sampleText = samples.join('\n\n---\n\n');
  const analyzedFingerprint = samples.map((s) => s.slice(0, 120)).join('\n---\n');
  const existing = (await storageGet([CONFIG.SETTINGS_KEY]))[CONFIG.SETTINGS_KEY] || {};
  const flowPatch = {
    inquirySampleReplies: sampleText,
    inquirySampleFlow: {
      ...(existing.inquirySampleFlow || {}),
      source,
      sourceLabel,
      loadedAt: Date.now(),
      loadedCount: samples.length,
      analyzedAt: Date.now(),
      analyzedCount: count,
      analyzedFingerprint,
      fetching: false,
      analyzing: false,
      lastError: '',
    },
  };

  const confirm = await confirmAndApplyLearnedStyle(existing, 'inquiry', response, flowPatch);
  if (!confirm.applied) {
    if (showProgress) setProgress(100, '지침서는 만들었지만 적용하지 않았습니다.', 'done');
    setBanner(
      confirm.choice === 'keep'
        ? '분석은 완료했지만 기존 응대 지침을 그대로 두었어요.'
        : '새 응대 지침 적용을 취소했어요.',
      'warn'
    );
    return false;
  }

  await storageSet({ [CONFIG.SETTINGS_KEY]: confirm.patch });

  if (confirm.cleared) {
    if (showProgress) setProgress(100, '지침을 모두 지웠습니다.', 'done');
    setBanner('지침을 모두 지웠습니다. 답글 만들기 전에 다시 만들면 됩니다.', 'warn');
    return false;
  }

  if (showProgress) setProgress(100, `지침서 저장 완료 · ${count}건 반영`, 'done');
  setBanner(`✓ 응대 지침서를 저장했어요 · 실제 답변 ${count}건을 반영했어요.`, 'success');
  if (typeof showUxGuide === 'function') {
    showUxGuide({
      title: '응대 지침서가 저장됐어요',
      body: '이제 이 지침으로 문의 답글 초안을 만들 수 있어요. 배송비·사양 같은 정보는 「상품·정책 정보」에 적어 두면 더 정확해요.',
      actionLabel: '이 지침으로 답글 만들러 가기',
      tone: 'ok',
      onAction: () => typeof openWorkAfterStyle === 'function' && openWorkAfterStyle('inquiry'),
    });
  }
  return true;
}

/* ---------- 자동으로 만들기: 최근 문의부터 거슬러 올라가며 답변 15개까지 알아서 골라 분석 ---------- */
function setAutoBusy(busy) {
  isAutoCreating = busy;
  document.body.classList.toggle('auto-creating', busy);
  if (els.autoCreateBtn) {
    els.autoCreateBtn.disabled = busy;
    els.autoCreateBtn.textContent = busy ? '만드는 중…' : '자동으로 만들기';
  }
  els.reloadBtn.disabled = busy || isLoading;
  updateCounts();
}

async function onAutoCreate() {
  if (isAutoCreating || isAnalyzing) return;

  const settings = (await storageGet([CONFIG.SETTINGS_KEY]))[CONFIG.SETTINGS_KEY] || {};
  const apiKey = settings.apiKey || '';
  if (!(await hasAiCredentialsAsync(apiKey))) {
    setBanner('AI 연결이 필요해요.\n[계정]에서 로그인하거나 API 키를 확인해 주세요.', 'warn');
    return;
  }

  setAutoBusy(true);
  const progress =
    typeof createAutoToneProgress === 'function' && els.autoProgressHost
      ? createAutoToneProgress(els.autoProgressHost, {
          itemNoun: '답변',
          analyzeLabel: '지침 분석',
          tips: [
            '최근 문의부터 거슬러 올라가며 예전 답변을 찾고 있어요',
            '질문마다 어떻게 답했는지 응대 방식을 살펴보고 있어요',
            '인사, 사과, 안내 문장의 습관도 같이 배워요',
            '끝나면 만든 지침을 보여 드릴게요',
          ],
        })
      : null;
  setBanner('판매자센터에서 예전 문의 답변을 찾고 있어요…', 'info');

  // 찾기가 끝나면(답변 수가 저장되면) 2단계로 넘긴다
  const onStorage = (changes, area) => {
    if (area !== 'local' || !changes[CONFIG.SETTINGS_KEY]) return;
    const flow = changes[CONFIG.SETTINGS_KEY].newValue?.inquirySampleFlow || {};
    if (!flow.fetching && Number(flow.loadedCount) > 0) progress?.setPhase(2, Number(flow.loadedCount));
  };
  chrome.storage.onChanged.addListener(onStorage);

  try {
    const response = await sendRuntimeMessage({
      type: 'AUTO_INQUIRY_TONE_FROM_SELLER_JOB',
      payload: { days: 730, apiKey, model: CONFIG.GEMINI_MODEL, skipPersist: true },
    });
    const pairs = Array.isArray(response.pairs) ? response.pairs : [];
    const samples = pairs.map((p) => p.answer);
    progress?.finish('다 됐어요! 만든 지침을 확인해 주세요');
    await new Promise((resolve) => setTimeout(resolve, 700));
    progress?.destroy();
    const count = response.sampleCount || pairs.length;
    await applyInquiryAnalysis(samples, pairs.length, response, {
      source: 'seller-auto',
      sourceLabel: `최근 답변 자동 (${count}개)`,
    });
  } catch (err) {
    progress?.destroy();
    const msg = String(err?.message || err);
    if (/말투에 쓸 예전 답|2개 미만|2건 미만/.test(msg)) {
      setBanner(`${msg.split(/\r?\n/)[0]}\n아래에서 직접 고르거나, 사이드 패널 「말투 설정」에서 직접 지침을 써서 만들 수 있어요.`, 'warn');
    } else {
      setBanner(formatFetchError(msg), 'error');
    }
  } finally {
    chrome.storage.onChanged.removeListener(onStorage);
    setAutoBusy(false);
  }
}

function setBanner(message, variant) {
  els.banner.textContent = message;
  els.banner.className = `banner ${variant || 'info'}`;
}

function formatFetchError(message) {
  const msg = String(message || '가져오기 실패');
  if (/Cannot access contents of the page|must request permission|사이트 액세스|접근 권한/i.test(msg)) {
    return (
      '판매자센터 페이지 접근 권한이 없습니다.\n\n' +
      '1. chrome://extensions → 이 확장 [세부정보]\n' +
      '2. [사이트 액세스]를 sell.smartstore.naver.com 허용 (클릭 시에만 X)\n' +
      '3. 상품문의 탭 F5 후 다시 시도'
    );
  }
  if (/Receiving end does not exist|Could not establish connection|message port closed/i.test(msg)) {
    return (
      '판매자센터 페이지와 연결되지 않았습니다.\n\n' +
      '1. [상품문의] 페이지(sell.smartstore.naver.com)에서 F5\n' +
      '2. chrome://extensions 에서 확장 프로그램 [새로고침]\n' +
      '3. 다시 시도'
    );
  }
  return msg;
}

function sendRuntimeMessage(message) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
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

function storageGet(keys) {
  return new Promise((resolve) => chrome.storage.local.get(keys, resolve));
}

function storageSet(data) {
  return new Promise((resolve) => chrome.storage.local.set(data, resolve));
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
