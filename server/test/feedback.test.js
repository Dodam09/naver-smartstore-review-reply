import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-feedback-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = path.join(tmp, 'app.db');
process.env.ADMIN_SECRET = 'test-admin-secret';

const { getDb } = await import('../db.js');
const { listFeedback, saveFeedback } = await import('../feedback.js');
const { adminListFeedback } = await import('../admin.js');
const { app } = await import('../index.js');

const addUser = (email) =>
  Number(
    getDb().prepare(`INSERT INTO users (email, password_hash, auth_provider) VALUES (?, 'x', 'email')`).run(email)
      .lastInsertRowid
  );

test('rating then detail text from one account is merged into one item', () => {
  const a = addUser('a@test.kr');
  const b = addUser('b@test.kr');
  assert.deepEqual(listFeedback(), []);
  saveFeedback({ userId: a, rating: 'soso', now: new Date('2026-12-01T00:00:00Z') });
  saveFeedback({ userId: a, rating: 'soso', text: ' 말투가\n딱딱해요 ', now: new Date('2026-12-01T00:01:00Z') });
  saveFeedback({ userId: b, rating: 'good', version: '1.6.8', now: new Date('2026-12-02T00:00:00Z') });

  const items = adminListFeedback();
  assert.deepEqual(items.map((i) => i.email), ['b@test.kr', 'a@test.kr']);
  assert.deepEqual(items[1].texts, ['말투가\n딱딱해요']);
  assert.deepEqual(items[0].texts, []);

  assert.throws(() => saveFeedback({ userId: a, rating: 'x' }), /평가/);
  assert.throws(() => saveFeedback({ rating: 'good' }), /로그인/);
  for (let i = 0; i < 18; i += 1) saveFeedback({ userId: a, rating: 'bad', text: `t${i}` });
  assert.throws(() => saveFeedback({ userId: a, rating: 'bad' }), /너무 많이/);
});

test('replies are kept only when sent along, trimmed to five', () => {
  const c = addUser('c@test.kr');
  saveFeedback({ userId: c, rating: 'soso' });
  assert.deepEqual(listFeedback().find((f) => f.userId === c).samples, []);
  const samples = [{ reply: '  ' }, ...Array.from({ length: 7 }, (_, i) => ({ product: '수건', rating: 9, source: 'x'.repeat(2000), reply: `답글 ${i}`, writer: 'abc' }))];
  saveFeedback({ userId: c, rating: 'soso', channel: 'review', samples });
  const saved = adminListFeedback().find((f) => f.email === 'c@test.kr').samples;
  assert.equal(saved.length, 4);
  assert.deepEqual(Object.keys(saved[0]).sort(), ['channel', 'product', 'rating', 'reply', 'source']);
  assert.equal(saved[0].rating, null);
  assert.equal(saved[0].source.length, 1000);
  assert.doesNotThrow(() => saveFeedback({ userId: c, rating: 'soso', samples: 'broken' }));
});

test('feedback endpoints need login / admin key', async () => {
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const post = await fetch(`${base}/api/feedback`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"rating":"good"}' });
    assert.equal(post.status, 401);
    assert.equal((await fetch(`${base}/api/admin/feedback`)).status, 403);
    const ok = await fetch(`${base}/api/admin/feedback`, { headers: { 'X-Admin-Secret': 'test-admin-secret' } });
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).items.length, 3);
  } finally {
    server.close();
  }
});
