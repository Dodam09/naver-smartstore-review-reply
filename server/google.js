import crypto from 'node:crypto';

// 구글 로그인(OAuth 2.0 웹 방식). 범위는 openid·email·profile 기본만 쓴다(구글 심사 불필요).
// 환경변수는 호출할 때마다 읽는다(테스트에서 바꿀 수 있게).
const STATE_TTL_MS = 10 * 60 * 1000;
const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';
const SCOPES = 'openid email profile';

let fetchImpl = (...args) => fetch(...args);

/** 테스트 전용: 진짜 구글 대신 가짜 응답을 쓰게 한다. null이면 원래 fetch. */
export function setGoogleFetchForTests(fn) {
  fetchImpl = typeof fn === 'function' ? fn : (...args) => fetch(...args);
}

function clientId() {
  return String(process.env.GOOGLE_CLIENT_ID || '').trim();
}

function clientSecret() {
  return String(process.env.GOOGLE_CLIENT_SECRET || '').trim();
}

function resolveAppBaseUrl() {
  const explicit = String(process.env.APP_BASE_URL || '').trim().replace(/\/$/, '');
  if (explicit) return explicit;

  const railwayDomain = String(process.env.RAILWAY_PUBLIC_DOMAIN || '').trim();
  if (railwayDomain) return `https://${railwayDomain}`.replace(/\/$/, '');

  const port = process.env.PORT || 8787;
  return `http://127.0.0.1:${port}`;
}

export function isGoogleConfigured() {
  return !!(clientId() && clientSecret());
}

export function getGoogleRedirectUri() {
  const explicit = String(process.env.GOOGLE_REDIRECT_URI || '').trim().replace(/\/$/, '');
  if (explicit) return explicit;
  return `${resolveAppBaseUrl()}/api/auth/google/callback`;
}

function stateSign(data) {
  return crypto.createHmac('sha256', `google-state:${clientSecret()}`).update(data).digest('base64url');
}

export function createGoogleOAuthState(source = 'web') {
  const payload = {
    p: 'google',
    source,
    t: Date.now(),
    n: crypto.randomBytes(12).toString('hex'),
  };
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${data}.${stateSign(data)}`;
}

export function consumeGoogleOAuthState(state) {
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
    if (payload.p !== 'google') return null;
    const age = Date.now() - Number(payload.t);
    if (!Number.isFinite(age) || age < 0 || age > STATE_TTL_MS) return null;
    return { source: payload.source === 'extension' ? 'extension' : 'web' };
  } catch {
    return null;
  }
}

export function buildGoogleAuthorizeUrl(state) {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId(),
    redirect_uri: getGoogleRedirectUri(),
    scope: SCOPES,
    state,
    // 여러 구글 계정을 쓰는 판매자가 계정을 고를 수 있게
    prompt: 'select_account',
    access_type: 'online',
    include_granted_scopes: 'true',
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

export async function exchangeGoogleCodeForToken(code) {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: clientId(),
    client_secret: clientSecret(),
    code: String(code || ''),
    redirect_uri: getGoogleRedirectUri(),
  });

  const response = await fetchImpl(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
    body,
  });
  const { data } = await readJson(response);

  if (!response.ok || !data.access_token) {
    console.error('Google token exchange failed', {
      status: response.status,
      error: data.error || '',
      redirectUri: getGoogleRedirectUri(),
    });
    if (data.error === 'invalid_client' || data.error === 'unauthorized_client') {
      throw new Error('구글 로그인 설정(Client ID/Secret)이 맞지 않습니다. 관리자에게 문의해 주세요.');
    }
    if (data.error === 'redirect_uri_mismatch') {
      throw new Error('구글 로그인 리디렉션 주소 설정이 맞지 않습니다. 관리자에게 문의해 주세요.');
    }
    throw new Error('구글 로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.');
  }
  return data;
}

export async function fetchGoogleUser(accessToken) {
  const response = await fetchImpl(USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const { data } = await readJson(response);
  if (!response.ok || !data?.sub) {
    console.error('Google userinfo fetch failed', { status: response.status });
    throw new Error('구글 사용자 정보를 가져오지 못했습니다.');
  }
  return data;
}

export function buildGoogleSuccessUrl({ token, error }) {
  const base = `${resolveAppBaseUrl()}/google-success.html`;
  const params = new URLSearchParams();
  if (token) params.set('token', token);
  if (error) params.set('error', String(error));
  const query = params.toString();
  return query ? `${base}?${query}` : base;
}
