import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-support-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = path.join(tmp, 'app.db');
process.env.ADMIN_SECRET = 'test-admin-secret';

const { createSession, getDb } = await import('../db.js');
const { addSupportMessage } = await import('../support.js');
const { app } = await import('../index.js');

const addUser = (email) =>
  Number(
    getDb().prepare(`INSERT INTO users (email, password_hash, auth_provider) VALUES (?, 'x', 'email')`).run(email)
      .lastInsertRowid
  );

test('support board: only the writer and the admin see a post, admin replies', async () => {
  const a = addUser('a@test.kr');
  const b = addUser('b@test.kr');
  const tokenOf = (id) => {
    const token = `test-token-${id}`;
    createSession(id, token, new Date(Date.now() + 86400000).toISOString());
    return token;
  };
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (url, { token, admin, body } = {}) => {
    const res = await fetch(base + url, {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(admin ? { 'X-Admin-Secret': 'test-admin-secret' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, ...(await res.json()) };
  };
  try {
    const [ta, tb] = [tokenOf(a), tokenOf(b)];
    assert.equal((await call('/api/support')).status, 401);
    assert.equal((await call('/api/support', { token: ta, body: { text: '  ' } })).status, 400);
    const mine = await call('/api/support', { token: ta, body: { text: '가져오기가 안 돼요' } });
    assert.equal(mine.items.length, 1);
    assert.deepEqual((await call('/api/support', { token: tb })).items, []);

    assert.equal((await call('/api/admin/support', { token: ta })).status, 403);
    const { items } = await call('/api/admin/support', { admin: true });
    assert.equal(items[0].email, 'a@test.kr');
    const replyUrl = `/api/admin/support/${items[0].id}/reply`;
    assert.equal((await call(replyUrl, { token: tb, body: { text: 'x' } })).status, 403);
    assert.equal((await call(replyUrl, { admin: true, body: { text: '새로고침해 주세요' } })).status, 200);
    assert.equal((await call('/api/admin/support/none/reply', { admin: true, body: { text: 'x' } })).status, 400);
    const id = items[0].id;
    let post = (await call('/api/support', { token: ta })).items[0];
    assert.equal(post.messages[1].text, '새로고침해 주세요');
    assert.equal(post.waiting, false);

    // 같은 문의에 이어서 쓰면 다시 '답 필요'
    post = (await call('/api/support', { token: ta, body: { id, text: '그래도 안 돼요' } })).items[0];
    assert.deepEqual(post.messages.map((m) => m.from), ['user', 'admin', 'user']);
    assert.equal(post.waiting, true);
    assert.equal((await call('/api/support', { token: tb, body: { id, text: '남의 글' } })).status, 400);

    // 사진: 주인과 사장님만
    const upload = (token, data) =>
      fetch(`${base}/api/support/images`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg', Authorization: `Bearer ${token}` }, body: data });
    assert.equal((await upload(ta, Buffer.from('<html>'))).status, 400);
    const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(1_500_000)]);
    const imageId = (await (await upload(ta, jpg)).json()).id;
    const imageStatus = async (url, headers = {}) => (await fetch(base + url, { headers })).status;
    assert.equal(await imageStatus(`/api/support/images/${imageId}`), 401);
    assert.equal(await imageStatus(`/api/support/images/${imageId}`, { Authorization: `Bearer ${tb}` }), 404);
    assert.equal(await imageStatus(`/api/support/images/${imageId}`, { Authorization: `Bearer ${ta}` }), 200);
    assert.equal(await imageStatus(`/api/admin/support/images/${imageId}`), 403);
    assert.equal(await imageStatus(`/api/admin/support/images/${imageId}`, { 'X-Admin-Secret': 'test-admin-secret' }), 200);
    assert.equal(await imageStatus('/api/admin/support/images/..%2F..%2Fapp', { 'X-Admin-Secret': 'test-admin-secret' }), 404);
    assert.equal((await call('/api/support', { token: tb, body: { text: 'x', images: [imageId] } })).status, 400);
    post = (await call('/api/support', { token: ta, body: { id, text: '', images: [imageId] } })).items[0];
    assert.deepEqual(post.messages.at(-1).images, [imageId]);

    // 사장님이 넣은 사진은 그 손님만 볼 수 있다
    const adminUpload = (headers) => fetch(`${base}/api/admin/support/${id}/images`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg', ...headers }, body: jpg });
    assert.equal((await adminUpload({ Authorization: `Bearer ${ta}` })).status, 403);
    const replyImage = (await (await adminUpload({ 'X-Admin-Secret': 'test-admin-secret' })).json()).id;
    assert.equal((await call(replyUrl, { admin: true, body: { text: '', images: [replyImage] } })).status, 200);
    post = (await call('/api/support', { token: ta })).items[0];
    assert.deepEqual([post.messages.at(-1).from, post.messages.at(-1).images], ['admin', [replyImage]]);
    assert.equal(await imageStatus(`/api/support/images/${replyImage}`, { Authorization: `Bearer ${ta}` }), 200);
    assert.equal(await imageStatus(`/api/support/images/${replyImage}`, { Authorization: `Bearer ${tb}` }), 404);
  } finally {
    server.close();
  }
  for (let i = 0; i < 50; i += 1) addSupportMessage({ userId: b, text: `t${i}` });
  assert.throws(() => addSupportMessage({ userId: b, text: 'one more' }), /내일/);
});
