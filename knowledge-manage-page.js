/**
 * 문의 지식 관리 — 별도 큰 창
 */
(function () {
  function $(id) {
    return document.getElementById(id);
  }

  function knowledgeUiStoreId() {
    return String($('knowledgeStoreId')?.value || $('commerceStoreId')?.value || '').trim();
  }

  function knowledgeUiStoreScope() {
    const storeId = knowledgeUiStoreId();
    return storeId ? { storeId } : {};
  }

  function knowledgeUiStoreQuery() {
    const storeId = knowledgeUiStoreId();
    return storeId ? `?storeId=${encodeURIComponent(storeId)}` : '';
  }

  function fillAmilyExampleKnowledgeForm() {
    const set = (id, value) => {
      const el = $(id);
      if (el) el.value = value;
    };
    set('kbProductNo', '9373097375');
    set('kbProductName', '아밀리 락토프리 프로바이오틱스');
    set(
      'kbDetail',
      '반려동물(강아지·고양이) 전용 락토프리 프로바이오틱스. Lactobacillus crispatus KT-11 유산균과 프리바이오틱스·브로멜라인 소화효소를 포함한 제품으로 안내됩니다.'
    );
    set(
      'kbSpecs',
      '균주: Lactobacillus crispatus KT-11. 유당·포도당·솔비톨·자일리톨 및 인공감미료·인공색소·글루텐 등 배제 안내(출시 보도 기준).'
    );
    set('kbUsage', '하루 1회, 사료나 간식에 직접 뿌리거나 물에 녹여 급여. 기호에 따라 단독 급여 가능.');
    set('kbOptions', '단품 / 2개 묶음 등 구성으로 판매(스토어 옵션 기준).');
    set('kbCautions', '반려동물 전용. 사람 섭취 금지. 이상 증상이 있으면 급여를 중단하고 수의사와 상담하세요.');
    set('kbExtra', '자사몰 배송비 안내: 3,000원 (5만원 이상 구매 시 무료) — 스토어 설정과 다를 수 있음.');
    set('policyShipping', '기본 배송비 3,000원, 50,000원 이상 구매 시 무료배송(자사몰 기준·스토어 설정 확인).');
    set(
      'policyExchange',
      '단순 변심 교환·반품은 수령 후 7일 이내, 상품 미개봉·재판매 가능 상태일 때 가능(스토어 정책에 따름).'
    );
    set('policyRefund', '환불은 결제 수단에 따라 영업일 기준 처리됩니다. 주문별 진행 상황은 판매자센터에서 확인합니다.');
    set('policyCs', '평일 고객센터 응대(스토어 공지 시간 기준). 주문·송장·재고는 실시간 확인 후 안내.');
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

  // 버튼 바로 아래에 보이는 「저장했어요」 같은 한 줄
  function setInline(id, text, isError) {
    const el = $(id);
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('error', !!isError);
  }

  const SAVED_TEXT = '✓ 저장했어요. 다음 답변부터 AI가 이 내용을 써요.';
  const PRODUCT_FIELD_IDS = ['kbProductName', 'kbDetail', 'kbSpecs', 'kbUsage', 'kbOptions', 'kbCautions', 'kbExtra'];
  const MORE_FIELD_IDS = ['kbSpecs', 'kbUsage', 'kbOptions', 'kbCautions', 'kbExtra'];
  const POLICY_FIELD_IDS = ['policyShipping', 'policyExchange', 'policyRefund', 'policyCs'];

  function showView(name) {
    const products = name === 'products';
    if ($('viewPolicy')) $('viewPolicy').hidden = products;
    if ($('viewProducts')) $('viewProducts').hidden = !products;
    document.body.classList.toggle('products-mode', products);
    if (products) setActiveTab('products');
    else if (!document.querySelector('.tab.on:not(#goProductsBtn)')) setActiveTab('policyShipping');
    setPageStatus('');
    window.scrollTo({ top: 0 });
  }

  const POLICY_TAB_NAMES = {
    policyShipping: '배송',
    policyExchange: '교환·반품',
    policyRefund: '환불',
    policyCs: '고객센터',
  };

  function setActiveTab(name) {
    document.querySelectorAll('.tab[data-tab]').forEach((t) => t.classList.toggle('on', t.getAttribute('data-tab') === name));
  }

  // 위쪽 탭 하나 = 한 가지 정보
  function showTab(name) {
    if (name === 'products') {
      showView('products');
      return;
    }
    setActiveTab(name);
    showView('policy');
    document.querySelectorAll('.policy-field').forEach((f) => {
      f.hidden = f.getAttribute('data-policy') !== name;
    });
    if ($('policyTitle')) $('policyTitle').textContent = POLICY_TAB_NAMES[name] || '';
    currentPolicyTab = name;
    setInline('policySaved', '');
    updateTabState();
    setLineFilter('all');
    updateLineFilter();
  }

  let currentPolicyTab = 'policyShipping';
  // 서버에 저장된 값 (불러오기·저장 때 갱신). 화면 값과 비교해 탭 상태를 보여 준다
  const savedPolicy = {};
  let policyLoaded = false;

  function updateTabState() {
    const el = $('tabState');
    if (!el) return;
    el.classList.remove('on', 'dirty');
    if (!policyLoaded) {
      el.textContent = '불러오는 중…';
      return;
    }
    const now = String($(currentPolicyTab)?.value || '').trim();
    const saved = String(savedPolicy[currentPolicyTab] || '').trim();
    if (now !== saved) {
      el.textContent = '저장 안 한 내용이 있어요 · [저장]을 눌러야 AI가 써요';
      el.classList.add('dirty');
    } else if (!saved) {
      el.textContent = '아직 비어 있어요 · AI가 이 탭 내용은 몰라요';
    } else {
      el.textContent = '저장됨 · AI가 답변에 쓰는 중';
      el.classList.add('on');
    }
  }
  const FILTER_LABEL = { all: '전체', active: '적용 중', upcoming: '예정', ended: '끝남' };

  function setLineFilter(f) {
    $('lineFilter')?.querySelectorAll('button[data-filter]').forEach((b) => {
      b.classList.toggle('on', b.getAttribute('data-filter') === f);
    });
    window.PolicyLines?.setFilter(f);
  }

  // 기간이 붙은 줄이 있는 탭에서만 「전체·적용 중·예정·끝남」 거르기를 보여 준다
  function updateLineFilter() {
    const bar = $('lineFilter');
    if (!bar || !window.PolicyLines) return;
    const st = window.PolicyLines.stats(currentPolicyTab);
    const wasHidden = bar.hidden;
    bar.hidden = !st.dated;
    if (!st.dated && !wasHidden) setLineFilter('all');
    bar.querySelectorAll('button[data-filter]').forEach((b) => {
      const f = b.getAttribute('data-filter');
      const n = f === 'all' ? st.total : st[f];
      b.textContent = `${FILTER_LABEL[f]} ${n}`;
    });
  }

  // 탭 옆 숫자(적은 줄 수, 찾는 중이면 찾은 줄 수)와 노란 점(AI가 채운 칸)
  function updateTabMarks() {
    const q = window.PolicyLines?.getQuery?.() || '';
    Object.keys(POLICY_TAB_NAMES).forEach((id) => {
      const st = window.PolicyLines?.stats(id);
      const tab = document.querySelector(`.tab[data-tab="${id}"]`);
      tab?.classList.toggle('hit', !!q && !!st?.matches);
      tab?.classList.toggle('nohit', !!q && !st?.matches);
      const src = $(id);
      const n = q ? st?.matches || 0 : st?.total || 0;
      const label = document.querySelector(`[data-tab-n="${id}"]`);
      if (label) label.textContent = n ? String(n) : '';
      document.querySelector(`.tab[data-tab="${id}"]`)?.classList.toggle('ai', !!src?.classList.contains('ai-filled'));
    });
  }

  // 오른쪽 칸: 빈 안내 / 상품 읽기 / 상품 입력칸 / 질문·항목 중 하나만 보인다
  let paneMode = 'empty';
  function showPane(mode) {
    paneMode = mode;
    if ($('paneEmpty')) $('paneEmpty').hidden = mode !== 'empty';
    if ($('productRead')) $('productRead').hidden = mode !== 'read';
    if ($('productEditor')) $('productEditor').hidden = mode !== 'editor';
    if (mode !== 'detail' && $('knowledgeDetailCard')) $('knowledgeDetailCard').hidden = true;
    $('detailPane')?.classList.toggle('open', mode !== 'empty');
    if ($('detailPane')) $('detailPane').scrollTop = 0;
    if (mode === 'empty') {
      document.querySelectorAll('.kb-product-card.active').forEach((el) => el.classList.remove('active'));
    }
  }

  function showEditor(on) {
    showPane(on ? 'editor' : 'empty');
  }

  const READ_FIELDS = [
    ['detailDescription', '상품 소개'],
    ['specs', '크기·용량·성분'],
    ['usage', '사용 방법'],
    ['optionsCompat', '옵션'],
    ['cautions', '주의사항'],
    ['extra', '자주 묻는 것'],
  ];
  let readTarget = null;
  const DATE_TAG_RE = /^\[(\d{4}-\d{2}-\d{2})?\s*~\s*(\d{4}-\d{2}-\d{2})?\]\s*/;

  function todayStr() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function lineStatusOf(from, to) {
    const t = todayStr();
    if (from && t < from) return 'upcoming';
    if (to && t > to) return 'ended';
    return 'active';
  }

  function shortRange(from, to) {
    const f = (d) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : '');
    return `${f(from)}~${f(to)}`;
  }

  // 상품 하나를 읽기 모양으로 (적은 칸만). kind: saved | draft
  function showProductRead(target) {
    readTarget = target;
    const p = target.item || {};
    const no = String(p.productNo || '').replace(/[^\d]/g, '');
    const isDraft = target.kind === 'draft';
    $('readTitle').textContent = p.productName || (no ? `상품 #${no}` : '이름 모르는 상품');
    const meta = $('readMeta');
    meta.textContent = no ? `상품번호 ${no}` : '상품번호 없음 — [고치기]에서 적어야 저장돼요';
    if (isDraft) {
      const tag = document.createElement('span');
      tag.className = 'ai';
      tag.textContent = ' · AI가 찾음, 아직 저장 안 됨';
      meta.append(tag);
    }
    const rows = $('readRows');
    rows.textContent = '';
    const filled = READ_FIELDS.filter(([k]) => String(p[k] || '').trim());
    filled.forEach(([k, label]) => {
      const row = document.createElement('div');
      row.className = 'kb-read-row';
      const dt = document.createElement('dt');
      dt.textContent = label;
      const dd = document.createElement('dd');
      const lines = String(p[k]).split(String.fromCharCode(10)).map((l) => l.trim()).filter(Boolean);
      if (k === 'detailDescription' || (lines.length < 2 && !DATE_TAG_RE.test(lines[0] || ''))) {
        dd.textContent = String(p[k]).trim();
      } else {
        const ul = document.createElement('ul');
        ul.className = 'read-lines';
        lines.forEach((line) => {
          const m = DATE_TAG_RE.exec(line);
          const li = document.createElement('li');
          const t = document.createElement('span');
          t.className = 't';
          t.textContent = m ? line.slice(m[0].length) : line;
          li.append(t);
          if (m) {
            const st = lineStatusOf(m[1] || '', m[2] || '');
            li.classList.add(st);
            const badge = document.createElement('span');
            badge.className = `line-status ${st}`;
            badge.textContent = `${{ active: '적용 중', upcoming: '예정', ended: '끝남' }[st]} · ${shortRange(m[1], m[2])}`;
            li.append(badge);
          }
          ul.append(li);
        });
        dd.append(ul);
      }
      row.append(dt, dd);
      rows.append(row);
    });
    if (!filled.length) {
      const empty = document.createElement('p');
      empty.className = 'read-empty';
      empty.textContent = '아직 적은 내용이 없어요. [고치기]로 적어 보세요.';
      rows.append(empty);
    }
    $('readSaveBtn').hidden = !isDraft;
    $('readSaveBtn').disabled = isDraft && !no;
    setInline('readStatus', '');
    showPane('read');
  }

  async function readEdit() {
    if (!readTarget) return;
    if (readTarget.kind === 'draft') openDraft(readTarget.index);
    else await fillProductKnowledgeForm(readTarget.item?.productNo);
  }

  // AI가 찾은 정보를 고치지 않고 그대로 저장
  async function readSaveAsIs() {
    if (readTarget?.kind !== 'draft') return;
    const index = readTarget.index;
    openDraft(index);
    showPane('read');
    try {
      setInline('readStatus', '저장 중…');
      await saveProductKnowledgeFromForm();
      const item = {
        productNo: $('kbProductNo')?.value || '',
        productName: $('kbProductName')?.value || '',
        detailDescription: $('kbDetail')?.value || '',
        specs: $('kbSpecs')?.value || '',
        usage: $('kbUsage')?.value || '',
        optionsCompat: $('kbOptions')?.value || '',
        cautions: $('kbCautions')?.value || '',
        extra: $('kbExtra')?.value || '',
      };
      showProductRead({ kind: 'saved', item });
      setInline('readStatus', SAVED_TEXT);
    } catch (err) {
      showPane('editor');
    }
  }

  window.KnowledgePane = {
    show: showPane,
    showProduct: showProductRead,
    detailClosed: () => {
      if (paneMode === 'detail') showPane('empty');
    },
  };

  function setFormTitle(name) {
    const el = $('kbFormTitle');
    if (el) el.textContent = name ? `${name}` : '새 상품';
  }

  function startNewProduct() {
    ['kbProductNo', ...PRODUCT_FIELD_IDS].forEach((id) => {
      const el = $(id);
      if (el) el.value = '';
    });
    document.querySelectorAll('.kb-product-card.active').forEach((el) => el.classList.remove('active'));
    if ($('kbMore')) $('kbMore').open = false;
    activeDraftIndex = -1;
    DRAFT_FIELD_MAP.forEach(([id]) => markAiFilled(id, false));
    setFormTitle('');
    setPageStatus('');
    setInline('kbStatus', '');
    window.PolicyLines?.renderAll();
    showEditor(true);
    $('kbProductNo')?.focus();
  }

  async function loadStorePoliciesToForm() {
    if (typeof fetchAuthApi !== 'function') return;
    try {
      const data = await fetchAuthApi(`/api/store-policies${knowledgeUiStoreQuery()}`);
      const p = data?.policies || {};
      const set = (id, value) => {
        const el = $(id);
        if (el && !el.value) el.value = value || '';
      };
      set('policyShipping', p.shipping);
      set('policyExchange', p.exchangeReturn);
      set('policyRefund', p.refund);
      set('policyCs', p.customerService);
      savedPolicy.policyShipping = p.shipping || '';
      savedPolicy.policyExchange = p.exchangeReturn || '';
      savedPolicy.policyRefund = p.refund || '';
      savedPolicy.policyCs = p.customerService || '';
      policyLoaded = true;
    } catch (_) {
      if ($('tabState')) $('tabState').textContent = '저장된 정보를 불러오지 못했어요.';
    }
    updateTabState();
    window.PolicyLines?.renderAll();
  }

  async function fillProductKnowledgeForm(productNo) {
    const no = String(productNo || '').trim();
    if (!no) return;
    if ($('kbProductNo')) $('kbProductNo').value = no;
    activeDraftIndex = -1;
    DRAFT_FIELD_MAP.forEach(([id]) => markAiFilled(id, false));
    showEditor(true);
    setInline('kbStatus', '');
    await loadProductKnowledgeToForm();
  }

  async function saveProductKnowledgeFromForm() {
    const btn = $('kbSaveBtn');
    if (btn?.disabled) return;
    try {
      if (typeof fetchAuthApi !== 'function') throw new Error('로그인이 필요합니다.');
      const productNo = String($('kbProductNo')?.value || '').trim();
      if (!productNo) throw new Error('상품번호를 입력하세요.');
      if (btn) btn.disabled = true;
      setPageStatus('');
      setInline('kbStatus', '저장 중…');
      const data = await fetchAuthApi('/api/product-knowledge', {
        method: 'POST',
        body: {
          ...knowledgeUiStoreScope(),
          productNo,
          productName: $('kbProductName')?.value || '',
          detailDescription: $('kbDetail')?.value || '',
          specs: $('kbSpecs')?.value || '',
          usage: $('kbUsage')?.value || '',
          optionsCompat: $('kbOptions')?.value || '',
          cautions: $('kbCautions')?.value || '',
          extra: $('kbExtra')?.value || '',
          source: 'manual',
          trustStatus: 'approved',
        },
      });
      const savedName = data.item?.productName || $('kbProductName')?.value || '';
      setInline('kbStatus', SAVED_TEXT);
      DRAFT_FIELD_MAP.forEach(([id]) => markAiFilled(id, false));
      if (activeDraftIndex >= 0) {
        productDrafts.splice(activeDraftIndex, 1);
        activeDraftIndex = -1;
        renderDrafts();
      }
      setFormTitle(savedName || productNo);
      if (window.KnowledgeManage?.refresh) void window.KnowledgeManage.refresh();
    } catch (err) {
      const msg = String(err?.message || err).slice(0, 240);
      setInline('kbStatus', msg, true);
      throw err;
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function loadProductKnowledgeToForm() {
    try {
      const productNo = String($('kbProductNo')?.value || '').trim();
      if (!productNo) throw new Error('상품번호를 입력하세요.');
      const data = await fetchAuthApi(
        `/api/product-knowledge/${encodeURIComponent(productNo)}${knowledgeUiStoreQuery()}`
      );
      const item = data.item;
      if ($('kbProductName')) $('kbProductName').value = item.productName || '';
      if ($('kbDetail')) $('kbDetail').value = item.detailDescription || '';
      if ($('kbSpecs')) $('kbSpecs').value = item.specs || '';
      if ($('kbUsage')) $('kbUsage').value = item.usage || '';
      if ($('kbOptions')) $('kbOptions').value = item.optionsCompat || '';
      if ($('kbCautions')) $('kbCautions').value = item.cautions || '';
      if ($('kbExtra')) $('kbExtra').value = item.extra || '';
      setInline('kbStatus', '');
      setFormTitle(item.productName || productNo);
      window.PolicyLines?.renderAll();
    } catch (err) {
      setInline('kbStatus', err.message || String(err), true);
    }
  }

  async function deleteProductKnowledgeFromForm() {
    try {
      const productNo = String($('kbProductNo')?.value || '').trim();
      if (!productNo) throw new Error('상품번호를 입력하세요.');
      if (!window.confirm(`상품 #${productNo}에 적어 둔 정보를 삭제할까요?`)) return;
      const data = await fetchAuthApi(
        `/api/product-knowledge/${encodeURIComponent(productNo)}${knowledgeUiStoreQuery()}`,
        { method: 'DELETE', body: knowledgeUiStoreScope() }
      );
      if (!data?.deleted) throw new Error('삭제할 상품 정보가 없어요.');
      startNewProduct();
      showEditor(false);
      setPageStatus(`✓ 삭제했어요. 이제 이 상품 정보는 답변에 쓰지 않아요.`);
      window.scrollTo({ top: 0 });
      if (window.KnowledgeManage?.refresh) void window.KnowledgeManage.refresh();
    } catch (err) {
      setInline('kbStatus', err.message || String(err), true);
    }
  }

  async function saveStorePoliciesFromForm() {
    const btn = $('policySaveBtn');
    if (btn?.disabled) return;
    try {
      if (btn) btn.disabled = true;
      setInline('policySaved', '저장 중…');
      await fetchAuthApi('/api/store-policies', {
        method: 'PUT',
        body: {
          ...knowledgeUiStoreScope(),
          shipping: $('policyShipping')?.value || '',
          exchangeReturn: $('policyExchange')?.value || '',
          refund: $('policyRefund')?.value || '',
          customerService: $('policyCs')?.value || '',
          source: 'manual',
          trustStatus: 'approved',
        },
      });
      POLICY_FIELD_IDS.forEach((id) => {
        savedPolicy[id] = $(id)?.value || '';
      });
      policyLoaded = true;
      setInline('policySaved', SAVED_TEXT);
      POLICY_FIELD_IDS.forEach((id) => markAiFilled(id, false));
      window.PolicyLines?.renderAll();
      setAutofillMsg('');
      if (window.KnowledgeManage?.refresh) void window.KnowledgeManage.refresh();
    } catch (err) {
      setInline('policySaved', err.message || String(err), true);
      throw err;
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function seedAmilyExampleKnowledge() {
    const status = $('kbStatus');
    const btn = $('kbSeedAmilyBtn');
    if (btn?.disabled) return;
    try {
      if (btn) btn.disabled = true;
      fillAmilyExampleKnowledgeForm();
      if (status) status.textContent = '예시 채움 → 저장 중…';
      await saveProductKnowledgeFromForm();
      await saveStorePoliciesFromForm();
      if (status) status.textContent = '아밀리 예시 상품·정책을 저장했습니다.';
    } catch (err) {
      if (status) status.textContent = err.message || String(err);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  // ── 지난 답변에서 자동으로 채우기 ──
  let productDrafts = [];
  let activeDraftIndex = -1;

  function markAiFilled(id, on) {
    $(id)?.classList.toggle('ai-filled', !!on);
  }

  function setAutofillMsg(text, ok) {
    const el = $('autofillMsg');
    if (!el) return;
    el.hidden = !text;
    el.textContent = text || '';
    el.classList.toggle('ok', !!ok);
  }

  function escapeText(s) {
    return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }

  function renderDrafts() {
    const section = $('draftSection');
    const list = $('draftList');
    if (!section || !list) return;
    section.hidden = !productDrafts.length;
    list.innerHTML = productDrafts
      .map((d, i) => {
        const name = d.productName || (d.productNo ? `상품번호 ${d.productNo}` : '이름 모르는 상품');
        const meta = window.KnowledgeProductSummary ? window.KnowledgeProductSummary(d) : '';
        return `<button type="button" class="kb-product-card is-draft" data-draft-index="${i}">
          <div class="kb-product-name">${escapeText(name)}</div>
          <div class="kb-product-meta">${escapeText(meta)}</div>
        </button>`;
      })
      .join('');
    list.querySelectorAll('[data-draft-index]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const index = Number(btn.getAttribute('data-draft-index'));
        window.KnowledgeManage?.fillDetail?.(null);
        document.querySelectorAll('.kb-product-card.active').forEach((el) => el.classList.remove('active'));
        btn.classList.add('active');
        showProductRead({ kind: 'draft', index, item: productDrafts[index] });
      });
    });
  }

  const DRAFT_FIELD_MAP = [
    ['kbProductNo', 'productNo'],
    ['kbProductName', 'productName'],
    ['kbDetail', 'detailDescription'],
    ['kbSpecs', 'specs'],
    ['kbUsage', 'usage'],
    ['kbOptions', 'optionsCompat'],
    ['kbCautions', 'cautions'],
    ['kbExtra', 'extra'],
  ];

  function openDraft(index) {
    const d = productDrafts[index];
    if (!d) return;
    startNewProduct();
    activeDraftIndex = index;
    DRAFT_FIELD_MAP.forEach(([id, key]) => {
      const el = $(id);
      if (!el) return;
      if (key === 'productNo') el.value = String(d.productNo || '').replace(/[^\d]/g, '');
      else el.value = String(d[key] || '');
      markAiFilled(id, !!el.value);
    });
    window.PolicyLines?.renderAll();
    setFormTitle('AI가 찾은 정보 · 확인 후 저장하세요');
    document.querySelectorAll('.kb-product-card.active').forEach((el) => el.classList.remove('active'));
    document.querySelector(`[data-draft-index="${index}"]`)?.classList.add('active');
  }

  function sendJob(type, payload) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({ type, payload: payload || {} }, (r) => {
        if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
        else if (!r?.ok) reject(new Error(r?.error || '처리하지 못했어요.'));
        else resolve(r);
      });
    });
  }

  function friendlyError(err) {
    let msg = String(err?.message || err).replace(/^NO_SELLER_TAB\s*/, '');
    if (/판매자센터.*열려 있지 않/.test(msg)) {
      msg = '판매자센터(sell.smartstore.naver.com)를 다른 탭에 열어 두고 다시 눌러 주세요.';
    }
    return msg;
  }

  function setAutoBusy(on) {
    ['autofillBtn', 'pickBtn', 'pickApplyBtn'].forEach((id) => {
      const el = $(id);
      if (el) el.disabled = !!on || (id === 'pickApplyBtn' && !pickedCount());
    });
  }

  function applyDraft(res) {
    const pol = res.draft?.policies || {};
    const pairs = [
      ['policyShipping', pol.shipping],
      ['policyExchange', pol.exchangeReturn],
      ['policyRefund', pol.refund],
      ['policyCs', pol.customerService],
    ];
    let filled = 0;
    let kept = 0;
    const filledNames = [];
    pairs.forEach(([id, value]) => {
      const el = $(id);
      const v = String(value || '').trim();
      if (!el || !v) return;
      if (String(el.value || '').trim()) {
        kept += 1; // 이미 적은 칸은 덮어쓰지 않는다
        return;
      }
      el.value = v;
      markAiFilled(id, true);
      filled += 1;
      filledNames.push(POLICY_TAB_NAMES[id]);
    });
    window.PolicyLines?.renderAll();
    productDrafts = (res.draft?.products || []).filter((p) => p && (p.productNo || p.productName));
    renderDrafts();
    const lines = [];
    if (filled) lines.push(`AI가 ${filledNames.join('·')} 탭을 채웠어요(노란 점). 탭마다 확인하고 [저장]을 누르세요.`);
    else lines.push('정책으로 채울 내용을 찾지 못했어요.');
    if (kept) lines.push(`이미 적은 칸 ${kept}개는 그대로 뒀어요.`);
    if (productDrafts.length) lines.push(`상품 정보 ${productDrafts.length}개도 찾았어요. 위쪽 [상품별 정보]에서 확인하세요.`);
    if (res.charged) lines.push(`답글 ${res.charged}회를 썼어요.`);
    setAutofillMsg(lines.join('\n'), !!filled);
    setInline('policySaved', '');
  }

  function setPickerOpen(open) {
    if ($('pickPanel')) $('pickPanel').hidden = !open;
    document.body.classList.toggle('picking', open);
  }

  // 처음 30개는 무료, 그 뒤로 30개마다 답글 1회 (서버와 같은 계산)
  const FREE_PAIRS = 30;
  const PAIRS_MAX = 200;
  function chargeFor(n) {
    return Math.max(0, Math.ceil((n - FREE_PAIRS) / FREE_PAIRS));
  }
  function costText(n) {
    const c = chargeFor(n);
    return c ? `답글 ${c}회 차감 (30개까지 무료)` : '무료 (30개까지)';
  }
  // 차감이 있으면 누르기 전에 한 번 묻는다
  function confirmCharge(n) {
    const c = chargeFor(n);
    if (!c) return true;
    return window.confirm(`답변 ${n}개를 쓰면 답글 ${c}회가 차감돼요. 계속할까요?`);
  }

  function updateAutofillCost() {
    const el = $('autofillCost');
    if (!el) return;
    const n = Math.max(2, Math.min(Math.round(Number($('autofillCount')?.value) || 20), PAIRS_MAX));
    el.textContent = costText(n);
    el.classList.toggle('paid', chargeFor(n) > 0);
  }

  function readCount() {
    const el = $('autofillCount');
    let n = Math.round(Number(el?.value) || 20);
    n = Math.max(2, Math.min(n, PAIRS_MAX));
    if (el) el.value = String(n);
    updateAutofillCost();
    return n;
  }

  async function autofillFromPastAnswers() {
    if ($('autofillBtn')?.disabled) return;
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
    const count = readCount();
    if (!confirmCharge(count)) return;
    setAutoBusy(true);
    setPickerOpen(false);
    setAutofillMsg(`판매자센터에서 최근 답변 ${count}개를 읽고 있어요. 1~2분 걸릴 수 있어요…`);
    try {
      applyDraft(await sendJob('KNOWLEDGE_AUTOFILL_FROM_SELLER_JOB', { count }));
    } catch (err) {
      setAutofillMsg(friendlyError(err));
    } finally {
      setAutoBusy(false);
    }
  }

  // ── 골라서 채우기 ──
  const PICK_MAX = PAIRS_MAX;
  let pickPairs = [];
  let pickHasMore = false;
  let pickLoadingMore = false;

  function pickedBoxes() {
    return [...document.querySelectorAll('#pickList input[type="checkbox"]:checked')];
  }
  function pickedCount() {
    return pickedBoxes().length;
  }

  function updatePickState() {
    const n = pickedCount();
    if ($('pickCount')) {
      $('pickCount').textContent = `${pickPairs.length}개 불러옴 · ${n}개 선택 · ${costText(Math.max(n, 2))}`;
    }
    document.querySelectorAll('#pickList input[type="checkbox"]').forEach((box) => {
      box.disabled = !box.checked && n >= PICK_MAX;
    });
    if ($('pickApplyBtn')) {
      $('pickApplyBtn').disabled = n < 2;
      const c = chargeFor(n);
      $('pickApplyBtn').textContent = n
        ? `선택한 답변 ${n}개로 채우기${c ? ` · 답글 ${c}회` : ''}`
        : '선택한 답변으로 채우기';
    }
  }

  function pickItemHtml(p, i) {
    return `<label class="pick-item">
          <input type="checkbox" data-pick="${i}" />
          <span>
            <div class="pick-q">Q. ${escapeText(p.question)}</div>
            <div class="pick-a">A. ${escapeText(p.answer)}</div>
            ${p.productName ? `<div class="pick-p">${escapeText(p.productName)}</div>` : ''}
          </span>
        </label>`;
  }

  // 목록 맨 아래: [더 불러오기] 또는 「더 없어요」
  function renderPickFoot() {
    const list = $('pickList');
    list.querySelector('.pick-foot')?.remove();
    const foot = document.createElement('div');
    foot.className = 'pick-foot';
    if (pickHasMore) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pick-more';
      btn.id = 'pickMoreBtn';
      btn.style.width = '100%';
      btn.textContent = pickLoadingMore ? '불러오는 중…' : '더 불러오기 (이전 답변 30개)';
      btn.disabled = pickLoadingMore;
      btn.addEventListener('click', () => void loadMorePicks());
      foot.append(btn);
    } else {
      const end = document.createElement('p');
      end.className = 'pick-end';
      end.textContent = pickPairs.length >= PICK_MAX ? `최대 ${PICK_MAX}개까지 불러왔어요.` : '더 없어요.';
      foot.append(end);
    }
    list.append(foot);
  }

  // from번째부터 새로 붙인다 (이미 고른 것은 그대로)
  function renderPickList(from = 0) {
    const list = $('pickList');
    if (!list) return;
    if (from === 0) list.textContent = '';
    list.querySelector('.pick-foot')?.remove();
    list.insertAdjacentHTML('beforeend', pickPairs.slice(from).map((p, j) => pickItemHtml(p, from + j)).join(''));
    list.querySelectorAll('input[type="checkbox"]').forEach((box) => {
      if (Number(box.getAttribute('data-pick')) >= from) box.addEventListener('change', updatePickState);
    });
    renderPickFoot();
    updatePickState();
  }

  async function loadMorePicks() {
    if (pickLoadingMore || !pickHasMore) return;
    pickLoadingMore = true;
    renderPickFoot();
    try {
      const res = await sendJob('KNOWLEDGE_LIST_PAST_ANSWERS_JOB', { offset: pickPairs.length });
      const from = pickPairs.length;
      pickPairs = pickPairs.concat(Array.isArray(res.pairs) ? res.pairs : []);
      pickHasMore = !!res.hasMore && pickPairs.length > from;
      pickLoadingMore = false;
      renderPickList(from);
    } catch (err) {
      pickLoadingMore = false;
      renderPickFoot();
      if ($('pickCount')) $('pickCount').textContent = friendlyError(err);
    }
  }

  async function openPicker() {
    if ($('pickBtn')?.disabled) return;
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
    setAutoBusy(true);
    setAutofillMsg('판매자센터에서 지난 답변을 불러오고 있어요. 1~2분 걸릴 수 있어요…');
    try {
      const res = await sendJob('KNOWLEDGE_LIST_PAST_ANSWERS_JOB', { offset: 0 });
      pickPairs = Array.isArray(res.pairs) ? res.pairs : [];
      pickHasMore = !!res.hasMore;
      if (!pickPairs.length) throw new Error('답변한 문의를 찾지 못했어요.');
      setAutofillMsg('');
      renderPickList();
      setPickerOpen(true);
    } catch (err) {
      setAutofillMsg(friendlyError(err));
    } finally {
      setAutoBusy(false);
    }
  }

  async function applyPicked() {
    const chosen = pickedBoxes().map((box) => pickPairs[Number(box.getAttribute('data-pick'))]).filter(Boolean);
    if (chosen.length < 2) return;
    if (!confirmCharge(chosen.length)) return;
    setAutoBusy(true);
    setAutofillMsg(`고른 답변 ${chosen.length}개로 채우고 있어요…`);
    try {
      applyDraft(await sendJob('KNOWLEDGE_AUTOFILL_FROM_SELLER_JOB', { pairs: chosen }));
      setPickerOpen(false);
    } catch (err) {
      setAutofillMsg(friendlyError(err));
    } finally {
      setAutoBusy(false);
    }
  }

  async function refreshAuthBanner() {
    const banner = $('authBanner');
    if (!banner) return;
    try {
      if (typeof loadAuthSession !== 'function') {
        banner.classList.add('show');
        return;
      }
      const session = await loadAuthSession();
      banner.classList.toggle('show', !session?.token);
    } catch (_) {
      banner.classList.add('show');
    }
  }

  function bind() {
    window.fillProductKnowledgeForm = fillProductKnowledgeForm;
    $('kbSaveBtn')?.addEventListener('click', () => saveProductKnowledgeFromForm().catch(() => {}));
    $('kbLoadBtn')?.addEventListener('click', () => void loadProductKnowledgeToForm());
    $('kbDeleteBtn')?.addEventListener('click', () => void deleteProductKnowledgeFromForm());
    $('policySaveBtn')?.addEventListener('click', () => saveStorePoliciesFromForm().catch(() => {}));
    const seedBtn = $('kbSeedAmilyBtn');
    // 스토어/실사용 UI에서는 숨김 — 로컬에서 hidden 해제 시에만 바인딩
    if (seedBtn && !seedBtn.hidden && seedBtn.getAttribute('aria-hidden') !== 'true') {
      seedBtn.addEventListener('click', () => void seedAmilyExampleKnowledge());
    }
    $('kbNewBtn')?.addEventListener('click', startNewProduct);
    document.querySelectorAll('.tab[data-tab]').forEach((t) =>
      t.addEventListener('click', () => showTab(t.getAttribute('data-tab')))
    );
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && !$('pickPanel')?.hidden) setPickerOpen(false);
    });
    document.addEventListener('policylines:change', () => {
      updateTabMarks();
      updateTabState();
      updateLineFilter();
    });
    $('lineFilter')?.querySelectorAll('button[data-filter]').forEach((b) =>
      b.addEventListener('click', () => setLineFilter(b.getAttribute('data-filter')))
    );
    let searchTimer = null;
    $('knowledgeSearchQ')?.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        window.PolicyLines?.setQuery($('knowledgeSearchQ').value);
        if (window.KnowledgeManage?.refresh) void window.KnowledgeManage.refresh();
      }, 200);
    });
    $('pendingNotice')?.addEventListener('click', () => showView('products'));
    $('autofillBtn')?.addEventListener('click', () => void autofillFromPastAnswers());
    $('pickBtn')?.addEventListener('click', () => void openPicker());
    $('pickApplyBtn')?.addEventListener('click', () => void applyPicked());
    $('pickCloseBtn')?.addEventListener('click', () => {
      setPickerOpen(false);
    });
    $('pickAllBtn')?.addEventListener('click', () => {
      document.querySelectorAll('#pickList input[type="checkbox"]').forEach((box, i) => {
        box.checked = i < PICK_MAX;
      });
      updatePickState();
    });
    $('pickNoneBtn')?.addEventListener('click', () => {
      document.querySelectorAll('#pickList input[type="checkbox"]').forEach((box) => {
        box.checked = false;
      });
      updatePickState();
    });
    $('autofillCount')?.addEventListener('change', readCount);
    $('autofillCount')?.addEventListener('input', updateAutofillCost);
    updateAutofillCost();
    // 고치기 시작하면 「저장했어요」를 지워서, 저장 안 된 상태를 저장됐다고 보이지 않게 한다
    POLICY_FIELD_IDS.forEach((id) => $(id)?.addEventListener('input', () => setInline('policySaved', '')));
    ['kbProductNo', ...PRODUCT_FIELD_IDS].forEach((id) =>
      $(id)?.addEventListener('input', () => setInline('kbStatus', ''))
    );
    // 확인이 필요한 질문 등을 누르면 상품 입력칸은 닫는다
    $('knowledgeEntryList')?.addEventListener('click', (ev) => {
      if (ev.target.closest?.('[data-entry-id]')) showEditor(false);
    });
    $('pageCloseBtn')?.addEventListener('click', () => window.close());
    $('readEditBtn')?.addEventListener('click', () => void readEdit());
    $('readSaveBtn')?.addEventListener('click', () => void readSaveAsIs().catch(() => {}));
    $('paneCloseBtn')?.addEventListener('click', () => showPane('empty'));
    void refreshAuthBanner();
    if (window.KnowledgeManage?.refresh) void window.KnowledgeManage.refresh();
    void loadStorePoliciesToForm();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind);
  } else {
    bind();
  }
})();
