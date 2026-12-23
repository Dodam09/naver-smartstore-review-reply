// 의견 질문 카드: 답글을 만든 화면(리뷰 · 상품문의)에 한 번만 뜨는지 (headless · 서버는 가짜 응답)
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
  viewport: { width: 1180, height: 800 },
  args: [`--disable-extensions-except=${EXT_ROOT}`, `--load-extension=${EXT_ROOT}`],
});
const usage = { replyUsed: 2, replyLimit: 10, replyRemaining: 8, trial: true };
const sent = [];
let failNext = false;
await context.route(/^https?:\/\//, (route) => {
  const url = route.request().url();
  const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
  if (url.includes('/api/feedback')) {
    if (failNext) { failNext = false; return json({ ok: false }, 500); }
    sent.push(JSON.parse(route.request().postData()));
    return json({ ok: true });
  }
  if (url.includes('/api/auth/me')) return json({ ok: true, mode: 'user', user: { id: 1, email: 't@test.kr' }, usage, subscription: { active: false } });
  return route.abort();
});
const sw = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
const id = sw.url().split('/')[2];
const errors = [];
const checks = {};
const newPage = async () => {
  const p = await context.newPage();
  p.setDefaultTimeout(5000);
  p.on('pageerror', (e) => errors.push(e.message));
  return p;
};
const seed = await newPage();
await seed.goto(`chrome-extension://${id}/popup.html`);
const set = (data) => seed.evaluate((d) => chrome.storage.local.set(d), data);
const resetAsk = () => seed.evaluate(() => chrome.storage.local.remove('feedbackAskDone'));
await set({ smartstoreAuthSession: { token: 'fake', user: { id: 1, email: 't@test.kr' }, usage, subscription: { active: false }, savedAt: Date.now() } });
const row = { id: '1001', product: '테스트 상품', reviewContent: '좋아요', rating: 5, inquiryContent: '배송 언제 와요?', reply: '감사합니다.' };

for (const [name, file, draftKey, progressKey] of [
  ['review', 'select.html', 'smartstoreReviewDraft', 'smartstoreReviewJobProgress'],
  ['inquiry', 'inquiry-select.html', 'smartstoreInquiryDraft', 'smartstoreInquiryJobProgress'],
]) {
  await resetAsk();
  const page = await newPage();
  const url = `chrome-extension://${id}/${file}`;
  const open = async (tab = true) => {
    await page.goto(url);
    await page.waitForTimeout(500);
    if (tab) await page.click('#tabReview');
    await page.waitForTimeout(300);
  };
  const card = page.locator('.feedback-card');
  await open();
  checks[`${name}: 답글 없으면 안 뜸`] = !(await card.isVisible());
  // 생성이 끝난 순간: 답글 + 완료 표시 → 화면이 스스로 「확인하고 올리기」로 넘어간다
  await set({ [draftKey]: { items: [row], updatedAt: Date.now() }, [progressKey]: { status: 'done', success: 1, failed: 0, current: 1, total: 1, finishedAt: Date.now() } });
  await page.waitForTimeout(1200);
  checks[`${name}: 답글이 생기면 바로 뜸`] = await card.isVisible();
  await page.screenshot({ path: `${out}-${name}-1.png` });
  await page.click('[data-rating="soso"]');
  await page.fill('#feedbackText', '말투가 딱딱해요');
  await page.screenshot({ path: `${out}-${name}-2.png` });
  failNext = true;
  await page.click('.feedback-send');
  await page.waitForTimeout(300);
  checks[`${name}: 실패해도 글 유지`] = (await page.isVisible('.feedback-error')) && (await page.inputValue('#feedbackText')) === '말투가 딱딱해요';
  await page.click('.feedback-send');
  await page.waitForTimeout(300);
  checks[`${name}: 고맙습니다`] = await page.isVisible('[data-step="thanks"]');
  await open();
  checks[`${name}: 답하면 다시 안 뜸`] = !(await card.isVisible());
  await resetAsk();
  await open();
  checks[`${name}: 예전에 만든 사람도 뜸`] = await card.isVisible();
  await page.click('.feedback-close');
  await open();
  checks[`${name}: 닫으면 다시 안 뜸`] = !(await card.isVisible());
  await page.close();
}
checks['옆 패널에는 없음'] = (await seed.locator('.feedback-card').count()) === 0;
console.log(JSON.stringify({ checks, sent, errors }, null, 1));
await context.close();
process.exit(Object.values(checks).every(Boolean) && sent.length === 4 && !errors.length ? 0 : 1);
