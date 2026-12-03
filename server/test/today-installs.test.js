import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-today-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = path.join(tmp, 'app.db');

const { getDb, upsertAnalyticsInstall, insertAnalyticsEvent } = await import('../db.js');
const { buildTodayInstalls, kstTodayRange } = await import('../journey.js');
const { recordUninstall } = await import('../analytics.js');

test('kstTodayRange uses Korean midnight', () => {
  // 2026-12-04 15:30 UTC = 12-05 00:30 KST
  const r = kstTodayRange(Date.parse('2026-12-04T15:30:00Z'));
  assert.equal(r.day, '2026-12-05');
  assert.equal(r.start, '2026-12-04 15:00:00');
  assert.equal(r.end, '2026-12-05 15:00:00');
});

test('today lists installs and uninstalls; uninstall only for known installs, once', () => {
  const db = getDb();
  const uid = Number(
    db.prepare(`INSERT INTO users (email, password_hash, auth_provider) VALUES ('t@test.kr', 'x', 'kakao')`).run()
      .lastInsertRowid
  );
  upsertAnalyticsInstall('today-new-1', { extensionVersion: '1.6.4' });
  insertAnalyticsEvent('today-new-1', 'install');
  upsertAnalyticsInstall('today-old-1', { userId: uid, extensionVersion: '1.6.3' });
  db.prepare(`UPDATE analytics_installs SET first_seen_at = datetime('now', '-10 days') WHERE install_id = 'today-old-1'`).run();

  assert.deepEqual(recordUninstall({ installId: 'today-old-1', extensionVersion: '1.6.3' }), { recorded: true });
  assert.deepEqual(recordUninstall({ installId: 'today-old-1' }), { recorded: false });
  assert.deepEqual(recordUninstall({ installId: 'nobody' }), { recorded: false });
  assert.equal(db.prepare(`SELECT COUNT(*) n FROM analytics_installs WHERE install_id = 'nobody'`).get().n, 0);

  const t = buildTodayInstalls();
  assert.deepEqual(t.installs.map((r) => r.installId), ['today-new-1']);
  assert.equal(t.installs[0].loggedIn, false);
  assert.equal(t.installs[0].version, '1.6.4');
  assert.equal(t.uninstalls.length, 1);
  assert.equal(t.uninstalls[0].installId, 'today-old-1');
  assert.equal(t.uninstalls[0].loggedIn, true);
  assert.equal(t.uninstalls[0].email, 't@test.kr');
});
