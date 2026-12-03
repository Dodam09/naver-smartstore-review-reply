import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, test } from 'node:test';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-login-limit-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = path.join(tmp, 'app.db');
process.env.PORT = '18794';
process.env.ALLOW_REGISTRATION = 'true';
process.env.BILLING_MOCK = 'true';
process.env.RENEWAL_ENABLED = 'false';

const { app } = await import('../index.js');
const { registerUser } = await import('../auth.js');
const { resetLoginLimitsForTests } = await import('../login-limit.js');

let server;
let baseUrl;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  registerUser({ email: 'owner@test.kr', password: 'correct-pass-1' });
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(() => resetLoginLimitsForTests());

async function post(pathname, body, ip = '10.0.0.1') {
  const res = await fetch(`${baseUrl}${pathname}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

test('비밀번호 5번 틀리면 맞는 비밀번호도 잠깐 막힘', async () => {
  for (let i = 0; i < 5; i += 1) {
    const r = await post('/api/auth/login', { email: 'owner@test.kr', password: 'wrong-pass' });
    assert.equal(r.status, 401);
  }
  const blocked = await post('/api/auth/login', { email: 'OWNER@test.kr', password: 'correct-pass-1' });
  assert.equal(blocked.status, 429);
  assert.match(blocked.data.error, /분 뒤에 다시/);
});

test('맞게 로그인하면 틀린 횟수가 지워짐', async () => {
  for (let i = 0; i < 4; i += 1) {
    await post('/api/auth/login', { email: 'owner@test.kr', password: 'wrong-pass' });
  }
  const ok = await post('/api/auth/login', { email: 'owner@test.kr', password: 'correct-pass-1' });
  assert.equal(ok.status, 200);
  assert.ok(ok.data.token);
  const again = await post('/api/auth/login', { email: 'owner@test.kr', password: 'wrong-pass' });
  assert.equal(again.status, 401);
});

test('한 주소에서 30번 넘게 시도하면 막힘', async () => {
  for (let i = 0; i < 30; i += 1) {
    const r = await post('/api/auth/login', { email: `nobody${i}@test.kr`, password: 'x' }, '10.9.9.9');
    assert.equal(r.status, 401);
  }
  const blocked = await post('/api/auth/login', { email: 'owner@test.kr', password: 'correct-pass-1' }, '10.9.9.9');
  assert.equal(blocked.status, 429);
  const other = await post('/api/auth/login', { email: 'owner@test.kr', password: 'correct-pass-1' }, '10.1.1.1');
  assert.equal(other.status, 200);
});

test('가입은 한 주소에서 5번까지만', async () => {
  for (let i = 0; i < 5; i += 1) {
    const r = await post('/api/auth/register', { email: `new${i}@test.kr`, password: 'long-enough-1' }, '10.2.2.2');
    assert.equal(r.status, 201);
  }
  const blocked = await post('/api/auth/register', { email: 'new9@test.kr', password: 'long-enough-1' }, '10.2.2.2');
  assert.equal(blocked.status, 429);
});

test('너무 긴 비밀번호는 가입 거절, 로그인은 실패 처리', async () => {
  const long = 'a'.repeat(129);
  const reg = await post('/api/auth/register', { email: 'long@test.kr', password: long });
  assert.equal(reg.status, 400);
  assert.match(reg.data.error, /128자 이하/);
  const login = await post('/api/auth/login', { email: 'owner@test.kr', password: long });
  assert.equal(login.status, 401);
});
