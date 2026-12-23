// 의견 질문 카드: 만들어 본 사람에게만 한 번 뜨는지 (headless · 서버 요청은 가짜로 응답)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const EXT_ROOT = process.env.SS_EXT_ROOT || path.resolve('..');
const out = process.argv[2] || 'out/feedback';
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-feedback-'));
const context = await chromium.launchPersistentContext(profile, {
  channel: 'chromium',
  headless: true,
  viewport: { width: 400, height: 800 },
  args: [`--disable-extensions-except=${EXT_ROOT}`, `--load-extension=${EXT_ROOT}`],
});
const sent = [];
let failNext = false;
let replyUsed = 0;
await context.route(/^https?:\/\//, (route) => {
  const url = route.request().url();
  const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
  if (url.includes('/api/feedback')) {
    if (failNext) { failNext = false; return json({ ok: false }, 500); }
    sent.push(JSON.parse(route.request().postData()));
    return json({ ok: true });
  }
  if (url.includes('/api/auth/me')) return json({ ok: true, mode: 'user', user: { id: 1, email: 't@test.kr' }, usage: { replyUsed, replyLimit: 10, replyRemaining: 10 - replyUsed, trial: true }, subscription: { active: false } });
  return route.abort();
});
const sw = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
const id = sw.url().split('/')[2];
const page = await context.newPage();
page.setDefaultTimeout(5000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const setUsage = (n) => {
  replyUsed = n;
  return page.evaluate((used) => chrome.storage.local.set({ [CONFIG.AUTH_STORAGE_KEY || 'smartstoreAuthSession']: { token: 'fake', user: { id: 1, email: 't@test.kr' }, usage: { replyUsed: used, replyLimit: 10, replyRemaining: 10 - used, trial: true }, subscription: { active: false }, savedAt: Date.now() } }), n);
};
const open = async () => { await page.goto(`chrome-extension://${id}/popup.html`); await page.waitForTimeout(700); };
const visible = () => page.isVisible('#feedbackCard');
const checks = {};
await open();
checks.hiddenLoggedOut = !(await visible());
await page.evaluate(() => chrome.storage.local.set({ smartstoreOnboardingTourV1: { done: true, completedAt: Date.now() } }));
await open();
await setUsage(0);
await page.waitForTimeout(400);
checks.hiddenBeforeGenerate = !(await visible());
await setUsage(1);
await page.waitForTimeout(400);
checks.shownRightAfterFirstGenerate = await visible();
await page.screenshot({ path: `${out}-1.png` });
await page.locator('[data-rating="soso"]').click();
await page.fill('#feedbackText', '말투가 딱딱해요');
await page.screenshot({ path: `${out}-2.png` });
failNext = true;
await page.locator('#feedbackSend').click();
await page.waitForTimeout(300);
checks.failKeepsText = (await page.isVisible('#feedbackError')) && (await page.inputValue('#feedbackText')) === '말투가 딱딱해요';
await page.locator('#feedbackSend').click();
await page.waitForTimeout(300);
checks.thanks = await page.isVisible('#feedbackThanks');
await page.screenshot({ path: `${out}-3.png` });
await open();
checks.neverAgain = !(await visible());
await page.evaluate(() => chrome.storage.local.remove('feedbackAskDone'));
await open();
checks.existingUserOnOpen = await visible();
await page.locator('#feedbackClose').click();
await open();
checks.closedStaysClosed = !(await visible());
console.log(JSON.stringify({ checks, sent, errors }, null, 1));
await context.close();
process.exit(Object.values(checks).every(Boolean) && !errors.length ? 0 : 1);
