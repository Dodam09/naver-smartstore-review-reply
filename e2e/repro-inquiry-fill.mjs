/**
 * 상품문의 자동채우기 가상 재현 (창 없이). 판매자센터 주소를 가짜 페이지로 바꿔 끼웁니다.
 *
 *   node e2e/repro-inquiry-fill.mjs          # 문의 목록이 최상위 문서에 있는 경우
 *   SS_IFRAME=1 node e2e/repro-inquiry-fill.mjs   # 문의 목록이 같은 출처 iframe 안에 있는 경우
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXT_ROOT = process.env.SS_EXT_ROOT || path.resolve(__dirname, '..');
const REPLY = '안녕하세요 고객님, 문의 주셔서 감사합니다. 테스트 답변입니다.';
const INQUIRY_ID = '771234567';
const OTHER_ID = '771234568';

const LIST = `<!doctype html><html><head><meta charset="utf-8"><title>상품문의</title></head>
<body>
<h2>상품문의 관리</h2>
<ul>
  ${[INQUIRY_ID, OTHER_ID]
    .map(
      (id) => `<li class="row" data-comment-id="${id}">
    <span>미답변</span> <span>문의번호 ${id}</span>
    <p>${id === INQUIRY_ID ? '배송은 언제 출발하나요? 오늘 주문했습니다.' : '사이즈 교환 가능한가요?'}</p>
    <button class="reply-btn">답글</button>
    <div class="editor" hidden><textarea placeholder="답글을 입력해 주세요" rows="4"></textarea><span>0 / 1000</span><button>확인</button></div>
  </li>`
    )
    .join('')}
</ul>
<script>
document.querySelectorAll('.reply-btn').forEach((btn) => {
  btn.addEventListener('click', () => { btn.nextElementSibling.hidden = false; });
});
</script>
</body></html>`;

const SHELL = `<!doctype html><html><head><meta charset="utf-8"><title>네이버 스마트스토어센터</title></head>
<body><div style="height:60px">헤더</div>
<iframe id="mg-iframe" src="/mg/contents/comment/list" style="width:1200px;height:700px;border:0"></iframe>
</body></html>`;

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-inquiry-repro-'));
const context = await chromium.launchPersistentContext(profile, {
  channel: 'chromium',
  headless: true,
  viewport: { width: 1400, height: 900 },
  args: [`--disable-extensions-except=${EXT_ROOT}`, `--load-extension=${EXT_ROOT}`, '--host-resolver-rules=MAP *.up.railway.app ~NOTFOUND'],
});

const result = { iframe: !!process.env.SS_IFRAME };
try {
  await context.route('https://sell.smartstore.naver.com/**', (route) => {
    const url = route.request().url();
    if (/page-hook\.js|\.(png|ico)$/.test(url)) return route.fulfill({ status: 404, body: '' });
    const isInner = /\/mg\//.test(url);
    const body = process.env.SS_IFRAME && !isInner ? SHELL : LIST;
    return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body });
  });
  const worker =
    context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker', { timeout: 30000 }));
  await worker.evaluate(
    async ({ id, reply }) => {
      await chrome.storage.local.set({
        smartstoreInquiryReplies: { [id]: reply },
        smartstoreInquiryApplyEnabled: true,
      });
    },
    { id: INQUIRY_ID, reply: REPLY }
  );

  const page = await context.newPage();
  await page.goto('https://sell.smartstore.naver.com/#/comment/');
  await page.waitForTimeout(2000);

  const frame = process.env.SS_IFRAME
    ? page.frames().find((f) => /\/mg\//.test(f.url()))
    : page.mainFrame();
  result.pulsed = await frame
    .$eval(`li[data-comment-id="${INQUIRY_ID}"] .reply-btn`, (b) => b.classList.contains('ss-fill-reply-pulse'))
    .catch(() => false);
  await frame.click(`li[data-comment-id="${INQUIRY_ID}"] .reply-btn`, { force: true });
  await page.waitForTimeout(2500);

  const read = (id) =>
    frame.$eval(`li[data-comment-id="${id}"] textarea`, (ta) => ta.value).catch(() => null);
  result.target = await read(INQUIRY_ID);
  result.other = await read(OTHER_ID);
  result.ok = result.target === REPLY && !result.other;
} catch (err) {
  result.error = String(err?.message || err);
} finally {
  console.log(JSON.stringify(result, null, 2));
  await context.close();
  fs.rmSync(profile, { recursive: true, force: true });
}
