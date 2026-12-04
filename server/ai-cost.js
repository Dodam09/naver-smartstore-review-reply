import { AsyncLocalStorage } from 'node:async_hooks';
import { getDb } from './db.js';

// Gemini 호출마다 토큰 사용량과 비용을 남기고, 관리자 화면용으로 묶어 준다.
// 가격은 호출 시점 값으로 저장한다(나중에 가격이 바뀌어도 과거 비용은 그대로).

const als = new AsyncLocalStorage();

/** 100만 토큰당 달러. 생각 토큰은 출력 값으로 친다. AI_PRICES(JSON)로 덮어쓸 수 있다. */
const DEFAULT_PRICES = {
  'gemini-3.8-flash': { in: 0.75, out: 3.75 },
  'gemini-3.5-flash': { in: 0.5, out: 3.0 },
  'gemini-3.1-flash-lite': { in: 0.25, out: 1.5 },
  'gemini-2.5-flash': { in: 0.3, out: 2.5 },
  'gemini-2.5-flash-lite': { in: 0.1, out: 0.4 },
};

const FEATURE_LABELS = {
  reply_review: '리뷰 답글',
  reply_inquiry: '문의 답글',
  tone_review: '말투 만들기(리뷰)',
  tone_inquiry: '말투 만들기(문의)',
  knowledge_draft: '상품 지식 초안',
  other: '기타',
};

let tableReady = false;
function ensureTable() {
  if (tableReady) return;
  getDb().exec(`
    CREATE TABLE IF NOT EXISTS ai_usage_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      user_id INTEGER,
      feature TEXT NOT NULL,
      model TEXT NOT NULL,
      prompt_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      thought_tokens INTEGER NOT NULL DEFAULT 0,
      cost_usd REAL NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_ai_usage_created ON ai_usage_log(created_at);
    CREATE INDEX IF NOT EXISTS idx_ai_usage_user ON ai_usage_log(user_id);
  `);
  tableReady = true;
}

export function getPrices() {
  let extra = {};
  try {
    extra = JSON.parse(String(process.env.AI_PRICES || '{}')) || {};
  } catch {
    extra = {};
  }
  return { ...DEFAULT_PRICES, ...extra };
}

function usdKrw() {
  const n = Number(process.env.USD_KRW);
  return Number.isFinite(n) && n > 0 ? n : 1450;
}

export function priceFor(model) {
  const prices = getPrices();
  const key = String(model || '').replace(/^models\//, '');
  if (prices[key]) return prices[key];
  // 이름이 딱 맞지 않으면 앞부분이 가장 길게 맞는 가격을 쓴다(예: -preview 붙은 이름)
  const match = Object.keys(prices)
    .filter((k) => key.startsWith(k))
    .sort((a, b) => b.length - a.length)[0];
  return match ? prices[match] : { in: 0, out: 0 };
}

export function computeCostUsd(model, { prompt = 0, output = 0, thought = 0 }) {
  const p = priceFor(model);
  return (prompt * p.in + (output + thought) * p.out) / 1_000_000;
}

/** express 미들웨어: 이 요청에서 일어나는 Gemini 호출을 사용자·기능으로 묶는다. authenticate 뒤에 둔다. */
export function aiCostContext(featureOf) {
  return (req, _res, next) => {
    const feature = typeof featureOf === 'function' ? featureOf(req) : featureOf;
    const userId = req.auth?.mode === 'user' ? req.auth.user?.id ?? null : null;
    als.run({ feature: FEATURE_LABELS[feature] ? feature : 'other', userId }, next);
  };
}

/** gemini.js가 응답마다 부른다. 기록 실패는 답글 생성을 막지 않는다. */
export function recordAiUsage({ model, usage }) {
  try {
    if (!usage) return;
    const prompt = Number(usage.promptTokenCount) || 0;
    const output = Number(usage.candidatesTokenCount) || 0;
    const thought = Number(usage.thoughtsTokenCount) || 0;
    if (!prompt && !output && !thought) return;
    const ctx = als.getStore() || { feature: 'other', userId: null };
    ensureTable();
    getDb()
      .prepare(
        `INSERT INTO ai_usage_log (user_id, feature, model, prompt_tokens, output_tokens, thought_tokens, cost_usd)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(ctx.userId, ctx.feature, String(model || ''), prompt, output, thought, computeCostUsd(model, { prompt, output, thought }));
  } catch (err) {
    console.warn('[ai-cost] record failed', err?.message || err);
  }
}

const KST = "'+9 hours'";

/** 관리자 화면용 비용 현황. days: 최근 며칠(0이면 전체). */
export function getAiCostReport({ days = 30 } = {}) {
  ensureTable();
  const db = getDb();
  const rate = usdKrw();
  const span = Number(days) > 0 ? Math.floor(Number(days)) : 0;
  const where = span ? `WHERE date(created_at, ${KST}) >= date('now', ${KST}, '-${span - 1} days')` : '';

  const sumCols = `COUNT(*) AS calls, COALESCE(SUM(prompt_tokens),0) AS promptTokens,
    COALESCE(SUM(output_tokens),0) AS outputTokens, COALESCE(SUM(thought_tokens),0) AS thoughtTokens,
    COALESCE(SUM(cost_usd),0) AS costUsd`;
  const withKrw = (row) => ({ ...row, costKrw: Math.round((row.costUsd || 0) * rate * 10) / 10 });

  const today = db
    .prepare(`SELECT ${sumCols} FROM ai_usage_log WHERE date(created_at, ${KST}) = date('now', ${KST})`)
    .get();
  const month = db
    .prepare(
      `SELECT ${sumCols} FROM ai_usage_log WHERE strftime('%Y-%m', created_at, ${KST}) = strftime('%Y-%m', 'now', ${KST})`
    )
    .get();
  const total = db.prepare(`SELECT ${sumCols} FROM ai_usage_log ${where}`).get();

  const byFeature = db
    .prepare(`SELECT feature, ${sumCols} FROM ai_usage_log ${where} GROUP BY feature ORDER BY costUsd DESC`)
    .all()
    .map((r) => ({ ...withKrw(r), label: FEATURE_LABELS[r.feature] || r.feature, avgKrw: r.calls ? Math.round((r.costUsd * rate * 100) / r.calls) / 100 : 0 }));

  const byModel = db
    .prepare(`SELECT model, ${sumCols} FROM ai_usage_log ${where} GROUP BY model ORDER BY costUsd DESC`)
    .all()
    .map(withKrw);

  const byUser = db
    .prepare(
      `SELECT l.user_id AS userId, u.email, u.display_name AS displayName, u.plan_id AS planId, ${sumCols.replace(/\b(prompt_tokens|output_tokens|thought_tokens|cost_usd)\b/g, 'l.$1')}
       FROM ai_usage_log l LEFT JOIN users u ON u.id = l.user_id
       ${where.replace(/created_at/g, 'l.created_at')}
       GROUP BY l.user_id ORDER BY costUsd DESC LIMIT 30`
    )
    .all()
    .map(withKrw);

  const daily = db
    .prepare(
      `SELECT date(created_at, ${KST}) AS day, ${sumCols} FROM ai_usage_log ${where} GROUP BY day ORDER BY day`
    )
    .all()
    .map(withKrw);

  const prices = getPrices();
  return {
    days: span,
    usdKrw: rate,
    currentModel: String(process.env.GEMINI_MODEL || 'gemini-3.8-flash'),
    prices,
    today: withKrw(today),
    month: withKrw(month),
    total: withKrw(total),
    byFeature,
    byModel,
    byUser,
    daily,
  };
}
