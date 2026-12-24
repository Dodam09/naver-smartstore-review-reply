// 설치 직후 환영 페이지가 자동으로 열리는지 (headless · 서버 요청 차단)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const EXT_ROOT = process.env.SS_EXT_ROOT || path.resolve('../store/dist/naver-smartstore-reply-store');
const out = process.argv[2] || 'welcome';
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-welcome-'));
const context = await chromium.launchPersistentContext(profile, {
  channel: 'chromium',
  headless: true,
  viewport: { width: 1280, height: 860 },
  args: [`--disable-extensions-except=${EXT_ROOT}`, `--load-extension=${EXT_ROOT}`, '--host-resolver-rules=MAP * ~NOTFOUND'],
});
const sent = [];
await context.route(/^https?:\/\/(naver-smartstore-review-reply-production\.up\.railway\.app|127\.0\.0\.1|localhost)(:\d+)?\//, (route) => {
  try { sent.push(JSON.parse(route.request().postData() || '{}').event); } catch (_) {}
  route.abort();
});
await context.route(/sell\.smartstore\.naver\.com/, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>seller</h1>' }));
const deadline = Date.now() + 15000;
let welcome = null;
while (!welcome && Date.now() < deadline) {
  welcome = context.pages().find((p) => p.url().includes('welcome.html'));
  if (!welcome) await new Promise((r) => setTimeout(r, 300));
}
const checks = { welcomeOpened: !!welcome };
if (welcome) {
  await welcome.waitForLoadState('load');
  await welcome.waitForTimeout(600);
  await welcome.screenshot({ path: `${out}.png`, fullPage: true });
  const errors = [];
  welcome.on('pageerror', (e) => errors.push(e.message));
  await welcome.click('#startBtn');
  await welcome.waitForTimeout(1500);
  checks.sellerTabOpened = context.pages().some((p) => p.url().includes('sell.smartstore.naver.com'));
  checks.errors = errors;
}
checks.eventsSent = sent;
console.log(JSON.stringify(checks));
await context.close();
