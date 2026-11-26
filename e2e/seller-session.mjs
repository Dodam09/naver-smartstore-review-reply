/**
 * 판매자센터 실화면 자동채우기 점검용 전용 브라우저 (사용자 Chrome·마우스와 분리).
 *
 *   node e2e/seller-session.mjs login   # 최초 1회: 창이 뜨면 판매자센터 로그인
 *   node e2e/seller-session.mjs check   # 창 없이 실행 → 리뷰 상세를 열고 답글칸 채움 여부만 확인
 *
 * check 는 테스트 문구를 칸에 채우기만 하고 [답글 등록]/[확인]은 절대 누르지 않으며, 끝나면 브라우저를 닫아 입력을 버립니다.
 * SS_EXT_ROOT 로 다른 확장 폴더(예: store/dist/naver-smartstore-reply-store)를 지정할 수 있습니다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXT_ROOT = path.resolve(process.env.SS_EXT_ROOT || path.join(__dirname, '..'));
const PROFILE = path.join(process.env.LOCALAPPDATA || __dirname, 'ss-seller-test-profile');
const OUT = path.join(__dirname, 'out');
const REVIEW_URL = 'https://sell.smartstore.naver.com/#/review/search';
const TEST_REPLY = '[자동채우기 점검] 등록하지 마세요. 확장 동작 확인용 문구입니다.';
const mode = process.argv[2] || 'check';

fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => console.error(new Date().toTimeString().slice(0, 8), ...a);

const headless = mode !== 'login';
const context = await chromium.launchPersistentContext(PROFILE, {
  channel: 'chromium',
  headless,
  viewport: headless ? { width: 1600, height: 1000 } : null,
  userAgent: headless
    ? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
    : undefined,
  args: [`--disable-extensions-except=${EXT_ROOT}`, `--load-extension=${EXT_ROOT}`],
});

const reviewFrame = (page) => page.frames().find((f) => /\/mg\/contents\/review\/search/.test(f.url()));

async function waitReviewList(page, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const frame = reviewFrame(page);
    if (frame) {
      const ok = await frame
        .evaluate(() => /리뷰목록/.test(document.body?.innerText || ''))
        .catch(() => false);
      if (ok) return frame;
    }
    if (/sell\.smartstore\.naver\.com\/#\/(home|dashboard)?$/.test(page.url())) {
      await page.goto(REVIEW_URL).catch(() => {});
    }
    await page.waitForTimeout(1500);
  }
  return null;
}

const result = { mode, extRoot: EXT_ROOT };
try {
  const page = context.pages()[0] || (await context.newPage());
  await page.goto(REVIEW_URL).catch(() => {});

  if (mode === 'login') {
    log('열린 창에서 판매자센터에 로그인해 주세요. 리뷰 목록이 보이면 자동으로 닫힙니다 (최대 10분).');
    const frame = await waitReviewList(page, 10 * 60 * 1000);
    result.loggedIn = !!frame;
  } else {
    const frame = await waitReviewList(page, 40 * 1000);
    if (!frame) {
      result.ok = false;
      result.error = `리뷰 목록에 못 들어감 (로그인 필요할 수 있음): ${page.url()}`;
      await page.screenshot({ path: path.join(OUT, 'seller-check-fail.png') });
    } else {
      const worker =
        context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker', { timeout: 20000 }));
      const seed = (replies) =>
        worker.evaluate(
          (r) => chrome.storage.local.set({ smartstoreReviewReplies: r, smartstoreReviewApplyEnabled: true }),
          replies
        );
      await seed({ 0: 'placeholder' });

      const link = await frame.evaluateHandle(() => {
        const header = [...document.querySelectorAll('.ag-header-cell')].find((h) =>
          /리뷰내용/.test((h.innerText || '').replace(/\s+/g, ''))
        );
        const colId = header?.getAttribute('col-id');
        const cell = colId && document.querySelector(`.ag-row .ag-cell[col-id="${colId}"]`);
        return cell?.querySelector('a, button, span') || cell || null;
      });
      const el = link.asElement();
      if (!el) throw new Error('리뷰내용 셀을 못 찾음');
      result.opened = (await el.innerText()).trim().slice(0, 30);
      await el.click();
      await page.waitForTimeout(2500);

      const readDetail = () =>
        frame.evaluate(() => {
          const text = document.body.innerText || '';
          const id = text.match(/리뷰\s*글\s*번\s*호\s*[:：]?\s*(\d{8,})/)?.[1] || null;
          const box = [...document.querySelectorAll('textarea')].find((t) =>
            /정성|반복적인|답글/.test(t.placeholder || '')
          );
          let counter = null;
          for (let n = box; n && !counter; n = n.parentElement) {
            counter = (n.innerText || '').match(/(\d+)\s*\/\s*1000/)?.[0] || null;
          }
          return { id, hasBox: !!box, value: box ? box.value : null, counter };
        });

      const before = await readDetail();
      result.reviewId = before.id;
      if (!before.id || !before.hasBox) {
        result.ok = false;
        result.error = '상세창에서 글번호나 판매자답글 칸을 못 찾음';
      } else {
        await seed({ [before.id]: TEST_REPLY });
        await page.waitForTimeout(400);
        await frame.evaluate(() => document.body.dispatchEvent(new MouseEvent('click', { bubbles: true })));
        await page.waitForTimeout(2500);
        const after = await readDetail();
        result.filled = after.value === TEST_REPLY;
        result.counter = after.counter;
        result.ok = result.filled;
      }
      await page.screenshot({ path: path.join(OUT, 'seller-check.png') });
      result.screenshot = path.join(OUT, 'seller-check.png');
    }
  }
} catch (err) {
  result.ok = false;
  result.error = String(err?.message || err);
} finally {
  await context.close();
}
console.log(JSON.stringify(result, null, 2));
process.exit(result.ok === false ? 1 : 0);
