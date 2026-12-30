/**
 * 관리자 「사람별 여정」 리포트.
 * 설치 → 앱 열기 → 로그인 시도 → 로그인 → 가져오기 → 답글 생성 → 결제
 *
 * 예전 화면이 부정확했던 이유와 고친 점
 * - 단계를 '마지막 행동'으로 봤다 → 답글까지 만든 사람이 다음 날 앱만 열면 '앱 열기'로 보였다.
 *   이제는 '가장 멀리 간 단계'로 본다.
 * - 이벤트별 숫자를 따로 셌다 → 단계 숫자가 거꾸로 커지기도 했다(옛 버전은 install 이벤트가 없음).
 *   이제는 '그 단계까지 온 사람'을 누적으로 센다. 숫자는 항상 줄어들기만 한다.
 * - 설치 ID 기준이었다 → 같은 사람이 PC 두 대·재설치면 여러 명으로 셌다.
 *   로그인한 사람은 계정 하나로 묶는다.
 * - 서버 기록(가입·답글 사용·결제)을 안 봤다 → 옛 버전 사용자는 아예 안 보였다.
 *   이제 서버 기록도 같이 본다.
 */
import { getDb } from './db.js';
import { isOwnerInstall, isOwnerUser } from './owner-filter.js';

export const JOURNEY_STAGES = [
  { key: 'install', label: '설치' },
  { key: 'open', label: '앱 열기' },
  { key: 'login_click', label: '로그인 시도' },
  { key: 'login', label: '로그인' },
  { key: 'fetch', label: '리뷰·문의 가져오기' },
  { key: 'generate', label: '답글 생성' },
  { key: 'paid', label: '결제' },
];

const STAGE_INDEX = Object.fromEntries(JOURNEY_STAGES.map((s, i) => [s.key, i]));

/** 이벤트 → 그 이벤트가 증명하는 단계 */
const EVENT_STAGE = {
  install: 'install',
  open: 'open',
  login_click: 'login_click',
  login_fail: 'login_click',
  login_success: 'login',
  fetch_success: 'fetch',
  fetch_fail: 'login',
  auto_tone_success: 'fetch',
  auto_tone_fail: 'fetch',
  generate_success: 'generate',
  welcome_view: 'install',
  welcome_start: 'install',
};

/** 멈춘 단계별로 '다음에 못 한 일' */
const NEXT_STEP_LABEL = {
  install: '앱을 한 번도 안 열었어요',
  open: '로그인 버튼을 안 눌렀어요',
  login_click: '로그인을 끝내지 못했어요',
  login: '리뷰·문의를 안 가져왔어요',
  fetch: '답글을 안 만들었어요',
  generate: '아직 결제 전이에요',
  paid: '결제까지 했어요',
};

const EVENT_LABEL = {
  install: '설치',
  open: '앱 열기',
  login_click: '로그인 시도',
  login_fail: '로그인 실패',
  login_success: '로그인 성공',
  fetch_success: '가져오기 성공',
  fetch_fail: '가져오기 실패',
  auto_tone_success: '자동 말투 성공',
  auto_tone_fail: '자동 말투 실패',
  generate_success: '답글 생성',
  welcome_view: '환영 페이지 봄',
  welcome_start: '환영 페이지 시작 누름',
  signup: '가입',
  first_reply: '첫 답글 (서버 기록)',
  paid: '결제',
  uninstall: '확장 삭제',
};

const PROVIDER_LABEL = { kakao: '카카오', google: '구글', naver: '네이버', email: '이메일' };

/** SQLite 'YYYY-MM-DD HH:MM:SS'(UTC) → ms */
export function sqlTimeMs(value) {
  const raw = String(value || '').trim();
  if (!raw) return NaN;
  const iso = /[zZ]|[+-]\d{2}:?\d{2}$/.test(raw) ? raw : `${raw.replace(' ', 'T')}Z`;
  return Date.parse(iso);
}

/** ms → 한국 날짜 'YYYY-MM-DD' */
export function kstDay(ms) {
  if (!Number.isFinite(ms)) return '';
  return new Date(ms + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

function parseMeta(raw) {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    return v && typeof v === 'object' ? v : null;
  } catch (_) {
    return null;
  }
}

/** 실패 문구를 묶기 좋게 줄인다 (공백 정리 · 80자) */
function normalizeReason(text) {
  const s = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return '이유 기록 없음';
  return s.length > 80 ? `${s.slice(0, 80)}…` : s;
}

function bump(map, key, extra) {
  const cur = map.get(key) || { reason: key, count: 0, lastAt: 0, ...extra };
  cur.count += 1;
  map.set(key, cur);
  return cur;
}

/**
 * @param {{ days?: number|null, ago?: number, now?: number }} options
 *   days: 처음 본 날이 최근 N일(한국 날짜, 오늘 포함) 안인 사람만 (null/0 = 전체)
 *   ago: 그 기간을 며칠 전에서 끝낼지 (days 1 · ago 1 = 어제 하루)
 */
export function buildJourneyReport({ days = 30, ago = 0, now = Date.now() } = {}) {
  const db = getDb();
  const installsAll = db
    .prepare('SELECT install_id, user_id, extension_version, first_seen_at, last_seen_at FROM analytics_installs')
    .all();
  const eventsAll = db
    .prepare('SELECT install_id, user_id, event, meta, created_at FROM analytics_events ORDER BY id ASC')
    .all();
  const usersAll = db
    .prepare(
      `SELECT id, email, display_name, auth_provider, created_at, subscription_status, subscription_expires_at
       FROM users`
    )
    .all();
  const firstRepliesAll = db
    .prepare(
      `SELECT user_id, MIN(created_at) AS first_at, COUNT(*) AS n
       FROM usage_logs WHERE kind = 'reply' AND user_id IS NOT NULL
       GROUP BY user_id`
    )
    .all();
  const paidOrdersAll = db
    .prepare(
      `SELECT user_id, MIN(COALESCE(paid_at, created_at)) AS first_at, SUM(amount) AS total
       FROM billing_orders
       WHERE status IN ('paid', 'refunded') AND amount > 0
       GROUP BY user_id`
    )
    .all();

  // 사장님 계정 · PC 기록은 뺀다
  const isOwnerIns = (i) => isOwnerInstall(i.install_id) || isOwnerUser(i.user_id);
  const ownerInstallSet = new Set(installsAll.filter(isOwnerIns).map((i) => i.install_id));
  const installs = installsAll.filter((i) => !ownerInstallSet.has(i.install_id));
  const events = eventsAll.filter((e) => !ownerInstallSet.has(e.install_id) && !isOwnerUser(e.user_id));
  const users = usersAll.filter((u) => !isOwnerUser(u.id));
  const firstReplies = firstRepliesAll.filter((r) => !isOwnerUser(r.user_id));
  const paidOrders = paidOrdersAll.filter((o) => !isOwnerUser(o.user_id));

  const userById = new Map(users.map((u) => [u.id, u]));
  const installById = new Map(installs.map((i) => [i.install_id, i]));

  /** 사람 키: 로그인한 사람은 계정, 아니면 설치 ID */
  const keyOfInstall = (installId) => {
    const ins = installById.get(installId);
    return ins?.user_id ? `u:${ins.user_id}` : `i:${installId}`;
  };

  const people = new Map();
  const getPerson = (key) => {
    let p = people.get(key);
    if (!p) {
      p = {
        key,
        userId: key.startsWith('u:') ? Number(key.slice(2)) : null,
        installIds: new Set(),
        version: null,
        firstMs: Infinity,
        lastMs: 0,
        stageIdx: -1,
        provider: null,
        timeline: [],
        loginFails: 0,
        fetchFails: 0,
        lastFail: null,
        generated: 0,
        paidTotal: 0,
        autoTone: null,
        welcomeViewed: false,
        welcomeStarted: false,
      };
      people.set(key, p);
    }
    return p;
  };
  const touch = (p, ms) => {
    if (!Number.isFinite(ms)) return;
    if (ms < p.firstMs) p.firstMs = ms;
    if (ms > p.lastMs) p.lastMs = ms;
  };
  const reach = (p, stageKey) => {
    const idx = STAGE_INDEX[stageKey];
    if (idx != null && idx > p.stageIdx) p.stageIdx = idx;
  };

  for (const ins of installs) {
    const p = getPerson(keyOfInstall(ins.install_id));
    p.installIds.add(ins.install_id);
    if (ins.extension_version) p.version = ins.extension_version;
    touch(p, sqlTimeMs(ins.first_seen_at));
    reach(p, 'install');
  }

  for (const ev of events) {
    const p = getPerson(keyOfInstall(ev.install_id));
    const ms = sqlTimeMs(ev.created_at);
    touch(p, ms);
    reach(p, EVENT_STAGE[ev.event] || 'install');
    const meta = parseMeta(ev.meta);
    if (ev.event === 'login_click' && meta?.provider && !p.provider) p.provider = String(meta.provider);
    if (ev.event === 'login_fail') {
      p.loginFails += 1;
      p.lastFail = { stage: 'login', reason: meta?.error || '', ms };
    }
    if (ev.event === 'fetch_fail') {
      p.fetchFails += 1;
      p.lastFail = { stage: 'fetch', reason: meta?.error || '', ms };
    }
    if (ev.event === 'welcome_view') p.welcomeViewed = true;
    if (ev.event === 'welcome_start') p.welcomeStarted = true;
    if (ev.event === 'auto_tone_success') p.autoTone = 'ok';
    if (ev.event === 'auto_tone_fail' && p.autoTone !== 'ok') p.autoTone = 'fail';
    p.timeline.push({
      event: ev.event,
      label: EVENT_LABEL[ev.event] || ev.event,
      at: ev.created_at,
      ms,
      detail: meta?.error ? String(meta.error).slice(0, 120) : meta?.provider ? PROVIDER_LABEL[meta.provider] || meta.provider : meta?.channel === 'inquiry' ? '문의' : meta?.channel === 'review' ? '리뷰' : '',
    });
  }

  // 서버 기록: 가입한 계정은 설치 기록이 없어도 사람으로 센다
  for (const u of users) {
    const p = getPerson(`u:${u.id}`);
    const ms = sqlTimeMs(u.created_at);
    touch(p, ms);
    reach(p, 'login');
    p.timeline.push({ event: 'signup', label: EVENT_LABEL.signup, at: u.created_at, ms, detail: PROVIDER_LABEL[u.auth_provider] || '' });
  }
  for (const r of firstReplies) {
    const p = getPerson(`u:${r.user_id}`);
    p.generated = Number(r.n) || 0;
    reach(p, 'generate');
    const ms = sqlTimeMs(r.first_at);
    touch(p, ms);
    if (!p.timeline.some((t) => t.event === 'generate_success')) {
      p.timeline.push({ event: 'first_reply', label: EVENT_LABEL.first_reply, at: r.first_at, ms, detail: '' });
    }
  }
  for (const o of paidOrders) {
    const p = getPerson(`u:${o.user_id}`);
    p.paidTotal = Number(o.total) || 0;
    reach(p, 'paid');
    const ms = sqlTimeMs(o.first_at);
    touch(p, ms);
    p.timeline.push({ event: 'paid', label: EVENT_LABEL.paid, at: o.first_at, ms, detail: `${p.paidTotal.toLocaleString()}원` });
  }

  // 한국 날짜로 센다: 1일 = 오늘 0시부터, 7일 = 오늘을 넣어 7일
  const endMs = now - (days ? ago : 0) * 86400000;
  const sinceMs = days ? Date.parse(`${kstDay(endMs - (days - 1) * 86400000)}T00:00:00+09:00`) : -Infinity;
  const untilMs = days && ago ? Date.parse(`${kstDay(endMs)}T00:00:00+09:00`) + 86400000 : Infinity;
  const list = [...people.values()].filter((p) => p.stageIdx >= 0 && p.firstMs >= sinceMs && p.firstMs < untilMs);

  // 퍼널: 그 단계까지 온 사람(누적)
  const reached = JOURNEY_STAGES.map(() => 0);
  for (const p of list) for (let i = 0; i <= p.stageIdx; i += 1) reached[i] += 1;
  const total = reached[0] || 0;
  const funnel = JOURNEY_STAGES.map((s, i) => {
    const prev = i === 0 ? reached[0] : reached[i - 1];
    const stoppedHere = list.filter((p) => p.stageIdx === i).length;
    return {
      key: s.key,
      label: s.label,
      reached: reached[i],
      ofTotal: total ? reached[i] / total : 0,
      fromPrev: prev ? reached[i] / prev : 0,
      lostFromPrev: i === 0 ? 0 : prev - reached[i],
      stoppedHere,
      nextStepLabel: NEXT_STEP_LABEL[s.key],
    };
  });

  // 가장 많이 빠지는 구간 (결제 구간은 따로 본다)
  let worst = null;
  for (let i = 1; i < funnel.length - 1; i += 1) {
    const f = funnel[i];
    if (!worst || f.lostFromPrev > worst.lost) {
      worst = { from: funnel[i - 1].label, to: f.label, lost: f.lostFromPrev, rate: 1 - f.fromPrev };
    }
  }

  // 실패 이유
  const loginReasons = new Map();
  const fetchReasons = new Map();
  for (const p of list) {
    for (const t of p.timeline) {
      if (t.event === 'login_fail') bump(loginReasons, normalizeReason(t.detail)).lastAt = Math.max(t.ms, 0);
      if (t.event === 'fetch_fail') bump(fetchReasons, normalizeReason(t.detail)).lastAt = Math.max(t.ms, 0);
    }
  }
  const topReasons = (m) =>
    [...m.values()].sort((a, b) => b.count - a.count).slice(0, 8);

  // 로그인 방법별
  const providers = {};
  for (const p of list) {
    if (p.stageIdx < STAGE_INDEX.login_click) continue;
    const u = p.userId ? userById.get(p.userId) : null;
    const prov = u?.auth_provider || p.provider || 'unknown';
    const row = providers[prov] || { provider: prov, label: PROVIDER_LABEL[prov] || '모름', tried: 0, success: 0 };
    row.tried += 1;
    if (p.stageIdx >= STAGE_INDEX.login) row.success += 1;
    providers[prov] = row;
  }

  // 날짜별 (한국 날짜)
  const trendDays = Math.min(days || 30, 60);
  const daily = new Map();
  for (let i = trendDays - 1; i >= 0; i -= 1) {
    const day = kstDay(endMs - i * 86400000);
    daily.set(day, { day, newPeople: 0, loggedIn: 0, generated: 0 });
  }
  for (const p of list) {
    const d = daily.get(kstDay(p.firstMs));
    if (d) {
      d.newPeople += 1;
      if (p.stageIdx >= STAGE_INDEX.login) d.loggedIn += 1;
      if (p.stageIdx >= STAGE_INDEX.generate) d.generated += 1;
    }
  }

  const rows = list
    .map((p) => {
      const u = p.userId ? userById.get(p.userId) : null;
      const stage = JOURNEY_STAGES[p.stageIdx];
      p.timeline.sort((a, b) => (a.ms || 0) - (b.ms || 0));
      return {
        key: p.key,
        userId: p.userId,
        name: u ? u.display_name || u.email : null,
        email: u?.email || null,
        installShort: [...p.installIds][0] ? [...p.installIds][0].slice(0, 8) : null,
        installCount: p.installIds.size,
        noInstallRecord: p.installIds.size === 0,
        provider: u?.auth_provider || p.provider || null,
        providerLabel: PROVIDER_LABEL[u?.auth_provider || p.provider] || null,
        version: p.version,
        firstAt: Number.isFinite(p.firstMs) ? new Date(p.firstMs).toISOString() : null,
        lastAt: p.lastMs ? new Date(p.lastMs).toISOString() : null,
        idleDays: p.lastMs ? Math.floor((now - p.lastMs) / 86400000) : null,
        stageKey: stage.key,
        stageLabel: stage.label,
        stageIdx: p.stageIdx,
        stuckLabel: NEXT_STEP_LABEL[stage.key],
        loginFails: p.loginFails,
        fetchFails: p.fetchFails,
        lastFail: p.lastFail
          ? { stage: p.lastFail.stage, reason: String(p.lastFail.reason || '').slice(0, 160) }
          : null,
        generated: p.generated,
        paidTotal: p.paidTotal,
        autoTone: p.autoTone,
        timeline: p.timeline.slice(-40).map(({ ms, ...rest }) => rest),
      };
    })
    .sort((a, b) => String(b.lastAt || '').localeCompare(String(a.lastAt || '')));

  return {
    days: days || null,
    ago: days ? ago : 0,
    generatedAt: new Date(now).toISOString(),
    total,
    stages: JOURNEY_STAGES,
    funnel,
    worst,
    welcome: {
      viewed: list.filter((p) => p.welcomeViewed).length,
      started: list.filter((p) => p.welcomeStarted).length,
      openedAfterView: list.filter((p) => p.welcomeViewed && p.stageIdx >= STAGE_INDEX.open).length,
    },
    providers: Object.values(providers).sort((a, b) => b.tried - a.tried),
    reasons: { login: topReasons(loginReasons), fetch: topReasons(fetchReasons) },
    daily: [...daily.values()],
    people: rows,
  };
}

/** 한국 시간 '오늘' 0시~내일 0시를 SQLite UTC 문자열로 */
export function kstTodayRange(now = Date.now()) {
  const day = kstDay(now);
  const startMs = Date.parse(`${day}T00:00:00+09:00`);
  const toSql = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
  return { day, start: toSql(startMs), end: toSql(startMs + 86400000) };
}

/**
 * 오늘(한국 시간) 설치한 사람 · 확장을 삭제한 사람 (now에 지난 시각을 주면 그날)
 * - 설치: 'install' 이벤트, 또는 오늘 처음 본 설치 ID(옛 버전은 install 이벤트가 없음)
 * - 삭제: 'uninstall' 이벤트 (크롬이 삭제할 때 여는 주소로 기록)
 */
export function buildTodayInstalls({ now = Date.now() } = {}) {
  const db = getDb();
  const { day, start, end } = kstTodayRange(now);
  const rowsFor = (sql) =>
    db
      .prepare(sql)
      .all(start, end)
      .filter((r) => !isOwnerInstall(r.install_id) && !isOwnerUser(r.user_id))
      .map((r) => ({
        installId: r.install_id,
        installShort: String(r.install_id || '').slice(0, 8),
        loggedIn: !!r.user_id,
        email: r.email || null,
        displayName: r.display_name || null,
        version: r.extension_version || null,
        at: r.at,
      }));

  const installs = rowsFor(
    `SELECT i.install_id, i.user_id, i.extension_version, u.email, u.display_name,
            COALESCE(
              (SELECT MIN(e.created_at) FROM analytics_events e WHERE e.install_id = i.install_id AND e.event = 'install'),
              i.first_seen_at
            ) AS at
     FROM analytics_installs i
     LEFT JOIN users u ON u.id = i.user_id
     WHERE at >= ? AND at < ?
     ORDER BY at DESC`
  );
  const uninstalls = rowsFor(
    `SELECT i.install_id, i.user_id, i.extension_version, u.email, u.display_name, MAX(e.created_at) AS at
     FROM analytics_events e
     JOIN analytics_installs i ON i.install_id = e.install_id
     LEFT JOIN users u ON u.id = i.user_id
     WHERE e.event = 'uninstall' AND e.created_at >= ? AND e.created_at < ?
     GROUP BY i.install_id
     ORDER BY at DESC`
  );
  return { day, installs, uninstalls };
}
