// 문의 게시판: 글 남기기 · 답 보기 · 옆 창 새 답 알림 (headless · 서버는 가짜 응답)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const EXT_ROOT = process.env.SS_EXT_ROOT || path.resolve('..');
const out = process.argv[2] || 'out/support';
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-support-'));
const context = await chromium.launchPersistentContext(profile, {
  channel: 'chromium',
  headless: true,
  viewport: { width: 900, height: 860 },
  args: [`--disable-extensions-except=${EXT_ROOT}`, `--load-extension=${EXT_ROOT}`],
});
const usage = { replyUsed: 2, replyLimit: 10, replyRemaining: 8, trial: true };
const items = [];
let fail = false;
await context.route(/^https?:\/\//, (route) => {
  const req = route.request();
  const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
  if (req.url().includes('/api/support')) {
    if (fail) return route.abort();
    if (req.method() === 'POST') items.unshift({ id: String(items.length), text: JSON.parse(req.postData()).text, at: new Date().toISOString(), replies: [] });
    return json({ ok: true, items });
  }
  if (req.url().includes('/api/auth/me')) return json({ ok: true, mode: 'user', user: { id: 1, email: 't@test.kr' }, usage, subscription: { active: false } });
  return route.abort();
});
const sw = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
const base = `chrome-extension://${sw.url().split('/')[2]}`;
const errors = [];
const checks = {};
const page = await context.newPage();
page.setDefaultTimeout(5000);
page.on('pageerror', (e) => errors.push(e.message));
const go = async (file) => { await page.goto(`${base}/${file}`); await page.waitForTimeout(700); };

await go('support.html');
checks['로그인 전 안내'] = (await page.isVisible('#loginCard')) && !(await page.isVisible('#board'));
await page.evaluate((u) => chrome.storage.local.set({ smartstoreOnboardingTourV1: { done: true }, smartstoreAuthSession: { token: 'fake', user: { id: 1, email: 't@test.kr' }, usage: u, subscription: { active: false }, savedAt: Date.now() } }), usage);
await go('support.html');
checks['빈 게시판'] = await page.isVisible('text=아직 남긴 문의가 없어요.');
checks['빈 글은 못 남김'] = await page.isDisabled('#send');
fail = true;
await page.fill('#text', '리뷰 가져오기를 눌렀는데\n아무것도 안 나와요 <b>x</b>');
await page.click('#send');
await page.waitForTimeout(300);
checks['실패하면 글 유지'] = (await page.inputValue('#text')).startsWith('리뷰') && (await page.isVisible('#note.err'));
fail = false;
await page.click('#send');
await page.waitForTimeout(300);
checks['글이 목록에 보임'] = (await page.locator('.post').count()) === 1 && (await page.locator('.post b').count()) === 0;
await go('popup.html');
checks['답 없으면 알림 없음'] = !(await page.isVisible('#supportNotice'));
items[0].replies.push({ text: '판매자센터 리뷰 화면을 먼저 열어 주세요.', at: new Date().toISOString() });
await page.setViewportSize({ width: 400, height: 800 });
await go('popup.html');
checks['답 오면 알림'] = await page.isVisible('#supportNotice');
await page.screenshot({ path: `${out}-notice.png` });
const [board] = await Promise.all([context.waitForEvent('page'), page.click('#supportNotice')]);
await board.waitForTimeout(800);
checks['알림 누르면 게시판'] = board.url().endsWith('support.html') && (await board.isVisible('.reply'));
await board.setViewportSize({ width: 900, height: 860 });
await board.screenshot({ path: `${out}-board.png` });
await go('popup.html');
checks['보고 나면 알림 없음'] = !(await page.isVisible('#supportNotice'));
await page.click('[data-tab="settings"]');
await page.waitForTimeout(300);
checks['계정 화면에 문의하기'] = await page.isVisible('#openSupportBtn');
await page.screenshot({ path: `${out}-account.png` });
console.log(JSON.stringify({ checks, errors }, null, 1));
await context.close();
process.exit(Object.values(checks).every(Boolean) && !errors.length ? 0 : 1);
