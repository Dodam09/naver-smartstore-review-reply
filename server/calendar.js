/**
 * 관리자 「캘린더」: 한 달을 날짜별로, 그날 무엇을 한 사람이 있었는지.
 * - 통계(journey.js)는 '처음 온 날' 기준이고, 여기는 '그 일을 한 날' 기준이다
 * - 같은 계정은 PC가 여러 대여도 한 명으로 센다. 칸의 숫자와 명단은 같은 자료에서 나온다
 */
import { getDb } from './db.js';
import { kstDay, sqlTimeMs, PROVIDER_LABEL } from './journey.js';
import { landingDays } from './landing.js';
import { isOwnerInstall, isOwnerUser } from './owner-filter.js';

/** 칸에 세는 일 */
const COUNTED = ['install', 'login', 'generate', 'paid', 'uninstall'];

/** 이벤트 → 그날 한 일 */
const EVENT_ACT = {
  open: 'open',
  login_success: 'login',
  login_fail: 'loginFail',
  fetch_success: 'fetch',
  fetch_fail: 'fetchFail',
  uninstall: 'uninstall',
};

/** @param {{ month?: string, now?: number }} options month: 'YYYY-MM' (없거나 틀리면 이번 달) */
export function buildCalendar({ month, now = Date.now() } = {}) {
  const today = kstDay(now);
  const m = /^\d{4}-(0[1-9]|1[0-2])$/.test(month || '') ? month : today.slice(0, 7);
  const startMs = Date.parse(`${m}-01T00:00:00+09:00`);
  const [y, mo] = m.split('-').map(Number);
  const endMs = Date.UTC(y, mo, 1) - 9 * 3600000;
  // DB에서는 날짜 글자로 넉넉히 거르고, 정확한 날짜는 한국 시간으로 다시 본다
  const range = [startMs - 86400000, endMs + 86400000].map((ms) => new Date(ms).toISOString().slice(0, 10));

  const db = getDb();
  const installs = new Map(
    db.prepare('SELECT install_id, user_id, extension_version FROM analytics_installs').all().map((i) => [i.install_id, i])
  );
  const users = new Map(db.prepare('SELECT id, email, display_name, auth_provider FROM users').all().map((u) => [u.id, u]));

  const days = new Map();
  const add = ({ at, act, installId = null, userId = null, n = 1, refunded = false }) => {
    const ms = sqlTimeMs(at);
    if (!(ms >= startMs && ms < endMs)) return;
    const ins = installId ? installs.get(installId) : null;
    const uid = userId || ins?.user_id || null;
    if (isOwnerUser(uid) || (installId && isOwnerInstall(installId))) return;
    const day = kstDay(ms);
    if (!days.has(day)) days.set(day, new Map());
    const people = days.get(day);
    const key = uid ? `u:${uid}` : `i:${installId}`;
    let p = people.get(key);
    if (!p) {
      const u = users.get(uid);
      p = {
        key,
        name: u ? u.display_name || u.email : null,
        email: u?.email || null,
        providerLabel: PROVIDER_LABEL[u?.auth_provider] || null,
        installShort: null,
        version: null,
        firstMs: ms,
        acts: {},
      };
      people.set(key, p);
    }
    p.firstMs = Math.min(p.firstMs, ms);
    if (installId) p.installShort ||= installId.slice(0, 8);
    if (ins?.extension_version) p.version = ins.extension_version;
    p.acts[act] = (p.acts[act] || 0) + n;
    if (refunded) p.refunded = true;
  };

  // 설치: 'install' 이벤트, 옛 버전은 처음 본 시각
  for (const r of db
    .prepare(
      `SELECT i.install_id, COALESCE(MIN(e.created_at), i.first_seen_at) AS at
       FROM analytics_installs i
       LEFT JOIN analytics_events e ON e.install_id = i.install_id AND e.event = 'install'
       GROUP BY i.install_id HAVING at >= ? AND at < ?`
    )
    .all(...range))
    add({ at: r.at, act: 'install', installId: r.install_id });

  for (const e of db
    .prepare('SELECT install_id, user_id, event, created_at FROM analytics_events WHERE created_at >= ? AND created_at < ?')
    .all(...range))
    if (EVENT_ACT[e.event]) add({ at: e.created_at, act: EVENT_ACT[e.event], installId: e.install_id, userId: e.user_id });

  // 서버 기록: 가입 · 답글 · 결제
  for (const u of db.prepare('SELECT id, created_at FROM users WHERE created_at >= ? AND created_at < ?').all(...range))
    add({ at: u.created_at, act: 'login', userId: u.id });
  for (const r of db
    .prepare(`SELECT user_id, created_at FROM usage_logs WHERE kind = 'reply' AND created_at >= ? AND created_at < ?`)
    .all(...range))
    add({ at: r.created_at, act: 'generate', userId: r.user_id });
  for (const o of db
    .prepare(
      `SELECT user_id, amount, status, COALESCE(paid_at, created_at) AS at FROM billing_orders
       WHERE status IN ('paid', 'refunded') AND amount > 0 AND at >= ? AND at < ?`
    )
    .all(...range))
    add({ at: o.at, act: 'paid', userId: o.user_id, n: Number(o.amount), refunded: o.status === 'refunded' });

  return {
    month: m,
    today,
    days: Object.fromEntries(
      [...days].map(([day, people]) => {
        const list = [...people.values()].sort((a, b) => a.firstMs - b.firstMs);
        return [
          day,
          {
            counts: Object.fromEntries(COUNTED.map((act) => [act, list.filter((p) => p.acts[act]).length])),
            people: list.map(({ firstMs, ...p }) => ({ ...p, at: new Date(firstMs).toISOString() })),
          },
        ];
      })
    ),
    landing: Object.fromEntries(Object.entries(landingDays()).filter(([day]) => day.startsWith(m))),
  };
}
