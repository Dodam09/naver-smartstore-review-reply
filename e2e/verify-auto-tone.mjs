/**
 * 자동 말투(1.6) 검증 — 창 없이, 판매자센터·서버는 부르지 않는다.
 * 백그라운드의 판매자센터 중계(relaySellerTabMessage)와 서버 호출(postAiApi)만 가짜로 바꾸고
 * 1) 백그라운드 자동 말투 작업이 말투를 저장하는지
 * 2) 사이드 패널 [답글 만들기 시작]이 말투를 자동으로 만든 뒤 작업 화면을 여는지
 * 3) 예전 답글이 부족하면 말투 설정으로 안내하는지
 * 를 확인한다.
 *
 *   node e2e/verify-auto-tone.mjs        (SS_EXT_ROOT 로 확장 폴더 지정 가능)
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

const SAMPLES = [
  '안녕하세요 고객님! 맛있게 드셨다니 저희도 정말 기뻐요. 다음에도 좋은 상품으로 찾아뵐게요 :)',
  '고객님 소중한 후기 감사해요. 배송이 늦어 불편하셨을 텐데 기다려 주셔서 감사합니다.',
  '재구매 감사드려요! 늘 신선한 상품 보내 드릴게요. 좋은 하루 보내세요.',
];
const LEARNED_PROMPT =
  '밝고 다정한 해요체로 인사한 뒤 리뷰 내용에 맞춰 짧게 공감하고 감사로 마무리하세요. 느낌표는 한 번만 씁니다.';

async function launch() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-auto-tone-'));
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    headless: true,
    viewport: { width: 400, height: 860 },
    args: [`--disable-extensions-except=${EXT_ROOT}`, `--load-extension=${EXT_ROOT}`],
  });
  let [sw] = context.serviceWorkers();
  if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 15000 });
  return { context, sw, profile, extId: new URL(sw.url()).host };
}

/** 백그라운드에 가짜 판매자센터·서버를 심는다. mode: 'ok' | 'few' */
async function installStubs(sw, mode) {
  await sw.evaluate(
    ({ mode, samples, prompt }) => {
      globalThis.__autoToneCalls = [];
      globalThis.relaySellerTabMessage = async (type, payload) => {
        globalThis.__autoToneCalls.push({ kind: 'relay', type, payload });
        if (type !== 'FETCH_SELLER_REPLY_SAMPLES') throw new Error(`unexpected relay ${type}`);
        if (mode === 'few') {
          throw new Error('최근 180일(약 180일) 내 답글 본문을 읽을 수 있는 리뷰가 2건 미만입니다(1건 검색).');
        }
        return { samples, sampleCount: samples.length, days: payload.days };
      };
      globalThis.postAiApi = async (apiPath, body) => {
        globalThis.__autoToneCalls.push({ kind: 'api', path: apiPath, auto: body?.auto, samples: body?.samples?.length });
        return { ok: true, prompt, toneProfile: null, sampleCount: body?.samples?.length || 0, autoFree: true };
      };
    },
    { mode, samples: SAMPLES, prompt: LEARNED_PROMPT }
  );
}

async function seed(sw, extra = {}) {
  await sw.evaluate(async (extra) => {
    await chrome.storage.local.clear();
    await chrome.storage.local.set({
      smartstoreAuthSession: { token: 'test-token', user: { id: 1 } },
      smartstoreOnboardingTourV1: { done: true, completedAt: Date.now() },
      smartstoreReviewParseCache: {
        parsedRows: [{ id: '1', content: '맛있어요', rating: '5', product: '사과', writer: 'a***' }],
        fileName: '판매자센터 · 최근 7일',
        savedAt: Date.now(),
      },
      ...extra,
    });
  }, extra);
}

const { context, sw, profile, extId } = await launch();
try {
  // 1) 백그라운드 작업만
  await seed(sw);
  await installStubs(sw, 'ok');
  const job = await sw.evaluate(async () => {
    const res = await runAutoToneFromSellerJob({ days: 180 });
    const s = (await chrome.storage.local.get(CONFIG.SETTINGS_KEY))[CONFIG.SETTINGS_KEY] || {};
    return {
      res,
      calls: globalThis.__autoToneCalls,
      tonePresetId: s.tonePresetId,
      systemPrompt: s.systemPrompt,
      source: s.sampleFlow?.source,
      sourceLabel: s.sampleFlow?.sourceLabel,
    };
  });
  const apiCall = job.calls.find((c) => c.kind === 'api');
  record('background_job_saves_learned_tone', job.tonePresetId === 'learned' && job.systemPrompt === LEARNED_PROMPT, job);
  record('background_job_sends_auto_flag', apiCall?.path === '/api/analyze-tone' && apiCall?.auto === true, { apiCall });
  record('background_job_marks_source', job.source === 'seller-auto' && /자동/.test(job.sourceLabel || ''), {
    source: job.source,
    sourceLabel: job.sourceLabel,
  });

  // 2) 사이드 패널: 말투 없이 [답글 만들기 시작] → 자동 말투 → 작업 화면
  await seed(sw);
  await installStubs(sw, 'ok');
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`chrome-extension://${extId}/popup.html`);
  await page.waitForTimeout(1200);
  const workTab = context.waitForEvent('page', { timeout: 20000 }).catch(() => null);
  await page.click('#selectBtn');
  const opened = await workTab;
  await page.waitForTimeout(800);
  const after = await sw.evaluate(async () => {
    const got = await chrome.storage.local.get([CONFIG.SETTINGS_KEY, 'smartstoreAutoToneV1']);
    const s = got[CONFIG.SETTINGS_KEY] || {};
    const st = got.smartstoreAutoToneV1 || null;
    return { tonePresetId: s.tonePresetId, state: st, calls: globalThis.__autoToneCalls.length };
  });
  const statusText = await page.locator('#status').innerText().catch(() => '');
  const toastText = await page.locator('.ux-guide-toast').innerText().catch(() => '');
  await page.screenshot({ path: path.join(__dirname, 'out', 'auto-tone-panel.png') }).catch(() => {});
  record('panel_creates_tone_then_opens_work_page', !!opened && /select\.html/.test(opened?.url() || '') && after.tonePresetId === 'learned', {
    openedUrl: opened?.url() || null,
    after,
  });
  record('panel_tells_seller', /내 말투를 만들었어요/.test(statusText + toastText), { statusText, toastText });
  record('panel_no_page_errors', errors.length === 0, { errors });
  if (opened) await opened.close();

  // 3) 예전 답글 부족 → 자동 실패, 말투 설정 안내, 작업 화면 열지 않음
  await seed(sw);
  await installStubs(sw, 'few');
  await page.reload();
  await page.waitForTimeout(1200);
  const noTab = context.waitForEvent('page', { timeout: 4000 }).catch(() => null);
  await page.click('#selectBtn');
  const unexpected = await noTab;
  await page.waitForTimeout(600);
  const fewState = await sw.evaluate(async () => (await chrome.storage.local.get('smartstoreAutoToneV1')).smartstoreAutoToneV1);
  const fewToast = await page.locator('.ux-guide-toast').innerText().catch(() => '');
  const styleMode = await page.locator('#reviewStylePanel.active').count();
  record('few_samples_guides_to_style', !unexpected && fewState?.reason === 'few' && styleMode === 1 && /자동으로 만들지 못했어요/.test(fewToast), {
    fewState,
    styleMode,
    fewToast,
    openedUrl: unexpected?.url() || null,
  });

  // 4) 같은 상황에서 다시 눌러도 7일 안에는 다시 시도하지 않음
  const callsBefore = await sw.evaluate(() => globalThis.__autoToneCalls.length);
  await page.click('.tabs .tab[data-tab="work"]');
  await page.click('#reviewModeWork');
  await page.click('#selectBtn').catch(() => {});
  await page.waitForTimeout(800);
  const callsAfter = await sw.evaluate(() => globalThis.__autoToneCalls.length);
  record('few_samples_not_retried_immediately', callsAfter === callsBefore, { callsBefore, callsAfter });
} catch (err) {
  record('script_error', false, { error: String(err?.stack || err) });
} finally {
  await context.close();
  fs.rmSync(profile, { recursive: true, force: true });
}

const failed = results.filter((r) => r.status !== 'PASS');
console.log(JSON.stringify({ ok: failed.length === 0, results }, null, 2));
if (failed.length) process.exitCode = 1;
