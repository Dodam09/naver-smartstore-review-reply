/**
 * 답글 고치기 (리뷰 · 상품문의 답글 화면 공용). 고른 답글만 「더 정중하게」 같은 부탁대로 다시 만든다.
 * 화면 코드(select.js · inquiry-select.js)보다 먼저 읽히고, 그쪽의 draftItems · els 등을 함께 쓴다.
 * 화면마다 다른 것은 revisePage 로 받는다:
 *   maxLength, canRevise(item), prepare() → 요청에 붙일 값, messageType, save() → 저장
 */
const REVISE_PRESETS = ['더 정중하게', '더 친근하게', '더 길게', '더 짧게'];
const REVISE_RECENT_KEY = 'reviseRecent';
const REVISE_RECENT_MAX = 3;
const REVISE_PARALLEL = 3;

const reviseIds = new Set();
/** 지금 고치고 있는 답글 */
const revisingIds = new Set();
/** 답글마다 보여 줄 안내 (못 따른 부탁, 실패한 이유) */
const reviseNotes = new Map();
let reviseRun = null;
let reviseRecent = [];

const reviseEls = Object.fromEntries(
  ['Bar', 'Title', 'Usage', 'Undo', 'Clear', 'Chips', 'Form', 'Input', 'Send', 'Stop', 'All'].map((n) => [
    n.toLowerCase(),
    document.getElementById(`revise${n}`),
  ])
);

const canRevise = (item) => revisePage.canRevise(item);
const reviseTargets = () => draftItems.filter((item) => reviseIds.has(String(item.id)) && canRevise(item));
const hasPrevReply = (item) => !!item?.prev?.reply && item.prev.reply !== item.reply;
const replyState = ({ reply, aiReply, learnAsGuideline, needsManual }) => ({ reply, aiReply, learnAsGuideline, needsManual });
/** 새 답글로 바꾸면서 이전 답글을 되돌릴 수 있게 남긴다 */
const replaceReply = (row, next) => ({ ...row, ...next, prev: replyState(row) });

function findReviewCard(id) {
  return els.reviewList.querySelector(`.review-card[data-id="${CSS.escape(String(id))}"]`);
}

/** 답글 하나의 글과 버튼 상태를 화면에 맞춘다 */
function paintReviseCard(id, { text = false } = {}) {
  const card = findReviewCard(id);
  const item = draftItems.find((row) => String(row.id) === String(id));
  if (!card || !item) return;
  const locked = !canRevise(item);
  const busy = revisingIds.has(String(id));
  const input = card.querySelector('.reply-input');
  if (text) {
    input.value = item.reply || '';
    card.querySelector('.char-count').textContent = `${input.value.length} / ${revisePage.maxLength}`;
  }
  input.disabled = busy || !!revisePage.isAnswered?.(id);
  const check = card.querySelector('.card-check');
  check.checked = !locked && reviseIds.has(String(id));
  check.disabled = locked || !!reviseRun;
  card.classList.toggle('selected', check.checked);
  card.querySelector('.revise-btn').disabled = locked || !!reviseRun;
  const regen = card.querySelector('.regen-btn');
  if (!regen.dataset.busy) regen.disabled = !!revisePage.isAnswered?.(id) || !!reviseRun;
  const undo = card.querySelector('.undo-btn');
  undo.hidden = !hasPrevReply(item);
  undo.disabled = busy || !!revisePage.isAnswered?.(id);
  card.classList.toggle('revising', busy);
  let note = card.querySelector('.revise-note');
  const message = busy ? '' : reviseNotes.get(String(id)) || '';
  if (!note && message) {
    note = document.createElement('p');
    note.className = 'revise-note';
    note.setAttribute('role', 'status');
    card.querySelector('.rc-reply').append(note);
  }
  if (note) {
    note.textContent = message;
    note.hidden = !message;
  }
}

function syncRevise() {
  for (const id of [...reviseIds]) {
    const item = draftItems.find((row) => String(row.id) === id);
    if (!item || !canRevise(item)) reviseIds.delete(id);
  }
  draftItems.forEach((item) => paintReviseCard(item.id));

  const count = reviseTargets().length;
  const running = !!reviseRun;
  const open = running || count > 0;
  // 고르는 동안에는 올리기 버튼을 감춘다: 「고른 것만 올리기」로 오해하지 않게
  reviseEls.bar.hidden = !open;
  document.body.classList.toggle('revise-open', open && activeTab === 'review');

  const selectable = draftItems.filter(canRevise).length;
  reviseEls.all.disabled = running || !selectable;
  reviseEls.all.textContent = selectable && count === selectable ? '전체 해제' : '전체 선택';

  const remaining = getReplyRemaining(replyUsageCache);
  const over = remaining != null && count > remaining;
  reviseEls.title.textContent = running
    ? `고치는 중이에요 ${reviseRun.done} / ${reviseRun.total}`
    : `${count}건을 어떻게 고칠까요?`;
  reviseEls.usage.textContent = running
    ? '끝난 답글부터 바로 바뀌어요.'
    : over
      ? `남은 ${remaining}건보다 많이 골랐어요.`
      : `누르면 ${count}건이 사용돼요${remaining == null ? '' : ` · 남은 ${remaining}건`}`;
  reviseEls.usage.classList.toggle('over', over && !running);
  reviseEls.chips.hidden = running;
  reviseEls.form.hidden = running;
  reviseEls.stop.hidden = !running;
  reviseEls.clear.hidden = running;
  reviseEls.undo.hidden = running || !reviseTargets().some(hasPrevReply);
  reviseEls.chips.querySelectorAll('button').forEach((b) => { b.disabled = over; });
  reviseEls.send.disabled = over || !reviseEls.input.value.trim();
}

function drawReviseChips() {
  const chip = (text, recent) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = recent ? 'chip recent' : 'chip';
    b.textContent = text;
    b.title = recent ? `최근에 적은 말: ${text}` : text;
    b.addEventListener('click', () => runRevise(text));
    return b;
  };
  reviseEls.chips.replaceChildren(
    ...REVISE_PRESETS.map((t) => chip(t, false)),
    ...reviseRecent.map((t) => chip(t, true))
  );
}

async function rememberRevise(text) {
  if (REVISE_PRESETS.includes(text)) return;
  reviseRecent = [text, ...reviseRecent.filter((t) => t !== text)].slice(0, REVISE_RECENT_MAX);
  drawReviseChips();
  await storageSet({ [REVISE_RECENT_KEY]: reviseRecent });
}

function saveRevisedDraft() {
  applyEnabled = false;
  return revisePage.save();
}

function requestRevision(item, request, base) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(
      {
        type: revisePage.messageType,
        payload: {
          ...base,
          id: String(item.id),
          model: CONFIG.GEMINI_MODEL,
          revise: { request, reply: item.reply || '' },
        },
      },
      (response) => {
        if (chrome.runtime.lastError || !response?.ok) {
          reject(new Error(response?.error || chrome.runtime.lastError?.message || '고치지 못했어요.'));
        } else resolve(response);
      }
    );
  });
}

async function runRevise(rawText) {
  const text = String(rawText || '').trim();
  if (!text || reviseRun || revisePage.isBusy?.()) return;
  clearTimeout(saveTimer);
  draftItems = collectItemsFromUi();
  const queue = reviseTargets().map((item) => String(item.id));
  if (!queue.length) return;
  const run = { total: queue.length, done: 0, ok: 0, noted: 0, stopped: false, error: '' };
  reviseRun = run;
  syncRevise();
  try {
    const base = await revisePage.prepare();
    if (!(await hasAiCredentialsAsync(base.apiKey))) {
      throw new Error('AI 연결이 필요해요. [계정]에서 로그인해 주세요.');
    }
    await rememberRevise(text);

    const worker = async () => {
      while (queue.length && !run.stopped) {
        const id = queue.shift();
        const item = draftItems.find((row) => String(row.id) === id);
        if (!item || !canRevise(item)) {
          run.done += 1;
          continue;
        }
        revisingIds.add(id);
        reviseNotes.delete(id);
        paintReviseCard(id);
        try {
          const { reply, usage, notice } = await requestRevision(item, text, base);
          if (usage) replyUsageCache = usage;
          // 기다리는 동안 다른 답글에서 고친 글은 지킨다
          draftItems = collectItemsFromUi().map((row) =>
            String(row.id) === id ? replaceReply(row, { reply, aiReply: reply }) : row
          );
          reviseIds.delete(id);
          run.ok += 1;
          if (notice) {
            run.noted += 1;
            reviseNotes.set(id, notice);
          }
          revisingIds.delete(id);
          paintReviseCard(id, { text: true });
          await saveRevisedDraft();
        } catch (err) {
          run.error = err.message || String(err);
          reviseNotes.set(id, run.error);
          // 횟수가 다 됐으면 남은 것도 안 되므로 멈춘다
          if (isReplyGenerationBlockedMessage(run.error)) run.stopped = true;
        } finally {
          revisingIds.delete(id);
          run.done += 1;
          syncRevise();
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(REVISE_PARALLEL, queue.length) }, worker));
  } catch (err) {
    run.error = err.message || String(err);
  } finally {
    reviseRun = null;
    if (run.ok === run.total) reviseEls.input.value = '';
    syncRevise();
    updateReviewStats();
  }
  const left = run.total - run.ok;
  if (run.error) showBanner(`${run.ok ? `${run.ok}건을 고쳤고, ` : ''}${left}건은 못 고쳤어요. ${run.error}`, 'warn');
  else if (run.noted) showBanner(`${run.ok}건을 고쳤는데, ${run.noted}건은 부탁을 다 따르지 못했어요. 답글 아래 안내를 봐 주세요.`, 'warn');
  else if (left) showBanner(`${run.ok}건을 고치고 멈췄어요.`, 'info');
  else showBanner(`${run.ok}건을 고쳤어요. 마음에 안 들면 「이전 답글로」를 누르세요.`, 'success');
}

/** 이전 답글과 지금 답글을 맞바꾼다. 다시 누르면 고친 답글로 돌아온다 */
async function swapPrevReply(ids) {
  const targets = new Set(ids.map(String));
  targets.forEach((id) => reviseNotes.delete(id));
  clearTimeout(saveTimer);
  draftItems = collectItemsFromUi().map((row) =>
    targets.has(String(row.id)) && hasPrevReply(row) && !revisePage.isAnswered?.(row.id)
      ? replaceReply(row, row.prev)
      : row
  );
  const saved = saveRevisedDraft();
  renderReview();
  await saved;
}

function bindReviseCards() {
  els.reviewList.querySelectorAll('.review-card').forEach((card) => {
    const id = card.dataset.id;
    card.querySelector('.card-check').addEventListener('change', (e) => {
      if (e.target.checked) reviseIds.add(id);
      else reviseIds.delete(id);
      syncRevise();
    });
    // 이 답글만 고치기
    card.querySelector('.revise-btn').addEventListener('click', () => {
      reviseIds.clear();
      reviseIds.add(id);
      syncRevise();
      reviseEls.input.focus();
    });
    card.querySelector('.undo-btn').addEventListener('click', () => swapPrevReply([id]));
  });
  syncRevise();
}

reviseEls.all.addEventListener('click', () => {
  const all = draftItems.filter(canRevise).map((item) => String(item.id));
  const clear = all.every((id) => reviseIds.has(id));
  reviseIds.clear();
  if (!clear) all.forEach((id) => reviseIds.add(id));
  syncRevise();
});
reviseEls.clear.addEventListener('click', () => {
  reviseIds.clear();
  syncRevise();
});
reviseEls.undo.addEventListener('click', () => swapPrevReply(reviseTargets().map((item) => item.id)));
reviseEls.stop.addEventListener('click', () => {
  if (reviseRun) reviseRun.stopped = true;
});
reviseEls.input.addEventListener('input', syncRevise);
reviseEls.form.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!reviseEls.send.disabled) runRevise(reviseEls.input.value);
});
drawReviseChips();
chrome.storage.local.get(REVISE_RECENT_KEY, (data) => {
  if (Array.isArray(data?.[REVISE_RECENT_KEY])) reviseRecent = data[REVISE_RECENT_KEY].slice(0, REVISE_RECENT_MAX);
  drawReviseChips();
});
