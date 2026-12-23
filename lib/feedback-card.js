/**
 * 「써 보니 어떠셨어요?」 질문 카드 (리뷰 · 상품문의 답글 화면 공용).
 * 답글이 만들어지면 그 오른쪽에 나란히 띄운다. 답글을 보면서 답할 수 있고, 화면을 막지 않는다.
 * 의견을 보낼 때까지 남아 있고, 한 번 보내면 두 화면 모두 다시 안 뜬다.
 */
(function () {
  const DONE_KEY = 'feedbackAskDone';
  const THANKS_MS = 4000;
  const panel = document.getElementById('panelReview');
  const list = document.getElementById('reviewList');
  const stopBtn = document.getElementById('stopBtn');
  if (!panel || !list) return;

  const box = document.createElement('aside');
  box.className = 'feedback-card';
  box.setAttribute('aria-labelledby', 'feedbackTitle');
  box.hidden = true;
  box.innerHTML = `
    <div data-step="ask">
      <h2 class="feedback-title" id="feedbackTitle">만들어진 답글, 어떠세요?</h2>
      <div class="feedback-ratings">
        <button type="button" data-rating="good" aria-pressed="false">좋아요</button>
        <button type="button" data-rating="soso" aria-pressed="false">그저 그래요</button>
        <button type="button" data-rating="bad" aria-pressed="false">별로예요</button>
      </div>
      <div class="feedback-write" hidden>
        <label class="feedback-label" for="feedbackText">조금만 더 자세히 알려 주세요.</label>
        <p class="feedback-desc">만든 사람이 직접 읽고, 바로 고치는 데 씁니다.</p>
        <textarea id="feedbackText" maxlength="1000" rows="4" placeholder="예: 말투가 딱딱해요, 이런 기능이 있으면 좋겠어요"></textarea>
        <p class="feedback-error" role="alert" hidden>보내지 못했어요. 다시 보내 주세요.</p>
        <button type="button" class="feedback-send" disabled>보내기</button>
      </div>
    </div>
    <div data-step="thanks" role="status" hidden>
      <h2 class="feedback-title">고맙습니다.</h2>
      <p class="feedback-desc">꼼꼼히 읽고 반영하겠습니다.</p>
    </div>`;
  panel.prepend(box);

  const writeEl = box.querySelector('.feedback-write');
  const textEl = box.querySelector('textarea');
  const sendBtn = box.querySelector('.feedback-send');
  const errEl = box.querySelector('.feedback-error');
  let rating = '';
  let ratingSent = false;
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

  function setVisible(on) {
    box.hidden = !on;
    panel.classList.toggle('with-feedback', on);
  }

  const ready = () => (!stopBtn || stopBtn.hidden) && !!list.querySelector('textarea');

  async function maybeShow() {
    if (finished || !box.hidden || !ready()) return;
    const data = await chrome.storage.local.get(DONE_KEY);
    if (data[DONE_KEY]) finished = true;
    if (finished || !(await loadAuthSession()) || !ready()) return;
    setVisible(true);
  }

  box.querySelectorAll('[data-rating]').forEach((btn) => {
    btn.addEventListener('click', () => {
      rating = btn.dataset.rating;
      box.querySelectorAll('[data-rating]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      if (!ratingSent) {
        // 글을 안 적고 떠나도 평가는 남도록 먼저 보낸다
        ratingSent = true;
        post('').catch(() => {});
      }
      writeEl.hidden = false;
      textEl.focus({ preventScroll: true });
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
      setTimeout(() => setVisible(false), THANKS_MS);
    } catch (_) {
      errEl.hidden = false;
      sendBtn.disabled = false;
    }
  });

  // 다른 답글 화면에서 이미 답했으면 여기서는 치운다
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[DONE_KEY]?.newValue && !finished) {
      finished = true;
      setVisible(false);
    }
  });

  const observer = new MutationObserver(maybeShow);
  observer.observe(list, { childList: true });
  if (stopBtn) observer.observe(stopBtn, { attributes: true, attributeFilter: ['hidden'] });
  maybeShow();
})();
