/** 문의 게시판 공용: 서버 요청 + 새 답 확인 */
const SUPPORT_SEEN_KEY = 'supportSeenAt';

/** 로그인 정보를 붙여 요청하고, 성공한 응답을 그대로 돌려준다 */
async function supportFetch(path, { body, type } = {}) {
  const session = await loadAuthSession();
  const base = String(CONFIG?.API_BASE_URL || '').trim().replace(/\/$/, '');
  if (!base || !session?.token) {
    const err = new Error('로그인이 필요합니다.');
    err.needLogin = true;
    throw err;
  }
  const headers = { Authorization: `Bearer ${session.token}` };
  if (body) headers['Content-Type'] = type || 'application/json';
  const res = await fetch(`${base}/api/support${path}`, {
    method: body ? 'POST' : 'GET',
    headers,
    body,
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const err = new Error(data.error || '잠시 뒤 다시 해 주세요.');
    err.needLogin = res.status === 401;
    throw err;
  }
  return res;
}

async function loadSupportPosts() {
  return (await (await supportFetch('')).json()).items || [];
}

/** 가장 최근에 받은 답의 시각 (없으면 '') */
function latestSupportReplyAt(items) {
  return items
    .flatMap((p) => p.messages.filter((m) => m.from === 'admin').map((m) => m.at))
    .sort()
    .pop() || '';
}
