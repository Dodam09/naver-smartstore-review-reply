// 관리자 「캘린더」 · 「통계」 화면 미리보기 (가짜 데이터 · 임시 DB · headless)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const out = process.argv[2] || 'admin-preview';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-admin-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = path.join(tmp, 'app.db');
process.env.ADMIN_SECRET = 'preview-secret';
process.env.PORT = '18931';
process.env.RENEWAL_ENABLED = 'false';
process.env.BILLING_MOCK = 'true';

const db = await import('../server/db.js');
const { app } = await import('../server/index.js');
await new Promise((r) => app.listen(18931, '127.0.0.1', r));
const d = db.getDb();
const ago = (days, h = 0) => `datetime('now', '-${days} days', '-${h} hours')`;
let seq = 0;
function install(id, days, version = '1.6.0') {
  d.prepare(`INSERT INTO analytics_installs (install_id, extension_version, first_seen_at, last_seen_at) VALUES (?, ?, ${ago(days)}, ${ago(days)})`).run(id, version);
}
function ev(id, event, days, h = 0, meta = null, userId = null) {
  d.prepare(`INSERT INTO analytics_events (install_id, user_id, event, meta, created_at) VALUES (?, ?, ?, ?, ${ago(days, h)})`).run(id, userId, event, meta ? JSON.stringify(meta) : null);
}
function user(name, provider, days) {
  const r = d.prepare(`INSERT INTO users (email, password_hash, auth_provider, display_name, created_at) VALUES (?, 'x', ?, ?, ${ago(days)})`).run(`${name}@test.kr`, provider, name);
  return Number(r.lastInsertRowid);
}
const fails = ['로그인 시간이 초과됐습니다 (300초)', '카카오 로그인 창이 닫혔습니다', 'Authorization page could not be loaded'];
const fetchFails = ['판매자센터 탭을 찾지 못했습니다', '리뷰 목록을 읽지 못했습니다'];
for (let i = 0; i < 64; i += 1) {
  const id = `inst${String(i).padStart(4, '0')}-xxxx`;
  const day = i % 28;
  install(id, day);
  ev(id, 'install', day, 5);
  const r = (i * 37) % 100;
  if (r < 12) continue;
  ev(id, 'open', day, 4);
  if (r < 30) continue;
  const provider = ['kakao', 'kakao', 'google', 'naver'][i % 4];
  ev(id, 'login_click', day, 3, { provider });
  if (r < 46) { ev(id, 'login_fail', day, 3, { provider, error: fails[i % 3] }); continue; }
  const uid = user(`seller${i}`, provider, day);
  d.prepare('UPDATE analytics_installs SET user_id = ? WHERE install_id = ?').run(uid, id);
  ev(id, 'login_success', day, 2, { provider }, uid);
  if (r < 58) continue;
  if (r < 66) { ev(id, 'fetch_fail', day, 2, { error: fetchFails[i % 2] }, uid); continue; }
  ev(id, 'fetch_success', day, 1, { channel: 'review', count: 20 }, uid);
  ev(id, 'auto_tone_success', day, 1, { channel: 'review' }, uid);
  if (r < 78) continue;
  ev(id, 'generate_success', day, 1, { channel: 'review' }, uid);
  for (let k = 0; k < (i % 7) + 1; k += 1) d.prepare(`INSERT INTO usage_logs (user_id, period, kind, channel, created_at) VALUES (?, '2026-12', 'reply', 'review', ${ago(day, 1)})`).run(uid);
  if (r > 92) d.prepare(`INSERT INTO billing_orders (user_id, order_id, order_name, customer_key, plan_id, amount, status, paid_at) VALUES (?, ?, 'basic', 'ck', 'basic', 9900, 'paid', ${ago(day)})`).run(uid, `o${seq++}`);
  ev(id, 'open', Math.max(0, day - 1), 0, null, uid);
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://127.0.0.1:18931/admin.html');
await page.fill('#adminSecret', 'preview-secret');
await page.click('#loginBtn');
const checks = {};
const kst = (n) => new Date(Date.now() + 9 * 3600000 - n * 86400000).toISOString().slice(0, 10);
const cell = (n) => page.locator(`#calGrid [data-day="${kst(n)}"]`);
await page.waitForSelector('#calGrid .cal-cell.today');
checks['캘린더가 첫 화면'] = await page.isVisible('#calGrid');
checks['오늘이 골라져 있음'] = (await page.locator('.cal-cell.selected').getAttribute('data-day')) === kst(0);
checks['앞날은 못 누름'] = await page.evaluate((t) => [...document.querySelectorAll('.cal-cell')].every((c) => c.disabled === c.dataset.day > t), kst(0));
const back = kst(2).slice(0, 7) === kst(0).slice(0, 7) ? 2 : 0;
await cell(back).click();
const inCell = await cell(back).locator('.cal-line').evaluateAll((els) => Object.fromEntries(els.map((e) => [e.children[1].textContent, e.querySelector('b').textContent])));
await page.click('#calDay [data-act="install"]');
checks['칸 숫자와 명단이 같음'] = (await page.locator('.cal-person').count()) === Number(inCell['설치'] || 0) && Number(inCell['설치']) > 0;
await page.click('#calDay [data-act="all"]');
await page.screenshot({ path: `${out}-calendar.png` });
await page.click('#calPrev');
await page.waitForFunction((m) => document.querySelector('.cal-cell')?.dataset.day.startsWith(m), new Date(Date.UTC(+kst(0).slice(0, 4), +kst(0).slice(5, 7) - 2, 1)).toISOString().slice(0, 7));
checks['지난달로 넘어감'] = await page.isEnabled('#calNext');
await page.click('#calToday');
await page.waitForSelector('.cal-cell.today.selected');
await page.setViewportSize({ width: 390, height: 800 });
await cell(back).click();
await page.waitForTimeout(600);
checks['휴대폰에서 안 넘침'] = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
await page.screenshot({ path: `${out}-calendar-mobile.png`, fullPage: true });
await page.setViewportSize({ width: 1360, height: 900 });
await page.click('[data-admin-tab="journey"]');
await page.click('#daysSeg [data-days="7"]');
await page.waitForFunction(() => document.getElementById('kpis').textContent.includes('최근 7일'));
checks['통계는 묶음 기간만'] = (await page.locator('#daysSeg button').allTextContents()).join() === '7일,30일,90일,전체';
await page.click('#daysSeg [data-days="30"]');
await page.waitForFunction(() => document.getElementById('kpis').textContent.includes('최근 30일'));
await page.screenshot({ path: `${out}-journey.png`, fullPage: true });
await page.click('.f-row[data-stage="login_click"]');
await page.click('#people .p-row');
await page.screenshot({ path: `${out}-stuck.png`, fullPage: true });
const reached = await page.$$eval('#funnel .f-fill-label', (els) => els.map((e) => e.textContent));
await page.click('[data-admin-tab="users"]');
await page.screenshot({ path: `${out}-users.png` });
await page.setViewportSize({ width: 420, height: 900 });
const { saveFeedback } = await import('../server/feedback.js');
const someUsers = d.prepare('SELECT id FROM users LIMIT 2').all();
saveFeedback({ userId: someUsers[0].id, rating: 'soso', text: '말투가 조금 딱딱해요. 이모티콘을 넣을 수 있으면 좋겠어요.', version: '1.6.8' });
saveFeedback({ userId: someUsers[1].id, rating: 'good', version: '1.6.8' });
await page.click('#refreshBtn');
await page.waitForTimeout(800);
await page.click('[data-admin-tab="feedback"]');
await page.screenshot({ path: `${out}-feedback.png` });
await page.click('[data-admin-tab="journey"]');
await page.screenshot({ path: `${out}-mobile.png` });
console.log(JSON.stringify({ checks, reached, errors }, null, 1));
await browser.close();
process.exit(Object.values(checks).every(Boolean) && !errors.length ? 0 : 1);
