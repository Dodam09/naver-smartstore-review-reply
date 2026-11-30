const MAX_SEARCH_WINDOW_DAYS = 90;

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
  autoCreateBtn: document.getElementById('autoCreateBtn'),
  autoProgressHost: document.getElementById('autoProgressHost'),
};

let catalog = [];
let selectedIds = new Set();
let filterText = '';
let isLoading = false;
let isAnalyzing = false;
let isAutoCreating = false;
const AUTO_TONE_DAYS = 730; // 자동으로 만들기: 최대 2년까지 거슬러 올라가며 찾는다

init();

async function init() {
  renderLookupDayOptions(els.daysSelect, {
    includeLong: true,
    // 답글이 드문 스토어가 많아 1주일로는 거의 안 나온다. 최근부터 찾다가 충분하면 멈추니 넓게 시작
    selected: 365,
    extra: [
      { value: 180, label: '6개월' },
      { value: 365, label: '1년' },
      { value: 730, label: '최대 2년' },
    ],
  });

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

  if (typeof showUxToast === 'function') {
    showUxToast({
      title: '이 화면은 말투 만드는 곳이에요',
      body: '「자동으로 만들기」를 누르면 예전 답글을 알아서 골라 만들어요. 직접 고르고 싶으면 아래에서 답글 목록을 불러오세요.',
      actionLabel: '자동으로 만들기',
      onAction: () => els.autoCreateBtn?.click(),
      hintId: 'style-pick-why',
      ms: 12000,
    });
  }
}

async function loadCatalog() {
  if (isLoading) return;
  isLoading = true;
  els.reloadBtn.disabled = true;
  els.reloadBtn.textContent = '불러오는 중...';
  setBanner('답글 등록 리뷰 검색 후, 답글 본문을 불러오는 중...', 'info');

  const days = clampLookupDays(els.daysSelect.value, { min: 0, max: 730, fallback: 7 });

  try {
    const response = await sendRuntimeMessage({
      type: 'FETCH_SELLER_REPLY_CATALOG_JOB',
      payload: { days, maxItems: 100 },
    });

    catalog = response.catalog || [];
    selectedIds.clear();

    const readable = catalog.filter((item) => item.hasBody);

    const searchedDays = response.searchedDays || days;
    const rangeNote =
      searchedDays > MAX_SEARCH_WINDOW_DAYS
        ? `최근 ${formatSearchRange(searchedDays)} · 90일씩 나눠 검색`
        : formatSearchRange(searchedDays);

    setBanner(
      `답글 등록 ${catalog.length}건 · 본문 ${response.withBodyCount || readable.length}건 (${rangeNote})\n` +
        (readable.length
          ? '원하는 답글 2개 이상을 고른 뒤 [선택한 답글로 스타일 분석]을 누르세요.'
          : '목록 search에는 답글 본문이 없어 상세 API로도 읽지 못했습니다.\n판매자센터 [리뷰 관리]에서 리뷰 1건을 클릭한 뒤 다시 시도해 주세요.'),
      readable.length ? 'success' : 'warn'
    );
    renderList();
  } catch (err) {
    catalog = [];
    selectedIds.clear();
    renderList();
    setBanner(formatFetchError(err.message), 'error');
  } finally {
    isLoading = false;
    els.reloadBtn.disabled = false;
    els.reloadBtn.textContent = '답글 목록 불러오기';
  }
}

function renderList() {
  const rows = getFilteredRows();
  els.totalCount.textContent = String(catalog.length);
  els.readableCount.textContent = String(catalog.filter((item) => item.hasBody).length);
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
      const disabled = !item.hasBody;
      return `
        <article class="card ${selected ? 'selected' : ''} ${disabled ? 'disabled' : ''}" data-id="${escapeHtml(item.id)}">
          <input type="checkbox" class="card-check" data-id="${escapeHtml(item.id)}" ${selected ? 'checked' : ''} ${disabled ? 'disabled' : ''} />
          <div class="card-body">
            <div class="card-top">
              <div class="card-id">#${escapeHtml(item.id)}</div>
              <div class="badges">
                ${item.reviewScore ? `<span class="badge rating">★ ${escapeHtml(item.reviewScore)}</span>` : ''}
                ${disabled ? '<span class="badge missing">본문 없음</span>' : ''}
              </div>
            </div>
            ${item.productName ? `<div class="product">${escapeHtml(item.productName)}</div>` : ''}
            <div class="reply-label">판매자 답글</div>
            <div class="reply-text ${
              item.hasBody ? '' : 'missing'
            }">${escapeHtml(
              item.hasBody
                ? item.comment
                : '답글 본문을 불러오지 못했습니다. 판매자센터에서 리뷰 1건을 클릭한 뒤 다시 [답글 목록 불러오기]를 눌러 주세요.'
            )}</div>
            ${item.reviewPreview ? `<div class="review-preview"><span class="review-label">고객 리뷰</span>${escapeHtml(item.reviewPreview)}</div>` : ''}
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
    const hay = `${item.comment} ${item.productName} ${item.reviewPreview} ${item.id}`.toLowerCase();
    return hay.includes(filterText);
  });
}

function toggleId(id, forceChecked) {
  const item = catalog.find((row) => row.id === id);
  if (!item?.hasBody) return;

  if (forceChecked === true) selectedIds.add(id);
  else if (forceChecked === false) selectedIds.delete(id);
  else if (selectedIds.has(id)) selectedIds.delete(id);
  else selectedIds.add(id);

  renderList();
}

function selectAllReadable() {
  getFilteredRows()
    .filter((item) => item.hasBody)
    .forEach((item) => selectedIds.add(item.id));
  renderList();
}

function clearSelection() {
  selectedIds.clear();
  renderList();
}

function updateCounts() {
  const selectedReadable = catalog.filter((item) => selectedIds.has(item.id) && item.hasBody);
  const uniqueCount = normalizeSamples(selectedReadable.map((item) => item.comment)).length;
  els.selectedCount.textContent = String(selectedReadable.length);
  els.footerCount.textContent =
    uniqueCount < selectedReadable.length
      ? `${selectedReadable.length}개 선택 · 고유 ${uniqueCount}개 (2개 이상 필요)`
      : `${selectedReadable.length}개 선택 · 2개 이상 필요`;
  els.analyzeBtn.disabled = isAnalyzing || isAutoCreating || uniqueCount < 2;
  els.analyzeBtn.textContent = isAnalyzing
    ? '분석 중...'
    : `선택한 ${uniqueCount}개로 말투 만들기`;
}

async function onAnalyzeSelected() {
  if (isAnalyzing) return;

  const selected = catalog.filter((item) => selectedIds.has(item.id) && item.hasBody);
  const samples = normalizeSamples(selected.map((item) => item.comment));
  if (samples.length < 2) {
    setBanner(
      selected.length >= 2
        ? '선택한 답글 내용이 너무 비슷합니다. 뒷부분·표현이 다른 답글을 2개 이상 골라 주세요.'
        : '답글 본문이 있는 항목을 2개 이상 선택해 주세요.',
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
  setBanner(`선택한 ${samples.length}개 답글 스타일을 분석하는 중...`, 'info');

  try {
    const response = await sendRuntimeMessage({
      type: 'ANALYZE_TONE_SAMPLES_JOB',
      payload: {
        apiKey,
        samples,
        model: CONFIG.GEMINI_MODEL,
        context: 'review',
        skipPersist: true,
      },
    });

    await applyAnalyzedStyle(samples, response, {
      source: 'seller-pick',
      sourceLabel: `판매자센터 선택 (${samples.length}개)`,
      doneLabel: `선택 ${response.sampleCount || samples.length}개로`,
    });
  } catch (err) {
    setBanner(`분석 오류: ${err.message}`, 'error');
  } finally {
    isAnalyzing = false;
    updateCounts();
  }
}

/**
 * 분석 결과를 "만든 말투 확인" 창으로 보여 주고, 저장을 고르면 적용한다.
 * 이미 말투가 있어도 덮어쓰기 전에 물어본다. 저장했으면 true.
 */
async function applyAnalyzedStyle(samples, response, { source, sourceLabel, doneLabel }) {
  const sampleText = samples.join('\n\n---\n\n');
  const analyzedFingerprint = samples.map((s) => s.slice(0, 120)).join('\n---\n');
  const existing = (await storageGet([CONFIG.SETTINGS_KEY]))[CONFIG.SETTINGS_KEY] || {};
  const flowPatch = {
    sampleReplies: sampleText,
    sampleFlow: {
      ...(existing.sampleFlow || {}),
      source,
      sourceLabel,
      loadedAt: Date.now(),
      loadedCount: samples.length,
      analyzedAt: Date.now(),
      analyzedCount: response.sampleCount || samples.length,
      analyzedFingerprint,
      fetching: false,
      analyzing: false,
      lastError: '',
    },
  };

  const confirm = await confirmAndApplyLearnedStyle(existing, 'review', response, flowPatch);
  if (!confirm.applied) {
    setBanner(
      confirm.choice === 'keep'
        ? '분석은 완료했지만 기존 말투를 그대로 두었어요.'
        : '새 말투 적용을 취소했어요.',
      'warn'
    );
    return false;
  }

  await storageSet({ [CONFIG.SETTINGS_KEY]: confirm.patch });

  if (confirm.cleared) {
    setBanner('지침을 모두 지웠습니다. 답글 만들기 전에 다시 만들면 됩니다.', 'warn');
    return false;
  }

  setBanner(`✓ ${doneLabel} 「내 말투」를 저장했어요.`, 'success');
  if (typeof showUxGuide === 'function') {
    showUxGuide({
      title: '말투 지침이 저장됐어요',
      body: '이제 이 지침으로 리뷰 답글 초안을 만들 수 있어요.',
      actionLabel: '이 지침으로 답글 만들러 가기',
      tone: 'ok',
      onAction: () => typeof openWorkAfterStyle === 'function' && openWorkAfterStyle('review'),
    });
  }
  return true;
}

/* ---------- 자동으로 만들기: 최근 답글부터 거슬러 올라가며 15개까지 알아서 골라 분석 ---------- */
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
      ? createAutoToneProgress(els.autoProgressHost)
      : null;
  setBanner('판매자센터에서 예전 답글을 찾고 있어요…', 'info');

  try {
    // 1) 예전 답글 모으기 (판매자센터 리뷰 관리 탭에서)
    const fetched = await sendRuntimeMessage({
      type: 'RELAY_SELLER_TAB',
      payload: {
        messageType: 'FETCH_SELLER_REPLY_SAMPLES',
        payload: { days: AUTO_TONE_DAYS, maxSamples: 15 },
        timeoutMs: 240000,
      },
    });
    const samples = normalizeSamples(fetched.samples || []);
    if (samples.length < 2) {
      throw new Error('말투에 쓸 예전 답글이 2개 미만이에요.');
    }
    progress?.setPhase(2, samples.length);
    setBanner(`답글 ${samples.length}개를 찾았어요. 말투를 분석하고 있어요…`, 'info');

    // 2) 분석 (자동 분석은 말투 분석 횟수에서 빠짐 — 서버가 하루 한도로 관리)
    const response = await sendRuntimeMessage({
      type: 'ANALYZE_TONE_SAMPLES_JOB',
      payload: {
        apiKey,
        samples,
        model: CONFIG.GEMINI_MODEL,
        context: 'review',
        skipPersist: true,
        auto: true,
      },
    });
    progress?.finish('다 됐어요! 만든 말투를 확인해 주세요');
    await new Promise((resolve) => setTimeout(resolve, 700));
    progress?.destroy();

    // 3) 확인 창에서 저장
    const count = response.sampleCount || samples.length;
    await applyAnalyzedStyle(samples, response, {
      source: 'seller-auto',
      sourceLabel: `최근 답글 자동 (${count}개)`,
      doneLabel: `최근 답글 ${count}개로`,
    });
  } catch (err) {
    progress?.destroy();
    const msg = String(err?.message || err);
    if (/말투에 쓸 예전 답글|2개 미만|2건 미만/.test(msg)) {
      setBanner(
        `${msg.split(/\r?\n/)[0]}\n아래에서 직접 고르거나, 사이드 패널 「말투 설정」에서 예전 답글을 붙여넣어 만들 수 있어요.`,
        'warn'
      );
    } else {
      setBanner(formatFetchError(msg), 'error');
    }
  } finally {
    setAutoBusy(false);
  }
}

function setBanner(message, variant) {
  els.banner.textContent = message;
  els.banner.className = `banner ${variant || 'info'}`;
}

function formatSearchRange(days) {
  const d = clampLookupDays(days, { min: 0, max: 730, fallback: 7 });
  if (d >= 365) {
    const years = Math.round((d / 365) * 10) / 10;
    return years === 1 ? '1년' : `${years}년`;
  }
  return formatLookupDaysLabel(d);
}

function formatFetchError(message) {
  const msg = String(message || '가져오기 실패');
  if (/Receiving end does not exist|Could not establish connection/i.test(msg)) {
    return (
      '판매자센터 페이지와 연결되지 않았습니다.\n\n' +
      '1. [리뷰 관리] 페이지(sell.smartstore.naver.com)에서 F5\n' +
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
