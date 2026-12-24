// 답글 고치기 (리뷰 · 상품문의): 고른 답글만 부탁대로 바뀌고, 되돌릴 수 있는지 (headless · 서버는 가짜 응답)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const EXT_ROOT = process.env.SS_EXT_ROOT || path.resolve('..');
const out = process.argv[2] || 'out/revise';
const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'ss-revise-')), {
  channel: 'chromium',
  headless: true,
  viewport: { width: 1180, height: 860 },
  args: [`--disable-extensions-except=${EXT_ROOT}`, `--load-extension=${EXT_ROOT}`, '--host-resolver-rules=MAP * ~NOTFOUND'],
});
const limit = 13;
let used = 2;
const usage = () => ({ replyUsed: used, replyLimit: limit, replyRemaining: limit - used, trial: true });
const calls = [];
let failFor = '';
let delay = 250;
let gatewayErrors = 0; // 배포 중 서버 앞단이 주는 502
await context.route(/^https?:\/\//, async (route) => {
  const url = route.request().url();
  const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
  if (url.includes('/api/generate-reply')) {
    const body = JSON.parse(route.request().postData());
    if (gatewayErrors > 0) {
      gatewayErrors -= 1;
      return route.fulfill({ status: 502, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"status":"error","code":502,"message":"Application failed to respond"}' });
    }
    calls.push(body);
    await new Promise((r) => setTimeout(r, delay));
    if (body.row.id === failFor) return json({ ok: false, error: '잠시 뒤 다시 해 주세요.' }, 400);
    used += 1;
    return json({ ok: true, text: `[${body.revise?.request || '그냥'}] 새 답글 ${body.row.id}`, ...(body.revise?.request.includes('번호') ? { notice: '공개된 답글이라 전화번호는 받을 수 없어요.' } : {}), usage: usage() });
  }
  if (url.includes('/api/auth/me')) return json({ ok: true, mode: 'user', user: { id: 1, email: 't@test.kr' }, usage: usage(), subscription: { active: false } });
  return route.abort();
});
const sw = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
const base = `chrome-extension://${sw.url().split('/')[2]}`;
const errors = [];
const checks = {};
const page = await context.newPage();
page.setDefaultTimeout(6000);
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/popup.html`);
const items = ['1', '2', '3', '4', '5'].map((id) => ({ id, product: '순면 수건 10장', reviewContent: '배송이 조금 늦었지만 수건이 도톰하고 좋아요.', rating: id === '2' ? 3 : 5, writer: 'abc***', reply: `안녕하세요 고객님, 소중한 후기 감사합니다. ${id}` }));
await page.evaluate(([d, u]) => chrome.storage.local.set({
  smartstoreOnboardingTourV1: { done: true }, feedbackAskDone: true,
  smartstoreAuthSession: { token: 'fake', user: { id: 1, email: 't@test.kr' }, usage: u, subscription: { active: false }, savedAt: Date.now() },
  smartstoreReviewDraft: { items: d, submittedIds: ['5'], updatedAt: Date.now() },
}), [items, usage()]);
const settingsKey = await page.evaluate(() => CONFIG.SETTINGS_KEY);
await page.evaluate((k) => chrome.storage.local.set({ [k]: { systemPrompt: '[말투] 공손하고 짧게 쓴다. 이모지는 쓰지 않는다.' } }), settingsKey);
const open = async () => {
  await page.goto(`${base}/select.html#review`);
  await page.reload();
  await page.waitForSelector('.review-card');
  await page.waitForTimeout(500);
};
await open();
const reply = (id) => page.inputValue(`.reply-input[data-id="${id}"]`);
const check = (id) => page.click(`.review-card[data-id="${id}"] .card-check`);
const idle = () => page.waitForFunction(() => !reviseRun);
checks['안 고르면 올리기 버튼 그대로'] = !(await page.isVisible('#reviseBar')) && (await page.isVisible('#bulkSubmitBtn'));
await page.screenshot({ path: `${out}-1.png` });
await check('1');
await check('2');
checks['고르면 고치기 칸이 뜨고 올리기는 감춤'] = (await page.isVisible('#reviseBar')) && !(await page.isVisible('#bulkSubmitBtn'));
checks['쓸 건수를 미리 보여 줌'] = (await page.textContent('#reviseUsage')) === '누르면 2건이 사용돼요 · 남은 11건';
checks['등록한 답글은 못 고름'] = await page.isDisabled('.review-card[data-id="5"] .card-check');
await page.fill('.reply-input[data-id="1"]', '제가 손본 글');
await page.fill('.reply-input[data-id="3"]', '다른 답글 고치는 중');
await page.screenshot({ path: `${out}-2.png` });
await page.click('.chip >> text=더 정중하게');
await page.waitForSelector('.review-card.revising');
await page.screenshot({ path: `${out}-3.png` });
await idle();
checks['고른 것만 바뀜'] = (await reply('1')) === '[더 정중하게] 새 답글 1' && (await reply('2')).startsWith('[더') && (await reply('3')) === '다른 답글 고치는 중' && (await reply('4')).endsWith('4') && calls.length === 2;
checks['손본 글을 바탕으로 보냄'] = calls.find((c) => c.row.id === '1').revise.reply === '제가 손본 글';
checks['끝나면 올리기 버튼이 돌아옴'] = await page.isVisible('#bulkSubmitBtn');
await page.screenshot({ path: `${out}-4.png` });
await page.click('.review-card[data-id="1"] .undo-btn');
checks['이전 답글로'] = (await reply('1')) === '제가 손본 글';
await page.waitForTimeout(200);
await open();
checks['새로고침해도 남음'] = (await reply('1')) === '제가 손본 글' && (await reply('2')).startsWith('[더') && (await page.isVisible('.review-card[data-id="1"] .undo-btn'));

// 한 건만 + 직접 적기
await check('3');
await page.click('.review-card[data-id="4"] .revise-btn');
checks['「답글 고치기」는 그 한 건만'] = (await page.textContent('#reviseTitle')).startsWith('1건') && (await page.evaluate(() => document.activeElement.id === 'reviseInput'));
await page.fill('#reviseInput', '가'.repeat(150));
checks['100자까지'] = (await page.inputValue('#reviseInput')).length === 100;
await page.fill('#reviseInput', '조금 더 담백하게');
await page.keyboard.press('Enter');
await page.waitForFunction(() => document.querySelector('.reply-input[data-id="4"]').value.startsWith('[조금'));
await idle();
checks['적은 말이 최근 버튼으로 남음'] = (await page.locator('.chip.recent').allTextContents()).join() === '조금 더 담백하게';

// 서버가 새로 켜지는 중이면 기다렸다 저절로 다시 보낸다
gatewayErrors = 1;
const beforeRestart = used;
await page.click('.review-card[data-id="4"] .revise-btn');
await page.click('.chip >> text=더 짧게');
await page.waitForFunction(() => reviseRun);
await idle();
checks['서버가 켜지는 중이면 저절로 다시 시도'] = (await reply('4')).startsWith('[더 짧게]') && used === beforeRestart + 1;

// 못 따른 부탁은 그 답글 아래에 이유가 보인다
const note = page.locator('.review-card[data-id="4"] .revise-note');
await page.click('.review-card[data-id="4"] .revise-btn');
await page.fill('#reviseInput', '번호 남겨달라고 해줘');
await page.click('#reviseSend');
await note.waitFor({ state: 'visible' });
await idle();
checks['못 따른 이유가 답글 아래에 보임'] = (await note.textContent()).includes('전화번호는') && (await page.locator('.revise-note:visible').count()) === 1;
await note.scrollIntoViewIfNeeded();
await page.screenshot({ path: `${out}-8.png` });
await page.click('.review-card[data-id="4"] .undo-btn');
checks['되돌리면 안내도 사라짐'] = !(await note.isVisible());
await check('1');
await check('3');
await page.click('#reviseClear');

// 일부 실패 → 실패한 것만 남김
failFor = '2';
await page.click('#reviseAll');
checks['전체 선택은 안 올린 것만'] = (await page.textContent('#reviseTitle')).startsWith('4건');
await page.click('.chip >> text=더 짧게');
await page.waitForFunction(() => reviseRun);
await idle();
checks['실패한 것만 골라진 채 남음'] = (await page.textContent('#reviseTitle')).startsWith('1건') && (await page.textContent('#banner')).includes('1건은 못 고쳤어요') && (await page.isVisible('.review-card[data-id="2"] .revise-note')) && (await reply('2')).startsWith('[더 정중');
failFor = '';

// 멈추기
await page.click('#reviseClear');
await page.click('#reviseAll');
delay = 600;
const beforeStop = calls.length;
used = 2; // 남은 횟수 넉넉히
await page.evaluate(() => loadReplyUsageCache());
await page.click('#reviseClear');
await page.click('#reviseAll');
await page.click('.chip >> text=더 길게');
await page.waitForTimeout(150);
await page.click('#reviseStop');
await idle();
checks['멈추면 남은 것은 안 함'] = calls.length - beforeStop === 3 && (await page.textContent('#banner')).includes('멈췄어요');

// 남은 횟수보다 많이 고름
used = 12;
await page.evaluate(() => loadReplyUsageCache());
await page.click('#reviseClear');
await page.click('#reviseAll');
checks['남은 횟수보다 많으면 못 누름'] = (await page.isDisabled('.chip >> nth=0')) && (await page.textContent('#reviseUsage')).includes('남은 1건보다');
await page.setViewportSize({ width: 600, height: 800 });
await page.waitForTimeout(200);
await page.screenshot({ path: `${out}-5.png` });
await page.click('#tabSelect');
checks['다른 탭에서는 안 보임'] = !(await page.isVisible('#reviseBar'));

// ---------- 상품문의 ----------
used = 2;
delay = 200;
await page.setViewportSize({ width: 1180, height: 860 });
const inquiries = [
  { id: '11', reply: '30도 이하 물로 세탁해 주세요.', judgment: 'AUTO_ANSWERABLE' },
  { id: '12', reply: '확인 후 안내드리겠습니다.', judgment: 'SELLER_CONFIRM', needsConfirm: true },
  { id: '13', reply: '', needsManual: true },
].map((x) => ({ product: '순면 수건 10장', inquiryContent: '세탁기에 돌려도 되나요?', writer: 'abc***', aiReply: x.reply, originalReply: x.reply, ...x }));
await page.evaluate(([k, d]) => chrome.storage.local.set({
  [k]: { systemPrompt: '[말투] 공손하게', inquirySystemPrompt: '[말투] 공손하고 짧게 쓴다. 이모지는 쓰지 않는다.' },
  smartstoreInquiryDraft: { items: d, updatedAt: Date.now() },
}), [settingsKey, inquiries]);
await page.goto(`${base}/inquiry-select.html#review`);
await page.reload();
await page.waitForSelector('.review-card');
await page.waitForTimeout(600);
const draft = async (id) => (await page.evaluate(() => chrome.storage.local.get('smartstoreInquiryDraft'))).smartstoreInquiryDraft.items.find((i) => i.id === id);
checks['문의: 빈 답글은 못 고름'] = await page.isDisabled('.review-card[data-id="13"] .card-check');
await page.click('#reviseAll');
checks['문의: 전체 선택은 채워진 것만'] = (await page.textContent('#reviseTitle')).startsWith('2건');
await page.screenshot({ path: `${out}-6.png` });
const n = calls.length;
await page.click('.chip >> text=더 친근하게');
await page.waitForFunction(() => reviseRun);
await idle();
checks['문의: 고른 것만 바뀜'] = (await reply('11')) === '[더 친근하게] 새 답글 11' && (await reply('12')).startsWith('[더 친근') && (await reply('13')) === '';
checks['문의: 문의로 보냄'] = calls.length - n === 2 && calls.slice(n).every((c) => c.channel === 'inquiry' && c.revise.reply && c.systemPrompt.includes('짧게'));
const d12 = await draft('12');
checks['문의: 확인 필요 표시 유지'] = d12.needsConfirm === true && d12.judgment === 'SELLER_CONFIRM' && (await page.locator('.review-card[data-id="12"] .card-badges .badge').count()) === 1;
await page.click('#saveDraftBtn');
await page.waitForTimeout(300);
const learned = () => page.evaluate(async (k) => ((await chrome.storage.local.get(k))[k].inquiryUserGuidelines || []).length, settingsKey);
checks['문의: 고친 말투를 지침으로 잘못 배우지 않음'] = (await learned()) === 0;
await page.click('.review-card[data-id="12"] .undo-btn');
await page.waitForTimeout(200);
await page.click('#saveDraftBtn');
await page.waitForTimeout(300);
checks['문의: 이전 답글로'] = (await reply('12')) === '확인 후 안내드리겠습니다.' && (await learned()) === 0;
await page.fill('.reply-input[data-id="13"]', '네, 세탁기 사용 가능합니다.');
checks['문의: 직접 쓰면 고를 수 있음'] = await page.isEnabled('.review-card[data-id="13"] .card-check');
await page.click('.review-card[data-id="13"] .revise-btn');
await page.fill('#reviseInput', '결론부터');
await page.click('#reviseSend');
await page.waitForFunction(() => document.querySelector('.reply-input[data-id="13"]').value.startsWith('[결론'));
await idle();
checks['문의: 직접 쓴 답도 고침'] = calls.at(-1).revise.reply === '네, 세탁기 사용 가능합니다.';
await page.screenshot({ path: `${out}-7.png` });
console.log(JSON.stringify({ checks, errors }, null, 1));
await context.close();
process.exit(Object.values(checks).every(Boolean) && !errors.length ? 0 : 1);
