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
    await page.reload();
    await page.waitForTimeout(900);
    if (tab) await page.click('#tabReview');
    await page.waitForTimeout(300);
  };
  const card = page.locator('.feedback-modal');
  await open();
  checks[`${name}: 답글 없으면 안 뜸`] = !(await card.isVisible());
  // 생성이 끝난 순간: 답글 + 완료 표시 → 화면이 스스로 「확인하고 올리기」로 넘어간다
  await set({ [draftKey]: { items: [row], updatedAt: Date.now() }, [progressKey]: { status: 'done', success: 1, failed: 0, current: 1, total: 1, finishedAt: Date.now() } });
  await page.waitForTimeout(1200);
  checks[`${name}: 답글이 생기면 바로 뜸`] = await card.isVisible();
  await page.screenshot({ path: `${out}-${name}-1.png` });
  for (let i = 0; i < 4; i += 1) await page.keyboard.press('Escape');
  await page.mouse.click(20, 400);
  await page.waitForTimeout(200);
  checks[`${name}: Esc · 바깥 눌러도 안 닫힘`] = await card.isVisible();
  checks[`${name}: 뒤 화면 못 누름`] = await page.click('#tabSelect', { timeout: 700 }).then(() => false, () => true);
  await page.click('[data-rating="soso"]');
  checks[`${name}: 바로 적게 커서가 감`] = await page.evaluate(() => document.activeElement?.id === 'feedbackText');
  checks[`${name}: 안 적으면 못 보냄`] = await page.isDisabled('.feedback-write .feedback-send');
  await open(false);
  checks[`${name}: 새로고침해도 다시 뜸`] = await card.isVisible();
  await page.click('[data-rating="soso"]');
  await page.fill('#feedbackText', '말투가 딱딱해요');
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}-${name}-2.png` });
  failNext = true;
  await page.click('.feedback-write .feedback-send');
  await page.waitForTimeout(300);
  checks[`${name}: 실패하면 글 유지 + 나갈 수 있음`] = (await page.isVisible('.feedback-later')) && (await page.inputValue('#feedbackText')) === '말투가 딱딱해요';
  await page.click('.feedback-later');
  await page.waitForTimeout(200);
  checks[`${name}: 나중에 하기로 닫힘`] = !(await card.isVisible());
  await open(false);
  await page.click('[data-rating="good"]');
  await page.fill('#feedbackText', '편해요');
  await page.click('.feedback-write .feedback-send');
  await page.waitForTimeout(300);
  checks[`${name}: 고맙습니다`] = await page.isVisible('[data-step="thanks"]');
  await page.click('[data-close]');
  await page.click('#tabSelect');
  await open();
  checks[`${name}: 답하면 다시 안 뜸`] = !(await card.isVisible());
  await page.close();
}
checks['옆 패널에는 없음'] = (await seed.locator('.feedback-modal').count()) === 0;
console.log(JSON.stringify({ checks, sent, errors }, null, 1));
await context.close();
process.exit(Object.values(checks).every(Boolean) && sent.filter((x) => x.text === '편해요').length === 2 && !errors.length ? 0 : 1);
