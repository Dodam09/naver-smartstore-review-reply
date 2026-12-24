// 의견 질문 카드: 만든 답글 오른쪽에 나란히 뜨고 화면을 막지 않는지 (headless · 서버는 가짜 응답)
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
  args: [`--disable-extensions-except=${EXT_ROOT}`, `--load-extension=${EXT_ROOT}`, '--host-resolver-rules=MAP * ~NOTFOUND'],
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
  p.setDefaultTimeout(6000);
  p.on('pageerror', (e) => errors.push(e.message));
  return p;
};
const seed = await newPage();
await seed.goto(`chrome-extension://${id}/popup.html`);
const set = (data) => seed.evaluate((d) => chrome.storage.local.set(d), data);
const resetAsk = () => seed.evaluate(() => chrome.storage.local.remove('feedbackAskDone'));
await set({ smartstoreAuthSession: { token: 'fake', user: { id: 1, email: 't@test.kr' }, usage, subscription: { active: false }, savedAt: Date.now() } });
const row = { id: '1001', product: '테스트 상품', writer: 'abc***', reviewContent: '좋아요 010-1234-5678', rating: 5, inquiryContent: '배송 언제 와요?', reply: '감사합니다.' };

for (const [name, file, draftKey, progressKey] of [
  ['review', 'select.html', 'smartstoreReviewDraft', 'smartstoreReviewJobProgress'],
  ['inquiry', 'inquiry-select.html', 'smartstoreInquiryDraft', 'smartstoreInquiryJobProgress'],
]) {
  await resetAsk();
  const page = await newPage();
  const url = `chrome-extension://${id}/${file}`;
  const card = page.locator('.feedback-card');
  const open = async () => {
    await page.goto(url);
    await page.reload();
    await page.waitForTimeout(700);
    await page.click('#tabReview');
    await page.waitForTimeout(400);
  };
  await open();
  checks[`${name}: 답글 없으면 안 뜸`] = !(await card.isVisible());
  // 생성이 끝난 순간: 화면이 스스로 「확인하고 올리기」로 넘어가고 카드가 같이 뜬다
  const items = ['1001', '1002', '1003', '1004', '1005', '1006'].map((n) => ({ ...row, id: n }));
  await set({ [draftKey]: { items, updatedAt: Date.now() }, [progressKey]: { status: 'done', success: 5, failed: 0, current: 5, total: 5, finishedAt: Date.now() } });
  await card.waitFor({ state: 'visible' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}-${name}-1.png` });
  const boxes = () => page.evaluate(() => ['.feedback-card', '#reviewList'].map((q) => document.querySelector(q).getBoundingClientRect().toJSON()));
  let [c, l] = await boxes();
  checks[`${name}: 답글 오른쪽에 나란히`] = c.left >= l.right && Math.abs(c.top - l.top) < 20 && c.right <= 1180;
  await page.locator('.reply-input').first().fill('고친 답글');
  checks[`${name}: 답글을 막지 않음`] = (await page.locator('.reply-input').first().inputValue()) === '고친 답글';
  await page.evaluate(() => { document.querySelector('.main').scrollTop = 500; });
  await page.waitForTimeout(200);
  [c] = await boxes();
  checks[`${name}: 내려도 따라옴`] = c.top >= 0 && c.bottom <= 800;
  await page.click('[data-rating="soso"]');
  checks[`${name}: 바로 적게 커서가 감`] = await page.evaluate(() => document.activeElement?.id === 'feedbackText');
  checks[`${name}: 안 적으면 못 보냄`] = await page.isDisabled('.feedback-send');
  const last = () => sent[sent.length - 1];
  checks[`${name}: 처음엔 체크 안 됨`] = !(await page.isChecked('#feedbackAttach')) && !('samples' in last());
  await page.check('#feedbackAttach');
  checks[`${name}: 체크만 해도 보낼 수 있음`] = await page.isEnabled('.feedback-send');
  await page.uncheck('#feedbackAttach');
  checks[`${name}: 풀면 다시 못 보냄`] = await page.isDisabled('.feedback-send');
  await page.check('#feedbackAttach');
  await page.fill('#feedbackText', '말투가 딱딱해요');
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}-${name}-2.png` });
  await page.setViewportSize({ width: 1180, height: 620 });
  await page.locator('.feedback-send').scrollIntoViewIfNeeded();
  checks[`${name}: 낮은 화면에서도 「보내기」가 눌림`] = await page.evaluate(() => { const r = document.querySelector('.feedback-send').getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.className === 'feedback-send'; });
  await page.screenshot({ path: `${out}-${name}-low.png` });
  await page.setViewportSize({ width: 1180, height: 800 });
  failNext = true;
  await page.click('.feedback-send');
  await page.waitForSelector('.feedback-error:not([hidden])');
  checks[`${name}: 실패하면 글 유지`] = (await page.inputValue('#feedbackText')) === '말투가 딱딱해요' && (await page.isEnabled('.feedback-send'));
  await page.setViewportSize({ width: 700, height: 800 });
  await open();
  [c, l] = await boxes();
  checks[`${name}: 좁으면 답글 위에`] = c.bottom <= l.top && c.right <= 700;
  await page.screenshot({ path: `${out}-${name}-3.png` });
  await page.setViewportSize({ width: 1180, height: 800 });
  await page.click('[data-rating="good"]');
  await page.fill('#feedbackText', '편해요');
  if (name === 'review') await page.check('#feedbackAttach');
  await page.click('.feedback-send');
  await page.waitForSelector('[data-step="thanks"]:not([hidden])');
  await card.waitFor({ state: 'hidden' });
  checks[`${name}: 고른 대로만 보냄`] = name === 'review'
    ? last().samples?.length === 5 && last().channel === 'review' && last().samples[0].source === '좋아요 (전화번호)' && !JSON.stringify(last()).includes('abc***')
    : !('samples' in last());
  [, l] = await boxes();
  checks[`${name}: 고맙습니다 뒤 사라지고 답글이 넓어짐`] = l.width > 1000;
  await open();
  checks[`${name}: 답하면 다시 안 뜸`] = !(await card.isVisible());
  await page.close();
}
checks['옆 패널에는 없음'] = (await seed.locator('.feedback-card').count()) === 0;
console.log(JSON.stringify({ checks, sent, errors }, null, 1));
await context.close();
process.exit(Object.values(checks).every(Boolean) && sent.filter((x) => x.text === '편해요').length === 2 && !errors.length ? 0 : 1);
