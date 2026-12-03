import crypto from 'node:crypto';

// 네이버 로그인(네아로). 환경변수는 호출할 때마다 읽는다(테스트에서 바꿀 수 있게).
const STATE_TTL_MS = 10 * 60 * 1000;
const AUTHORIZE_URL = 'https://nid.naver.com/oauth2.0/authorize';
const TOKEN_URL = 'https://nid.naver.com/oauth2.0/token';
const PROFILE_URL = 'https://openapi.naver.com/v1/nid/me';

let fetchImpl = (...args) => fetch(...args);

/** 테스트 전용: 진짜 네이버 대신 가짜 응답을 쓰게 한다. null이면 원래 fetch. */
export function setNaverFetchForTests(fn) {
  fetchImpl = typeof fn === 'function' ? fn : (...args) => fetch(...args);
}

function clientId() {
  return String(process.env.NAVER_CLIENT_ID || '').trim();
}

function clientSecret() {
  return String(process.env.NAVER_CLIENT_SECRET || '').trim();
}

function resolveAppBaseUrl() {
  const explicit = String(process.env.APP_BASE_URL || '').trim().replace(/\/$/, '');
  if (explicit) return explicit;

  const railwayDomain = String(process.env.RAILWAY_PUBLIC_DOMAIN || '').trim();
  if (railwayDomain) return `https://${railwayDomain}`.replace(/\/$/, '');

  const port = process.env.PORT || 8787;
  return `http://127.0.0.1:${port}`;
}

export function isNaverConfigured() {
  return !!(clientId() && clientSecret());
}

/**
 * 확장에 [네이버로 시작] 버튼을 보여줄지. 네이버 검수 통과 전에는 꺼 둔다.
 * NAVER_LOGIN_PUBLIC=true 일 때만 /health 의 naverLoginEnabled 가 켜진다.
 */
export function isNaverLoginPublic() {
  return String(process.env.NAVER_LOGIN_PUBLIC || '').trim().toLowerCase() === 'true';
}

export function getNaverRedirectUri() {
  const explicit = String(process.env.NAVER_REDIRECT_URI || '').trim().replace(/\/$/, '');
  if (explicit) return explicit;
  return `${resolveAppBaseUrl()}/api/auth/naver/callback`;
}

function stateSign(data) {
  return crypto.createHmac('sha256', `naver-state:${clientSecret()}`).update(data).digest('base64url');
}

export function createNaverOAuthState(source = 'web') {
  const payload = {
    p: 'naver',
    source,
    t: Date.now(),
    n: crypto.randomBytes(12).toString('hex'),
  };
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${data}.${stateSign(data)}`;
}

export function consumeNaverOAuthState(state) {
  const raw = String(state || '');
  const dot = raw.lastIndexOf('.');
  if (dot <= 0 || !clientSecret()) return null;

  const data = raw.slice(0, dot);
  const sigBuf = Buffer.from(raw.slice(dot + 1));
  const expectedBuf = Buffer.from(stateSign(data));
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (payload.p !== 'naver') return null;
    const age = Date.now() - Number(payload.t);
    if (!Number.isFinite(age) || age < 0 || age > STATE_TTL_MS) return null;
    return { source: payload.source === 'extension' ? 'extension' : 'web' };
  } catch {
    return null;
  }
}

export function buildNaverAuthorizeUrl(state) {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId(),
    redirect_uri: getNaverRedirectUri(),
    state,
  });
  return `${AUTHORIZE_URL}?${params.toString()}`;
}

async function readJson(response) {
  const rawText = await response.text();
  try {
    return { data: rawText ? JSON.parse(rawText) : {}, rawText };
  } catch {
    return { data: {}, rawText };
  }
}

export async function exchangeNaverCodeForToken(code, state) {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: clientId(),
    client_secret: clientSecret(),
    code: String(code || ''),
    state: String(state || ''),
  });

  const response = await fetchImpl(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
    body,
  });
  const { data } = await readJson(response);

  // 네이버는 실패해도 200으로 error 필드를 주는 경우가 있다.
  if (!response.ok || !data.access_token) {
    console.error('Naver token exchange failed', {
      status: response.status,
      error: data.error || '',
      redirectUri: getNaverRedirectUri(),
    });
    if (data.error === 'invalid_client') {
      throw new Error('네이버 로그인 설정(Client ID/Secret)이 맞지 않습니다. 관리자에게 문의해 주세요.');
    }
    throw new Error('네이버 로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.');
  }
  return data;
}

export async function fetchNaverUser(accessToken) {
  const response = await fetchImpl(PROFILE_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const { data } = await readJson(response);
  const profile = data?.response || {};
  if (!response.ok || data?.resultcode !== '00' || !profile.id) {
    console.error('Naver profile fetch failed', {
      status: response.status,
      resultcode: data?.resultcode || '',
    });
    throw new Error('네이버 사용자 정보를 가져오지 못했습니다.');
  }
  return profile;
}

export function buildNaverSuccessUrl({ token, error }) {
  const base = `${resolveAppBaseUrl()}/naver-success.html`;
  const params = new URLSearchParams();
  if (token) params.set('token', token);
  if (error) params.set('error', String(error));
  const query = params.toString();
  return query ? `${base}?${query}` : base;
}
