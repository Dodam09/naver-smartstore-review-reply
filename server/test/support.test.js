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
const { addSupportPost } = await import('../support.js');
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
    assert.equal((await call('/api/support', { token: ta })).items[0].replies[0].text, '새로고침해 주세요');
  } finally {
    server.close();
  }
  for (let i = 0; i < 10; i += 1) addSupportPost({ userId: b, text: `t${i}` });
  assert.throws(() => addSupportPost({ userId: b, text: 'one more' }), /내일/);
});
