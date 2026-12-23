/** 문의 게시판: 글 남기기 + 내 글과 답 보기 */
const $ = (id) => document.getElementById(id);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

const formatTime = (iso) =>
  new Date(iso).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function setNote(text, isError = false) {
  $('note').textContent = text;
  $('note').classList.toggle('err', isError);
  $('note').hidden = !text;
}

function render(items) {
  $('loginCard').hidden = true;
  $('board').hidden = false;
  const list = $('list');
  list.replaceChildren();
  if (!items.length) {
    list.append(el('div', 'card empty', '아직 남긴 문의가 없어요.'));
    return;
  }
  for (const post of items) {
    const card = el('article', 'card post');
    const top = el('div', 'post-top');
    const done = post.replies.length > 0;
    top.append(el('span', '', formatTime(post.at)), el('span', done ? 'state done' : 'state', done ? '답변 완료' : '답변 기다리는 중'));
    card.append(top, el('div', 'text', post.text));
    for (const r of post.replies) {
      const reply = el('div', 'reply');
      reply.append(el('div', 'reply-top', `답변 · ${formatTime(r.at)}`), el('div', 'text', r.text));
      card.append(reply);
    }
    list.append(card);
  }
  const latest = latestSupportReplyAt(items);
  if (latest) chrome.storage.local.set({ [SUPPORT_SEEN_KEY]: latest });
}

function showError(err) {
  if (err.needLogin) {
    $('board').hidden = true;
    $('loginCard').hidden = false;
    return;
  }
  $('board').hidden = false;
  setNote(err.name === 'TypeError' || err.name === 'TimeoutError' ? '연결이 잘 안 돼요. 잠시 뒤 다시 해 주세요.' : err.message, true);
}

const syncButton = () => {
  $('send').disabled = !$('text').value.trim();
};
$('text').addEventListener('input', syncButton);

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = $('text').value.trim();
  if (!text) return;
  $('send').disabled = true;
  setNote('');
  try {
    const items = await supportRequest({ text, version: chrome.runtime.getManifest().version });
    $('text').value = '';
    render(items);
    setNote('문의를 남겼어요. 답이 오면 이 페이지에 보여요.');
  } catch (err) {
    showError(err);
  } finally {
    syncButton();
  }
});

supportRequest().then(render).catch(showError);
