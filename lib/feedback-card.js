/**
 * 「써 보니 어떠셨어요?」 질문 카드 (리뷰 · 상품문의 답글 화면 공용).
 * 답글이 다 만들어져 「확인하고 올리기」가 열리면 답글 목록 바로 위에 한 번만 보인다.
 * 닫거나 답하면 두 화면 모두 다시 안 뜬다.
 */
(function () {
  const DONE_KEY = 'feedbackAskDone';
  const panel = document.getElementById('panelReview');
  const list = document.getElementById('reviewList');
  const stopBtn = document.getElementById('stopBtn');
  if (!panel || !list) return;

  const card = document.createElement('section');
  card.className = 'feedback-card';
  card.setAttribute('aria-label', '의견 남기기');
  card.hidden = true;
  card.innerHTML = `
    <button type="button" class="feedback-close" aria-label="닫기">×</button>
    <div data-step="ask" class="feedback-ask">
      <div class="feedback-title">써 보니 어떠셨어요?</div>
      <div class="feedback-ratings">
        <button type="button" data-rating="good">좋아요</button>
        <button type="button" data-rating="soso">그저 그래요</button>
        <button type="button" data-rating="bad">별로예요</button>
      </div>
    </div>
    <div data-step="write" hidden>
      <label class="feedback-title" for="feedbackText">조금만 더 자세히 알려 주세요.</label>
      <p class="feedback-desc">남겨 주신 의견은 만든 사람이 직접 읽고, 바로 고치는 데 씁니다.</p>
      <textarea id="feedbackText" maxlength="1000" rows="3" placeholder="예: 말투가 딱딱해요, 이런 기능이 있으면 좋겠어요"></textarea>
      <p class="feedback-error" role="alert" hidden>보내지 못했어요. 잠시 뒤 다시 눌러 주세요.</p>
      <button type="button" class="feedback-send">보내기</button>
    </div>
    <div data-step="thanks" role="status" hidden>
      <div class="feedback-title">고맙습니다.</div>
      <p class="feedback-desc">꼼꼼히 읽고 반영하겠습니다.</p>
    </div>`;
  panel.insertBefore(card, list);

  const textEl = card.querySelector('textarea');
  const sendBtn = card.querySelector('.feedback-send');
  const errEl = card.querySelector('.feedback-error');
  let rating = '';
  let finished = false;

  const markDone = () => {
    finished = true;
    chrome.storage.local.set({ [DONE_KEY]: Date.now() });
  };
  const showStep = (name) => {
    card.querySelectorAll('[data-step]').forEach((el) => {
      el.hidden = el.dataset.step !== name;
    });
  };

  async function post(text) {
    const session = await loadAuthSession();
    const base = String(CONFIG?.API_BASE_URL || '').trim().replace(/\/$/, '');
    if (!base || !session?.token) throw new Error('로그인이 필요합니다.');
    const res = await fetch(`${base}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
      body: JSON.stringify({ rating, text, version: chrome.runtime.getManifest().version }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  }

  const ready = () =>
    panel.classList.contains('active') && (!stopBtn || stopBtn.hidden) && !!list.querySelector('textarea');

  async function maybeShow() {
    if (finished || !card.hidden || !ready()) return;
    const data = await chrome.storage.local.get(DONE_KEY);
    if (data[DONE_KEY]) {
      finished = true;
      return;
    }
    if (!(await loadAuthSession()) || finished || !ready()) return;
    card.hidden = false;
  }

  card.querySelectorAll('[data-rating]').forEach((btn) => {
    btn.addEventListener('click', () => {
      rating = btn.dataset.rating;
      markDone();
      // 자세히 안 적고 나가도 평가는 남도록 먼저 보낸다
      post('').catch(() => {});
      showStep('write');
      textEl.focus();
    });
  });

  sendBtn.addEventListener('click', async () => {
    const text = textEl.value.trim();
    errEl.hidden = true;
    if (!text) {
      showStep('thanks');
      return;
    }
    sendBtn.disabled = true;
    try {
      await post(text);
      showStep('thanks');
    } catch (_) {
      errEl.hidden = false;
    } finally {
      sendBtn.disabled = false;
    }
  });

  card.querySelector('.feedback-close').addEventListener('click', () => {
    markDone();
    card.hidden = true;
  });

  // 다른 답글 화면에서 이미 답했으면 여기서는 치운다
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes[DONE_KEY]?.newValue || finished) return;
    finished = true;
    card.hidden = true;
  });

  const observer = new MutationObserver(maybeShow);
  observer.observe(panel, { attributes: true, attributeFilter: ['class'] });
  observer.observe(list, { childList: true });
  if (stopBtn) observer.observe(stopBtn, { attributes: true, attributeFilter: ['hidden'] });
  maybeShow();
})();
