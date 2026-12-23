import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

// 답글 고치기: 진짜 Gemini는 부르지 않고, 무엇을 보내고 무엇을 돌려주는지 본다
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-revise-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = path.join(tmp, 'app.db');
process.env.GEMINI_API_KEY = 'test-key';
process.env.GEMINI_MAX_RETRIES = '0';
process.env.ALLOW_REGISTRATION = 'true';
process.env.BILLING_MOCK = 'true';
process.env.RENEWAL_ENABLED = 'false';
const { setGeminiFetchForTests } = await import('../gemini.js');
const { app } = await import('../index.js');
const { loginUser, registerUser } = await import('../auth.js');

let server;
let token;
let sent = [];
let answer = '감사합니다.';
before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  registerUser({ email: 'revise@example.com', password: 'password1', planId: 'none' });
  token = loginUser({ email: 'revise@example.com', password: 'password1' }).token;
  setGeminiFetchForTests(async (_url, init) => {
    sent.push(JSON.parse(init.body));
    return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: answer }] } }] }) };
  });
});
after(async () => {
  setGeminiFetchForTests(null);
  await new Promise((r) => server.close(r));
});

async function generate(extra = {}) {
  sent = [];
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/generate-reply`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ channel: 'review', systemPrompt: '공손하게', row: { content: '포장이 꼼꼼해요' }, ...extra }),
  });
  return { status: res.status, data: await res.json(), prompt: sent[0]?.contents[0].parts[0].text || '', config: sent[0]?.generationConfig };
}

test('고치기를 안 쓰면 지시문은 그대로, 길이 상한만 걸린다', async () => {
  const r = await generate();
  assert.equal(r.status, 200);
  assert.doesNotMatch(r.prompt, /답글 고치기/);
  assert.equal(r.config.maxOutputTokens, 4096);
});

test('고치기: 지금 답글과 부탁을 함께 보내고 1건만 쓴다', async () => {
  const before_ = (await generate()).data.usage.replyUsed;
  const r = await generate({ revise: { request: '더\n정중하게', reply: '고마워요' } });
  assert.match(r.prompt, /지금 답글:\n고마워요/);
  assert.match(r.prompt, /판매자의 부탁: "더 정중하게"/);
  assert.match(r.prompt, /인용하거나/);
  assert.equal(sent.length, 1);
  assert.equal(r.data.usage.replyUsed, before_ + 1);
});

test('부탁은 100자까지. 넘거나 비면 AI를 부르지 않는다', async () => {
  for (const request of ['가'.repeat(101), '  ', undefined]) {
    assert.equal((await generate({ revise: { request, reply: 'a' } })).status, 400);
    assert.equal(sent.length, 0);
  }
});

test('답글이 너무 길면 끝난 문장까지만 남긴다', async () => {
  answer = '다른 답글도 드립니다. '.repeat(300);
  const { text } = (await generate({ revise: { request: '30개 뽑아줘', reply: 'a' } })).data;
  assert.ok(text.length <= 1000 && text.length > 900 && text.endsWith('드립니다.'));
});
