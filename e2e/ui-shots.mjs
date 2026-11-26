/**
 * 확장 화면 스냅샷 (창 없이). 가짜 리뷰·답글을 저장소에 넣고 화면만 찍습니다.
 *
 *   node e2e/ui-shots.mjs [label]
 *
 * SS_EXT_ROOT 로 다른 확장 폴더를 지정할 수 있습니다. 결과: e2e/out/ui-<label>-*.png
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXT_ROOT = path.resolve(process.env.SS_EXT_ROOT || path.join(__dirname, '..'));
const OUT = path.join(__dirname, 'out');
const label = process.argv[2] || 'shot';
fs.mkdirSync(OUT, { recursive: true });

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-ui-shots-'));
const context = await chromium.launchPersistentContext(profile, {
  channel: 'chromium',
  headless: true,
  viewport: { width: 1360, height: 860 },
  args: [`--disable-extensions-except=${EXT_ROOT}`, `--load-extension=${EXT_ROOT}`],
});

const rows = [
  {
    id: '5114834791',
    rating: '5',
    reviewType: '한달사용',
    writer: 'abc***',
    product: '무선 미니 가습기 300ml USB 충전식',
    content: '생각보다 크기가 작아서 책상에 두기 딱 좋아요. 소음도 거의 없고 밤새 켜놔도 물이 남아 있네요. 재구매 의사 있습니다!',
  },
  {
    id: '5114834792',
    rating: '3',
    reviewType: '일반',
    writer: 'kim***',
    product: '무선 미니 가습기 300ml USB 충전식',
    content: '배송은 빨랐는데 처음 받았을 때 필터가 살짝 젖어 있었어요. 사용은 문제 없습니다.',
  },
  {
    id: '5114834793',
    rating: '1',
    reviewType: '일반',
    writer: 'lee***',
    product: '스테인리스 텀블러 500ml',
    content: '뚜껑이 잘 안 닫혀서 가방에서 샜어요.',
  },
];

const draft = {
  items: rows.map((r, i) => ({
    id: r.id,
    rating: r.rating,
    reviewType: r.reviewType,
    writer: r.writer,
    product: r.product,
    reviewContent: r.content,
    reply:
      i === 2
        ? ''
        : '안녕하세요, 고객님. 소중한 후기 남겨 주셔서 감사합니다.\n말씀해 주신 부분은 꼼꼼히 확인해 더 나은 제품으로 보답하겠습니다.\n앞으로도 많은 이용 부탁드립니다.',
  })),
  submittedIds: [],
  updatedAt: Date.now(),
};

try {
  let [sw] = context.serviceWorkers();
  if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 15000 });
  const extId = new URL(sw.url()).host;

  await sw.evaluate(
    async ({ rows, draft }) => {
      await chrome.storage.local.set({
        smartstoreReviewParseCache: { parsedRows: rows, fileName: '판매자센터 · 최근 7일', savedAt: Date.now() },
        smartstoreReviewDraft: draft,
        smartstoreOnboardingTourV1: { done: true, completedAt: Date.now() },
      });
    },
    { rows, draft }
  );

  const page = await context.newPage();
  await page.goto(`chrome-extension://${extId}/select.html`);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(OUT, `ui-${label}-select.png`) });
  await page.click('#tabReview').catch(() => {});
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, `ui-${label}-review.png`) });
  await page.evaluate(() =>
    window.ssShowFillHowto?.({ channel: 'review', count: 3, hasBulk: true, hintId: '' })
  );
  await page.waitForTimeout(2200);
  await page.screenshot({ path: path.join(OUT, `ui-${label}-howto.png`) });
  await page.evaluate(() => window.ssHideFillHowto?.());

  await page.setViewportSize({ width: 1280, height: 860 });
  await page.goto(`chrome-extension://${extId}/knowledge-manage.html`);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(OUT, `ui-${label}-knowledge.png`), fullPage: true });

  await page.setViewportSize({ width: 420, height: 860 });
  await page.goto(`chrome-extension://${extId}/popup.html`);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, `ui-${label}-popup.png`) });

  console.log(JSON.stringify({ ok: true, extId, out: OUT }));
} catch (err) {
  console.log(JSON.stringify({ ok: false, error: String(err?.message || err) }));
  process.exitCode = 1;
} finally {
  await context.close();
  fs.rmSync(profile, { recursive: true, force: true });
}
