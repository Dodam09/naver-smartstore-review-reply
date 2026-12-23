// 관리자 「사용자 여정」 화면 미리보기 (가짜 데이터 · 임시 DB · headless)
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
await page.waitForSelector('#funnel .f-row');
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
const { addSupportPost, addSupportReply, listSupportPosts } = await import('../server/support.js');
addSupportPost({ userId: someUsers[0].id, text: '구독은 어떻게 취소하나요?', version: '1.6.8' });
addSupportReply({ id: listSupportPosts()[0].id, text: '계정 화면 맨 아래 「구독 취소」를 누르시면 됩니다.' });
addSupportPost({ userId: someUsers[1].id, text: '리뷰 가져오기를 눌렀는데 아무것도 안 나와요.', version: '1.6.8' });
await page.click('#refreshBtn');
await page.waitForTimeout(800);
await page.click('[data-admin-tab="feedback"]');
await page.screenshot({ path: `${out}-feedback.png` });
await page.click('[data-admin-tab="support"]');
await page.locator('#supportBody textarea').first().fill('판매자센터 리뷰 화면을 먼저 열어 주세요.');
await page.locator('#supportBody button').first().click();
await page.waitForTimeout(600);
if ((await page.locator('#supportBody .badge.green').count()) !== 2) throw new Error('support reply failed');
addSupportPost({ userId: someUsers[1].id, text: '이제 됩니다. 말투는 어디서 바꾸나요?', version: '1.6.8' });
await page.click('#refreshBtn');
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}-support.png`, fullPage: true });
await page.click('[data-admin-tab="journey"]');
await page.screenshot({ path: `${out}-mobile.png` });
console.log(JSON.stringify({ reached, errors }));
await browser.close();
process.exit(0);
