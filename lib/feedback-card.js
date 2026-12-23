/**
 * 「써 보니 어떠셨어요?」 질문 창 (리뷰 · 상품문의 답글 화면 공용).
 * 답글이 다 만들어져 「확인하고 올리기」가 열리면 화면을 어둡게 하고 가운데에 띄운다.
 * 답을 보내야 닫힌다. 보내기에 실패했을 때만 「나중에 하기」로 나갈 수 있다(갇히지 않게).
 * 한 번 보내면 두 화면 모두 다시 안 뜬다.
 */
(function () {
  const DONE_KEY = 'feedbackAskDone';
  const panel = document.getElementById('panelReview');
  const list = document.getElementById('reviewList');
  const stopBtn = document.getElementById('stopBtn');
  if (!panel || !list) return;

  const box = document.createElement('dialog');
  box.className = 'feedback-modal';
  box.setAttribute('aria-labelledby', 'feedbackTitle');
  box.setAttribute('closedby', 'none');
  box.innerHTML = `
    <form method="dialog" data-step="ask" novalidate>
      <h2 class="feedback-title" id="feedbackTitle">써 보니 어떠셨어요?</h2>
      <div class="feedback-ratings">
        <button type="button" data-rating="good" aria-pressed="false">좋아요</button>
        <button type="button" data-rating="soso" aria-pressed="false">그저 그래요</button>
        <button type="button" data-rating="bad" aria-pressed="false">별로예요</button>
      </div>
      <div class="feedback-write" hidden>
        <label class="feedback-label" for="feedbackText">조금만 더 자세히 알려 주세요.</label>
        <p class="feedback-desc">남겨 주신 의견은 만든 사람이 직접 읽고, 바로 고치는 데 씁니다.</p>
        <textarea id="feedbackText" maxlength="1000" rows="4" placeholder="예: 말투가 딱딱해요, 이런 기능이 있으면 좋겠어요"></textarea>
        <p class="feedback-error" role="alert" hidden>보내지 못했어요. 다시 보내거나 나중에 해 주세요.</p>
        <button type="button" class="feedback-send" disabled>보내기</button>
        <button type="button" class="feedback-later" hidden>나중에 하기</button>
      </div>
    </form>
    <div data-step="thanks" hidden>
      <h2 class="feedback-title">고맙습니다.</h2>
      <p class="feedback-desc">꼼꼼히 읽고 반영하겠습니다.</p>
      <button type="button" class="feedback-send" data-close>답글 확인하러 가기</button>
    </div>`;
  document.body.appendChild(box);

  const writeEl = box.querySelector('.feedback-write');
  const textEl = box.querySelector('textarea');
  const sendBtn = writeEl.querySelector('.feedback-send');
  const laterBtn = box.querySelector('.feedback-later');
  const errEl = box.querySelector('.feedback-error');
  const closeBtn = box.querySelector('[data-close]');
  let rating = '';
  let ratingSent = false;
  /** 이 화면에서 더 띄우지 않아도 되는지 */
  let finished = false;

  async function post(text) {
    const session = await loadAuthSession();
    const base = String(CONFIG?.API_BASE_URL || '').trim().replace(/\/$/, '');
    if (!base || !session?.token) throw new Error('로그인이 필요합니다.');
    const res = await fetch(`${base}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
      body: JSON.stringify({ rating, text, version: chrome.runtime.getManifest().version }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  }

  const ready = () =>
    panel.classList.contains('active') && (!stopBtn || stopBtn.hidden) && !!list.querySelector('textarea');

  async function maybeShow() {
    if (finished || box.open || !ready()) return;
    const data = await chrome.storage.local.get(DONE_KEY);
    if (data[DONE_KEY]) {
      finished = true;
      return;
    }
    if (!(await loadAuthSession()) || finished || box.open || !ready()) return;
    box.showModal();
  }

  function finish() {
    finished = true;
    if (box.open) box.close();
  }

  // Esc로 닫히지 않게 (크롬은 Esc를 연달아 누르면 강제로 닫으므로 다시 연다)
  box.addEventListener('cancel', (e) => e.preventDefault());
  box.addEventListener('close', () => {
    if (!finished) box.showModal();
  });

  box.querySelectorAll('[data-rating]').forEach((btn) => {
    btn.addEventListener('click', () => {
      rating = btn.dataset.rating;
      box.querySelectorAll('[data-rating]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      if (!ratingSent) {
        // 글을 안 적고 창을 꺼도 평가는 남도록 먼저 보낸다
        ratingSent = true;
        post('').catch(() => {});
      }
      writeEl.hidden = false;
      textEl.focus();
    });
  });

  textEl.addEventListener('input', () => {
    sendBtn.disabled = !textEl.value.trim();
  });

  sendBtn.addEventListener('click', async () => {
    const text = textEl.value.trim();
    if (!text) return;
    errEl.hidden = true;
    sendBtn.disabled = true;
    try {
      await post(text);
      finished = true;
      chrome.storage.local.set({ [DONE_KEY]: Date.now() });
      box.querySelector('[data-step="ask"]').hidden = true;
      box.querySelector('[data-step="thanks"]').hidden = false;
      closeBtn.focus();
    } catch (_) {
      errEl.hidden = false;
      laterBtn.hidden = false;
      sendBtn.disabled = false;
    }
  });

  laterBtn.addEventListener('click', finish);
  closeBtn.addEventListener('click', finish);

  // 다른 답글 화면에서 이미 답했으면 여기서는 치운다
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[DONE_KEY]?.newValue && !finished) finish();
  });

  const observer = new MutationObserver(maybeShow);
  observer.observe(panel, { attributes: true, attributeFilter: ['class'] });
  observer.observe(list, { childList: true });
  if (stopBtn) observer.observe(stopBtn, { attributes: true, attributeFilter: ['hidden'] });
  maybeShow();
})();
