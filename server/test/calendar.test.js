import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-calendar-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = path.join(tmp, 'app.db');

const { getDb, insertAnalyticsEvent, upsertAnalyticsInstall } = await import('../db.js');
const { recordUninstall } = await import('../analytics.js');
const { buildCalendar } = await import('../calendar.js');
const { recordLandingEvent } = await import('../landing.js');

const db = getDb();
const now = Date.parse('2030-01-10T09:00:00+09:00');
const install = (id, at, userId = null) =>
  db.prepare(`INSERT INTO analytics_installs (install_id, user_id, extension_version, first_seen_at, last_seen_at) VALUES (?, ?, '1.7.0', ?, ?)`).run(id, userId, at, at);
const event = (id, name, at) =>
  db.prepare('INSERT INTO analytics_events (install_id, event, created_at) VALUES (?, ?, ?)').run(id, name, at);
const user = (email, at) =>
  Number(db.prepare(`INSERT INTO users (email, password_hash, auth_provider, created_at) VALUES (?, 'x', 'kakao', ?)`).run(email, at).lastInsertRowid);

test('days and months split at Korean midnight', () => {
  install('kst-before', '2030-01-09 14:59:59'); // 한국 9일 23:59:59
  install('kst-after', '2030-01-09 15:00:00'); // 한국 10일 0시
  install('kst-newyear', '2029-12-31 15:00:00'); // 한국 1월 1일 0시
  install('kst-oldyear', '2029-12-31 14:59:59');
  install('kst-february', '2030-01-31 15:00:00');
  const c = buildCalendar({ month: '2030-01', now });
  assert.deepEqual(Object.keys(c.days).sort(), ['2030-01-01', '2030-01-09', '2030-01-10']);
  assert.deepEqual(c.days['2030-01-10'].people.map((p) => p.key), ['i:kst-after']);
  assert.equal(c.today, '2030-01-10');
  assert.equal(buildCalendar({ month: '2030-13', now }).month, '2030-01');
  assert.deepEqual(Object.keys(buildCalendar({ month: '2029-12', now }).days), ['2029-12-31']);
});

test('one account is one person; counts match the list', () => {
  const uid = user('c@test.kr', '2030-03-05 01:00:00');
  install('pc-1', '2030-03-05 00:30:00', uid);
  install('pc-2', '2030-03-05 02:00:00', uid);
  event('pc-1', 'open', '2030-03-05 00:40:00');
  event('pc-1', 'login_success', '2030-03-05 01:00:00');
  for (const at of ['2030-03-06 01:00:00', '2030-03-06 02:00:00'])
    db.prepare(`INSERT INTO usage_logs (user_id, period, kind, created_at) VALUES (?, '2030-03', 'reply', ?)`).run(uid, at);
  const order = db.prepare(
    `INSERT INTO billing_orders (user_id, order_id, order_name, customer_key, plan_id, amount, status, paid_at) VALUES (?, ?, 'b', 'c', 'basic', 9900, ?, '2030-03-07T01:00:00.000Z')`
  );
  order.run(uid, 'o1', 'paid');
  order.run(uid, 'o2', 'pending');
  const { days } = buildCalendar({ month: '2030-03', now });
  assert.deepEqual(days['2030-03-05'].counts, { install: 1, login: 1, generate: 0, paid: 0, uninstall: 0 });
  assert.equal(days['2030-03-05'].people.length, 1);
  assert.equal(days['2030-03-05'].people[0].email, 'c@test.kr');
  assert.equal(days['2030-03-05'].people[0].acts.open, 1);
  assert.equal(days['2030-03-06'].counts.generate, 1);
  assert.equal(days['2030-03-06'].people[0].acts.generate, 2);
  assert.equal(days['2030-03-07'].people[0].acts.paid, 9900);
});

test('uninstall counts once and only for known installs', () => {
  upsertAnalyticsInstall('gone-0001', { extensionVersion: '1.6.3' });
  insertAnalyticsEvent('gone-0001', 'install');
  assert.deepEqual(recordUninstall({ installId: 'gone-0001', extensionVersion: '1.6.3' }), { recorded: true });
  assert.deepEqual(recordUninstall({ installId: 'gone-0001' }), { recorded: false });
  assert.deepEqual(recordUninstall({ installId: 'nobody' }), { recorded: false });
  assert.equal(db.prepare(`SELECT COUNT(*) n FROM analytics_installs WHERE install_id = 'nobody'`).get().n, 0);
  const c = buildCalendar();
  assert.equal(c.days[c.today].counts.install, 1);
  assert.equal(c.days[c.today].counts.uninstall, 1);
});

test('landing visits come with their day', () => {
  recordLandingEvent('view', { now });
  assert.deepEqual(buildCalendar({ month: '2030-01', now }).landing, { '2030-01-10': { view: 1 } });
  assert.deepEqual(buildCalendar({ month: '2030-02', now }).landing, {});
});
