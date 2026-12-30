import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-landing-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = path.join(tmp, 'app.db');

const { getLandingReport, recordLandingEvent } = await import('../landing.js');
const { FREE_TRIAL, listPaidPlans } = await import('../plans.js');
const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');

test('landing counts are kept per Korean day and filtered by period', () => {
  const now = Date.parse('2026-12-23T03:00:00Z');
  recordLandingEvent('view', { now: now - 40 * 86400000 });
  recordLandingEvent('view', { now });
  recordLandingEvent('view', { now });
  recordLandingEvent('video_play', { now });
  assert.equal(getLandingReport({ days: 30, now }).view, 2);
  assert.equal(getLandingReport({ days: 30, now }).video_play, 1);
  assert.equal(getLandingReport({ days: 0, now }).view, 3);
  assert.equal(getLandingReport({ days: 1, ago: 40, now }).view, 1);
  assert.equal(getLandingReport({ days: 1, ago: 1, now }).view, 0);
  assert.throws(() => recordLandingEvent('install', { now }));
});

test('a broken stats file is not overwritten', () => {
  const file = path.join(tmp, 'landing-stats.json');
  fs.writeFileSync(file, '{broken');
  assert.throws(() => recordLandingEvent('view'));
  assert.equal(fs.readFileSync(file, 'utf8'), '{broken');
});

test('landing prices and free trial match plans.js', () => {
  for (const p of listPaidPlans()) {
    const card = html.split('<article class="price-card').find((c) => c.includes(`<div class="price-name">${p.name}</div>`));
    assert.ok(card?.includes(`${p.price.toLocaleString('en-US')}원`), `${p.name} 가격`);
    assert.ok(card?.includes(`답글 ${p.replyLimit.toLocaleString('en-US')}건`), `${p.name} 건수`);
  }
  assert.ok(html.includes(`답글 ${FREE_TRIAL.replyLimit}건 · 말투 맞추기 ${FREE_TRIAL.toneLimit}회`));
});

test('every media file the landing page uses exists', () => {
  const used = [...new Set(html.match(/\/media\/[\w./-]+/g))];
  assert.ok(used.length > 5);
  for (const u of used) assert.ok(fs.existsSync(path.join(publicDir, u)), u);
});
