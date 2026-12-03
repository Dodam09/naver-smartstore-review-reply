import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, test } from 'node:test';

// 진짜 네이버는 부르지 않는다. 모든 네이버 응답은 가짜(fetch 바꿔치기)다.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-naver-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = path.join(tmp, 'app.db');
process.env.PORT = '18793';
process.env.APP_BASE_URL = 'https://app.example.test';
process.env.ALLOW_REGISTRATION = 'true';
process.env.BILLING_MOCK = 'true';
process.env.RENEWAL_ENABLED = 'false';
process.env.NAVER_CLIENT_ID = 'test-naver-client';
process.env.NAVER_CLIENT_SECRET = 'test-naver-secret';
process.env.NAVER_REDIRECT_URI = 'https://app.example.test/api/auth/naver/callback';
process.env.NAVER_LOGIN_PUBLIC = 'true';

const { app } = await import('../index.js');
const { setNaverFetchForTests, createNaverOAuthState } = await import('../naver.js');
const { createOAuthState } = await import('../kakao.js');
const { registerUser } = await import('../auth.js');
const { findUserById, findUserByNaverId, findUserByEmail } = await import('../db.js');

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

function fakeNaver({ id = 'naver-abc-123', email = 'seller@naver.com', tokenError = null } = {}) {
  setNaverFetchForTests(async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).startsWith('https://nid.naver.com/oauth2.0/token')) {
      if (tokenError) return jsonResponse(200, { error: tokenError, error_description: 'bad' });
      return jsonResponse(200, { access_token: 'fake-access', token_type: 'bearer', expires_in: '3600' });
    }
    if (String(url).startsWith('https://openapi.naver.com/v1/nid/me')) {
      return jsonResponse(200, {
        resultcode: '00',
        message: 'success',
        response: { id, email, nickname: '판매자' },
      });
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
  const res = await request('/api/auth/naver/login?source=extension');
  assert.equal(res.status, 302);
  return new URL(res.location).searchParams.get('state');
}

async function callback(query) {
  const res = await request(`/api/auth/naver/callback?${new URLSearchParams(query)}`);
  assert.equal(res.status, 302);
  const loc = new URL(res.location);
  assert.equal(loc.origin + loc.pathname, 'https://app.example.test/naver-success.html');
  return { token: loc.searchParams.get('token'), error: loc.searchParams.get('error') };
}

before(async () => {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  setNaverFetchForTests(null);
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(() => {
  calls = [];
  fakeNaver();
});

test('네이버 설정이 있으면 /health에 naverLoginEnabled가 켜진다', async () => {
  const res = await request('/health');
  assert.equal(res.data.naverLoginEnabled, true);
});

test('로그인 시작은 네이버 인증 주소로 보낸다', async () => {
  const res = await request('/api/auth/naver/login?source=extension');
  assert.equal(res.status, 302);
  const loc = new URL(res.location);
  assert.equal(loc.origin + loc.pathname, 'https://nid.naver.com/oauth2.0/authorize');
  assert.equal(loc.searchParams.get('response_type'), 'code');
  assert.equal(loc.searchParams.get('client_id'), 'test-naver-client');
  assert.equal(loc.searchParams.get('redirect_uri'), process.env.NAVER_REDIRECT_URI);
  assert.ok(loc.searchParams.get('state'));
  assert.equal(JSON.stringify(res).includes('test-naver-secret'), false);
});

test('신규 네이버 회원은 로그인되고 무료 체험(답글 10 · 말투 1)을 받는다', async () => {
  fakeNaver({ id: 'naver-new-1', email: 'new1@naver.com' });
  const state = await startLogin();
  const { token, error } = await callback({ code: 'c1', state });
  assert.equal(error, null);
  assert.ok(token);

  const tokenCall = calls.find((c) => c.url.startsWith('https://nid.naver.com/oauth2.0/token'));
  const sent = new URLSearchParams(String(tokenCall.init.body));
  assert.equal(sent.get('code'), 'c1');
  assert.equal(sent.get('state'), state);
  assert.equal(sent.get('client_secret'), 'test-naver-secret');
  const meCall = calls.find((c) => c.url.startsWith('https://openapi.naver.com/v1/nid/me'));
  assert.equal(meCall.init.headers.Authorization, 'Bearer fake-access');

  const me = await request('/api/auth/me', { token });
  assert.equal(me.status, 200);
  assert.equal(me.data.user.authProvider, 'naver');
  assert.equal(me.data.user.email, 'new1@naver.com');
  assert.equal(me.data.usage.replyLimit, 10);
  assert.equal(me.data.usage.toneLimit, 1);
  assert.equal(me.data.usage.replyUsed, 0);

  const row = findUserByNaverId('naver-new-1');
  assert.equal(row.auth_provider, 'naver');
  assert.equal(row.kakao_id, null);
});

test('같은 네이버 id로 다시 로그인하면 같은 계정이다', async () => {
  fakeNaver({ id: 'naver-again', email: 'again@naver.com' });
  const first = await callback({ code: 'a', state: await startLogin() });
  const second = await callback({ code: 'b', state: await startLogin() });
  const me1 = await request('/api/auth/me', { token: first.token });
  const me2 = await request('/api/auth/me', { token: second.token });
  assert.equal(me1.data.user.id, me2.data.user.id);
});

test('같은 이메일의 기존 계정과 자동으로 합치지 않는다', async () => {
  const existing = registerUser({ email: 'owner@naver.com', password: 'password1', planId: 'none' });
  fakeNaver({ id: 'naver-stranger', email: 'owner@naver.com' });
  const { token } = await callback({ code: 'x', state: await startLogin() });
  const me = await request('/api/auth/me', { token });
  assert.notEqual(me.data.user.id, existing.id);
  assert.equal(me.data.user.email, 'naver_naver-stranger@naver.user');
  assert.equal(findUserById(existing.id).naver_id, null);
  assert.equal(findUserByEmail('owner@naver.com').auth_provider, 'email');
});

test('state가 없거나 위조되면 거절하고 네이버를 부르지 않는다', async () => {
  for (const state of ['', 'garbage', 'abc.def', `${(await startLogin()).split('.')[0]}.tampered`]) {
    const res = await callback({ code: 'c', state });
    assert.equal(res.token, null);
    assert.match(res.error, /만료되었거나 올바르지 않습니다/);
  }
  assert.equal(calls.length, 0);
});

test('카카오용 state는 네이버에서 통하지 않는다', async () => {
  const res = await callback({ code: 'c', state: createOAuthState('extension') });
  assert.equal(res.token, null);
  assert.equal(calls.length, 0);
});

test('만료된 state는 거절한다', async (t) => {
  const realNow = Date.now;
  const state = createNaverOAuthState('extension');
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
  fakeNaver({ id: 'naver-fail', tokenError: 'invalid_request' });
  const res = await callback({ code: 'c', state: await startLogin() });
  assert.equal(res.token, null);
  assert.match(res.error, /네이버 로그인에 실패/);
  assert.equal(findUserByNaverId('naver-fail'), undefined);
});

test('네이버 설정이 없으면 로그인 시작은 503이고 /health도 꺼짐이다', async (t) => {
  const saved = process.env.NAVER_CLIENT_SECRET;
  t.after(() => {
    process.env.NAVER_CLIENT_SECRET = saved;
  });
  delete process.env.NAVER_CLIENT_SECRET;
  const res = await request('/api/auth/naver/login');
  assert.equal(res.status, 503);
  assert.equal(res.data.ok, false);
  const health = await request('/health');
  assert.equal(health.data.naverLoginEnabled, false);
});

test('NAVER_LOGIN_PUBLIC이 꺼져 있으면 버튼은 숨기고(health false) 로그인 주소는 살아 있다', async (t) => {
  const saved = process.env.NAVER_LOGIN_PUBLIC;
  t.after(() => {
    process.env.NAVER_LOGIN_PUBLIC = saved;
  });
  delete process.env.NAVER_LOGIN_PUBLIC;
  const health = await request('/health');
  assert.equal(health.data.naverLoginEnabled, false);
  const res = await request('/api/auth/naver/login?source=extension');
  assert.equal(res.status, 302);
});
