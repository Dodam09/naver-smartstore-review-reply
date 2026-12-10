/**
 * AI 지식 관리 UI — /api/knowledge/* 연동
 */
(function () {
  const TYPE_LABEL = {
    product: '상품',
    policy: '정책',
    faq: '자주 묻는 답변',
    pending: '확인 필요',
  };
  const TRUST_LABEL = {
    approved: '승인됨',
    unverified: '확인 전',
    conflict: '정보가 서로 다름',
    dismissed: '무시함',
  };
  const EFFECTIVE_LABEL = {
    indefinite: '',
    active: '지금 사용 중',
    expired: '기간 끝남',
    not_yet: '아직 시작 전',
  };
  const SOURCE_LABEL = {
    manual: '직접 입력',
  };

  let page = 1;
  let totalPages = 1;
  let selectedEntryId = null;
  let selectedEntry = null;
  let busy = false;

  function $(id) {
    return document.getElementById(id);
  }

  function setStatus(text) {
    const el = $('knowledgeDetailStatus');
    if (el) el.textContent = text || '';
    if (!text) {
      setPageStatus('');
      return;
    }
    const msg = String(text);
    const isLogin = /로그인/.test(msg);
    // 로그인 안내는 화면 위 노란 안내(authBanner)가 이미 보여 주므로 한 번만 보여 준다
    if (isLogin && $('authBanner')?.classList.contains('show')) return;
    setPageStatus(msg, isLogin || /실패|오류|없|필요|불가|못했|만료|fetch/i.test(msg));
  }

  function selectedStoreId() {
    // 지식 탭과 동일 화면의 store_id 입력 재사용 (커머스 자동수집 로직과 무관)
    return String($('commerceStoreId')?.value || $('knowledgeStoreId')?.value || '').trim();
  }

  function filters() {
    const storeId = selectedStoreId();
    return {
      q: String($('knowledgeSearchQ')?.value || '').trim(),
      productNo: String($('knowledgeFilterProductNo')?.value || '').trim(),
      type: String($('knowledgeFilterType')?.value || ''),
      trustStatus: String($('knowledgeFilterTrust')?.value || ''),
      effectiveStatus: String($('knowledgeFilterEffective')?.value || ''),
      ...(storeId ? { storeId } : {}),
      page,
      limit: 50,
    };
  }

  function setPageStatus(text, isError) {
    const el = $('pageStatus');
    if (!el) return;
    const msg = String(text || '').trim();
    if (!msg) {
      el.textContent = '';
      el.classList.remove('show', 'error');
      return;
    }
    el.textContent = msg;
    el.classList.add('show');
    el.classList.toggle('error', !!isError);
  }

  function storeBody() {
    const storeId = selectedStoreId();
    return storeId ? { storeId } : {};
  }

  function qs(params) {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== '' && v != null) sp.set(k, String(v));
    });
    return sp.toString();
  }

  async function api(path, options = {}) {
    if (typeof fetchAuthApi !== 'function') {
      throw new Error('로그인이 필요합니다.');
    }
    return fetchAuthApi(path, options);
  }

  function renderSummary(summary) {
    const host = $('knowledgeSummary');
    if (!host) return;
    host.classList.remove('on');
    const pendingCount = Math.max(0, Number(summary?.pendingConfirm || 0));
    if ($('pendingNotice')) $('pendingNotice').hidden = !pendingCount;
    if ($('pendingBadge')) {
      $('pendingBadge').hidden = !pendingCount;
      $('pendingBadge').textContent = String(pendingCount);
    }
    if ($('pendingNoticeText')) {
      $('pendingNoticeText').textContent = `AI가 답을 모르는 질문 ${pendingCount}개 · 정답을 적어 주세요`;
    }
    if (!summary) {
      host.textContent = '저장된 정보를 불러오지 못했어요.';
      return;
    }
    const policy = Math.max(0, Number(summary.policyFields || 0));
    const product = Math.max(0, Number(summary.productFields || 0));
    if (!policy && !product && !summary.approvedFaqs) {
      host.textContent = '아직 적은 정보가 없어요';
      return;
    }
    const parts = [];
    if (policy) parts.push(`정책 ${policy}칸`);
    if (product) parts.push(`상품 정보 ${product}칸`);
    if (summary.approvedFaqs) parts.push(`자주 묻는 답변 ${summary.approvedFaqs}개`);
    host.textContent = `AI가 답변에 쓰는 중 · ${parts.join(' · ')}`;
    host.classList.add('on');
  }

  const PRODUCT_FIELD_KEYS = [
    ['productName', '상품명'],
    ['detailDescription', '상세'],
    ['specs', '사양'],
    ['usage', '사용법'],
    ['optionsCompat', '옵션'],
    ['cautions', '주의'],
    ['extra', '기타'],
  ];

  function productFilledLabels(item) {
    return PRODUCT_FIELD_KEYS.filter(([key]) => String(item?.[key] || '').trim())
      .map(([, label]) => label)
      .join(', ');
  }

  // 상품 카드에 보여 줄 칸 (상품명 제외). 화면 입력칸 이름과 같게 맞춘다
  const PRODUCT_READ_FIELDS = [
    ['detailDescription', '상품 소개'],
    ['specs', '크기·용량·성분'],
    ['usage', '사용 방법'],
    ['optionsCompat', '옵션'],
    ['cautions', '주의사항'],
    ['extra', '자주 묻는 것'],
  ];
  let openProductNo = '';

  function productSummaryLine(p) {
    const names = PRODUCT_READ_FIELDS.filter(([k]) => String(p?.[k] || '').trim()).map(([, label]) => label);
    return names.length ? names.join(' · ') : '아직 적은 내용 없음';
  }

  function productReadHtml(p) {
    const rows = PRODUCT_READ_FIELDS.filter(([k]) => String(p?.[k] || '').trim())
      .map(
        ([k, label]) => `<div class="kb-read-row"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(String(p[k]).trim())}</dd></div>`
      )
      .join('');
    return `<div class="kb-read" data-read-for="${escapeAttr(p.productNo)}">
      ${rows ? `<dl>${rows}</dl>` : '<p class="kb-read-empty">아직 적은 내용이 없어요.</p>'}
      <div class="kb-read-foot"><span>상품번호 ${escapeHtml(p.productNo)}</span>
      <button type="button" class="kb-edit-btn" data-edit-no="${escapeAttr(p.productNo)}">고치기</button></div>
    </div>`;
  }

  function renderCatalog(products, extras) {
    const host = $('knowledgeEntryList');
    if (!host) return;
    const productItems = Array.isArray(products) ? products : [];
    const extraItems = Array.isArray(extras) ? extras : [];
    if (!productItems.length && !extraItems.length) {
      host.innerHTML =
        '<div class="hint">아직 적은 상품이 없어요.<br>[+ 상품 추가]를 눌러 적어 보세요.</div>';
      return;
    }

    const selectedNo = String($('kbProductNo')?.value || '').trim();
    const productHtml = productItems
      .map((p) => {
        const no = String(p.productNo || '').trim();
        const name = String(p.productName || '').trim() || `상품 #${no}`;
        const open = openProductNo === no;
        const active = open || (selectedNo && selectedNo === no) ? ' active' : '';
        return `<div class="kb-product-wrap${open ? ' open' : ''}">
          <button type="button" class="kb-product-card${active}" data-product-no="${escapeAttr(no)}" aria-expanded="${open}">
            <div class="kb-product-name">${escapeHtml(name)}</div>
            <div class="kb-product-meta">${escapeHtml(productSummaryLine(p))}</div>
          </button>
          ${open ? productReadHtml(p) : ''}
        </div>`;
      })
      .join('');

    // 답을 모르는 질문을 맨 위에
    const sortedExtras = [...extraItems].sort(
      (a, b) => (a.type === 'pending' ? 0 : 1) - (b.type === 'pending' ? 0 : 1)
    );
    const extraHtml = sortedExtras
      .map((e) => {
        const active = e.entryId === selectedEntryId ? ' active' : '';
        const isPending = e.type === 'pending';
        const name = isPending ? `❓ ${e.question || e.title || '고객 질문'}` : e.title || e.label || e.entryId;
        const product = String(e.productName || '').trim() || (e.productNo ? `상품번호 ${e.productNo}` : '');
        const meta = isPending
          ? `${product ? `${product} · ` : ''}답을 적어 주세요`
          : TYPE_LABEL[e.type] || '';
        return `<button type="button" class="kb-product-card${active}" data-entry-id="${escapeAttr(
          e.entryId
        )}">
          <div class="kb-product-name">${escapeHtml(String(name).slice(0, 80))}</div>
          <div class="kb-product-meta">${escapeHtml(meta)}</div>
        </button>`;
      })
      .join('');

    host.innerHTML = extraHtml + productHtml;

    // 카드를 누르면 그 상품만 펼쳐서 적은 칸을 읽기 모양으로 보여 준다. 다시 누르면 접힌다
    host.querySelectorAll('[data-product-no]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const productNo = btn.getAttribute('data-product-no') || '';
        openProductNo = openProductNo === productNo ? '' : productNo;
        fillDetail(null);
        if ($('productEditor')) $('productEditor').hidden = true;
        renderCatalog(products, extras);
      });
    });

    // [고치기]를 눌렀을 때만 빈칸까지 다 있는 입력 화면을 연다
    host.querySelectorAll('[data-edit-no]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const productNo = btn.getAttribute('data-edit-no');
        if (productNo && typeof window.fillProductKnowledgeForm === 'function') {
          void window.fillProductKnowledgeForm(productNo);
        }
      });
    });

    host.querySelectorAll('[data-entry-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        void selectEntry(btn.getAttribute('data-entry-id'));
      });
    });
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function escapeAttr(s) {
    return escapeHtml(s).replace(/'/g, '&#39;');
  }

  function fillDetail(entry) {
    selectedEntry = entry;
    selectedEntryId = entry?.entryId || null;
    const card = $('knowledgeDetailCard');
    if (!card) return;
    if (!entry) {
      card.hidden = true;
      return;
    }
    card.hidden = false;
    if ($('knowledgeDetailTitle')) {
      $('knowledgeDetailTitle').textContent = entry.title || entry.entryId;
    }
    if ($('knowledgeDetailMeta')) {
      $('knowledgeDetailMeta').textContent = [
        TYPE_LABEL[entry.type] || '',
        SOURCE_LABEL[entry.source] || '',
        TRUST_LABEL[entry.trustStatus] || '',
        EFFECTIVE_LABEL[entry.effectiveStatus] || '',
        entry.type === 'pending' ? '' : entry.usableAsFact ? '답변에 사용 중' : '답변에 사용 안 함',
      ]
        .filter(Boolean)
        .join(' · ');
    }
    const pending = entry.type === 'pending';
    if ($('pendingBox')) $('pendingBox').hidden = !pending;
    if ($('entryBox')) $('entryBox').hidden = pending;
    if (pending) {
      const no = String(entry.productNo || '').trim();
      const name = String(entry.productName || '').trim();
      if ($('pendingQuestion')) $('pendingQuestion').textContent = entry.question || entry.title || '';
      if ($('pendingProduct')) {
        $('pendingProduct').textContent = no || name
          ? `상품: ${name || '이름 없음'}${no ? ` (상품번호 ${no})` : ''}`
          : '어느 상품 질문인지 몰라요. 모든 상품에 쓰는 답으로 저장돼요.';
      }
      if ($('pendingProductNoWrap')) $('pendingProductNoWrap').hidden = !!no;
      if ($('pendingProductNo')) $('pendingProductNo').value = '';
      if ($('pendingAnswer')) $('pendingAnswer').value = '';
      if ($('pendingDraft')) $('pendingDraft').textContent = entry.content || '없음';
    }
    if ($('knowledgeDetailContent')) {
      $('knowledgeDetailContent').value = pending ? '' : entry.content || '';
    }
    if ($('knowledgeDetailValidFrom')) {
      $('knowledgeDetailValidFrom').value = (entry.validFrom || '').slice(0, 10);
      $('knowledgeDetailValidFrom').disabled = entry.type === 'pending';
    }
    if ($('knowledgeDetailValidTo')) {
      $('knowledgeDetailValidTo').value = (entry.validTo || '').slice(0, 10);
      $('knowledgeDetailValidTo').disabled = entry.type === 'pending';
    }
    const isPending = entry.type === 'pending';
    if ($('knowledgeSaveBtn')) $('knowledgeSaveBtn').hidden = isPending;
    if ($('knowledgeDeleteBtn')) {
      $('knowledgeDeleteBtn').textContent = '삭제';
      $('knowledgeDeleteBtn').hidden = isPending;
    }
    if ($('knowledgeApproveBtn')) $('knowledgeApproveBtn').hidden = !isPending;
    if ($('knowledgeDismissBtn')) $('knowledgeDismissBtn').hidden = !isPending;
    setStatus('');
  }

  async function selectEntry(entryId) {
    try {
      setStatus('불러오는 중…');
      const storeQs = selectedStoreId()
        ? `?storeId=${encodeURIComponent(selectedStoreId())}`
        : '';
      const data = await api(`/api/knowledge/entries/${encodeURIComponent(entryId)}${storeQs}`);
      fillDetail(data.entry);
      // 목록 active 표시 갱신
      document.querySelectorAll('.knowledge-entry-item').forEach((el) => {
        el.classList.toggle('active', el.getAttribute('data-entry-id') === entryId);
      });
    } catch (err) {
      setStatus(err.message || String(err));
    }
  }

  async function refresh() {
    const pageInfo = $('knowledgePageInfo');
    try {
      const summaryQs = qs(storeBody());
      const summaryData = await api(
        `/api/knowledge/summary${summaryQs ? `?${summaryQs}` : ''}`
      );
      renderSummary(summaryData.summary);

      const f = filters();
      const productQs = qs({
        ...(f.storeId ? { storeId: f.storeId } : {}),
      });
      const productsData = await api(
        `/api/product-knowledge${productQs ? `?${productQs}` : ''}`
      );
      let products = productsData.items || [];
      const q = String(f.q || '').toLowerCase();
      const productNoFilter = String(f.productNo || '').trim();
      if (productNoFilter) {
        products = products.filter((p) => String(p.productNo || '') === productNoFilter);
      }
      if (q) {
        products = products.filter((p) =>
          [p.productNo, p.productName, p.detailDescription, p.specs, p.usage, p.cautions, p.extra]
            .join(' ')
            .toLowerCase()
            .includes(q)
        );
      }

      // 정책·FAQ·확인필요는 필드 단위로만 따로 (본문 미리보기 없이)
      const entryType = f.type && f.type !== 'product' ? f.type : '';
      let extras = [];
      if (f.type !== 'product') {
        const listData = await api(
          `/api/knowledge/entries?${qs({
            ...f,
            type: entryType || undefined,
            limit: 30,
            page: 1,
          })}`
        );
        extras = (listData.items || []).filter(
          (e) => e.type !== 'product' && (f.type === 'policy' || e.type !== 'policy')
        );
        if (f.type === 'policy' || f.type === 'faq' || f.type === 'pending') {
          products = [];
        }
      }

      page = 1;
      totalPages = 1;
      renderCatalog(products, extras);
      if (pageInfo) {
        pageInfo.textContent = `상품 ${products.length}개 · 기타 ${extras.length}개`;
      }
    } catch (err) {
      renderSummary(null);
      renderCatalog([], []);
      if (pageInfo) pageInfo.textContent = '';
      setStatus(err.message || String(err));
    }
  }

  function setBusy(on) {
    busy = !!on;
    ['knowledgeSaveBtn', 'knowledgeDeleteBtn', 'knowledgeApproveBtn', 'knowledgeDismissBtn'].forEach(
      (id) => {
        const el = $(id);
        if (el && !el.hidden) el.disabled = busy;
      }
    );
  }

  async function saveSelected() {
    if (busy || !selectedEntryId || !selectedEntry || selectedEntry.type === 'pending') return;
    setBusy(true);
    try {
      setStatus('저장 중…');
      const body = {
        ...storeBody(),
        content: $('knowledgeDetailContent')?.value || '',
        validFrom: $('knowledgeDetailValidFrom')?.value || null,
        validTo: $('knowledgeDetailValidTo')?.value || null,
      };
      const data = await api(`/api/knowledge/entries/${encodeURIComponent(selectedEntryId)}`, {
        method: 'PATCH',
        body,
      });
      fillDetail(data.entry);
      await refresh();
      setStatus('저장했습니다.');
    } catch (err) {
      setStatus(err.message || String(err));
    } finally {
      setBusy(false);
    }
  }

  async function deleteSelected() {
    if (busy || !selectedEntryId) return;
    const label = selectedEntry?.type === 'pending' ? '이 질문을 무시할까요?' : '이 항목을 삭제할까요?';
    if (!window.confirm(label)) return;
    setBusy(true);
    try {
      setStatus('삭제 중…');
      await api(`/api/knowledge/entries/${encodeURIComponent(selectedEntryId)}`, {
        method: 'DELETE',
        body: { ...storeBody() },
      });
      selectedEntryId = null;
      fillDetail(null);
      await refresh();
      setStatus('삭제했습니다.');
    } catch (err) {
      setStatus(err.message || String(err));
    } finally {
      setBusy(false);
    }
  }

  async function approvePending() {
    if (busy || !selectedEntry || selectedEntry.type !== 'pending') return;
    const fact = String($('pendingAnswer')?.value || '').trim();
    if (!fact) {
      setStatus('정답을 적어 주세요.');
      $('pendingAnswer')?.focus();
      return;
    }
    const productNo = String(selectedEntry.productNo || $('pendingProductNo')?.value || '')
      .replace(/[^\d]/g, '')
      .trim();
    setBusy(true);
    try {
      setStatus('저장 중…');
      await api(`/api/inquiry-confirmations/${encodeURIComponent(selectedEntry.confirmationId)}/approve-fact`, {
        method: 'POST',
        body: {
          ...storeBody(),
          ...(productNo ? { productNo } : {}),
          field: 'extra',
          value: fact,
          productName: selectedEntry.productName || '',
          // 상품을 알면 그 상품 정보에, 모르면 모든 상품에 쓰는 답으로 저장
          mode: productNo ? 'mirror' : 'faq_only',
          confirmPrompt: selectedEntry.question || '',
        },
      });
      selectedEntryId = null;
      fillDetail(null);
      await refresh();
      setPageStatus('✓ 저장했어요. 다음부터 AI가 이 정답으로 답해요.');
    } catch (err) {
      setStatus(err.message || String(err));
    } finally {
      setBusy(false);
    }
  }

  async function dismissPending() {
    if (busy || !selectedEntry || selectedEntry.type !== 'pending') return;
    if (!window.confirm('이 질문을 무시할까요?')) return;
    setBusy(true);
    try {
      setStatus('무시 처리 중…');
      await api(`/api/inquiry-confirmations/${encodeURIComponent(selectedEntry.confirmationId)}/dismiss`, {
        method: 'POST',
        body: { reason: 'knowledge_ui' },
      });
      selectedEntryId = null;
      fillDetail(null);
      await refresh();
      setPageStatus('무시했어요. 목록에서 뺐어요.');
    } catch (err) {
      setStatus(err.message || String(err));
    } finally {
      setBusy(false);
    }
  }

  function bind() {
    $('knowledgeRefreshBtn')?.addEventListener('click', () => {
      page = 1;
      void refresh();
    });
    $('knowledgeSearchBtn')?.addEventListener('click', () => {
      page = 1;
      void refresh();
    });
    $('knowledgeSearchQ')?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        page = 1;
        void refresh();
      }
    });
    $('knowledgePrevBtn')?.addEventListener('click', () => {
      if (page > 1) {
        page -= 1;
        void refresh();
      }
    });
    $('knowledgeNextBtn')?.addEventListener('click', () => {
      if (page < totalPages) {
        page += 1;
        void refresh();
      }
    });
    $('knowledgeSaveBtn')?.addEventListener('click', () => void saveSelected());
    $('knowledgeDeleteBtn')?.addEventListener('click', () => void deleteSelected());
    $('knowledgeApproveBtn')?.addEventListener('click', () => void approvePending());
    $('knowledgeDismissBtn')?.addEventListener('click', () => void dismissPending());
    $('commerceStoreId')?.addEventListener('change', () => {
      page = 1;
      void refresh();
    });
    $('knowledgeStoreId')?.addEventListener('change', () => {
      page = 1;
      void refresh();
    });
  }

  function showUsedKnowledge(usedKnowledge, judgment) {
    const card = $('inquiryUsedKnowledge');
    const list = $('inquiryUsedKnowledgeList');
    if (!card || !list) return;
    const items = Array.isArray(usedKnowledge) ? usedKnowledge : [];
    if (!items.length && !judgment) {
      card.hidden = true;
      list.textContent = '';
      return;
    }
    card.hidden = false;
    const lines = [];
    if (judgment) lines.push(`판정: ${judgment}`);
    for (const u of items.slice(0, 20)) {
      lines.push(
        `- [${u.type || '?'}] ${u.id || ''}${u.field ? ` · ${u.field}` : ''} · ${u.trustStatus || ''} · ${
          u.source || ''
        }`
      );
    }
    list.textContent = lines.join('\n') || '근거 없음';
  }

  function hideUsedKnowledge() {
    const card = $('inquiryUsedKnowledge');
    if (card) card.hidden = true;
  }

  window.KnowledgeManage = {
    refresh,
    bind,
    selectEntry,
    saveSelected,
    deleteSelected,
    approvePending,
    dismissPending,
    showUsedKnowledge,
    hideUsedKnowledge,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind);
  } else {
    bind();
  }
})();
