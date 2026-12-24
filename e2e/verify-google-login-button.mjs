/**
 * 구글 로그인 버튼 표시·숨김 검증 — 창 없이(headless), 진짜 서버·구글은 부르지 않는다.
 * /health 응답만 가짜로 돌려주고, 나머지 요청은 모두 막는다.
 *   1) googleLoginEnabled: true  → 가입 안내 띠 · 계정 화면에 [구글로 시작] 보임(맨 앞)
 *   2) googleLoginEnabled: false → 숨김
 *   3) /health 실패             → 숨김
 *
 *   node e2e/verify-google-login-button.mjs   (SS_EXT_ROOT 로 확장 폴더 지정 가능)
 *   확장 폴더의 config.js API_BASE_URL 은 가짜 주소(예: https://api.example.test)로 두고 돌릴 것.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXT_ROOT = path.resolve(process.env.SS_EXT_ROOT || path.join(__dirname, '..'));
const results = [];
const record = (name, pass, detail = {}) => results.push({ name, status: pass ? 'PASS' : 'FAIL', ...detail });

async function runCase(name, health) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-google-btn-'));
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    headless: true,
    viewport: { width: 400, height: 860 },
    args: [`--disable-extensions-except=${EXT_ROOT}`, `--load-extension=${EXT_ROOT}`, '--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  try {
    await context.route(/^https?:\/\//, (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/health' && health) {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(health) });
      }
      return route.abort();
    });
    let [sw] = context.serviceWorkers();
    if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 15000 });
    const extId = new URL(sw.url()).host;
    await sw.evaluate(async () => {
      await chrome.storage.local.clear();
      await chrome.storage.local.set({ smartstoreOnboardingTourV1: { done: true, completedAt: Date.now() } });
    });

    const page = await context.newPage();
    await page.goto(`chrome-extension://${extId}/popup.html`);
    await page.waitForTimeout(2500);
    const state = await page.evaluate(() => {
      const shown = (el) => !!el && !el.hidden && getComputedStyle(el).display !== 'none';
      const promo = [...document.querySelectorAll('[data-login-promo-google]')];
      const btn = document.getElementById('googleLoginBtn');
      const reviewBtn = document.querySelector('#reviewLoginPromo [data-login-promo-google]');
      const style = reviewBtn ? getComputedStyle(reviewBtn) : null;
      return {
        promoCount: promo.length,
        promoHiddenAttr: promo.map((el) => el.hidden),
        reviewPromoVisible: shown(document.getElementById('reviewLoginPromo')),
        reviewGoogleVisible: shown(reviewBtn),
        accountBtnHidden: btn ? btn.hidden : null,
        accountBtnText: btn?.textContent.trim(),
        bg: style?.backgroundColor,
        color: style?.color,
        firstAction: document.querySelector('#reviewLoginPromo .login-promo-actions button:not([hidden])')?.textContent.trim(),
        desc: document.querySelector('#reviewLoginPromo [data-login-promo-desc]')?.textContent || '',
      };
    });
    return state;
  } finally {
    await context.close();
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

const on = await runCase('on', { ok: true, googleLoginEnabled: true, kakaoLoginEnabled: true, naverLoginEnabled: false });
record('켜짐: 가입 안내 띠에 구글 버튼 보임', on.reviewPromoVisible && on.reviewGoogleVisible, on);
record('켜짐: 구글 버튼이 맨 앞', on.firstAction === '구글로 시작', {});
record('켜짐: 계정 화면 구글 버튼 보임', on.accountBtnHidden === false && on.promoHiddenAttr.every((h) => !h), {});
record('켜짐: 흰 바탕 · 검은 글씨', on.bg === 'rgb(255, 255, 255)' && on.color === 'rgb(31, 31, 31)', {});
record('켜짐: 안내 문구에 구글 포함', on.desc.includes('구글'), {});

const off = await runCase('off', { ok: true, googleLoginEnabled: false, kakaoLoginEnabled: true, naverLoginEnabled: false });
record('꺼짐: 구글 버튼 모두 숨김', off.accountBtnHidden === true && !off.reviewGoogleVisible && off.promoHiddenAttr.every((h) => h), off);

const down = await runCase('down', null);
record('서버 응답 없음: 구글 버튼 숨김', down.accountBtnHidden === true && !down.reviewGoogleVisible, down);

for (const r of results) console.log(`${r.status}  ${r.name}`);
const failed = results.filter((r) => r.status !== 'PASS');
if (failed.length) {
  console.log(JSON.stringify(failed, null, 2));
  process.exit(1);
}
