// 여러 답글을 한꺼번에 고칠 때 거의 동시에 끝나도 고친 글이 되돌아가지 않는지 (headless · 서버는 가짜 응답)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const EXT_ROOT = process.env.SS_EXT_ROOT || path.resolve('..');
const ROUNDS = 12;
const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'ss-race-')), {
  channel: 'chromium',
  headless: true,
  args: [`--disable-extensions-except=${EXT_ROOT}`, `--load-extension=${EXT_ROOT}`, '--host-resolver-rules=MAP * ~NOTFOUND'],
});
const usage = { replyUsed: 0, replyLimit: 999, replyRemaining: 999, trial: false };
let count = 0;
await context.route(/^https?:\/\//, async (route) => {
  const url = route.request().url();
  const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
  if (url.includes('/api/generate-reply')) {
    await new Promise((r) => setTimeout(r, 40 + (count++ % 3) * 4)); // 몇 ms 차이로 끝난다
    return json({ ok: true, text: `고친 답글 ${JSON.parse(route.request().postData()).row.id}`, usage });
  }
  if (url.includes('/api/auth/me')) return json({ ok: true, mode: 'user', user: { id: 1, email: 't@test.kr' }, usage, subscription: { active: true } });
  return route.abort();
});
const sw = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
const base = `chrome-extension://${sw.url().split('/')[2]}`;
const page = await context.newPage();
page.setDefaultTimeout(8000);
await page.goto(`${base}/popup.html`);
const settingsKey = await page.evaluate(() => CONFIG.SETTINGS_KEY);
const ids = ['1', '2', '3', '4', '5', '6'];
await page.evaluate(([k, u]) => chrome.storage.local.set({
  smartstoreOnboardingTourV1: { done: true }, feedbackAskDone: true,
  smartstoreAuthSession: { token: 'fake', user: { id: 1, email: 't@test.kr' }, usage: u, subscription: { active: true }, savedAt: Date.now() },
  [k]: { systemPrompt: '[말투] 공손하게', inquirySystemPrompt: '[말투] 공손하고 짧게 쓴다.' },
}), [settingsKey, usage]);
let failed = 0;
const only = process.argv[2];
for (const [name, file, key] of [['리뷰', 'select.html', 'smartstoreReviewDraft'], ['문의', 'inquiry-select.html', 'smartstoreInquiryDraft']].filter(([n]) => !only || n === only)) {
  let bad = 0;
  for (let i = 0; i < ROUNDS; i += 1) {
    const items = ids.map((id) => ({ id, product: '수건', reviewContent: '좋아요', inquiryContent: '세탁 되나요?', rating: 5, writer: 'a***', reply: `처음 답글 ${id}`, aiReply: `처음 답글 ${id}` }));
    await page.goto('about:blank');
    await page.goto(`${base}/popup.html`);
    // 올리기 준비를 한 상태에서 고치는 경우까지 본다
    await page.evaluate(([k, d]) => chrome.storage.local.set({ [k]: { items: d, updatedAt: Date.now() }, [CONFIG.APPLY_ENABLED_KEY]: true, [CONFIG.INQUIRY_APPLY_ENABLED_KEY || 'x']: true }), [key, items]);
    await page.goto(`${base}/${file}#review`);
    await page.waitForSelector('.review-card');
    await page.waitForTimeout(250);
    await page.click('#reviseAll');
    await page.click('.chip >> text=더 정중하게');
    await page.waitForFunction(() => !reviseRun);
    await page.waitForTimeout(250);
    const ok = await page.evaluate(async (k) => {
      const saved = (await chrome.storage.local.get(k))[k].items;
      return [...document.querySelectorAll('.reply-input')].every((t) => t.value === `고친 답글 ${t.dataset.id}`) && saved.every((s) => s.reply === `고친 답글 ${s.id}`);
    }, key);
    if (!ok) bad += 1;
  }
  console.log(`${bad ? 'FAIL' : 'OK  '} ${name}: ${ROUNDS}번 중 ${bad}번 되돌아감`);
  failed += bad;
}
await context.close();
process.exit(failed ? 1 : 0);
