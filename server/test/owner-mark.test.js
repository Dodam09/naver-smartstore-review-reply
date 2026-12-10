import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-owner-mark-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = path.join(tmp, 'app.db');

const { getDb } = await import('../db.js');
const { recordAnalyticsEvent, setOwnerMark } = await import('../analytics.js');
const { buildJourneyReport } = await import('../journey.js');
const { getAdminDashboard } = await import('../admin.js');
const { ownerCounts } = await import('../owner-filter.js');

const addUser = (email) =>
  Number(
    getDb().prepare(`INSERT INTO users (email, password_hash, auth_provider) VALUES (?, 'x', 'email')`).run(email)
      .lastInsertRowid
  );

test('marking one person as owner hides them everywhere, and undo brings them back', () => {
  const me = addUser('me@test.kr');
  const guest = addUser('guest@test.kr');
  recordAnalyticsEvent({ installId: 'my-pc-0001', event: 'install' });
  recordAnalyticsEvent({ installId: 'my-pc-0001', event: 'login_success', userId: me });
  recordAnalyticsEvent({ installId: 'guest-pc-01', event: 'install' });
  recordAnalyticsEvent({ installId: 'guest-pc-01', event: 'login_success', userId: guest });
  recordAnalyticsEvent({ installId: 'anon-pc-001', event: 'install' });

  assert.equal(buildJourneyReport({ days: 0 }).total, 3);

  // 계정으로 표시하면 그 계정의 PC도 같이 빠진다
  assert.deepEqual(setOwnerMark({ userId: me }), { on: true, users: 1, installs: 1 });
  assert.deepEqual(ownerCounts(), { users: 1, installs: 1 });
  let j = buildJourneyReport({ days: 0 });
  assert.equal(j.total, 2);
  assert.ok(!j.people.some((p) => p.userId === me));
  const d = getAdminDashboard();
  assert.deepEqual(d.users.map((u) => u.id), [guest]);
  assert.equal(d.stats.totalUsers, 1);
  assert.deepEqual(d.ownerUsers.map((u) => u.id), [me]);

  // 로그인 전 PC도 하나씩 뺄 수 있다
  setOwnerMark({ installId: 'anon-pc-001' });
  assert.equal(buildJourneyReport({ days: 0 }).total, 1);

  // 되돌리기
  setOwnerMark({ userId: me, on: false });
  j = buildJourneyReport({ days: 0 });
  assert.ok(j.people.some((p) => p.userId === me));
  assert.equal(getAdminDashboard().ownerUsers.length, 0);

  assert.throws(() => setOwnerMark({}), /필요/);
});
