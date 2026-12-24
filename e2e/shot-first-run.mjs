/**
 * 사이드 패널 첫 진입 안내(투어) 스냅샷. 창 없이, 서버 요청 차단.
 *
 *   node e2e/shot-first-run.mjs [label]
 *
 * 결과: e2e/out/first-run-<label>-NN.png  (단계마다 한 장)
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

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-first-run-'));
const context = await chromium.launchPersistentContext(profile, {
  channel: 'chromium',
  headless: true,
  viewport: { width: 400, height: 820 },
  deviceScaleFactor: 2,
  args: [`--disable-extensions-except=${EXT_ROOT}`, `--load-extension=${EXT_ROOT}`, '--host-resolver-rules=MAP * ~NOTFOUND'],
});
await context.route(/^https?:\/\/(naver-smartstore-review-reply-production\.up\.railway\.app|127\.0\.0\.1|localhost)(:\d+)?\//, (r) => r.abort());

let [sw] = context.serviceWorkers();
if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 15000 });
const extId = new URL(sw.url()).host;
for (const p of context.pages()) if (p.url().includes('welcome.html')) await p.close().catch(() => {});

const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`chrome-extension://${extId}/popup.html`);
await page.waitForSelector('.ob-card, .ftg-root', { timeout: 8000 });
await page.waitForTimeout(500);

const shots = [];
for (let i = 1; i <= 12; i += 1) {
  const file = path.join(OUT, `first-run-${label}-${String(i).padStart(2, '0')}.png`);
  await page.screenshot({ path: file });
  shots.push(path.basename(file));
  const next = page.locator('[data-ob="next"], [data-ob="next-soft"]').first();
  if (!(await next.count())) break;
  await next.click();
  await page.waitForTimeout(450);
  if (!(await page.locator('.ob-card').count())) break;
}
console.log(JSON.stringify({ ok: errors.length === 0, extId, shots, errors }));
await context.close();
