/**
 * 지난 답변으로 채우기: 답변이 30개를 넘으면 30개씩 나눠 AI에 보내고 결과를 합친다.
 * 처음 30개는 무료, 그 뒤로 30개마다 답글 1회를 차감한다.
 */

export const KNOWLEDGE_BATCH_SIZE = 30;
export const KNOWLEDGE_PAIRS_MAX = 200;

/** 차감할 답글 횟수: 30개까지 0, 31~60개 1, 61~90개 2 … */
export function knowledgeDraftCharge(count) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  return Math.max(0, Math.ceil((n - KNOWLEDGE_BATCH_SIZE) / KNOWLEDGE_BATCH_SIZE));
}

export function chunkPairs(pairs, size = KNOWLEDGE_BATCH_SIZE) {
  const out = [];
  for (let i = 0; i < (pairs || []).length; i += size) out.push(pairs.slice(i, i + size));
  return out;
}

const POLICY_KEYS = ['shipping', 'exchangeReturn', 'refund', 'customerService'];
const PRODUCT_TEXT_KEYS = ['detailDescription', 'specs', 'usage', 'optionsCompat', 'cautions', 'extra'];
const CONF_RANK = { low: 0, medium: 1, high: 2 };

function mergeLines(a, b) {
  const seen = new Set();
  const out = [];
  for (const line of `${a || ''}\n${b || ''}`.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const key = t.replace(/\s+/g, ' ').toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out.join('\n');
}

function higherConf(a, b) {
  return (CONF_RANK[b] ?? -1) > (CONF_RANK[a] ?? -1) ? b : a;
}

/** 여러 초안을 하나로: 같은 상품(번호, 없으면 이름)은 합치고, 겹치는 줄은 한 번만 남긴다. */
export function mergeKnowledgeDrafts(drafts) {
  const list = (drafts || []).filter(Boolean);
  const policies = { shipping: '', exchangeReturn: '', refund: '', customerService: '', confidence: 'low' };
  const products = [];
  const byKey = new Map();
  const warnings = [];
  let parseFailed = list.length > 0;

  for (const d of list) {
    if (!d.parseFailed) parseFailed = false;
    for (const k of POLICY_KEYS) policies[k] = mergeLines(policies[k], d.policies?.[k]);
    if (d.policies?.confidence) policies.confidence = higherConf(policies.confidence, d.policies.confidence);
    for (const p of d.products || []) {
      const key = String(p.productNo || '').trim() || `name:${String(p.productName || '').trim().toLowerCase()}`;
      const prev = byKey.get(key);
      if (!prev) {
        const copy = { ...p };
        byKey.set(key, copy);
        products.push(copy);
        continue;
      }
      if (!prev.productNo && p.productNo) prev.productNo = p.productNo;
      if (!prev.productName && p.productName) prev.productName = p.productName;
      for (const k of PRODUCT_TEXT_KEYS) prev[k] = mergeLines(prev[k], p[k]);
      prev.confidence = higherConf(prev.confidence, p.confidence);
    }
    for (const w of d.warnings || []) if (w && !warnings.includes(w)) warnings.push(w);
  }
  return { products, policies, warnings, parseFailed };
}
