/**
 * First-run spotlight tour for the side panel.
 */
const ONBOARDING_TOUR_KEY = 'smartstoreOnboardingTourV1';

function storageGetTour(keys) {
  return new Promise((resolve) => {
    chrome.storage.local.get(keys, (data) => resolve(data || {}));
  });
}

function storageSetTour(obj) {
  return new Promise((resolve) => {
    chrome.storage.local.set(obj, () => resolve());
  });
}

async function isOnboardingTourDone() {
  const data = await storageGetTour([ONBOARDING_TOUR_KEY]);
  return !!(data[ONBOARDING_TOUR_KEY]?.done);
}

async function markOnboardingTourDone() {
  await storageSetTour({
    [ONBOARDING_TOUR_KEY]: { done: true, finishedAt: Date.now() },
  });
}

async function resetOnboardingTour() {
  await storageSetTour({ [ONBOARDING_TOUR_KEY]: { done: false } });
}

function ensureOnboardingTourStyles() {
  let style = document.getElementById('onboarding-tour-style');
  if (!style) {
    style = document.createElement('style');
    style.id = 'onboarding-tour-style';
    document.head.appendChild(style);
  }
  style.textContent = `
.ob-root {
  position: fixed; inset: 0; z-index: 99999;
  pointer-events: none;
  font-family: var(--ss-font, "Pretendard", "Malgun Gothic", sans-serif);
  -webkit-font-smoothing: antialiased;
}
.ob-backdrop {
  position: absolute; inset: 0;
  background: rgba(15, 23, 42, 0);
  pointer-events: none;
  transition: background .2s ease;
}
.ob-root.is-center .ob-backdrop {
  background: rgba(15, 23, 42, 0.62);
  backdrop-filter: blur(3px);
}
.ob-hole {
  position: absolute;
  border-radius: 14px;
  box-shadow: 0 0 0 3px #03c75a, 0 0 0 9999px rgba(15, 23, 42, 0.62);
  pointer-events: none;
  transition: top .2s ease, left .2s ease, width .2s ease, height .2s ease, opacity .15s ease;
}
.ob-hole::after {
  content: ""; position: absolute; inset: -3px;
  border-radius: 16px;
  box-shadow: 0 0 0 0 rgba(3, 199, 90, 0.55);
  animation: obRing 1.6s ease-out infinite;
}
@keyframes obRing {
  0% { box-shadow: 0 0 0 0 rgba(3, 199, 90, 0.55); }
  100% { box-shadow: 0 0 0 14px rgba(3, 199, 90, 0); }
}
.ob-card {
  position: absolute;
  width: min(340px, calc(100vw - 24px));
  box-sizing: border-box;
  background: #fff;
  color: #18181b;
  border-radius: 18px;
  padding: 20px 20px 16px;
  box-shadow: 0 24px 60px rgba(15, 23, 42, 0.32), 0 0 0 1px rgba(15, 23, 42, 0.04);
  pointer-events: auto;
  z-index: 2;
  animation: obPop .22s cubic-bezier(.2, .9, .3, 1.2);
}
@keyframes obPop {
  from { opacity: 0; transform: translateY(6px) scale(.98); }
  to { opacity: 1; transform: none; }
}
.ob-arrow {
  position: absolute; width: 16px; height: 16px;
  background: #fff; transform: rotate(45deg);
  border-radius: 3px;
}
.ob-card.is-below .ob-arrow { top: -7px; }
.ob-card.is-above .ob-arrow { bottom: -7px; }
.ob-head { display: flex; align-items: center; gap: 10px; margin: 0 0 10px; }
.ob-num {
  flex: 0 0 auto;
  width: 30px; height: 30px; border-radius: 50%;
  background: #03c75a; color: #fff;
  display: grid; place-items: center;
  font-size: 15px; font-weight: 800;
}
.ob-tip {
  flex: 0 0 auto; padding: 4px 8px; border-radius: 8px;
  background: #ecfdf3; color: #067a3a; font-size: 12px; font-weight: 800; letter-spacing: .04em;
}
.ob-btn:focus { outline: none; }
.ob-btn:focus-visible { outline: 3px solid rgba(3, 199, 90, 0.4); outline-offset: 2px; }
.ob-title { margin: 0; font-size: 19px; font-weight: 800; line-height: 1.35; letter-spacing: -0.02em; }
.ob-body { margin: 0 0 16px; font-size: 15px; line-height: 1.6; color: #3f3f46; word-break: keep-all; }
.ob-body b { color: #067a3a; font-weight: 700; }
.ob-dots { display: flex; gap: 6px; justify-content: center; margin: 0 0 14px; }
.ob-dots i { width: 7px; height: 7px; border-radius: 99px; background: #e4e4e7; transition: width .2s ease; }
.ob-dots i.on { width: 20px; background: #03c75a; }
.ob-actions { display: flex; flex-direction: column; gap: 4px; align-items: stretch; }
.ob-btn {
  border: 0; border-radius: 12px; cursor: pointer;
  font-family: inherit; font-size: 15px; font-weight: 700;
  padding: 12px 14px; background: #f1f1f3; color: #3f3f46;
}
.ob-btn.primary {
  background: #03c75a; color: #fff;
  font-size: 17px; padding: 15px 16px;
  box-shadow: 0 6px 16px rgba(3, 199, 90, 0.32);
}
.ob-btn.primary:hover { background: #02b551; }
.ob-btn.ghost { background: transparent; color: #71717a; font-size: 14px; font-weight: 600; padding: 10px; }
.ob-btn.ghost:hover { color: #3f3f46; }

/* 처음·마지막 안내: 화면 가운데 큰 카드 */
.ob-card.is-center {
  top: 50%; left: 50%;
  transform: translate(-50%, -50%);
  width: min(360px, calc(100vw - 28px));
  padding: 28px 22px 18px;
  text-align: center;
  border-radius: 22px;
  animation: obPopCenter .26s cubic-bezier(.2, .9, .3, 1.2);
}
@keyframes obPopCenter {
  from { opacity: 0; transform: translate(-50%, -46%) scale(.97); }
  to { opacity: 1; transform: translate(-50%, -50%); }
}
.ob-hero {
  width: 64px; height: 64px; margin: 0 auto 14px;
  border-radius: 20px;
  background: linear-gradient(140deg, #19d36f, #03b351);
  display: grid; place-items: center;
  box-shadow: 0 10px 24px rgba(3, 199, 90, 0.35);
}
.ob-hero svg { width: 34px; height: 34px; color: #fff; }
.ob-card.is-center .ob-title { font-size: 23px; margin-bottom: 6px; }
.ob-card.is-center .ob-body { margin-bottom: 18px; }
.ob-list {
  list-style: none; margin: 0 0 18px; padding: 6px 14px;
  background: #f7f7f8; border-radius: 14px; text-align: left;
}
.ob-list li {
  display: flex; align-items: center; gap: 12px;
  padding: 11px 0; font-size: 16px; font-weight: 700; color: #18181b;
}
.ob-list li + li { border-top: 1px solid #ececef; }
.ob-list .ob-num { width: 28px; height: 28px; font-size: 14px; }
.ob-list small { display: block; font-size: 13px; font-weight: 500; color: #71717a; margin-top: 1px; }
.ob-badge {
  display: inline-block; margin: 0 0 16px; padding: 7px 12px;
  border-radius: 99px; background: #ecfdf3; color: #067a3a;
  font-size: 13px; font-weight: 700;
}
.ob-target-pulse {
  position: relative !important;
  z-index: 100000 !important;
  pointer-events: auto !important;
}
body.ob-tour-lock {
  overflow: hidden !important;
}
`;
}


function getOnboardingTourSteps() {
  return [
    {
      id: 'welcome',
      center: 'welcome',
      tab: 'work',
      panelMode: 'work',
      panelStep: 'fetch',
      title: '리뷰 답글, 3번만 누르면 끝',
      body: 'AI가 사장님 말투로 답글을 써 드려요.',
      nextLabel: '시작하기',
      skipLabel: '나중에 볼게요',
    },
    {
      id: 'fetch',
      num: 1,
      tab: 'work',
      panelMode: 'work',
      panelStep: 'fetch',
      selector: '[data-tour="review-fetch"]',
      title: '리뷰 가져오기',
      body: '판매자센터 <b>리뷰 관리</b> 화면을 열어 두고, 초록 <b>가져오기</b> 버튼을 눌러 주세요.',
      nextLabel: '다음',
      requireClick: true,
      allowAction: true,
      waitFor: 'review-compose',
      waitingHint: '리뷰를 가져오고 있어요.<br>끝나면 다음 안내로 넘어갑니다.',
    },
    {
      id: 'compose',
      num: 2,
      tab: 'work',
      panelMode: 'work',
      panelStep: 'compose',
      selector: '[data-tour="review-compose"]',
      title: '답글 만들기',
      body: '<b>답글 만들기 시작</b>을 누르면 AI가 답글을 한꺼번에 써 드려요.',
      nextLabel: '다음',
      requireClick: true,
      allowAction: true,
    },
    {
      id: 'style',
      tip: true,
      tab: 'work',
      panelMode: 'work',
      panelStep: 'fetch',
      selector: '[data-tour="review-style"]',
      title: '말투는 알아서 맞춰요',
      body: '예전 답글을 보고 말투를 자동으로 배워요. 바꾸고 싶을 때만 <b>말투 설정</b>을 누르세요.',
      nextLabel: '알겠어요',
    },
    {
      id: 'done',
      center: 'done',
      tab: 'work',
      panelMode: 'work',
      panelStep: 'fetch',
      title: '준비 끝!',
      body: '<b>상품문의</b>도 같은 순서예요.<br>안내는 위쪽 <b>?</b> 버튼으로 다시 볼 수 있어요.',
      nextLabel: '바로 시작하기',
    },
  ];
}

function pickTourTarget(selector) {
  const parts = String(selector || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const part of parts) {
    const el = document.querySelector(part);
    if (!isTourTargetVisible(el)) continue;
    return el;
  }
  return null;
}

function isTourTargetVisible(el) {
  if (!el) return false;
  if (el.hidden) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  const panel = el.closest('.panel');
  if (panel && !panel.classList.contains('active')) return false;
  const modePanel = el.closest('.mode-panel');
  if (modePanel && !modePanel.classList.contains('active')) return false;
  const step = el.closest('.panel-step');
  if (step && !step.classList.contains('active')) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return false;
  return true;
}

function scrollTourPanelsToTop() {
  document.querySelectorAll('.panel').forEach((panel) => {
    try {
      panel.scrollTop = 0;
    } catch (_) {}
  });
  try {
    window.scrollTo(0, 0);
  } catch (_) {}
}

function prepareTourHome() {
  if (typeof switchTab === 'function') switchTab('work');
  if (typeof setReviewPanelMode === 'function') setReviewPanelMode('work');
  if (typeof setReviewPanelStep === 'function') setReviewPanelStep('fetch');
  if (typeof setInquiryPanelMode === 'function') setInquiryPanelMode('work');
  if (typeof setInquiryPanelStep === 'function') setInquiryPanelStep('fetch');
  scrollTourPanelsToTop();
}

function applyTourStepContext(step) {
  if (!step) return;
  if (typeof switchTab === 'function' && step.tab) {
    switchTab(step.tab);
  }
  if (step.tab === 'work' || !step.tab) {
    if (typeof setReviewPanelMode === 'function') {
      setReviewPanelMode(step.panelMode || 'work');
    }
    if (typeof setReviewPanelStep === 'function' && step.panelStep) {
      setReviewPanelStep(step.panelStep);
    }
  }
  if (step.tab === 'inquiry') {
    if (typeof setInquiryPanelMode === 'function') {
      setInquiryPanelMode(step.panelMode || 'work');
    }
    if (typeof setInquiryPanelStep === 'function' && step.panelStep) {
      setInquiryPanelStep(step.panelStep);
    }
  }
  scrollTourPanelsToTop();
}

function revealTourTarget(el) {
  if (!el) return;
  try {
    el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' });
  } catch (_) {
    try {
      el.scrollIntoView(true);
    } catch (__) {}
  }
  const panel = el.closest('.panel');
  if (panel) {
    const panelRect = panel.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    if (elRect.top < panelRect.top || elRect.bottom > panelRect.bottom) {
      const delta = elRect.top - panelRect.top - panel.clientHeight / 3;
      panel.scrollTop += delta;
    }
  }
}

function waitTourLayout() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(resolve);
    });
  });
}

function placeTourCard(card, targetRect) {
  const pad = 12;
  const gap = 16;
  card.classList.remove('is-above', 'is-below');
  const cardRect = card.getBoundingClientRect();
  let top = targetRect.bottom + gap;
  let below = true;
  if (top + cardRect.height > window.innerHeight - pad) {
    top = Math.max(pad, targetRect.top - cardRect.height - gap);
    below = false;
  }
  const left = Math.min(
    Math.max(pad, targetRect.left + targetRect.width / 2 - cardRect.width / 2),
    window.innerWidth - cardRect.width - pad
  );
  card.style.top = `${Math.round(top)}px`;
  card.style.left = `${Math.round(left)}px`;
  card.classList.add(below ? 'is-below' : 'is-above');
  const arrow = card.querySelector('.ob-arrow');
  if (arrow) {
    const x = targetRect.left + targetRect.width / 2 - left - 8;
    arrow.style.left = `${Math.round(Math.min(Math.max(18, x), cardRect.width - 34))}px`;
  }
}

const OB_HERO_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M8.5 10.5h7M8.5 13.5h4.5"/></svg>';
const OB_DONE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

function renderTourDots(steps, index) {
  return `<div class="ob-dots" aria-hidden="true">${steps
    .map((_, i) => `<i class="${i === index ? 'on' : ''}"></i>`)
    .join('')}</div>`;
}

function renderTourCenterCard(step, steps, index) {
  const isWelcome = step.center === 'welcome';
  const list = isWelcome
    ? `<ol class="ob-list">
        <li><span class="ob-num">1</span><span>리뷰 가져오기<small>판매자센터 리뷰를 불러와요</small></span></li>
        <li><span class="ob-num">2</span><span>답글 만들기<small>AI가 내 말투로 써 줘요</small></span></li>
        <li><span class="ob-num">3</span><span>확인하고 등록<small>마음에 들면 한 번에 올려요</small></span></li>
      </ol>
      <div class="ob-badge">가입하면 답글 10건 무료</div>`
    : '';
  return `
    <div class="ob-hero">${isWelcome ? OB_HERO_ICON : OB_DONE_ICON}</div>
    <h2 class="ob-title">${step.title}</h2>
    <p class="ob-body">${step.body}</p>
    ${list}
    <div class="ob-actions">
      <button type="button" class="ob-btn primary" data-ob="next">${step.nextLabel || '다음'}</button>
      ${step.skipLabel ? `<button type="button" class="ob-btn ghost" data-ob="skip">${step.skipLabel}</button>` : ''}
    </div>
  `;
}

function renderTourStepCard(step, steps, index, bodyHtml, nextAction) {
  return `
    <span class="ob-arrow" aria-hidden="true"></span>
    <div class="ob-head">
      ${step.num ? `<span class="ob-num">${step.num}</span>` : ''}
      ${step.tip ? '<span class="ob-tip">TIP</span>' : ''}
      <h2 class="ob-title">${step.title}</h2>
    </div>
    <p class="ob-body">${bodyHtml}</p>
    ${renderTourDots(steps, index)}
    <div class="ob-actions">
      <button type="button" class="ob-btn primary" data-ob="${nextAction}">${step.nextLabel || '다음'}</button>
      <button type="button" class="ob-btn ghost" data-ob="skip">안내 그만 보기</button>
    </div>
  `;
}

function startOnboardingTour(options = {}) {
  ensureOnboardingTourStyles();
  const force = options.force === true;
  const steps = getOnboardingTourSteps();
  let index = 0;
  let root = null;
  let hole = null;
  let card = null;
  let currentTarget = null;
  let currentStep = null;
  let guardHandler = null;
  let resizeHandler = null;
  let renderToken = 0;
  let waitingForAction = false;
  let waitObserver = null;
  let waitTimer = null;

  document.querySelectorAll('.ob-root').forEach((el) => el.remove());

  function isHighlightedTarget(node) {
    return !!(
      currentTarget &&
      node &&
      (currentTarget === node || currentTarget.contains(node))
    );
  }

  function clearWaitWatch() {
    waitingForAction = false;
    if (waitObserver) {
      waitObserver.disconnect();
      waitObserver = null;
    }
    if (waitTimer) {
      clearInterval(waitTimer);
      waitTimer = null;
    }
  }

  function isWaitConditionMet(step) {
    if (!step?.waitFor) return true;
    const el = document.querySelector(`[data-tour="${step.waitFor}"]`);
    return !!(el && isTourTargetVisible(el) && !el.disabled);
  }

  function showWaitingCard(step) {
    if (!card || !hole) return;
    hole.style.opacity = '0';
    root?.classList.add('is-center');
    card.classList.remove('is-above', 'is-below');
    card.classList.add('is-center');
    card.innerHTML = renderTourStepCard(
      { ...step, nextLabel: '건너뛰기' },
      steps,
      index,
      step.waitingHint || '진행 중이에요…',
      'next-soft'
    );
    card.querySelector('.ob-arrow')?.remove();
    card.style.top = '';
    card.style.left = '';
    card.querySelector('[data-ob="skip"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      finish();
    });
    card.querySelector('[data-ob="next-soft"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      clearWaitWatch();
      index += 1;
      renderStep();
    });
  }

  function beginWaitForStep(step) {
    if (waitingForAction) return;
    waitingForAction = true;
    showWaitingCard(step);

    const finishWait = (ok) => {
      if (!waitingForAction) return;
      clearWaitWatch();
      if (ok) {
        index += 1;
        renderStep();
      } else {
        renderStep({ layoutOnly: true });
      }
    };

    if (isWaitConditionMet(step)) {
      finishWait(true);
      return;
    }

    waitObserver = new MutationObserver(() => {
      if (isWaitConditionMet(step)) finishWait(true);
    });
    waitObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
    });

    const started = Date.now();
    let sawFetchBusy = false;
    waitTimer = setInterval(() => {
      const fetchBtn = document.querySelector(
        currentStep?.selector || '[data-tour="review-fetch"], [data-tour="inquiry-fetch"]'
      );
      if (fetchBtn?.disabled) sawFetchBusy = true;

      if (isWaitConditionMet(step)) {
        finishWait(true);
        return;
      }

      // 가져오기 실패/취소: 버튼이 다시 켜졌는데 compose로 안 넘어간 경우
      if (sawFetchBusy && fetchBtn && !fetchBtn.disabled && Date.now() - started > 600) {
        finishWait(false);
        return;
      }

      if (Date.now() - started > 90000) {
        finishWait(false);
      }
    }, 200);
  }

  function advanceFromTargetClick() {
    setTimeout(() => {
      index += 1;
      renderStep();
    }, 120);
  }

  function blockOutside(event) {
    if (waitingForAction) {
      const onCard = card && (card === event.target || card.contains(event.target));
      if (onCard) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      return;
    }

    const onCard = card && (card === event.target || card.contains(event.target));
    const onTarget = isHighlightedTarget(event.target);

    if (onCard) return;

    if (onTarget && currentStep?.requireClick) {
      const allowAction = currentStep.allowAction !== false;
      if (!allowAction) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        if (event.type === 'click') advanceFromTargetClick();
        return;
      }
      if (event.type === 'click') {
        if (currentStep.waitFor) {
          beginWaitForStep(currentStep);
        } else {
          advanceFromTargetClick();
        }
      }
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
  }

  function bindGuard() {
    unbindGuard();
    guardHandler = blockOutside;
    const types = [
      'click',
      'mousedown',
      'mouseup',
      'pointerdown',
      'pointerup',
      'touchstart',
      'touchend',
      'keydown',
      'contextmenu',
    ];
    types.forEach((type) => document.addEventListener(type, guardHandler, true));
  }

  function unbindGuard() {
    if (!guardHandler) return;
    const types = [
      'click',
      'mousedown',
      'mouseup',
      'pointerdown',
      'pointerup',
      'touchstart',
      'touchend',
      'keydown',
      'contextmenu',
    ];
    types.forEach((type) => document.removeEventListener(type, guardHandler, true));
    guardHandler = null;
  }

  function cleanupTarget() {
    if (currentTarget) currentTarget.classList.remove('ob-target-pulse');
    currentTarget = null;
    currentStep = null;
  }

  function destroy() {
    renderToken += 1;
    clearWaitWatch();
    cleanupTarget();
    unbindGuard();
    if (resizeHandler) {
      window.removeEventListener('resize', resizeHandler);
      resizeHandler = null;
    }
    document.body.classList.remove('ob-tour-lock');
    root?.remove();
    root = null;
  }

  async function finish() {
    await markOnboardingTourDone();
    destroy();
  }

  async function renderStep(opts = {}) {
    const layoutOnly = opts.layoutOnly === true;
    const token = ++renderToken;
    clearWaitWatch();
    cleanupTarget();
    const step = steps[index];
    if (!step) {
      finish();
      return;
    }
    currentStep = step;

    if (!layoutOnly) {
      applyTourStepContext(step);
      await waitTourLayout();
      if (token !== renderToken) return;
    }

    // Compose step needs imported rows; skip if unavailable.
    if (step.id === 'compose' || step.id === 'inquiry-compose') {
      const tourKey = step.id === 'inquiry-compose' ? 'inquiry-compose' : 'review-compose';
      let composeBtn = document.querySelector(`[data-tour="${tourKey}"]`);
      if ((!composeBtn || composeBtn.disabled) && step.id === 'compose' && typeof parsedRows !== 'undefined' && parsedRows?.length) {
        if (typeof setReviewPanelStep === 'function') setReviewPanelStep('compose');
        await waitTourLayout();
        if (token !== renderToken) return;
        composeBtn = document.querySelector('[data-tour="review-compose"]');
      }
      if (
        (!composeBtn || composeBtn.disabled) &&
        step.id === 'inquiry-compose' &&
        typeof canEnterInquiryCompose === 'function' &&
        canEnterInquiryCompose()
      ) {
        if (typeof setInquiryPanelStep === 'function') setInquiryPanelStep('compose');
        await waitTourLayout();
        if (token !== renderToken) return;
        composeBtn = document.querySelector('[data-tour="inquiry-compose"]');
      }
      if (!composeBtn || composeBtn.disabled || !isTourTargetVisible(composeBtn)) {
        index += 1;
        renderStep();
        return;
      }
    }

    // If fetch already done, jump straight to compose.
    if (
      (step.id === 'fetch' && isWaitConditionMet({ waitFor: 'review-compose' })) ||
      (step.id === 'inquiry-fetch' && isWaitConditionMet({ waitFor: 'inquiry-compose' }))
    ) {
      index += 1;
      renderStep();
      return;
    }

    if (step.center) {
      hole.style.opacity = '0';
      root.classList.add('is-center');
      card.classList.remove('is-above', 'is-below');
      card.classList.add('is-center');
      card.style.top = '';
      card.style.left = '';
      card.innerHTML = renderTourCenterCard(step, steps, index);
      bindCardButtons();
      return;
    }

    let target = pickTourTarget(step.selector);
    if (!target) {
      index += 1;
      renderStep();
      return;
    }

    revealTourTarget(target);
    await waitTourLayout();
    if (token !== renderToken) return;

    target = pickTourTarget(step.selector) || target;
    if (!isTourTargetVisible(target)) {
      index += 1;
      renderStep();
      return;
    }

    currentTarget = target;
    target.classList.add('ob-target-pulse');
    const rect = target.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) {
      index += 1;
      renderStep();
      return;
    }

    root.classList.remove('is-center');
    card.classList.remove('is-center');
    if (hole) hole.style.opacity = '1';

    const pad = 8;
    hole.style.top = `${Math.max(0, rect.top - pad)}px`;
    hole.style.left = `${Math.max(0, rect.left - pad)}px`;
    hole.style.width = `${rect.width + pad * 2}px`;
    hole.style.height = `${rect.height + pad * 2}px`;

    card.innerHTML = renderTourStepCard(
      step,
      steps,
      index,
      step.body,
      step.requireClick ? 'next-soft' : 'next'
    );
    // 카드가 다시 그려질 때마다 등장 효과
    card.style.animation = 'none';
    void card.offsetWidth;
    card.style.animation = '';
    placeTourCard(card, rect);
    bindCardButtons();
  }

  function bindCardButtons() {
    card.querySelector('[data-ob="skip"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      finish();
    });
    card.querySelectorAll('[data-ob="next"], [data-ob="next-soft"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        clearWaitWatch();
        index += 1;
        renderStep();
      });
    });
  }

  return (async () => {
    if (!force && (await isOnboardingTourDone())) return false;

    destroy();
    prepareTourHome();
    await waitTourLayout();

    document.body.classList.add('ob-tour-lock');
    root = document.createElement('div');
    root.className = 'ob-root active';
    root.innerHTML = `
      <div class="ob-backdrop" aria-hidden="true"></div>
      <div class="ob-hole" aria-hidden="true"></div>
      <div class="ob-card" role="dialog" aria-modal="true"></div>
    `;
    document.body.appendChild(root);
    hole = root.querySelector('.ob-hole');
    card = root.querySelector('.ob-card');
    bindGuard();
    resizeHandler = () => {
      if (waitingForAction) return;
      renderStep({ layoutOnly: true });
    };
    window.addEventListener('resize', resizeHandler);
    await renderStep();
    return true;
  })();
}

async function startOnboardingTourIfNeeded() {
  try {
    return await startOnboardingTour({ force: false });
  } catch (err) {
    console.warn('온보딩 투어 실패:', err);
    return false;
  }
}
