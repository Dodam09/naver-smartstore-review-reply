import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-journey-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = path.join(tmp, 'app.db');

const { getDb, upsertAnalyticsInstall, insertAnalyticsEvent, linkAnalyticsInstallUser } = await import('../db.js');
const { buildJourneyReport } = await import('../journey.js');

function addUser(email, provider = 'kakao') {
  const info = getDb()
    .prepare(`INSERT INTO users (email, password_hash, auth_provider, display_name) VALUES (?, 'x', ?, ?)`)
    .run(email, provider, email.split('@')[0]);
  return Number(info.lastInsertRowid);
}

test('journey uses furthest stage, merges installs per account, never grows down the funnel', () => {
  // A: 설치만
  upsertAnalyticsInstall('aaaaaaaa-1', {});
  insertAnalyticsEvent('aaaaaaaa-1', 'install');

  // B: 열고 로그인 시도했다가 실패
  upsertAnalyticsInstall('bbbbbbbb-1', {});
  insertAnalyticsEvent('bbbbbbbb-1', 'open');
  insertAnalyticsEvent('bbbbbbbb-1', 'login_click', { meta: { provider: 'kakao' } });
  insertAnalyticsEvent('bbbbbbbb-1', 'login_fail', { meta: { provider: 'kakao', error: '로그인 시간이 초과됐습니다 300초' } });

  // C: 옛 버전 (install 이벤트 없음) → 답글 생성 후 다음 날 '앱 열기'만
  const c = addUser('c@test.kr');
  upsertAnalyticsInstall('cccccccc-1', { userId: c });
  linkAnalyticsInstallUser('cccccccc-1', c);
  insertAnalyticsEvent('cccccccc-1', 'login_success', { userId: c });
  insertAnalyticsEvent('cccccccc-1', 'fetch_success', { userId: c });
  insertAnalyticsEvent('cccccccc-1', 'generate_success', { userId: c });
  insertAnalyticsEvent('cccccccc-1', 'open', { userId: c });
  // 같은 사람, 두 번째 PC
  upsertAnalyticsInstall('cccccccc-2', { userId: c });
  insertAnalyticsEvent('cccccccc-2', 'open', { userId: c });

  // D: 설치 기록 없는 가입자, 결제까지
  const d = addUser('d@test.kr', 'email');
  getDb()
    .prepare(`INSERT INTO billing_orders (user_id, order_id, order_name, customer_key, plan_id, amount, status, paid_at) VALUES (?, 'o1', 'basic', 'ck', 'basic', 9900, 'paid', datetime('now'))`)
    .run(d);

  const r = buildJourneyReport({ days: 0 });
  assert.equal(r.total, 4);
  const byKey = Object.fromEntries(r.people.map((p) => [p.key, p]));
  assert.equal(byKey['i:aaaaaaaa-1'].stageKey, 'install');
  assert.equal(byKey['i:bbbbbbbb-1'].stageKey, 'login_click');
  assert.equal(byKey['i:bbbbbbbb-1'].loginFails, 1);
  assert.equal(byKey[`u:${c}`].stageKey, 'generate');
  assert.equal(byKey[`u:${c}`].installCount, 2);
  assert.equal(byKey[`u:${d}`].stageKey, 'paid');
  assert.equal(byKey[`u:${d}`].noInstallRecord, true);

  const reached = r.funnel.map((f) => f.reached);
  assert.deepEqual(reached, [4, 3, 3, 2, 2, 2, 1]);
  for (let i = 1; i < reached.length; i += 1) assert.ok(reached[i] <= reached[i - 1]);
  assert.equal(r.reasons.login[0].count, 1);
  assert.match(r.reasons.login[0].reason, /초과/);
  assert.equal(r.funnel.reduce((s, f) => s + f.stoppedHere, 0), 4);
});

test('journey days filter keeps only recent first-seen people', () => {
  getDb().prepare(`UPDATE analytics_installs SET first_seen_at = datetime('now', '-90 days') WHERE install_id = 'aaaaaaaa-1'`).run();
  getDb().prepare(`UPDATE analytics_events SET created_at = datetime('now', '-90 days') WHERE install_id = 'aaaaaaaa-1'`).run();
  const r = buildJourneyReport({ days: 30 });
  assert.equal(r.total, 3);
  assert.ok(!r.people.some((p) => p.key === 'i:aaaaaaaa-1'));
});

test('journey days=1 means today from Korean midnight', () => {
  const add = getDb().prepare(`INSERT INTO analytics_installs (install_id, extension_version, first_seen_at, last_seen_at) VALUES (?, '1.6.9', ?, ?)`);
  add.run('today-before', '2030-01-09 14:59:59', '2030-01-09 14:59:59'); // 한국 9일 23:59:59
  add.run('today-after', '2030-01-09 15:00:00', '2030-01-09 15:00:00'); // 한국 10일 00:00:00
  const now = Date.parse('2030-01-10T09:00:00+09:00');
  const one = buildJourneyReport({ days: 1, now });
  assert.deepEqual(one.people.map((p) => p.key), ['i:today-after']);
  assert.deepEqual(one.daily, [{ day: '2030-01-10', newPeople: 1, loggedIn: 0, generated: 0 }]);
  assert.equal(buildJourneyReport({ days: 2, now }).total, 2);
  // 어제 하루: 오늘 온 사람은 빠진다
  const yesterday = buildJourneyReport({ days: 1, ago: 1, now });
  assert.deepEqual(yesterday.people.map((p) => p.key), ['i:today-before']);
  assert.deepEqual(yesterday.daily, [{ day: '2030-01-09', newPeople: 1, loggedIn: 0, generated: 0 }]);
  assert.equal(buildJourneyReport({ days: 1, ago: 2, now }).total, 0);
});
