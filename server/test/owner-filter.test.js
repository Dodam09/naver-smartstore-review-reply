import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-owner-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = path.join(tmp, 'app.db');

const { getDb, markUserInstallGenerated } = await import('../db.js');
const { recordAnalyticsEvent, recordUninstall, backupAndResetAnalytics } = await import('../analytics.js');
const { buildJourneyReport } = await import('../journey.js');
const { buildCalendar } = await import('../calendar.js');
const { ownerCounts } = await import('../owner-filter.js');

const addUser = (email) =>
  Number(
    getDb().prepare(`INSERT INTO users (email, password_hash, auth_provider) VALUES (?, 'x', 'email')`).run(email)
      .lastInsertRowid
  );
const count = (sql, ...a) => getDb().prepare(sql).get(...a).n;

test('backup+reset marks current accounts as owner, then owner PCs/accounts are never recorded', () => {
  const me = addUser('me@test.kr');
  recordAnalyticsEvent({ installId: 'my-pc-0001', event: 'install' });
  recordAnalyticsEvent({ installId: 'my-pc-0001', event: 'login_success', userId: me });
  recordAnalyticsEvent({ installId: 'guest-0001', event: 'install' });

  const r = backupAndResetAnalytics();
  assert.equal(r.events, 3);
  assert.equal(r.ownerUsers, 1);
  assert.equal(r.ownerInstalls, 1);
  assert.ok(fs.existsSync(path.join(tmp, 'backups', r.backupFile)));
  assert.equal(count('SELECT COUNT(*) n FROM analytics_events'), 0);
  assert.equal(count('SELECT COUNT(*) n FROM users'), 1, 'accounts kept');
  assert.deepEqual(ownerCounts(), { users: 1, installs: 1 });

  // 사장님 PC (로그인 전 앱 열기도) → 기록 안 함
  assert.equal(recordAnalyticsEvent({ installId: 'my-pc-0001', event: 'open' }).skipped, true);
  // 사장님 PC에서 새 계정 → 자동으로 사장님 계정
  const me2 = addUser('me2@test.kr');
  recordAnalyticsEvent({ installId: 'my-pc-0001', event: 'login_success', userId: me2 });
  // 새 PC: 로그인 전 기록은 쌓였다가, 사장님 계정 로그인 순간 같이 지워짐
  recordAnalyticsEvent({ installId: 'my-pc-0002', event: 'install' });
  assert.equal(count(`SELECT COUNT(*) n FROM analytics_events WHERE install_id = 'my-pc-0002'`), 1);
  recordAnalyticsEvent({ installId: 'my-pc-0002', event: 'login_success', userId: me2 });
  assert.equal(count(`SELECT COUNT(*) n FROM analytics_events WHERE install_id = 'my-pc-0002'`), 0);
  assert.equal(count(`SELECT COUNT(*) n FROM analytics_installs WHERE install_id = 'my-pc-0002'`), 0);
  assert.equal(markUserInstallGenerated(me2), false);
  assert.deepEqual(ownerCounts(), { users: 2, installs: 2 });

  // 손님은 그대로 기록
  recordAnalyticsEvent({ installId: 'guest-0002', event: 'install' });
  assert.deepEqual(recordUninstall({ installId: 'my-pc-0001' }), { recorded: false });
  const cal = buildCalendar();
  assert.deepEqual(cal.days[cal.today].people.map((p) => p.key), ['i:guest-0002']);
  const j = buildJourneyReport({ days: 0 });
  assert.equal(j.total, 1, 'owner accounts hidden from journey');
});
