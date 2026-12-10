/**
 * 정책 줄마다 붙일 수 있는 기간 표시: "[2026-12-24~2026-12-31] 연휴 기간 배송 없음"
 * 앞·뒤 날짜는 비워 둘 수 있다: "[~2026-12-31] …", "[2026-12-24~] …"
 * 답글을 만들 때 오늘(한국 날짜) 적용되지 않는 줄은 빼고, 남는 줄은 표시만 떼어 넘긴다.
 */

const TAG_RE = /^\s*\[(\d{4}-\d{2}-\d{2})?\s*~\s*(\d{4}-\d{2}-\d{2})?\]\s*/;
const POLICY_KEYS = ['shipping', 'exchangeReturn', 'refund', 'customerService'];

export function kstToday(now = new Date()) {
  return new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function parseDatedLine(line) {
  const text = String(line || '');
  const m = TAG_RE.exec(text);
  if (!m) return { from: '', to: '', text: text.trim() };
  return { from: m[1] || '', to: m[2] || '', text: text.slice(m[0].length).trim() };
}

export function lineStatus({ from, to }, today) {
  if (from && today < from) return 'upcoming';
  if (to && today > to) return 'ended';
  return 'active';
}

export function filterDatedText(value, today) {
  return String(value || '')
    .split(/\r?\n/)
    .map((line) => parseDatedLine(line))
    .filter((p) => p.text && lineStatus(p, today) === 'active')
    .map((p) => p.text)
    .join('\n');
}

/** 답글 생성용: 오늘 적용되는 줄만 남긴 정책 (원본은 바꾸지 않는다). */
export function filterDatedPolicyLines(policies, now = new Date()) {
  if (!policies || typeof policies !== 'object') return policies;
  const today = kstToday(now);
  const out = { ...policies };
  for (const key of POLICY_KEYS) {
    if (typeof out[key] === 'string') out[key] = filterDatedText(out[key], today);
  }
  return out;
}

const PRODUCT_KEYS = ['detailDescription', 'specs', 'usage', 'optionsCompat', 'cautions', 'extra'];

/** 답글 생성용: 상품 정보도 오늘 적용되는 줄만 남긴다 (원본은 바꾸지 않는다). */
export function filterDatedProductLines(item, now = new Date()) {
  if (!item || typeof item !== 'object') return item;
  const today = kstToday(now);
  const out = { ...item };
  for (const key of PRODUCT_KEYS) {
    if (typeof out[key] === 'string') out[key] = filterDatedText(out[key], today);
  }
  return out;
}
