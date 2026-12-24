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
    args: [`--disable-extensions-except=${EXT_ROOT}`, `--load-extension=${EXT_ROOT}`, '--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  // 서버(운영·로컬)에는 아무 요청도 보내지 않는다 — 가짜 로그인 정보가 운영 서버로 가지 않게
  await context.route(/^https?:\/\/(naver-smartstore-review-reply-production\.up\.railway\.app|127\.0\.0\.1|localhost)(:\d+)?\//, (route) =>
    route.abort()
  );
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
        await new Promise((r) => setTimeout(r, 1200)); // 판매자센터에서 찾는 시간 흉내
        return { samples, sampleCount: samples.length, days: payload.days };
      };
      // 상품문의: 예전 "문의 + 답변" 목록
      globalThis.relayInquiryTabMessage = async (type, payload) => {
        globalThis.__autoToneCalls.push({ kind: 'relay-inquiry', type, payload });
        if (type !== 'FETCH_INQUIRY_REPLY_CATALOG') throw new Error(`unexpected inquiry relay ${type}`);
        await new Promise((r) => setTimeout(r, 1000));
        const catalog = (mode === 'few' ? samples.slice(0, 1) : samples).map((answer, i) => ({
          id: `q${i}`,
          question: ['필터 따로 파나요?', '식세기 되나요?', '언제 출고돼요?'][i] || '문의',
          answer,
          hasAnswer: true,
          product: '무선 미니 가습기',
          productNo: '123',
        }));
        return { catalog, withAnswerCount: catalog.length, searchedDays: payload.days };
      };
      globalThis.postAiApi = async (apiPath, body) => {
        globalThis.__autoToneCalls.push({
          kind: 'api',
          path: apiPath,
          auto: body?.auto,
          context: body?.context,
          samples: body?.samples?.length,
          pairs: body?.pairs?.length || 0,
        });
        await new Promise((r) => setTimeout(r, 1500)); // 분석에 걸리는 시간 흉내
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
  const openedPages = [];
  context.on('page', (p) => openedPages.push(p));
  const workTab = context.waitForEvent('page', { timeout: 20000 }).catch(() => null);
  await page.click('#selectBtn');
  await page.waitForTimeout(400);
  const busy = await page.evaluate(() => {
    const b = document.getElementById('selectBtn');
    return { disabled: b.disabled, text: b.textContent, card: document.querySelector('#reviewActiveStyleBanner .active-style-sub')?.textContent || '' };
  });
  const phaseOf = () =>
    page.evaluate(() => ({
      active: document.querySelector('#autoToneProgress .atp-step.active')?.dataset.step || '',
      done: [...document.querySelectorAll('#autoToneProgress .atp-step.done')].map((s) => s.dataset.step).join(','),
      label1: document.querySelector('#autoToneProgress [data-step="1"] .atp-label')?.textContent || '',
      tip: document.querySelector('#autoToneProgress .atp-tip')?.textContent || '',
    }));
  const phase1 = await phaseOf();
  await page.screenshot({ path: path.join(__dirname, 'out', 'auto-tone-busy-1.png') }).catch(() => {});
  await page.click('#selectBtn', { force: true, timeout: 2000 }).catch(() => {});
  await page.waitForTimeout(1300);
  const phase2 = await phaseOf();
  await page.screenshot({ path: path.join(__dirname, 'out', 'auto-tone-busy-2.png') }).catch(() => {});
  await page
    .waitForFunction(() => document.querySelectorAll('#autoToneProgress .atp-step.done').length === 3, null, { timeout: 5000 })
    .catch(() => {});
  const phase3 = await phaseOf();
  await page.screenshot({ path: path.join(__dirname, 'out', 'auto-tone-busy-3.png') }).catch(() => {});
  const opened = await workTab;
  await page.waitForTimeout(1500);
  record('busy_blocks_start_button', busy.disabled && /만드는 중/.test(busy.text) && /만드는 중/.test(busy.card), busy);
  record(
    'progress_steps_advance',
    phase1.active === '1' && !!phase1.tip && phase2.active === '2' && /3개 찾음/.test(phase2.label1) && phase3.done === '1,2,3',
    { phase1, phase2, phase3 }
  );
  record('double_click_opens_one_work_page', openedPages.length === 1, { opened: openedPages.length });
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

  // 5) 말투 만들기 화면 [자동으로 만들기] → 진행 표시 → 확인 창 → 저장
  await seed(sw);
  await installStubs(sw, 'ok');
  const pick = await context.newPage();
  await pick.setViewportSize({ width: 1280, height: 900 });
  const pickErrors = [];
  pick.on('pageerror', (e) => pickErrors.push(String(e)));
  await pick.goto(`chrome-extension://${extId}/style-pick.html`);
  await pick.waitForTimeout(1000);
  await pick.evaluate(() => document.querySelector('.ux-guide-toast')?.remove());
  await pick.click('#autoCreateBtn');
  await pick.waitForTimeout(500);
  const pickBusy = await pick.evaluate(() => ({
    disabled: document.getElementById('autoCreateBtn').disabled,
    steps: document.querySelectorAll('#autoProgressHost .atp-step').length,
  }));
  await pick.screenshot({ path: path.join(__dirname, 'out', 'auto-tone-pick-busy.png') }).catch(() => {});
  const dialog = await pick.waitForSelector('.ss-style-confirm-overlay', { timeout: 15000 }).catch(() => null);
  await pick.screenshot({ path: path.join(__dirname, 'out', 'auto-tone-pick-confirm.png') }).catch(() => {});
  if (dialog) await pick.click('.ss-style-confirm-overlay [data-action="apply"]');
  await pick.waitForTimeout(800);
  const pickAfter = await sw.evaluate(async () => {
    const s = (await chrome.storage.local.get(CONFIG.SETTINGS_KEY))[CONFIG.SETTINGS_KEY] || {};
    const api = globalThis.__autoToneCalls.find((c) => c.kind === 'api');
    return { tonePresetId: s.tonePresetId, source: s.sampleFlow?.source, apiAuto: api?.auto };
  });
  record('pick_page_auto_shows_progress', pickBusy.disabled && pickBusy.steps === 3, pickBusy);
  record(
    'pick_page_auto_confirms_then_saves',
    !!dialog && pickAfter.tonePresetId === 'learned' && pickAfter.source === 'seller-auto' && pickAfter.apiAuto === true,
    pickAfter
  );
  record('pick_page_no_errors', pickErrors.length === 0, { pickErrors });

  // 6) 말투 만들기 화면 · 답글 부족 → 안내만, 저장 없음
  await seed(sw);
  await installStubs(sw, 'few');
  await pick.reload();
  await pick.waitForTimeout(1000);
  await pick.evaluate(() => document.querySelector('.ux-guide-toast')?.remove());
  await pick.click('#autoCreateBtn');
  await pick.waitForFunction(() => !document.getElementById('autoCreateBtn').disabled, null, { timeout: 15000 }).catch(() => {});
  const fewBanner = await pick.evaluate(() => ({
    text: document.getElementById('banner').textContent,
    cls: document.getElementById('banner').className,
    progressLeft: document.querySelectorAll('#autoProgressHost .auto-tone-progress').length,
  }));
  // 7) 말투 설정 · [말투 지우고 다시 만들기] → 말투·자동 기록 지움, 가져온 리뷰는 그대로
  await seed(sw, { smartstoreAutoToneV1: { at: Date.now(), ok: true, count: 3, days: 730 } });
  await sw.evaluate(async (prompt) => {
    const key = CONFIG.SETTINGS_KEY;
    await chrome.storage.local.set({
      [key]: {
        tonePresetId: 'learned',
        systemPrompt: prompt,
        customPresets: [{ id: 'learned', name: '내 스타일', prompt }],
        sampleFlow: { source: 'seller-auto', sourceLabel: '최근 답글 자동 (3개)', analyzedCount: 3, analyzedAt: Date.now() },
      },
    });
  }, LEARNED_PROMPT);
  const panel = await context.newPage();
  await panel.setViewportSize({ width: 400, height: 1400 });
  await panel.goto(`chrome-extension://${extId}/popup.html`);
  await panel.waitForTimeout(1200);
  await panel.click('#reviewModeStyle');
  await panel.waitForTimeout(400);
  const rowVisible = await panel.isVisible('[data-style-reset="review"]');
  await panel.screenshot({ path: path.join(__dirname, 'out', 'style-reset-row.png'), fullPage: true }).catch(() => {});
  panel.once('dialog', (d) => d.accept());
  await panel.click('[data-style-reset-btn="review"]');
  await panel.waitForTimeout(800);
  const afterReset = await sw.evaluate(async () => {
    const got = await chrome.storage.local.get([CONFIG.SETTINGS_KEY, 'smartstoreAutoToneV1', 'smartstoreReviewParseCache']);
    const s = got[CONFIG.SETTINGS_KEY] || {};
    return {
      tonePresetId: s.tonePresetId,
      systemPrompt: s.systemPrompt,
      learnedLeft: (s.customPresets || []).some((p) => p.id === 'learned'),
      autoState: got.smartstoreAutoToneV1 || null,
      rowsKept: got.smartstoreReviewParseCache?.parsedRows?.length || 0,
    };
  });
  const rowHiddenAfter = !(await panel.isVisible('[data-style-reset="review"]'));
  record(
    'style_reset_clears_tone_keeps_work',
    rowVisible &&
      afterReset.tonePresetId !== 'learned' &&
      !afterReset.systemPrompt &&
      !afterReset.learnedLeft &&
      afterReset.autoState === null &&
      afterReset.rowsKept === 1 &&
      rowHiddenAfter,
    { rowVisible, rowHiddenAfter, afterReset }
  );

  record('pick_page_few_samples_warns', /warn/.test(fewBanner.cls) && /직접 고르거나/.test(fewBanner.text) && fewBanner.progressLeft === 0, fewBanner);

  // 8) 사이드 패널 · 상품문의: 응대 지침 없이 [답글 만들기 시작] → 자동 지침 → 문의 작업 화면
  const inquirySeed = {
    smartstoreInquiryParseCache: {
      inquiryRows: [{ id: '900001', content: '필터 따로 파나요?', product: '가습기', writer: 'p***' }],
      sourceLabel: '판매자센터 · 미답변',
      savedAt: Date.now(),
    },
  };
  await seed(sw, inquirySeed);
  await installStubs(sw, 'ok');
  const ip = await context.newPage();
  await ip.setViewportSize({ width: 400, height: 900 });
  const ipErrors = [];
  ip.on('pageerror', (e) => ipErrors.push(String(e)));
  await ip.goto(`chrome-extension://${extId}/popup.html`);
  await ip.waitForTimeout(1200);
  await ip.click('.tabs .tab.inquiry');
  await ip.waitForTimeout(400);
  const inquiryTab = context.waitForEvent('page', { timeout: 20000 }).catch(() => null);
  await ip.click('#inquirySelectBtn');
  await ip.waitForTimeout(500);
  const ipBusy = await ip.evaluate(() => ({
    disabled: document.getElementById('inquirySelectBtn').disabled,
    text: document.getElementById('inquirySelectBtn').textContent,
    steps: document.querySelectorAll('#autoToneProgressInquiry .atp-step').length,
  }));
  await ip.screenshot({ path: path.join(__dirname, 'out', 'auto-tone-inquiry-busy.png') }).catch(() => {});
  const openedInquiry = await inquiryTab;
  await ip.waitForTimeout(800);
  const ipAfter = await sw.evaluate(async () => {
    const s = (await chrome.storage.local.get(CONFIG.SETTINGS_KEY))[CONFIG.SETTINGS_KEY] || {};
    const api = globalThis.__autoToneCalls.find((c) => c.kind === 'api');
    const relay = globalThis.__autoToneCalls.find((c) => c.kind === 'relay-inquiry');
    return {
      presetId: s.inquiryTonePresetId,
      source: s.inquirySampleFlow?.source,
      apiAuto: api?.auto,
      apiContext: api?.context,
      apiPairs: api?.pairs,
      relayDays: relay?.payload?.days,
      relayEnough: relay?.payload?.enoughAnswers,
    };
  });
  record('inquiry_panel_busy_progress', ipBusy.disabled && /만드는 중/.test(ipBusy.text) && ipBusy.steps === 3, ipBusy);
  record(
    'inquiry_panel_auto_guideline_then_opens_work',
    !!openedInquiry &&
      /inquiry-select\.html/.test(openedInquiry?.url() || '') &&
      ipAfter.presetId === 'inquiry-learned' &&
      ipAfter.source === 'seller-auto' &&
      ipAfter.apiAuto === true &&
      ipAfter.apiContext === 'inquiry' &&
      ipAfter.apiPairs === 3 &&
      ipAfter.relayDays === 730 &&
      ipAfter.relayEnough === 15,
    { openedUrl: openedInquiry?.url() || null, ipAfter }
  );
  record('inquiry_panel_no_errors', ipErrors.length === 0, { ipErrors });
  if (openedInquiry) await openedInquiry.close();

  // 9) 상품문의 지침서 화면 [자동으로 만들기] → 확인 창 → 저장
  await seed(sw, inquirySeed);
  await installStubs(sw, 'ok');
  const iq = await context.newPage();
  await iq.setViewportSize({ width: 1280, height: 900 });
  const iqErrors = [];
  iq.on('pageerror', (e) => iqErrors.push(String(e)));
  await iq.goto(`chrome-extension://${extId}/inquiry-style-pick.html`);
  await iq.waitForTimeout(1000);
  await iq.evaluate(() => document.querySelector('.ux-guide-toast')?.remove());
  await iq.click('#autoCreateBtn');
  await iq.waitForTimeout(1500);
  await iq.screenshot({ path: path.join(__dirname, 'out', 'auto-tone-inquiry-pick-busy.png') }).catch(() => {});
  const iqDialog = await iq.waitForSelector('.ss-style-confirm-overlay', { timeout: 15000 }).catch(() => null);
  if (iqDialog) await iq.click('.ss-style-confirm-overlay [data-action="apply"]');
  await iq.waitForTimeout(800);
  const iqAfter = await sw.evaluate(async () => {
    const s = (await chrome.storage.local.get(CONFIG.SETTINGS_KEY))[CONFIG.SETTINGS_KEY] || {};
    return { presetId: s.inquiryTonePresetId, source: s.inquirySampleFlow?.source };
  });
  record('inquiry_pick_auto_confirms_then_saves', !!iqDialog && iqAfter.presetId === 'inquiry-learned' && iqAfter.source === 'seller-auto', iqAfter);
  record('inquiry_pick_no_errors', iqErrors.length === 0, { iqErrors });

  // 10) 상품문의 · 답변 부족 → 안내, 저장 없음
  await seed(sw, inquirySeed);
  await installStubs(sw, 'few');
  await iq.reload();
  await iq.waitForTimeout(1000);
  await iq.evaluate(() => document.querySelector('.ux-guide-toast')?.remove());
  await iq.click('#autoCreateBtn');
  await iq.waitForFunction(() => !document.getElementById('autoCreateBtn').disabled, null, { timeout: 15000 }).catch(() => {});
  const iqFew = await iq.evaluate(() => ({
    text: document.getElementById('banner').textContent,
    cls: document.getElementById('banner').className,
  }));
  record('inquiry_pick_few_answers_warns', /warn/.test(iqFew.cls) && /1개만 찾았어요/.test(iqFew.text), iqFew);
} catch (err) {
  record('script_error', false, { error: String(err?.stack || err) });
} finally {
  await context.close();
  fs.rmSync(profile, { recursive: true, force: true });
}

const failed = results.filter((r) => r.status !== 'PASS');
console.log(JSON.stringify({ ok: failed.length === 0, results }, null, 2));
if (failed.length) process.exitCode = 1;
