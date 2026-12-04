import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, test } from 'node:test';

// 진짜 구글은 부르지 않는다. 모든 구글 응답은 가짜(fetch 바꿔치기)다.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-google-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = path.join(tmp, 'app.db');
process.env.PORT = '18794';
process.env.APP_BASE_URL = 'https://app.example.test';
process.env.ALLOW_REGISTRATION = 'true';
process.env.BILLING_MOCK = 'true';
process.env.RENEWAL_ENABLED = 'false';
process.env.GOOGLE_CLIENT_ID = 'test-google-client.apps.googleusercontent.com';
process.env.GOOGLE_CLIENT_SECRET = 'test-google-secret';
delete process.env.GOOGLE_REDIRECT_URI;

const { app } = await import('../index.js');
const { setGoogleFetchForTests, createGoogleOAuthState } = await import('../google.js');
const { createNaverOAuthState } = await import('../naver.js');
const { registerUser } = await import('../auth.js');
const { findUserById, findUserByGoogleId, findUserByEmail } = await import('../db.js');

const REDIRECT = 'https://app.example.test/api/auth/google/callback';
let server;
let baseUrl;
let calls = [];

function jsonResponse(status, data) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() {
      return JSON.stringify(data);
    },
  };
}

function fakeGoogle({ sub = 'g-123', email = 'seller@gmail.com', verified = true, tokenError = null } = {}) {
  setGoogleFetchForTests(async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).startsWith('https://oauth2.googleapis.com/token')) {
      if (tokenError) return jsonResponse(400, { error: tokenError });
      return jsonResponse(200, { access_token: 'fake-access', token_type: 'Bearer', expires_in: 3599 });
    }
    if (String(url).startsWith('https://openidconnect.googleapis.com/v1/userinfo')) {
      return jsonResponse(200, { sub, email, email_verified: verified, name: '판매자' });
    }
    throw new Error(`unexpected url ${url}`);
  });
}

function request(pathname, { token } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      new URL(pathname, baseUrl),
      { method: 'GET', headers: token ? { Authorization: `Bearer ${token}` } : {} },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          let data = {};
          try {
            data = raw ? JSON.parse(raw) : {};
          } catch {
            data = { raw };
          }
          resolve({ status: res.statusCode, location: res.headers.location || '', data });
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

async function startLogin() {
  const res = await request('/api/auth/google/login?source=extension');
  assert.equal(res.status, 302);
  return new URL(res.location).searchParams.get('state');
}

async function callback(query) {
  const res = await request(`/api/auth/google/callback?${new URLSearchParams(query)}`);
  assert.equal(res.status, 302);
  const loc = new URL(res.location);
  assert.equal(loc.origin + loc.pathname, 'https://app.example.test/google-success.html');
  return { token: loc.searchParams.get('token'), error: loc.searchParams.get('error') };
}

before(async () => {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  setGoogleFetchForTests(null);
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(() => {
  calls = [];
  fakeGoogle();
});

test('구글 설정이 있으면 /health에 googleLoginEnabled가 켜진다', async () => {
  const res = await request('/health');
  assert.equal(res.data.googleLoginEnabled, true);
});

test('로그인 시작은 구글 인증 주소로, 기본 범위(openid email profile)만 요청한다', async () => {
  const res = await request('/api/auth/google/login?source=extension');
  assert.equal(res.status, 302);
  const loc = new URL(res.location);
  assert.equal(loc.origin + loc.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(loc.searchParams.get('response_type'), 'code');
  assert.equal(loc.searchParams.get('client_id'), process.env.GOOGLE_CLIENT_ID);
  assert.equal(loc.searchParams.get('redirect_uri'), REDIRECT);
  assert.equal(loc.searchParams.get('scope'), 'openid email profile');
  assert.ok(loc.searchParams.get('state'));
  assert.equal(JSON.stringify(res).includes('test-google-secret'), false);
});

test('신규 구글 회원은 로그인되고 무료 체험(답글 10 · 말투 1)을 받는다', async () => {
  fakeGoogle({ sub: 'g-new-1', email: 'New1@Gmail.com' });
  const state = await startLogin();
  const { token, error } = await callback({ code: 'c1', state });
  assert.equal(error, null);
  assert.ok(token);

  const tokenCall = calls.find((c) => c.url.startsWith('https://oauth2.googleapis.com/token'));
  const sent = new URLSearchParams(String(tokenCall.init.body));
  assert.equal(sent.get('code'), 'c1');
  assert.equal(sent.get('grant_type'), 'authorization_code');
  assert.equal(sent.get('redirect_uri'), REDIRECT);
  assert.equal(sent.get('client_secret'), 'test-google-secret');
  const meCall = calls.find((c) => c.url.startsWith('https://openidconnect.googleapis.com/v1/userinfo'));
  assert.equal(meCall.init.headers.Authorization, 'Bearer fake-access');

  const me = await request('/api/auth/me', { token });
  assert.equal(me.status, 200);
  assert.equal(me.data.user.authProvider, 'google');
  assert.equal(me.data.user.email, 'new1@gmail.com');
  assert.equal(me.data.usage.replyLimit, 10);
  assert.equal(me.data.usage.toneLimit, 1);
  assert.equal(me.data.usage.replyUsed, 0);

  const row = findUserByGoogleId('g-new-1');
  assert.equal(row.auth_provider, 'google');
  assert.equal(row.kakao_id, null);
  assert.equal(row.naver_id, null);
});

test('같은 구글 id로 다시 로그인하면 같은 계정이다', async () => {
  fakeGoogle({ sub: 'g-again', email: 'again@gmail.com' });
  const first = await callback({ code: 'a', state: await startLogin() });
  const second = await callback({ code: 'b', state: await startLogin() });
  const me1 = await request('/api/auth/me', { token: first.token });
  const me2 = await request('/api/auth/me', { token: second.token });
  assert.equal(me1.data.user.id, me2.data.user.id);
});

test('확인되지 않은 이메일은 쓰지 않는다', async () => {
  fakeGoogle({ sub: 'g-unverified', email: 'someone@example.com', verified: false });
  const { token } = await callback({ code: 'u', state: await startLogin() });
  const me = await request('/api/auth/me', { token });
  assert.equal(me.data.user.email, 'google_g-unverified@google.user');
});

test('같은 이메일의 기존 계정과 자동으로 합치지 않는다', async () => {
  const existing = registerUser({ email: 'owner@gmail.com', password: 'password1', planId: 'none' });
  fakeGoogle({ sub: 'g-stranger', email: 'owner@gmail.com' });
  const { token } = await callback({ code: 'x', state: await startLogin() });
  const me = await request('/api/auth/me', { token });
  assert.notEqual(me.data.user.id, existing.id);
  assert.equal(me.data.user.email, 'google_g-stranger@google.user');
  assert.equal(findUserById(existing.id).google_id, null);
  assert.equal(findUserByEmail('owner@gmail.com').auth_provider, 'email');
});

test('구글 계정은 이메일·비밀번호 로그인으로 들어올 수 없다', async () => {
  fakeGoogle({ sub: 'g-pw', email: 'pw@gmail.com' });
  await callback({ code: 'p', state: await startLogin() });
  const res = await new Promise((resolve, reject) => {
    const body = JSON.stringify({ email: 'pw@gmail.com', password: 'anything1' });
    const req = http.request(
      new URL('/api/auth/login', baseUrl),
      { method: 'POST', headers: { 'Content-Type': 'application/json' } },
      (r) => {
        const chunks = [];
        r.on('data', (c) => chunks.push(c));
        r.on('end', () => resolve({ status: r.statusCode, data: JSON.parse(Buffer.concat(chunks).toString('utf8')) }));
      }
    );
    req.on('error', reject);
    req.end(body);
  });
  assert.equal(res.status, 401);
  assert.match(res.data.error, /구글 로그인/);
});

test('state가 없거나 위조되면 거절하고 구글을 부르지 않는다', async () => {
  for (const state of ['', 'garbage', 'abc.def', `${(await startLogin()).split('.')[0]}.tampered`]) {
    const res = await callback({ code: 'c', state });
    assert.equal(res.token, null);
    assert.match(res.error, /만료되었거나 올바르지 않습니다/);
  }
  assert.equal(calls.length, 0);
});

test('네이버용 state는 구글에서 통하지 않는다', async () => {
  const res = await callback({ code: 'c', state: createNaverOAuthState('extension') });
  assert.equal(res.token, null);
  assert.equal(calls.length, 0);
});

test('만료된 state는 거절한다', async (t) => {
  const realNow = Date.now;
  const state = createGoogleOAuthState('extension');
  t.after(() => {
    Date.now = realNow;
  });
  Date.now = () => realNow() + 11 * 60 * 1000;
  const res = await callback({ code: 'c', state });
  assert.equal(res.token, null);
  assert.equal(calls.length, 0);
});

test('사용자가 취소하면 취소 안내로 돌아간다', async () => {
  const res = await callback({ error: 'access_denied', state: await startLogin() });
  assert.match(res.error, /취소/);
  assert.equal(calls.length, 0);
});

test('토큰 발급이 실패하면 오류로 돌아가고 계정을 만들지 않는다', async () => {
  fakeGoogle({ sub: 'g-fail', tokenError: 'invalid_grant' });
  const res = await callback({ code: 'c', state: await startLogin() });
  assert.equal(res.token, null);
  assert.match(res.error, /구글 로그인에 실패/);
  assert.equal(findUserByGoogleId('g-fail'), undefined);
});

test('구글 설정이 없으면 로그인 시작은 503이고 /health도 꺼짐이다', async (t) => {
  const saved = process.env.GOOGLE_CLIENT_SECRET;
  t.after(() => {
    process.env.GOOGLE_CLIENT_SECRET = saved;
  });
  delete process.env.GOOGLE_CLIENT_SECRET;
  const res = await request('/api/auth/google/login');
  assert.equal(res.status, 503);
  assert.equal(res.data.ok, false);
  const health = await request('/health');
  assert.equal(health.data.googleLoginEnabled, false);
});
