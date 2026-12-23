/** 문의 게시판 공용: 서버 요청 + 새 답 확인 */
const SUPPORT_SEEN_KEY = 'supportSeenAt';

async function supportRequest(body = null) {
  const session = await loadAuthSession();
  const base = String(CONFIG?.API_BASE_URL || '').trim().replace(/\/$/, '');
  if (!base || !session?.token) {
    const err = new Error('로그인이 필요합니다.');
    err.needLogin = true;
    throw err;
  }
  const res = await fetch(`${base}/api/support`, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    const err = new Error(data.error || '잠시 뒤 다시 해 주세요.');
    err.needLogin = res.status === 401;
    throw err;
  }
  return data.items || [];
}

/** 가장 최근에 받은 답의 시각 (없으면 '') */
function latestSupportReplyAt(items) {
  return items.flatMap((p) => p.replies.map((r) => r.at)).sort().pop() || '';
}
