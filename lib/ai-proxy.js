/**
 * 서버 프록시 — Gemini 키는 서버에만 둡니다.
 * CONFIG.API_BASE_URL 이 설정되면 background.js 가 직접 Gemini 를 호출하지 않습니다.
 */
const AUTH_STORAGE_KEY = CONFIG.AUTH_STORAGE_KEY || 'smartstoreAuthSession';
const ACCOUNT_SYNC_MS = 15000;
let accountSyncPromise = null;

function getProxyBaseUrl() {
  return String(CONFIG.API_BASE_URL || '')
    .trim()
    .replace(/\/$/, '');
}

function useAiProxy() {
  return !!getProxyBaseUrl();
}

function storageGetAsync(keys) {
  return new Promise((resolve, reject) => {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) {
      reject(new Error('확장 프로그램 환경에서만 로그인 정보를 사용할 수 있습니다.'));
      return;
    }
    chrome.storage.local.get(Array.isArray(keys) ? keys : [keys], resolve);
  });
}

function storageSetAsync(data) {
  return new Promise((resolve, reject) => {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) {
      reject(new Error('확장 프로그램 환경에서만 저장할 수 있습니다.'));
      return;
    }
    chrome.storage.local.set(data, resolve);
  });
}

function storageRemoveAsync(keys) {
  return new Promise((resolve, reject) => {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) {
      reject(new Error('확장 프로그램 환경에서만 삭제할 수 있습니다.'));
      return;
    }
    chrome.storage.local.remove(Array.isArray(keys) ? keys : [keys], resolve);
  });
}

async function loadAuthSession() {
  const data = await storageGetAsync(AUTH_STORAGE_KEY);
  const session = data[AUTH_STORAGE_KEY];
  if (!session?.token) return null;
  return session;
}

async function saveAuthSession(session) {
  await storageSetAsync({
    [AUTH_STORAGE_KEY]: {
      ...session,
      savedAt: Date.now(),
    },
  });
}

async function clearAuthSession() {
  await storageRemoveAsync(AUTH_STORAGE_KEY);
}

async function buildAuthHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  const session = await loadAuthSession();
  if (session?.token) {
    headers.Authorization = `Bearer ${session.token}`;
    return headers;
  }

  const secret = String(CONFIG.API_DEV_SECRET || '').trim();
  if (secret) headers.Authorization = `Bearer ${secret}`;
  return headers;
}

const AI_REQUEST_TIMEOUT_MS = 180000;
const AUTH_REQUEST_TIMEOUT_MS = 30000;

function withRequestTimeout(signal, ms) {
  const timeout = AbortSignal.timeout(ms);
  if (!signal) return timeout;
  return typeof AbortSignal.any === 'function' ? AbortSignal.any([signal, timeout]) : signal;
}

async function fetchWithTimeout(url, init, ms) {
  try {
    return await fetch(url, { ...init, signal: withRequestTimeout(init.signal, ms) });
  } catch (err) {
    if (err?.name === 'TimeoutError') {
      throw new Error('서버 응답이 너무 늦어요. 잠시 후 다시 시도해 주세요.');
    }
    if (err instanceof TypeError && /fetch/i.test(String(err.message || ''))) {
      throw new Error('서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.');
    }
    throw err;
  }
}

const SERVER_RESTARTING_MESSAGE = '서버가 새로 켜지는 중이에요. 잠시 뒤 다시 눌러 주세요.';
/** 배포로 서버가 새로 켜지는 동안 기다렸다 다시 보내는 간격 */
const RESTART_RETRY_MS = [3000, 5000, 8000];

/** 우리 서버가 아니라 서버 앞단이 대신 답한 오류 (서버가 잠깐 꺼져 있음). 우리 서버의 오류는 늘 JSON이다 */
function isServerRestarting(status, raw) {
  if (![502, 503, 504].includes(status)) return false;
  try {
    return typeof JSON.parse(raw).ok !== 'boolean';
  } catch (_) {
    return true;
  }
}

function waitOrAbort(ms, signal) {
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, ms);
    if (signal?.aborted) abort();
    else signal?.addEventListener('abort', abort, { once: true });
  });
}

const LOGIN_NEEDED_MESSAGE = '로그인이 필요해요. 사이드 패널의 [계정]에서 로그인해 주세요.';

async function postAiApi(path, body, signal) {
  const base = getProxyBaseUrl();
  if (!base) throw new Error('API_BASE_URL이 설정되지 않았습니다.');

  const headers = await buildAuthHeaders();
  if (!headers.Authorization) {
    throw new Error(LOGIN_NEEDED_MESSAGE);
  }

  let response;
  let raw = '';
  for (let attempt = 0; ; attempt += 1) {
    response = await fetchWithTimeout(
      `${base}${path}`,
      { method: 'POST', headers, body: JSON.stringify(body), signal },
      AI_REQUEST_TIMEOUT_MS
    );
    raw = await response.text();
    if (!isServerRestarting(response.status, raw)) break;
    if (attempt >= RESTART_RETRY_MS.length) throw new Error(SERVER_RESTARTING_MESSAGE);
    await waitOrAbort(RESTART_RETRY_MS[attempt], signal);
  }

  let data = {};
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch (_) {
    data = {};
  }

  if (!response.ok || data.ok === false) {
    if (response.status === 401) {
      await clearAuthSession();
    }
    if (data.usage && sessionHasToken(await loadAuthSession())) {
      await mergeAuthUsage(data.usage);
    }
    const err = new Error(
      response.status === 401
        ? '로그인이 만료되었습니다. [계정]에서 다시 로그인해 주세요.'
        : data.error || `서버 오류 (${response.status})`
    );
    if (response.status === 401) err.code = 'AUTH_EXPIRED';
    if (response.status === 429 || data.code === 'USAGE_LIMIT') {
      err.code = 'USAGE_LIMIT';
    }
    throw err;
  }

  if (data.usage && sessionHasToken(await loadAuthSession())) {
    await mergeAuthUsage(data.usage);
  }

  return data;
}

function sessionHasToken(session) {
  return !!session?.token;
}

async function mergeAuthUsage(usage) {
  const session = await loadAuthSession();
  if (!session?.token) return;
  await saveAuthSession({ ...session, usage });
}

async function fetchAuthApi(path, options = {}) {
  const base = getProxyBaseUrl();
  if (!base) throw new Error('API_BASE_URL이 설정되지 않았습니다.');

  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (options.auth !== false) {
    const authHeaders = await buildAuthHeaders();
    if (authHeaders.Authorization) {
      headers.Authorization = authHeaders.Authorization;
    }
  }

  const response = await fetchWithTimeout(
    `${base}${path}`,
    {
      method: options.method || 'GET',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    },
    options.timeoutMs || AUTH_REQUEST_TIMEOUT_MS
  );

  let data = {};
  const raw = await response.text();
  let parsedJson = false;
  try {
    data = raw ? JSON.parse(raw) : {};
    parsedJson = !!raw;
  } catch (_) {
    data = {};
  }

  if (!response.ok || data.ok === false) {
    if (response.status === 401 && options.auth !== false) {
      await clearAuthSession();
    }
    let message;
    if (response.status === 401 && options.auth !== false) {
      message = '로그인이 만료되었습니다. 다시 로그인해 주세요.';
    } else if (data.error) {
      message = String(data.error).slice(0, 300);
    } else if (response.status === 404) {
      message =
        path.includes('/product-knowledge') ||
        path.includes('/store-policies') ||
        path.includes('/knowledge/')
          ? '실서버에 지식 API가 아직 없습니다. Railway에 최신 서버를 배포해야 저장됩니다.'
          : `API를 찾을 수 없습니다 (404). 경로: ${path}`;
    } else if (!parsedJson && raw) {
      message = `서버 응답이 올바르지 않습니다 (${response.status}).`;
    } else {
      message = `서버 오류 (${response.status})`;
    }
    const err = new Error(message);
    if (response.status === 401 && options.auth !== false) err.code = 'AUTH_EXPIRED';
    else if (data.code) err.code = data.code;
    else if (response.status === 404) err.code = 'NOT_FOUND';
    err.status = response.status;
    throw err;
  }

  return data;
}

async function persistLoginResponse(data) {
  await saveAuthSession({
    token: data.token,
    email: data.user?.email || '',
    displayName: data.user?.displayName || null,
    authProvider: data.user?.authProvider || 'email',
    planId: data.user?.planId,
    planName: data.user?.plan?.name || '',
    usage: data.usage || null,
    subscription: data.subscription || data.user?.subscription || null,
  });
  if (typeof trackAnalyticsEvent === 'function') {
    trackAnalyticsEvent('login_success', {
      provider: data.user?.authProvider || 'email',
    });
  }
  return data;
}

async function completeLoginFromToken(token) {
  await saveAuthSession({ token });
  const data = await refreshAccountUsage();
  if (!data || data.mode === 'dev') {
    throw new Error('로그인 정보를 불러오지 못했습니다.');
  }
  return data;
}

const KAKAO_LOGIN_TIMEOUT_MS = 5 * 60 * 1000;
const NAVER_LOGIN_TIMEOUT_MS = 5 * 60 * 1000;
const GOOGLE_LOGIN_TIMEOUT_MS = 5 * 60 * 1000;
const OAUTH_LOGIN_PROVIDERS = {
  google: { label: '구글', timeoutMs: GOOGLE_LOGIN_TIMEOUT_MS, successPage: '/google-success.html' },
  kakao: { label: '카카오', timeoutMs: KAKAO_LOGIN_TIMEOUT_MS, successPage: '/kakao-success.html' },
  naver: { label: '네이버', timeoutMs: NAVER_LOGIN_TIMEOUT_MS, successPage: '/naver-success.html' },
};
const oauthLoginPromises = {};

function startOAuthLoginFlow(provider) {
  const conf = OAUTH_LOGIN_PROVIDERS[provider];
  if (!conf) return Promise.reject(new Error('지원하지 않는 로그인 방식입니다.'));
  if (oauthLoginPromises[provider]) return oauthLoginPromises[provider];

  const base = getProxyBaseUrl();
  if (!base) return Promise.reject(new Error('API_BASE_URL이 설정되지 않았습니다.'));

  oauthLoginPromises[provider] = new Promise((resolve, reject) => {
    let tabId = null;
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error(`${conf.label} 로그인 시간이 초과되었습니다.`));
    }, conf.timeoutMs);

    function cleanup() {
      clearTimeout(timeout);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      oauthLoginPromises[provider] = null;
    }

    function onUpdated(updatedTabId, changeInfo, tab) {
      if (updatedTabId !== tabId || changeInfo.status !== 'complete' || !tab?.url) return;
      if (!tab.url.includes(conf.successPage)) return;

      try {
        const parsed = new URL(tab.url);
        const error = parsed.searchParams.get('error');
        const token = parsed.searchParams.get('token');

        if (error) {
          cleanup();
          reject(new Error(decodeURIComponent(error)));
          return;
        }

        if (!token) return;

        cleanup();
        chrome.tabs.remove(updatedTabId).catch(() => {});
        completeLoginFromToken(token).then(resolve).catch((err) => {
          chrome.tabs.update(updatedTabId, {
            url: `${base}${conf.successPage}?error=${encodeURIComponent(err.message || '로그인에 실패했습니다.')}`,
          }).catch(() => {});
          reject(err);
        });
      } catch (err) {
        cleanup();
        reject(err);
      }
    }

    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.create({ url: `${base}/api/auth/${provider}/login?source=extension` }, (tab) => {
      if (chrome.runtime.lastError || !tab?.id) {
        cleanup();
        reject(new Error(chrome.runtime.lastError?.message || `${conf.label} 로그인 창을 열 수 없습니다.`));
        return;
      }
      tabId = tab.id;
    });
  });

  return oauthLoginPromises[provider];
}

function startKakaoLoginFlow() {
  return startOAuthLoginFlow('kakao');
}

function startNaverLoginFlow() {
  return startOAuthLoginFlow('naver');
}

function startGoogleLoginFlow() {
  return startOAuthLoginFlow('google');
}

function loginWithOAuthProvider(provider, messageType, startFlow) {
  const label = OAUTH_LOGIN_PROVIDERS[provider]?.label || '';
  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({ type: messageType }, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        if (!response?.ok) {
          reject(new Error(response?.error || `${label} 로그인에 실패했습니다.`));
          return;
        }
        resolve(response.data);
      });
    });
  }

  return startFlow();
}

async function loginWithKakao() {
  return loginWithOAuthProvider('kakao', 'KAKAO_LOGIN', startKakaoLoginFlow);
}

async function loginWithNaver() {
  return loginWithOAuthProvider('naver', 'NAVER_LOGIN', startNaverLoginFlow);
}

async function loginWithGoogle() {
  return loginWithOAuthProvider('google', 'GOOGLE_LOGIN', startGoogleLoginFlow);
}

async function loginWithPassword(email, password) {
  const data = await fetchAuthApi('/api/auth/login', {
    method: 'POST',
    auth: false,
    body: { email, password },
  });

  return persistLoginResponse(data);
}

async function registerWithPassword(email, password) {
  await fetchAuthApi('/api/auth/register', {
    method: 'POST',
    auth: false,
    body: { email, password },
  });
  return loginWithPassword(email, password);
}

async function fetchServerHealth() {
  const base = getProxyBaseUrl();
  if (!base) return null;
  const response = await fetch(`${base}/health`);
  if (!response.ok) return null;
  return response.json();
}

async function logoutAccount() {
  try {
    await fetchAuthApi('/api/auth/logout', { method: 'POST' });
  } catch (_) {}
  await clearAuthSession();
}

async function refreshAccountUsage(options = {}) {
  const force = options.force === true;
  const session = await loadAuthSession();
  if (!session?.token) return null;

  const savedAt = Number(session.savedAt || 0);
  const stale = !savedAt || Date.now() - savedAt > ACCOUNT_SYNC_MS;
  if (!force && !stale && session.usage != null && session.subscription != null) {
    return {
      cached: true,
      usage: session.usage,
      subscription: session.subscription,
      user: session,
    };
  }

  if (accountSyncPromise) {
    if (!force) return accountSyncPromise;
    try {
      await accountSyncPromise;
    } catch (_) {}
  }

  accountSyncPromise = (async () => {
    try {
      const data = await fetchAuthApi('/api/auth/me');
      if (data.mode === 'dev') return { mode: 'dev' };
      const latest = await loadAuthSession();
      await saveAuthSession({
        ...(latest || session),
        email: data.user?.email || latest?.email || session.email,
        displayName: data.user?.displayName || latest?.displayName || session.displayName || null,
        authProvider: data.user?.authProvider || latest?.authProvider || session.authProvider || 'email',
        planId: data.user?.planId || latest?.planId || session.planId,
        planName: data.user?.plan?.name || latest?.planName || session.planName,
        usage: data.usage || latest?.usage || session.usage,
        subscription: data.subscription || data.user?.subscription || latest?.subscription || session.subscription,
      });
      return data;
    } catch (err) {
      if (err?.code === 'AUTH_EXPIRED' || /로그인/.test(String(err?.message || ''))) {
        await clearAuthSession();
      }
      throw err;
    }
  })();

  try {
    return await accountSyncPromise;
  } finally {
    accountSyncPromise = null;
  }
}

async function openBillingPage(planId = 'standard') {
  const session = await loadAuthSession();
  if (!session?.token) {
    throw new Error('로그인 후 구독할 수 있습니다.');
  }
  const params = new URLSearchParams({
    plan: planId,
    token: session.token,
  });
  if (typeof chrome !== 'undefined' && chrome.runtime?.id) {
    params.set('extId', chrome.runtime.id);
  }
  const url = `${getProxyBaseUrl()}/billing.html?${params.toString()}`;
  if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
    openOrReuseBillingTab(url);
    return url;
  }
  window.open(url, '_blank', 'noopener');
  return url;
}

// 결제 화면이 이미 열려 있으면 새 탭 대신 그 탭을 다시 쓴다.
function openOrReuseBillingTab(url) {
  let pattern = '';
  try {
    const u = new URL(url);
    pattern = `${u.origin}${u.pathname}*`;
  } catch {
    chrome.tabs.create({ url });
    return;
  }
  chrome.tabs.query({ url: pattern }, (tabs) => {
    if (chrome.runtime.lastError || !tabs?.length) {
      chrome.tabs.create({ url });
      return;
    }
    const [primary, ...dups] = [...tabs].sort(
      (a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0)
    );
    for (const dup of dups) chrome.tabs.remove(dup.id);
    chrome.tabs.update(primary.id, { active: true, url }, () => {
      if (primary.windowId != null) chrome.windows.update(primary.windowId, { focused: true });
    });
  });
}

async function openBillingManagePage() {
  const session = await loadAuthSession();
  if (!session?.token) {
    throw new Error('로그인 후 이용할 수 있습니다.');
  }
  const params = new URLSearchParams({
    token: session.token,
    view: 'manage',
  });
  if (typeof chrome !== 'undefined' && chrome.runtime?.id) {
    params.set('extId', chrome.runtime.id);
  }
  const url = `${getProxyBaseUrl()}/billing.html?${params.toString()}`;
  if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
    openOrReuseBillingTab(url);
    return url;
  }
  window.open(url, '_blank', 'noopener');
  return url;
}

async function fetchPaymentHistory() {
  const data = await fetchAuthApi('/api/billing/history');
  return data.history || [];
}

async function cancelSubscription() {
  const data = await fetchAuthApi('/api/billing/cancel-subscription', {
    method: 'POST',
    body: {},
  });
  const session = await loadAuthSession();
  if (session?.token) {
    await saveAuthSession({
      ...session,
      planId: data.user?.planId || session.planId,
      planName: data.user?.plan?.name || session.planName,
      usage: data.usage || session.usage,
      subscription: data.subscription || data.user?.subscription || session.subscription,
    });
  }
  return data;
}

async function undoCancelSubscription() {
  const data = await fetchAuthApi('/api/billing/undo-cancel', {
    method: 'POST',
    body: {},
  });
  const session = await loadAuthSession();
  if (session?.token) {
    await saveAuthSession({
      ...session,
      planId: data.user?.planId || session.planId,
      planName: data.user?.plan?.name || session.planName,
      usage: data.usage || session.usage,
      subscription: data.subscription || data.user?.subscription || session.subscription,
    });
  }
  return data;
}

function formatSubscriptionSummary(subscription) {
  if (!subscription) return '';
  if (subscription.active) {
    if (subscription.cancelled || subscription.status === 'cancelled') {
      return `구독 취소됨 · ${subscription.planName || subscription.planId} · ${subscription.expiresAt || '-'}까지 이용 · 자동결제 중단 · 만료 후 플랜 선택`;
    }
    const renewText = subscription.autoRenew ? ' · 만료일 자동 갱신' : '';
    const graceText = subscription.renewalGrace ? ' · 결제 재시도 중' : '';
    const pendingText = subscription.pendingPlanId
      ? ` · 만료일부터 ${subscription.pendingPlanName || subscription.pendingPlanId}로 전환 예약`
      : '';
    const cardText = subscription.cardLabel ? ` · 카드 ${subscription.cardLabel}` : '';
    if (subscription.planId !== 'pro') {
      return `구독 중 · ${subscription.planName || subscription.planId} · 만료 ${subscription.expiresAt || '-'}${renewText}${graceText}${pendingText}${cardText} · [플랜 변경] 가능`;
    }
    return `구독 중 · ${subscription.planName || subscription.planId} · 만료 ${subscription.expiresAt || '-'}${renewText}${graceText}${pendingText}${cardText}`;
  }
  return '무료 체험 이용 중 · [구독하기]에서 플랜 선택';
}

async function ensureAiCredentials(_apiKey) {
  if (!useAiProxy()) {
    throw new Error(
      'API_BASE_URL이 필요합니다. Gemini 키는 서버(GEMINI_API_KEY)에서만 사용합니다.'
    );
  }
  const secret = String(CONFIG.API_DEV_SECRET || '').trim();
  if (secret) return;
  const session = await loadAuthSession();
  if (session?.token) return;
  throw new Error(LOGIN_NEEDED_MESSAGE);
}

/** @deprecated 확장은 직접 Gemini를 호출하지 않습니다. 항상 false. */
function hasDirectGeminiKey(_apiKey) {
  return false;
}

function hasAiCredentials(_apiKey) {
  if (!useAiProxy()) return false;
  const secret = String(CONFIG.API_DEV_SECRET || '').trim();
  if (secret) return true;
  return false;
}

async function hasAiCredentialsAsync(_apiKey) {
  if (!useAiProxy()) return false;
  const secret = String(CONFIG.API_DEV_SECRET || '').trim();
  if (secret) return true;
  const session = await loadAuthSession();
  return !!session?.token;
}

function isUsageLimitError(err) {
  if (!err) return false;
  if (err.code === 'USAGE_LIMIT') return true;
  const text = String(err.message || err);
  return text.includes('한도') && text.includes('사용');
}

function formatUsageLimitMessage(message, success) {
  const base = String(message || '이번 달 답글 생성 한도에 도달했습니다.');
  const accountHint =
    '확장 프로그램 [계정]에서 사용량을 확인하거나 플랜을 업그레이드할 수 있습니다.';
  if (success > 0) {
    return `${base}\n\n이미 생성된 ${success}건은 저장되어 있습니다. ${accountHint}`;
  }
  return `${base}\n\n${accountHint}`;
}

function isTrialUsage(usage) {
  return !!usage?.trial || usage?.planId === 'none' || usage?.planName === '무료 체험';
}

function replyLimitReachedText(usage) {
  if (isTrialUsage(usage)) {
    return `무료 체험 답글 한도(${usage?.replyLimit || 10}건)를 모두 사용했습니다. [계정]에서 구독해 주세요.`;
  }
  return `이번 달 답글 생성 한도(${usage?.replyLimit || 0}건)를 모두 사용했습니다.`;
}

function getReplyRemaining(usage) {
  if (!usage || usage.locked) return null;
  if (typeof usage.replyRemaining === 'number') {
    return Math.max(0, usage.replyRemaining);
  }
  const used = Number(usage.replyUsed) || 0;
  const limit = Number(usage.replyLimit) || 0;
  return Math.max(0, limit - used);
}

function validateReplyGenerationCount(usage, requestedCount) {
  const count = Math.max(0, Number(requestedCount) || 0);
  if (!usage || usage.locked) {
    return {
      ok: false,
      usage,
      message:
        '구독 후 답글 생성을 이용할 수 있습니다.\n\n확장 프로그램 [계정]에서 구독을 확인해 주세요.',
    };
  }

  const remaining = getReplyRemaining(usage);
  if (remaining <= 0) {
    return {
      ok: false,
      usage,
      message: formatUsageLimitMessage(replyLimitReachedText(usage), 0),
      remaining: 0,
    };
  }

  if (count > remaining) {
    const scope = isTrialUsage(usage) ? '무료 체험' : '이번 달';
    return {
      ok: false,
      usage,
      message:
        `선택 ${count}건은 ${scope} 남은 한도(${remaining}건)를 초과합니다.\n\n` +
        `${remaining}건 이하로 선택하거나 [계정]에서 구독해 주세요.`,
      remaining,
    };
  }

  return { ok: true, usage, remaining };
}

async function ensureReplyGenerationAllowed(requestedCount) {
  if (!useAiProxy()) return { ok: true };
  await refreshAccountUsage({ force: true });
  const session = await loadAuthSession();
  if (Math.max(0, Number(requestedCount) || 0) <= 0) {
    return { ok: true, usage: session?.usage, remaining: getReplyRemaining(session?.usage) };
  }
  return validateReplyGenerationCount(session?.usage, requestedCount);
}

function isReplyGenerationBlockedMessage(message) {
  const text = String(message || '');
  return text.includes('한도') || text.includes('초과');
}

function buildReplyUsageNotice(usage, selectedCount, options = {}) {
  const selected = Math.max(0, Number(selectedCount) || 0);
  if (options.noLogin) {
    return {
      level: 'error',
      text: LOGIN_NEEDED_MESSAGE,
    };
  }
  if (options.loading) {
    return { level: 'ok', text: '사용량을 확인하는 중…' };
  }
  if (!usage) {
    return {
      level: 'warn',
      text: '사용량 정보를 불러오지 못했습니다. [계정]에서 로그인 상태를 확인해 주세요.',
    };
  }
  if (usage.locked) {
    return {
      level: 'error',
      text: '구독 후 답글 생성을 이용할 수 있습니다. 확장 프로그램 [계정]에서 구독해 주세요.',
    };
  }

  const remaining = getReplyRemaining(usage);
  const summary = formatUsageSummary(usage);
  if (remaining <= 0) {
    return {
      level: 'error',
      text: `${summary} · ${replyLimitReachedText(usage)}`,
    };
  }
  if (selected > remaining) {
    return {
      level: 'warn',
      text: `${summary} · 선택 ${selected}건은 남은 ${remaining}건을 초과합니다. ${remaining}건 이하로 선택해 주세요.`,
    };
  }
  return {
    level: 'ok',
    text: selected > 0 ? `${summary} · 선택 ${selected}건 생성 가능` : summary,
  };
}

function usageMeterPercent(used, limit) {
  const cap = Number(limit) || 0;
  if (cap <= 0) return 0;
  return Math.min(100, Math.round((Number(used || 0) / cap) * 100));
}

function escapeUsageText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function usageMeterBar(label, used, limit) {
  const safeUsed = Number(used || 0);
  const safeLimit = Number(limit || 0);
  const percent = usageMeterPercent(safeUsed, safeLimit);
  const tone = percent >= 90 ? 'danger' : percent >= 70 ? 'warn' : '';
  return `
    <div class="usage-block">
      <span class="usage-label">${label}</span>
      <span class="usage-count">${safeUsed}<span>/${safeLimit}</span></span>
      <span class="usage-bar" aria-hidden="true"><span class="usage-fill ${tone}" style="width:${percent}%"></span></span>
    </div>
  `;
}

function renderUsageMeterHtml(usage, selectedCount, options = {}) {
  const notice = buildReplyUsageNotice(usage, selectedCount, options);
  if (!usage || usage.locked || options.noLogin || options.loading) {
    return { level: notice.level, html: escapeUsageText(notice.text) };
  }

  const period = usage.periodLabel || (isTrialUsage(usage) ? '체험' : usage.period || '');
  if (options.compact) {
    return {
      level: notice.level,
      html: `
        <div class="usage-meter compact">
          ${usageMeterBar('답글', usage.replyUsed, usage.replyLimit)}
          ${usageMeterBar('말투', usage.toneUsed, usage.toneLimit)}
          ${period ? `<div class="usage-meter-note">${escapeUsageText(period)}</div>` : ''}
        </div>
      `,
    };
  }

  const plan = usage.planName || usage.planId || '플랜';
  const selected = Math.max(0, Number(selectedCount) || 0);
  const remaining = getReplyRemaining(usage);
  let note = '';
  if (remaining <= 0) note = replyLimitReachedText(usage);
  else if (selected > remaining) note = `선택 ${selected}건은 남은 ${remaining}건을 초과합니다.`;
  else if (selected > 0) note = `선택 ${selected}건 생성 가능`;

  return {
    level: notice.level,
    html: `
      <div class="usage-meter">
        <div class="usage-meter-plan">${escapeUsageText(plan)}<span>${escapeUsageText(period)}</span></div>
        ${usageMeterBar('답글', usage.replyUsed, usage.replyLimit)}
        ${usageMeterBar('말투', usage.toneUsed, usage.toneLimit)}
        ${note ? `<div class="usage-meter-note">${escapeUsageText(note)}</div>` : ''}
      </div>
    `,
  };
}

function formatUsageSummary(usage) {
  if (!usage) return '';
  if (usage.locked) {
    return '구독 전 · 결제 후 답글·말투 분석 이용';
  }
  const period = usage.periodLabel || (isTrialUsage(usage) ? '체험' : usage.period || '');
  return (
    `${usage.planName || usage.planId || '플랜'} · ` +
    `답글 ${usage.replyUsed}/${usage.replyLimit} · ` +
    `말투 ${usage.toneUsed}/${usage.toneLimit} (${period})`
  );
}
