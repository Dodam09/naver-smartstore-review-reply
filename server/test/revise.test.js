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

test('상품문의 고치기: 지금 답글의 사실은 지키고, 확인 요청을 새로 만들지 않는다', async () => {
  registerUser({ email: 'revise3@example.com', password: 'password1', planId: 'none' });
  token = loginUser({ email: 'revise3@example.com', password: 'password1' }).token;
  const row = { id: '77', content: '세탁기에 돌려도 되나요? 재고 있나요?', product: '순면 수건' };
  const reply = '30도 이하 물로 세탁해 주세요. 3개 남아 있습니다.';
  answer = '고객님, 30도 이하 물로 세탁 부탁드립니다. 현재 3개 남아 있습니다.';
  const r = await generate({ channel: 'inquiry', row, revise: { request: '더 정중하게', reply } });
  assert.equal(r.data.text, answer);
  assert.equal(sent.length, 1); // 상품 정보를 다시 찾지 않는다
  assert.match(r.prompt, /부탁에 없는 사실은 새로 넣지 마세요/);
  assert.equal(r.data.confirmation, null);

  // 없던 숫자를 지어내면 버린다
  answer = '30도 이하로 세탁해 주세요. 12월 31일까지 무료 배송입니다.';
  const before_ = (await generate()).data.usage.replyUsed;
  assert.equal((await generate({ channel: 'inquiry', row, revise: { request: '더 길게', reply } })).status, 502);
  answer = '감사합니다.';
  assert.equal((await generate()).data.usage.replyUsed, before_ + 1);

  // 판매자가 부탁에 직접 적은 날짜는 들어가도 된다
  answer = '30도 이하 물로 세탁해 주세요. 1월 1일에는 이벤트도 합니다.';
  const event = await generate({ channel: 'inquiry', row, revise: { request: '1월 1일 이벤트 한다고 넣어줘', reply } });
  assert.deepEqual([event.data.text, event.data.notice], [answer, '']);
  answer = '감사합니다.';

  assert.equal((await generate({ channel: 'inquiry', row, revise: { request: '더 길게', reply: '' } })).status, 400);
  assert.equal((await generate({ channel: 'inquiry', row, revise: { request: '더 짧게', reply: '가'.repeat(1500) } })).status, 200);
});

test('못 따른 부탁은 답글과 따로 이유를 돌려준다', async () => {
  // 무료 횟수를 새로 받으려고 다른 계정을 쓴다
  registerUser({ email: 'revise2@example.com', password: 'password1', planId: 'none' });
  token = loginUser({ email: 'revise2@example.com', password: 'password1' }).token;
  const revise = { request: '번호 남겨달라고 해줘', reply: '감사합니다. 좋은 하루 보내세요.' };
  answer = '찾아 주셔서 감사합니다.\n[[안내]] 공개된 답글이라 전화번호는 받을 수 없어요.';
  let { data } = await generate({ revise });
  assert.deepEqual([data.text, data.notice], ['찾아 주셔서 감사합니다.', '공개된 답글이라 전화번호는 받을 수 없어요.']);
  answer = '찾아 주셔서 감사합니다.';
  assert.equal((await generate({ revise })).data.notice, '');
  answer = '감사합니다.  좋은 하루 보내세요.';
  assert.match((await generate({ revise })).data.notice, /바뀐 것이 없어요/);
  assert.equal('notice' in (await generate()).data, false);
  // 상품문의에서 없던 날짜를 뺐을 때
  answer = '1월 1일에 이벤트가 있습니다.';
  data = (await generate({ channel: 'inquiry', revise })).data;
  assert.match(data.error, /날짜나 숫자는 확인되지 않아/);
});
