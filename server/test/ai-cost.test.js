import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

// 진짜 Gemini는 부르지 않는다. 사용량(usageMetadata)이 담긴 가짜 응답으로 비용 기록·집계를 본다.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-aicost-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = path.join(tmp, 'app.db');
process.env.GEMINI_API_KEY = 'test-key';
process.env.GEMINI_MAX_RETRIES = '0';
process.env.GEMINI_MODEL = 'gemini-3.8-flash';
process.env.ALLOW_REGISTRATION = 'true';
process.env.BILLING_MOCK = 'true';
process.env.RENEWAL_ENABLED = 'false';
process.env.ADMIN_SECRET = 'admin-test-secret';
process.env.USD_KRW = '1000';
delete process.env.AI_PRICES;

const { setGeminiFetchForTests } = await import('../gemini.js');
const { app } = await import('../index.js');
const { loginUser, registerUser } = await import('../auth.js');
const { computeCostUsd, priceFor } = await import('../ai-cost.js');
const { getDb } = await import('../db.js');

let server;
let baseUrl;

function fakeGemini({ prompt = 1000, output = 100, thought = 0 } = {}) {
  setGeminiFetchForTests(async () => ({
    ok: true,
    status: 200,
    headers: { get: () => null },
    async text() {
      return JSON.stringify({
        candidates: [{ content: { parts: [{ text: '배송이 늦어 죄송합니다. 다음에도 찾아 주세요.' }] } }],
        usageMetadata: { promptTokenCount: prompt, candidatesTokenCount: output, thoughtsTokenCount: thought },
      });
    },
  }));
}

function request(pathname, { method = 'GET', token, body, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body == null ? null : Buffer.from(JSON.stringify(body));
    const req = http.request(
      new URL(pathname, baseUrl),
      {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...headers,
          ...(payload ? { 'Content-Length': payload.length } : {}),
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          resolve({ status: res.statusCode, data: raw ? JSON.parse(raw) : {} });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

const admin = { 'x-admin-secret': 'admin-test-secret' };

before(async () => {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  setGeminiFetchForTests(null);
  await new Promise((resolve) => server.close(resolve));
});

test('가격: 생각 토큰은 출력 값으로 치고, 이름 뒤 꼬리(-preview)도 맞춘다', () => {
  // 3.8 Flash: 입력 0.75, 출력 3.75 (100만 토큰당 달러)
  assert.equal(computeCostUsd('gemini-3.8-flash', { prompt: 1_000_000 }), 0.75);
  assert.equal(computeCostUsd('gemini-3.8-flash', { output: 500_000, thought: 500_000 }), 3.75);
  assert.deepEqual(priceFor('gemini-3.8-flash-preview'), priceFor('gemini-3.8-flash'));
  assert.deepEqual(priceFor('unknown-model'), { in: 0, out: 0 });
});

test('관리자 비용 화면은 비밀키 없이는 막힌다', async () => {
  const res = await request('/api/admin/ai-cost');
  assert.equal(res.status, 403);
});

test('답글을 만들면 사용자·기능·모델별로 비용이 쌓인다', async () => {
  const user = registerUser({ email: 'cost1@example.com', password: 'password1', planId: 'none' });
  const session = loginUser({ email: 'cost1@example.com', password: 'password1' });
  const body = {
    channel: 'review',
    systemPrompt: '짧고 공손하게 답글만 작성하세요.',
    row: { content: '포장이 꼼꼼하고 좋았어요', product: '테스트상품' },
    model: 'gemini-9-ultra-expensive',
  };

  fakeGemini({ prompt: 2000, output: 100, thought: 0 });
  const r1 = await request('/api/generate-reply', { method: 'POST', token: session.token, body });
  assert.equal(r1.status, 200, JSON.stringify(r1.data));
  fakeGemini({ prompt: 2000, output: 100, thought: 400 });
  const r2 = await request('/api/generate-reply', { method: 'POST', token: session.token, body: { ...body, channel: 'inquiry' } });
  assert.equal(r2.status, 200, JSON.stringify(r2.data));

  const res = await request('/api/admin/ai-cost?days=30', { headers: admin });
  assert.equal(res.status, 200);
  const d = res.data;
  assert.equal(d.usdKrw, 1000);
  assert.equal(d.currentModel, 'gemini-3.8-flash');

  // 확장이 보낸 비싼 모델 이름은 무시되고 서버 모델로 기록된다
  assert.deepEqual(d.byModel.map((m) => m.model), ['gemini-3.8-flash']);

  const c1 = computeCostUsd('gemini-3.8-flash', { prompt: 2000, output: 100 });
  const c2 = computeCostUsd('gemini-3.8-flash', { prompt: 2000, output: 100, thought: 400 });
  assert.ok(Math.abs(d.today.costUsd - (c1 + c2)) < 1e-12);
  assert.equal(d.today.calls, 2);
  assert.equal(d.month.calls, 2);
  assert.equal(d.today.thoughtTokens, 400);

  const features = Object.fromEntries(d.byFeature.map((f) => [f.feature, f]));
  assert.equal(features.reply_review.calls, 1);
  assert.equal(features.reply_inquiry.calls, 1);
  assert.equal(features.reply_review.label, '리뷰 답글');

  assert.equal(d.byUser[0].userId, user.id);
  assert.equal(d.byUser[0].email, 'cost1@example.com');
  assert.equal(d.byUser[0].calls, 2);

  assert.equal(d.daily.length, 1);
  assert.equal(d.daily[0].calls, 2);
});

test('하루씩 보기: 어제만 · 오늘만 나뉜다', async () => {
  const calls = async (q) => (await request(`/api/admin/ai-cost?${q}`, { headers: admin })).data.total.calls;
  const [today, yesterday] = [await calls('days=1&ago=0'), await calls('days=1&ago=1')];
  const { lastInsertRowid } = getDb()
    .prepare(`INSERT INTO ai_usage_log (created_at, user_id, feature, model) VALUES (datetime('now', '-1 days'), 1, 'reply_review', 'gemini-3.8-flash')`)
    .run();
  assert.equal(await calls('days=1&ago=1'), yesterday + 1);
  assert.equal(await calls('days=1&ago=0'), today);
  assert.equal(await calls('days=1&ago=2'), 0);
  getDb().prepare('DELETE FROM ai_usage_log WHERE id = ?').run(lastInsertRowid);
});

test('사용량 정보가 없는 응답은 기록하지 않는다', async () => {
  const before = (await request('/api/admin/ai-cost?days=0', { headers: admin })).data.total.calls;
  setGeminiFetchForTests(async () => ({
    ok: true,
    status: 200,
    headers: { get: () => null },
    async text() {
      return JSON.stringify({ candidates: [{ content: { parts: [{ text: '감사합니다.' }] } }] });
    },
  }));
  registerUser({ email: 'cost2@example.com', password: 'password1', planId: 'none' });
  const session = loginUser({ email: 'cost2@example.com', password: 'password1' });
  await request('/api/generate-reply', {
    method: 'POST',
    token: session.token,
    body: { channel: 'review', systemPrompt: '짧게 답하세요.', row: { content: '좋아요' } },
  });
  const afterCalls = (await request('/api/admin/ai-cost?days=0', { headers: admin })).data.total.calls;
  assert.equal(afterCalls, before);
});

test('계정별 사용 내역: 그 계정 것만, 고치기는 따로, 빠진 횟수와 한 건씩 기록', async () => {
  const user = registerUser({ email: 'cost3@example.com', password: 'password1', planId: 'none' });
  const session = loginUser({ email: 'cost3@example.com', password: 'password1' });
  const body = { channel: 'review', systemPrompt: '짧게', row: { content: '좋아요' } };
  fakeGemini({ prompt: 1000, output: 100, thought: 50 });
  await request('/api/generate-reply', { method: 'POST', token: session.token, body });
  await request('/api/generate-reply', { method: 'POST', token: session.token, body: { ...body, revise: { request: '더 짧게', reply: '감사합니다' } } });

  const url = `/api/admin/ai-cost/users/${user.id}`;
  assert.equal((await request(url)).status, 403);
  assert.equal((await request('/api/admin/ai-cost/users/999999', { headers: admin })).status, 404);
  const { data } = await request(url, { headers: admin });
  assert.equal(data.user.email, 'cost3@example.com');
  assert.deepEqual([data.total.calls, data.total.promptTokens, data.total.thoughtTokens], [2, 2000, 100]);
  assert.deepEqual(data.charged, { reply: 2, tone: 0 });
  assert.deepEqual(data.byFeature.map((f) => f.label).sort(), ['답글 고치기(리뷰)', '리뷰 답글']);
  assert.equal(data.items[0].feature, 'revise_review');
  assert.equal(data.items.length, 2);
  assert.equal(data.hasMore, false);
  const older = (await request(`${url}?before=${data.items[0].id}`, { headers: admin })).data.items;
  assert.deepEqual(older.map((i) => i.id), [data.items[1].id]);
});
