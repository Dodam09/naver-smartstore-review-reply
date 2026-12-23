/** 문의 게시판: 새 문의 + 한 문의 안에서 채팅처럼 이어서 주고받기 (사진 포함) */
const MAX_IMAGES = 3;
const MAX_IMAGE_SIDE = 1600;
const REFRESH_MS = 15000;
const $ = (id) => document.getElementById(id);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function button(className, text) {
  const b = el('button', className, text);
  b.type = 'button';
  return b;
}

const formatTime = (iso) =>
  new Date(iso).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });

const isNetworkError = (err) => err.name === 'TypeError' || err.name === 'TimeoutError';

/** 큰 사진은 줄여서 JPEG로 바꾼다 */
async function shrinkImage(file) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bmp.width * scale));
  canvas.height = Math.max(1, Math.round(bmp.height * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('사진을 읽지 못했어요.'))), 'image/jpeg', 0.8);
  });
}

/** 글 + 사진을 적어 보내는 칸. postId가 없으면 새 문의 */
function createComposer({ postId = null, label, placeholder, sendText, doneText }) {
  const root = el('div', postId ? 'more' : '');
  const text = el('textarea');
  text.maxLength = 2000;
  text.placeholder = placeholder;
  if (postId) {
    text.setAttribute('aria-label', label);
  } else {
    text.id = 'newText';
    const labelEl = el('label', '', label);
    labelEl.htmlFor = text.id;
    root.append(labelEl);
  }
  const thumbs = el('div', 'thumbs');
  const row = el('div', 'row');
  const attach = button('attach', '사진 넣기');
  const send = button('send', sendText);
  const file = el('input');
  file.type = 'file';
  file.accept = 'image/*';
  file.multiple = true;
  file.hidden = true;
  row.append(attach, send);
  const note = el('p', 'note');
  note.setAttribute('role', 'status');
  note.hidden = true;
  root.append(text, thumbs, row, file, el('p', 'hint', '사진은 3장까지, 붙여넣기(Ctrl+V)도 돼요. 구매자 이름·연락처는 가리고 올려 주세요.'), note);

  /** @type {{blob: Blob, url: string, id?: string}[]} */
  let images = [];
  let busy = false;

  const setNote = (msg, isError = false) => {
    note.textContent = msg;
    note.classList.toggle('err', isError);
    note.hidden = !msg;
  };
  const sync = () => {
    send.disabled = busy || (!text.value.trim() && !images.length);
    attach.disabled = busy || images.length >= MAX_IMAGES;
  };
  const drawThumbs = () => {
    thumbs.replaceChildren(
      ...images.map((image) => {
        const box = el('div', 'thumb');
        const img = el('img');
        img.src = image.url;
        img.alt = '넣은 사진';
        const remove = button('', '×');
        remove.setAttribute('aria-label', '사진 빼기');
        remove.addEventListener('click', () => {
          if (busy) return;
          URL.revokeObjectURL(image.url);
          images = images.filter((x) => x !== image);
          drawThumbs();
        });
        box.append(img, remove);
        return box;
      })
    );
    sync();
  };

  async function addFiles(files) {
    if (busy) return;
    setNote('');
    for (const f of files) {
      if (images.length >= MAX_IMAGES) {
        setNote(`사진은 ${MAX_IMAGES}장까지 넣을 수 있어요.`, true);
        break;
      }
      try {
        const blob = await shrinkImage(f);
        images.push({ blob, url: URL.createObjectURL(blob) });
      } catch (_) {
        setNote('이 파일은 사진으로 읽지 못했어요.', true);
      }
    }
    drawThumbs();
  }

  attach.addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const picked = [...file.files];
    file.value = '';
    await addFiles(picked);
  });
  text.addEventListener('paste', (e) => {
    const pasted = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
    if (!pasted.length) return;
    e.preventDefault();
    addFiles(pasted);
  });
  text.addEventListener('input', sync);

  send.addEventListener('click', async () => {
    busy = true;
    sync();
    setNote('보내는 중이에요…');
    try {
      for (const image of images) {
        // 다시 보낼 때 이미 올라간 사진은 또 올리지 않는다
        if (!image.id) image.id = (await (await supportFetch('/images', { body: image.blob, type: 'image/jpeg' })).json()).id;
      }
      const res = await supportFetch('', {
        body: JSON.stringify({
          id: postId,
          text: text.value.trim(),
          images: images.map((i) => i.id),
          version: chrome.runtime.getManifest().version,
        }),
      });
      const { items } = await res.json();
      images.forEach((i) => URL.revokeObjectURL(i.url));
      images = [];
      text.value = '';
      drawThumbs();
      setNote(doneText);
      render(items);
    } catch (err) {
      if (err.needLogin) showLogin();
      setNote(isNetworkError(err) ? '연결이 잘 안 돼요. 잠시 뒤 다시 보내 주세요.' : err.message, true);
    } finally {
      busy = false;
      sync();
    }
  });
  sync();
  return root;
}

/** 새로 그려도 적던 글이 남도록 문의마다 칸을 하나씩 계속 쓴다 */
const composers = new Map();
function composerFor(postId) {
  if (!composers.has(postId)) {
    composers.set(
      postId,
      createComposer({ postId, label: '이어서 쓰기', placeholder: '이어서 쓰기', sendText: '보내기', doneText: '보냈어요. 답이 오면 여기에 보여요.' })
    );
  }
  return composers.get(postId);
}

const photoUrls = new Map();
function photo(id) {
  const btn = button('photo', '사진 불러오는 중…');
  btn.setAttribute('aria-label', '사진 크게 보기');
  if (!photoUrls.has(id)) {
    photoUrls.set(id, supportFetch(`/images/${id}`).then((r) => r.blob()).then((b) => URL.createObjectURL(b)));
  }
  photoUrls.get(id).then(
    (url) => {
      const img = el('img');
      img.src = url;
      img.alt = '보낸 사진';
      btn.replaceChildren(img);
      btn.addEventListener('click', () => window.open(url, '_blank'));
    },
    () => {
      photoUrls.delete(id);
      btn.textContent = '사진을 못 불러왔어요';
    }
  );
  return btn;
}

function showLogin() {
  $('board').hidden = true;
  $('loginCard').hidden = false;
}

let drawn = '';
function render(items) {
  $('loginCard').hidden = true;
  $('board').hidden = false;
  const latest = latestSupportReplyAt(items);
  if (latest && !document.hidden) chrome.storage.local.set({ [SUPPORT_SEEN_KEY]: latest });

  const next = JSON.stringify(items);
  if (next === drawn) return;
  drawn = next;
  const focused = document.activeElement;
  const selection = focused?.tagName === 'TEXTAREA' ? [focused.selectionStart, focused.selectionEnd] : null;

  const cards = items.map((post) => {
    const card = el('article', 'card post');
    const top = el('div', 'post-top');
    top.append(el('span', post.waiting ? 'state' : 'state done', post.waiting ? '답변 기다리는 중' : '답변 완료'));
    card.append(top);
    for (const m of post.messages) {
      const mine = m.from === 'user';
      const msg = el('div', mine ? 'msg me' : 'msg');
      msg.append(el('div', 'msg-meta', `${mine ? '나' : '만든 사람'} · ${formatTime(m.at)}`));
      if (m.text) msg.append(el('div', 'bubble', m.text));
      m.images.forEach((id) => msg.append(photo(id)));
      card.append(msg);
    }
    card.append(composerFor(post.id));
    return card;
  });
  $('list').replaceChildren(...(cards.length ? cards : [el('div', 'card empty', '아직 남긴 문의가 없어요.')]));
  if (selection && focused.isConnected && document.activeElement !== focused) {
    focused.focus({ preventScroll: true });
    focused.setSelectionRange(...selection);
  }
}

async function refresh() {
  try {
    render(await loadSupportPosts());
  } catch (err) {
    if (err.needLogin) showLogin();
    else if (!drawn) {
      $('board').hidden = false;
      $('list').replaceChildren(el('div', 'card empty', '연결이 잘 안 돼요. 잠시 뒤 다시 열어 주세요.'));
    }
  }
}

$('newPost').append(
  createComposer({
    label: '새 문의',
    placeholder: '예: 리뷰 가져오기를 눌렀는데 아무것도 안 나와요',
    sendText: '문의 남기기',
    doneText: '문의를 남겼어요. 답이 오면 이 페이지에 보여요.',
  })
);
refresh();
// 열어 둔 동안에는 새 답을 알아서 가져온다
setInterval(() => {
  if (!document.hidden) refresh();
}, REFRESH_MS);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh();
});
