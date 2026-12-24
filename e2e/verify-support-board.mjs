// 문의 게시판: 손님 ↔ 사장님이 한 문의 안에서 사진까지 주고받는지
// (headless · 임시 DB로 진짜 서버 코드를 띄우고, 확장이 부르는 운영 주소를 그쪽으로 돌린다)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const EXT_ROOT = process.env.SS_EXT_ROOT || path.resolve('..');
const out = process.argv[2] || 'out/support';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-support-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = path.join(tmp, 'app.db');
process.env.ADMIN_SECRET = 'preview-secret';
process.env.RENEWAL_ENABLED = 'false';
process.env.BILLING_MOCK = 'true';
const { createSession, getDb } = await import('../server/db.js');
const { app } = await import('../server/index.js');
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const api = `http://127.0.0.1:${server.address().port}`;
const uid = Number(getDb().prepare(`INSERT INTO users (email, password_hash, auth_provider, display_name) VALUES ('seller@test.kr', 'x', 'google', '맑은 고래')`).run().lastInsertRowid);
createSession(uid, 'fake-token', new Date(Date.now() + 86400000).toISOString());

const context = await chromium.launchPersistentContext(path.join(tmp, 'profile'), {
  channel: 'chromium',
  headless: true,
  viewport: { width: 900, height: 900 },
  args: [`--disable-extensions-except=${EXT_ROOT}`, `--load-extension=${EXT_ROOT}`, '--host-resolver-rules=MAP *.up.railway.app ~NOTFOUND'],
});
context.setDefaultTimeout(6000);
let offline = false;
await context.route((url) => url.protocol.startsWith('http') && !url.href.startsWith(api), async (route) => {
  const url = new URL(route.request().url());
  if (offline || !url.pathname.startsWith('/api/')) return route.abort();
  const res = await fetch(api + url.pathname + url.search, {
    method: route.request().method(),
    headers: await route.request().allHeaders(),
    body: route.request().postDataBuffer() || undefined,
  });
  return route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.from(await res.arrayBuffer()) });
});
const sw = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
const ext = `chrome-extension://${sw.url().split('/')[2]}`;
const errors = [];
const checks = {};
const newPage = async () => {
  const p = await context.newPage();
  p.setDefaultTimeout(6000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('dialog', (d) => d.accept());
  return p;
};
const page = await newPage();
const go = async (file) => { await page.goto(`${ext}/${file}`); await page.waitForTimeout(700); };

await go('support.html');
checks['로그인 전 안내'] = (await page.isVisible('#loginCard')) && !(await page.isVisible('#board'));
await page.evaluate(() => chrome.storage.local.set({ smartstoreOnboardingTourV1: { done: true }, smartstoreAuthSession: { token: 'fake-token', user: { id: 1, email: 'seller@test.kr' }, usage: { replyUsed: 2, replyLimit: 10, replyRemaining: 8, trial: true }, subscription: { active: false }, savedAt: Date.now() } }));
await go('support.html');
checks['빈 글은 못 남김'] = await page.isDisabled('#newPost .send');
const shot = await page.screenshot(); // 넣을 사진
const big = await page.evaluate(async () => {
  const c = Object.assign(document.createElement('canvas'), { width: 4000, height: 3000 });
  const g = c.getContext('2d');
  g.fillStyle = '#cde'; g.fillRect(0, 0, 4000, 3000);
  g.fillStyle = '#c33'; g.font = '300px sans-serif'; g.fillText('오류 화면', 1100, 1600);
  return c.toDataURL('image/png').split(',')[1];
});
await page.fill('#newText', '리뷰 가져오기를 눌렀는데\n아무것도 안 나와요 <b>x</b>');
await page.setInputFiles('#newPost input[type=file]', [
  { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(big, 'base64') },
  { name: 'b.png', mimeType: 'image/png', buffer: shot },
  { name: 'c.png', mimeType: 'image/png', buffer: shot },
  { name: 'd.png', mimeType: 'image/png', buffer: shot },
]);
await page.waitForSelector('#newPost .thumb:nth-child(3)');
await page.waitForTimeout(300);
checks['사진은 3장까지'] = (await page.locator('#newPost .thumb').count()) === 3;
await page.locator('#newPost .thumb button').last().click();
await page.locator('#newPost .thumb button').last().click();
offline = true;
await page.click('#newPost .send');
await page.waitForSelector('#newPost .note.err');
checks['실패하면 글 · 사진 유지'] = (await page.inputValue('#newText')).startsWith('리뷰') && (await page.locator('#newPost .thumb').count()) === 1;
offline = false;
await page.click('#newPost .send');
await page.waitForSelector('.post .photo img');
checks['글이 안전하게 보임'] = (await page.locator('.post').count()) === 1 && (await page.locator('.post b').count()) === 0;
checks['사진을 줄여서 저장'] = (await page.locator('.post .photo img').evaluate(async (i) => { await i.decode(); return Math.max(i.naturalWidth, i.naturalHeight); })) === 1600;

// 사장님 답
const admin = await newPage();
await admin.goto(`${api}/admin.html`);
await admin.fill('#adminSecret', 'preview-secret');
await admin.click('#loginBtn');
await admin.click('[data-admin-tab="support"]');
await admin.waitForSelector('#supportBody .chat-img img');
checks['관리자: 답 필요 1'] = (await admin.textContent('#supportCount')) === '1';
const reply = async (text) => {
  await admin.fill('#supportBody textarea', text);
  await admin.click('#supportBody .send-reply');
  await admin.waitForSelector('#supportBody .badge.green');
};
await reply('판매자센터 리뷰 화면을 먼저 열어 주세요.');

// 손님: 적던 글이 새 답 때문에 날아가지 않아야 한다
await page.fill('.post textarea', '적던 글');
await page.focus('.post textarea');
await page.evaluate(() => refresh());
await page.waitForTimeout(300);
checks['새 답이 와도 적던 글 유지'] = (await page.inputValue('.post textarea')) === '적던 글' && (await page.evaluate(() => document.activeElement?.closest('.post') != null));
checks['답이 같은 문의에 보임'] = (await page.locator('.post').count()) === 1 && (await page.locator('.msg').count()) === 2 && (await page.isVisible('.state.done'));
await page.fill('.post textarea', '열었는데도 안 돼요');
await page.locator('.post textarea').evaluate((t, b64) => {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const dt = new DataTransfer();
  dt.items.add(new File([bytes], 'p.png', { type: 'image/png' }));
  t.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
}, shot.toString('base64'));
await page.waitForSelector('.post .thumb');
await page.click('.post .send');
await page.waitForFunction(() => document.querySelectorAll('.msg').length === 3 && document.querySelectorAll('.photo img').length === 2);
checks['붙여넣은 사진으로 이어 쓰기'] = (await page.locator('.post').count()) === 1;
await admin.click('#refreshBtn');
await admin.waitForSelector('#supportBody .badge.red');
await admin.waitForTimeout(500);
checks['관리자: 다시 답 필요'] = (await admin.locator('#supportBody .chat').count()) === 3;

// 새 답 알림
await go('popup.html');
checks['본 답은 알림 없음'] = !(await page.isVisible('#supportNotice'));
await admin.setInputFiles('#supportBody input[type=file]', { name: 'r.png', mimeType: 'image/png', buffer: Buffer.from(big, 'base64') });
await admin.waitForSelector('.reply-thumbs img');
await admin.locator('#supportBody textarea').evaluate((t, b64) => {
  const dt = new DataTransfer();
  dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'p.png', { type: 'image/png' }));
  t.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
}, shot.toString('base64'));
await admin.waitForSelector('.reply-thumbs > div:nth-child(2)');
await admin.screenshot({ path: `${out}-admin-write.png`, fullPage: true });
await admin.locator('.reply-thumbs button').last().click();
await reply('이 버튼을 눌러 보세요.');
await admin.waitForFunction(() => document.querySelectorAll('.chat.mine .chat-img img').length === 1);
await admin.screenshot({ path: `${out}-admin.png`, fullPage: true });
await page.setViewportSize({ width: 400, height: 800 });
await go('popup.html');
checks['새 답 알림'] = await page.isVisible('#supportNotice');
checks['첫 화면에 문의하기'] = await page.locator('#openSupportBtn').evaluate((b) => b.getBoundingClientRect().bottom <= innerHeight);
await page.screenshot({ path: `${out}-panel.png` });
const [board] = await Promise.all([context.waitForEvent('page'), page.click('#openSupportBtn')]);
await board.waitForSelector('.msg');
await board.setViewportSize({ width: 900, height: 900 });
await board.waitForTimeout(800);
checks['사장님 사진이 손님에게 보임'] = (await board.locator('.msg:not(.me) .photo img').count()) === 1;
await board.screenshot({ path: `${out}-board.png`, fullPage: true });
await go('popup.html');
checks['보고 나면 알림 없음'] = !(await page.isVisible('#supportNotice'));
await page.click('[data-tab="settings"]');
checks['계정 화면에도 문의하기'] = await page.isVisible('#openSupportBtn');
console.log(JSON.stringify({ checks, errors }, null, 1));
await context.close();
process.exit(Object.values(checks).every(Boolean) && !errors.length ? 0 : 1);
