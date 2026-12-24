/**
 * 같은 버튼을 여러 번 눌러도 화면 종류별로 창(탭)이 하나만 남는지 확인합니다. (창 없이 실행)
 *
 *   node e2e/verify-one-window.mjs
 *
 * SS_EXT_ROOT 로 다른 확장 폴더를 지정할 수 있습니다.
 * 판매자센터·결제 화면은 실제 사이트 대신 가짜 페이지로 응답합니다.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXT_ROOT = path.resolve(process.env.SS_EXT_ROOT || path.join(__dirname, '..'));
const REPEAT = 3;

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-one-window-'));
const context = await chromium.launchPersistentContext(profile, {
  channel: 'chromium',
  headless: true,
  args: [`--disable-extensions-except=${EXT_ROOT}`, `--load-extension=${EXT_ROOT}`, '--host-resolver-rules=MAP *.up.railway.app ~NOTFOUND'],
});

const fake = (route) =>
  route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>fake</body></html>' });
await context.route('https://sell.smartstore.naver.com/**', fake);
await context.route('http://127.0.0.1:8787/**', fake);

let [sw] = context.serviceWorkers();
if (!sw) sw = await context.waitForEvent('serviceworker');
const extId = new URL(sw.url()).host;

const popup = await context.newPage();
await popup.goto(`chrome-extension://${extId}/popup.html`);
// 첫 사용 안내가 클릭을 막으므로 끝난 것으로 표시하고 다시 연다.
await popup.evaluate(
  () => new Promise((r) => chrome.storage.local.set({ smartstoreOnboardingTourV1: { done: true } }, r))
);
await popup.reload();
await popup.waitForTimeout(1500);

const cases = [
  ['리뷰 말투 고르기', 'style-pick.html', () => popup.evaluate(() => openStylePickPage())],
  ['문의 말투 고르기', 'inquiry-style-pick.html', () => popup.evaluate(() => openInquiryStylePickPage())],
  ['리뷰 관리 페이지 열기', 'sell.smartstore.naver.com/#/review', () => popup.evaluate(() => openSellerCenter('review'))],
  ['상품문의 페이지 열기', 'sell.smartstore.naver.com/#/comment', () => popup.evaluate(() => openSellerCenter('inquiry'))],
  ['지침 관리', 'guideline-editor.html', () =>
    popup.evaluate(() => {
      // 지침이 있을 때만 「지침 관리」 카드가 생기므로, 입력 이벤트로 카드를 만든다(임시 프로필).
      if (!document.querySelector('.guideline-manage-btn')) {
        const ta = document.getElementById('reviewLearnedSystemPromptPaste');
        ta.value = '- 테스트 지침';
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const btn = document.querySelector('.guideline-manage-btn');
      if (!btn) throw new Error('지침 관리 버튼 없음');
      btn.click();
    })],
  ['결제 화면', '127.0.0.1:8787/billing.html', () =>
    popup.evaluate(() => openOrReuseBillingTab('http://127.0.0.1:8787/billing.html?plan=test'))],
  ['답글 만들기 시작', 'chrome-extension://' + extId + '/select.html', () => popup.evaluate(() => openWorkPage())],
  ['지식 관리', 'knowledge-manage.html', () => popup.evaluate(() => openOrFocusExtensionTab('knowledge-manage.html'))],
];

let failed = 0;
for (const [name, needle, click] of cases) {
  for (let i = 0; i < REPEAT; i += 1) {
    await click();
    await popup.waitForTimeout(800);
  }
  // 'style-pick.html' 은 'inquiry-style-pick.html' 도 포함하므로 정확히 센다.
  // 확장이 보는 실제 탭 목록으로 센다(팝업 창 포함).
  const urls = await popup.evaluate(
    () => new Promise((r) => chrome.tabs.query({}, (tabs) => r(tabs.map((t) => t.url || t.pendingUrl || ''))))
  );
  const n =
    needle === 'style-pick.html'
      ? urls.filter((u) => /\/style-pick\.html/.test(u)).length
      : urls.filter((u) => u.includes(needle)).length;
  const ok = n === 1;
  if (!ok) failed += 1;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} — ${REPEAT}번 눌러 창 ${n}개`);
}

console.log(`전체 탭 수: ${context.pages().length}`);
await context.close();
fs.rmSync(profile, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
