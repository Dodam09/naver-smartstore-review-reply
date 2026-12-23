/**
 * 「써 보니 어떠셨어요?」 질문 카드.
 * 답글을 한 번이라도 만들어 본 사람에게 한 번만 보인다. 닫거나 답하면 다시 안 뜬다.
 */
(function () {
  const DONE_KEY = 'feedbackAskDone';
  const AUTH_KEY = (typeof CONFIG !== 'undefined' && CONFIG.AUTH_STORAGE_KEY) || 'smartstoreAuthSession';
  const card = document.getElementById('feedbackCard');
  if (!card) return;

  const steps = {
    ask: document.getElementById('feedbackAsk'),
    write: document.getElementById('feedbackWrite'),
    thanks: document.getElementById('feedbackThanks'),
  };
  const textEl = document.getElementById('feedbackText');
  const sendBtn = document.getElementById('feedbackSend');
  const errEl = document.getElementById('feedbackError');
  let rating = '';
  let active = false;

  const markDone = () => chrome.storage.local.set({ [DONE_KEY]: Date.now() });

  function showStep(name) {
    for (const [key, el] of Object.entries(steps)) el.hidden = key !== name;
  }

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

  async function maybeShow() {
    if (active) return;
    const data = await chrome.storage.local.get([DONE_KEY, AUTH_KEY]);
    if (active || data[DONE_KEY]) return;
    const session = data[AUTH_KEY];
    if (!session?.token || !(Number(session.usage?.replyUsed) > 0)) return;
    active = true;
    showStep('ask');
    card.hidden = false;
  }

  steps.ask.querySelectorAll('[data-rating]').forEach((btn) => {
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

  document.getElementById('feedbackClose').addEventListener('click', () => {
    markDone();
    card.hidden = true;
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[AUTH_KEY]) maybeShow();
  });
  maybeShow();
})();
