/**
 * 판매자센터 상품문의 목록 API (GET /api/v3/contents/comments/pages)
 */
(function () {
  const INQUIRY_IMPORT_VERSION = 4;
  if (globalThis.__ssInquiryImportVersion !== INQUIRY_IMPORT_VERSION) {
    globalThis.__ssInquiryImportVersion = INQUIRY_IMPORT_VERSION;
    globalThis.__ssInquiryImportListener = false;
    globalThis.__ssInquiryImportLoaded = false;
  }

  if (!globalThis.__ssInquiryImportListener) {
    globalThis.__ssInquiryImportListener = true;
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message.type === 'SS_INQUIRY_PING') {
        sendResponse({ ok: true });
        return false;
      }

      if (message.type === 'SS_REVIEW_PING') {
        sendResponse({ ok: true });
        return false;
      }

      if (message.type === 'FETCH_INQUIRIES') {
        fetchInquiries(message.payload || {})
          .then((result) => sendResponse({ ok: true, ...result }))
          .catch((err) => sendResponse({ ok: false, error: err.message || String(err) }));
        return true;
      }

      if (message.type === 'FETCH_INQUIRY_REPLY_CATALOG') {
        fetchAnsweredInquiryCatalog(message.payload || {})
          .then((result) => sendResponse({ ok: true, ...result }))
          .catch((err) => sendResponse({ ok: false, error: err.message || String(err) }));
        return true;
      }
      return false;
    });
  }

  if (globalThis.__ssInquiryImportLoaded) return;
  globalThis.__ssInquiryImportLoaded = true;

  const DEFAULT_LIST_PATH = '/api/v3/contents/comments/pages';

  if (typeof clampLookupDays !== 'function') {
    globalThis.clampLookupDays = function clampLookupDaysFallback(days, options = {}) {
      const min = options.min ?? 0;
      const max = options.max ?? 365;
      const n = Number(days);
      if (!Number.isFinite(n)) return options.fallback ?? 7;
      return Math.max(min, Math.min(max, Math.floor(n)));
    };
  }

  if (typeof formatLookupDaysLabel !== 'function') {
    globalThis.formatLookupDaysLabel = function formatLookupDaysLabelFallback(days) {
      const d = clampLookupDays(days);
      if (d === 0) return '당일';
      if (d === 1) return '2일';
      if (d === 2) return '3일';
      if (d === 7) return '1주일';
      return `최근 ${d}일`;
    };
  }

  if (typeof buildInquiryLookupDateRange !== 'function') {
    globalThis.buildInquiryLookupDateRange = function buildInquiryLookupDateRangeFallback(days) {
      const clamped = clampLookupDays(days, { min: 0, max: 365, fallback: 7 });
      const now = new Date();
      const formatKst = (date, endOfDay) => {
        const parts = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Seoul',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).formatToParts(date);
        const y = parts.find((p) => p.type === 'year')?.value;
        const m = parts.find((p) => p.type === 'month')?.value;
        const dPart = parts.find((p) => p.type === 'day')?.value;
        const time = endOfDay ? '23:59:59.999' : '00:00:00.000';
        return `${y}-${m}-${dPart}T${time}+09:00`;
      };
      if (clamped === 0) {
        return { startDate: formatKst(now, false), endDate: formatKst(now, true) };
      }
      const from = new Date(now);
      from.setDate(from.getDate() - clamped);
      return { startDate: formatKst(from, false), endDate: formatKst(now, true) };
    };
  }

  async function fetchInquiries(options) {
    const maxDays = clampLookupDays(options.days, { min: 0, max: 365, fallback: 7 });
    const maxItems = Math.max(1, Math.min(200, Number(options.maxItems) || 100));
    const onlyUnanswered = options.onlyUnanswered !== false;
    const listBaseUrl = await resolveInquiryListUrl();
    const parsedRows = [];
    let totalScanned = 0;
    let page = 0;
    let hasMore = true;

    while (hasMore && parsedRows.length < maxItems && page < 20) {
      const { startDate, endDate } = buildDateRange(maxDays);
      const url = buildListUrl(listBaseUrl, {
        page,
        startDate,
        endDate,
        onlyUnanswered,
      });

      const json = await getJson(url);
      const contents = json?.contents || [];
      if (!Array.isArray(contents)) {
        throw new Error('문의 목록 형식을 인식하지 못했습니다.');
      }

      totalScanned += contents.length;

      for (const item of contents) {
        if (onlyUnanswered && !isUnansweredInquiry(item)) continue;

        const id = String(item.id ?? '').trim();
        const content = normalizeInquiryContent(item.commentContent || item.commentContentWithTags || '');
        if (!id || !content) continue;

        parsedRows.push({
          id,
          content,
          product: item.productName || item.contentsName || '',
          productNo: pickInquiryProductNo(item),
          writer: item.maskedWriterId || item.writerIdNo || '',
          secret: !!item.secret,
          regDate: item.regDate || '',
        });

        if (parsedRows.length >= maxItems) break;
      }

      hasMore = contents.length >= getPageSize(url) && parsedRows.length < maxItems;
      page += 1;

      if (page === 1 && !contents.length) break;
    }

    if (!parsedRows.length) {
      throw new Error(
        onlyUnanswered
          ? `${formatLookupDaysLabel(maxDays)} 내 미답변 상품문의가 없습니다.`
          : `${formatLookupDaysLabel(maxDays)} 내 상품문의가 없습니다.`
      );
    }

    return {
      parsedRows,
      totalScanned,
      sourceLabel: `판매자센터 상품문의 (${formatLookupDaysLabel(maxDays)}${onlyUnanswered ? ' · 미답변' : ''})`,
      days: maxDays,
    };
  }

  async function fetchAnsweredInquiryCatalog(options) {
    // 최대 2년. 1년씩 나눠 최근부터 거슬러 올라가고, 충분히 모이면 멈춘다
    const maxDays = clampLookupDays(options.days, { min: 0, max: 730, fallback: 7 });
    const enoughAnswers = Math.max(0, Number(options.enoughAnswers) || 0);
    // 자동 지침(enoughAnswers)은 쓸 수 있는 답변이 최소 그 개수만큼 모일 때까지 더 찾는다
    const maxItems =
      enoughAnswers > 0 ? 600 : Math.max(10, Math.min(120, Number(options.maxItems) || 60));
    const target = maxItems;
    const listBaseUrl = await resolveInquiryListUrl();
    const catalog = [];
    const seenIds = new Set();
    let totalScanned = 0;
    let page = 0;
    let hasMore = true;
    const windows = [];
    for (let end = 0; end < Math.max(maxDays, 1); end += 365) {
      windows.push({ endDaysAgo: end, startDaysAgo: Math.min(end + 365, Math.max(maxDays, end + 1)) });
    }
    if (maxDays === 0) windows.splice(0, windows.length, { endDaysAgo: 0, startDaysAgo: 0 });
    let searchedDays = 0;

    const reportProgress = (stage, current, total, label) => {
      try {
        chrome.runtime.sendMessage({
          type: 'INQUIRY_CATALOG_PROGRESS',
          payload: { stage, current, total, label },
        });
      } catch (_) {}
    };

    reportProgress('list', 0, 20, '문의 목록 검색 중...');

    // 말투에 쓸 수 있는 답변 수: 8자 이상, 앞부분이 겹치면 하나로 센다(background와 같은 규칙)
    const usableAnswerCount = () => {
      const seen = new Set();
      for (const entry of catalog) {
        const answer = String(entry.answer || '').trim();
        if (!entry.hasAnswer || answer.length < 8) continue;
        seen.add(answer.slice(0, 80));
      }
      return seen.size;
    };
    const isEnough = async () => {
      if (catalog.length >= target) return true;
      if (enoughAnswers <= 0) return false;
      if (usableAnswerCount() >= enoughAnswers) return true;
      if (catalog.length >= enoughAnswers) {
        await enrichCatalogAnswers(catalog, listBaseUrl, reportProgress);
        return usableAnswerCount() >= enoughAnswers;
      }
      return false;
    };

    for (const win of windows) {
    if (await isEnough()) break;
    page = 0;
    hasMore = true;
    searchedDays = win.startDaysAgo;
    while (hasMore && page < 20 && !(await isEnough())) {
      const { startDate, endDate } = buildWindowRange(win);
      const url = buildListUrl(listBaseUrl, {
        page,
        startDate,
        endDate,
        onlyUnanswered: false,
        onlyAnswered: true,
      });

      const json = await getJson(url);
      const contents = json?.contents || [];
      if (!Array.isArray(contents)) {
        throw new Error('문의 목록 형식을 인식하지 못했습니다.');
      }

      totalScanned += contents.length;

      for (const item of contents) {
        if (!isAnsweredInquiry(item)) continue;

        const id = String(item.id ?? '').trim();
        const question = normalizeInquiryContent(
          item.commentContent || item.commentContentWithTags || ''
        );
        if (!id || !question) continue;
        if (seenIds.has(id)) continue;
        seenIds.add(id);

        const inlineAnswer = extractInlineSellerReply(item);
        catalog.push({
          id,
          question,
          content: question,
          answer: inlineAnswer || '',
          reply: inlineAnswer || '',
          hasAnswer: !!inlineAnswer,
          product: item.productName || item.contentsName || '',
          productNo: pickInquiryProductNo(item),
          writer: item.maskedWriterId || item.writerIdNo || '',
          regDate: item.regDate || '',
        });

        if (catalog.length >= target) break;
      }

      hasMore = contents.length >= getPageSize(url) && catalog.length < target;
      page += 1;
      reportProgress(
        'list',
        page,
        20,
        `문의 목록 검색 중 · ${catalog.length}건 찾음`
      );
      if (page === 1 && !contents.length) break;
    }
    }

    await enrichCatalogAnswers(catalog, listBaseUrl, reportProgress);

    const withAnswer = catalog.filter((item) => item.hasAnswer);
    if (!withAnswer.length) {
      throw new Error(
        // '말투에 쓸 예전 답변' 문구는 사이드 패널이 "답변이 부족함"으로 알아보는 표시이니 바꾸지 말 것
        `${rangeLabel(searchedDays || maxDays)} 동안 말투에 쓸 예전 답변을 찾지 못했어요(문의 ${totalScanned}건 확인).\n` +
          '판매자센터 상품문의 페이지가 열려 있는지 확인하거나, 직접 지침을 써서 만들 수 있어요.'
      );
    }

    return {
      catalog: withAnswer,
      totalScanned,
      withAnswerCount: withAnswer.length,
      days: maxDays,
      searchedDays: searchedDays || maxDays,
    };
  }

  function isAnsweredInquiry(item) {
    if (!item || typeof item !== 'object') return false;
    if (item.sellerAnswer === true || item.sellerAnswer === 'true') return true;
    if (item.sellerAnswer === false || item.sellerAnswer === 'false') return false;
    return !!item.sellerAnswerDate;
  }

  function extractInlineSellerReply(item) {
    const candidates = [
      item.sellerCommentContent,
      item.sellerAnswerContent,
      item.answerContent,
      item.sellerComment?.commentContent,
      item.sellerComment?.unescapeCommentContent,
      item.sellerAnswer?.commentContent,
    ];
    for (const raw of candidates) {
      const text = normalizeInquiryContent(raw);
      if (text.length >= 4) return text;
    }
    return '';
  }

  async function enrichCatalogAnswers(catalog, listBaseUrl, reportProgress) {
    const pending = catalog.filter((entry) => !entry.hasAnswer && !entry.answerTried);
    if (!pending.length) return;

    const origin = getOriginFromListUrl(listBaseUrl);
    let cursor = 0;
    const concurrency = 6;
    const total = pending.length;
    if (typeof reportProgress === 'function') {
      reportProgress('enrich', 0, total, `답변 본문 읽는 중 0/${total}`);
    }

    async function worker() {
      while (cursor < pending.length) {
        const entry = pending[cursor];
        cursor += 1;
        entry.answerTried = true;
        const done = cursor;
        const answer = await fetchSellerReplyForComment(origin, entry.id);
        if (typeof reportProgress === 'function') {
          reportProgress('enrich', done, total, `답변 본문 읽는 중 ${done}/${total}`);
        }
        if (!answer) continue;
        entry.answer = answer;
        entry.reply = answer;
        entry.hasAnswer = true;
      }
    }

    await Promise.all(Array.from({ length: Math.min(concurrency, pending.length) }, () => worker()));
  }

  function getOriginFromListUrl(listBaseUrl) {
    try {
      return new URL(listBaseUrl).origin;
    } catch (_) {
      return location.origin;
    }
  }

  async function fetchSellerReplyForComment(origin, commentId) {
    const url = `${origin}/api/v3/contents/comments/${commentId}/replies`;
    try {
      const json = await getJson(url);
      return extractReplyFromPayload(json);
    } catch (_) {
      return '';
    }
  }

  function extractReplyFromPayload(json) {
    const lists = [
      json?.contents,
      json?.replies,
      json?.data?.contents,
      json?.data?.replies,
      Array.isArray(json) ? json : null,
    ].filter(Array.isArray);

    for (const list of lists) {
      for (const item of list) {
        const text = normalizeInquiryContent(
          item.commentContent ||
            item.unescapeCommentContent ||
            item.content ||
            item.commentContentWithTags ||
            ''
        );
        if (text.length >= 4) return text;
      }
    }
    return '';
  }

  function isUnansweredInquiry(item) {
    if (!item || typeof item !== 'object') return false;
    if (item.sellerAnswer === false || item.sellerAnswer === 'false') return true;
    if (item.sellerAnswer === true || item.sellerAnswer === 'true') return false;
    return !item.sellerAnswerDate;
  }

  function pickInquiryProductNo(item) {
    const raw =
      item?.productNo ||
      item?.channelProductNo ||
      item?.productId ||
      item?.product?.productNo ||
      item?.product?.id ||
      item?.contentsId ||
      '';
    return String(raw).replace(/[^\d]/g, '');
  }

  function buildListUrl(baseUrl, options) {
    const params = new URLSearchParams({
      commentType: '',
      endDate: options.endDate,
      keyword: '',
      page: String(options.page || 0),
      range: '5',
      searchKeywordType: 'PRODUCT_NAME',
      sellerAnswer: options.onlyAnswered ? 'true' : options.onlyUnanswered ? 'false' : '',
      size: '50',
      startDate: options.startDate,
      totalCount: '0',
    });
    return `${baseUrl}?${params.toString()}`;
  }

  function getPageSize(url) {
    try {
      return Number(new URL(url).searchParams.get('size')) || 50;
    } catch (_) {
      return 50;
    }
  }

  function buildDateRange(days) {
    return buildInquiryLookupDateRange(days);
  }

  /** "최근 2년", "최근 3개월" 처럼 안내 문구용 기간 이름 */
  function rangeLabel(days) {
    const d = Number(days) || 0;
    if (d >= 365) return `최근 ${Math.round((d / 365) * 10) / 10}년`;
    const label = formatLookupDaysLabel(d);
    return /^최근/.test(label) || d === 0 ? label : `최근 ${label}`;
  }

  /** startDaysAgo ~ endDaysAgo 구간 (KST). 1년 이하 구간만 만든다 */
  function buildWindowRange(win) {
    if (!win || (win.startDaysAgo <= 365 && win.endDaysAgo === 0)) {
      return buildDateRange(win ? win.startDaysAgo : 7);
    }
    const now = new Date();
    const from = new Date(now);
    from.setDate(from.getDate() - win.startDaysAgo);
    const to = new Date(now);
    to.setDate(to.getDate() - win.endDaysAgo);
    return { startDate: formatKstIsoDate(from, false), endDate: formatKstIsoDate(to, true) };
  }

  async function resolveInquiryListUrl() {
    const configured =
      typeof CONFIG !== 'undefined' && CONFIG.INQUIRY_LIST_URL
        ? String(CONFIG.INQUIRY_LIST_URL).trim()
        : '';
    if (configured) return stripQuery(configured);

    const captured = await readCapturedInquiryListBase();
    if (captured) return stripQuery(captured);

    const fromPerf = findInquiryListUrlFromPerformance();
    if (fromPerf) return stripQuery(fromPerf);

    return `${location.origin}${DEFAULT_LIST_PATH}`;
  }

  function stripQuery(url) {
    return String(url).split('?')[0];
  }

  function findInquiryListUrlFromPerformance() {
    const entries = performance.getEntriesByType('resource');
    for (let i = entries.length - 1; i >= 0; i--) {
      const name = entries[i].name || '';
      if (!name.includes('smartstore.naver.com')) continue;
      if (!name.includes('/comments/pages')) continue;
      return name;
    }
    return null;
  }

  function readCapturedInquiryListBase() {
    return new Promise((resolve) => {
      const handler = (event) => {
        if (event.source !== window || event.data?.type !== 'SS_INQUIRY_LIST_BASE') return;
        window.removeEventListener('message', handler);
        resolve(event.data.url || null);
      };
      window.addEventListener('message', handler);
      window.postMessage({ type: 'SS_INQUIRY_GET_LIST_BASE' }, '*');
      setTimeout(() => {
        window.removeEventListener('message', handler);
        resolve(null);
      }, 300);
    });
  }

  async function getJson(url) {
    const res = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'application/json' },
    });

    let json;
    try {
      json = await res.json();
    } catch (_) {
      throw new Error(`API 응답 파싱 실패 (${res.status})`);
    }

    if (!res.ok) {
      throw new Error(json?.message || `API 오류 (${res.status})`);
    }

    return json;
  }

  function formatKstIso(date, endOfDay) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Seoul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);

    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    const time = endOfDay ? '23:59:59.999' : '00:00:00.000';
    return `${y}-${m}-${d}T${time}+09:00`;
  }

  function normalizeInquiryContent(text) {
    return String(text ?? '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/\r\n/g, '\n')
      .trim();
  }
})();
