/**
 * 소개 페이지(/) 방문 · 영상 · 버튼 숫자.
 * - 설치 기록(analytics_installs)에 섞으면 설치한 사람 수가 부풀어서, 날짜별 합계만 서버 폴더의 작은 파일에 따로 센다
 * - 누가 왔는지는 저장하지 않는다. 같은 브라우저의 하루 중복은 페이지가 거른다
 */
import fs from 'node:fs';
import path from 'node:path';
import { kstDay } from './journey.js';
import { dataDir } from './owner-filter.js';

export const LANDING_EVENTS = ['view', 'video_play', 'video_complete', 'trial_click', 'store_click'];
const KEEP_DAYS = 400;
const DAY_MS = 86400000;

function filePath() {
  return path.join(dataDir(), 'landing-stats.json');
}

function load() {
  try {
    const raw = JSON.parse(fs.readFileSync(filePath(), 'utf8'));
    if (raw && typeof raw.days === 'object' && raw.days) return raw.days;
  } catch (err) {
    // 파일이 있는데 못 읽으면 덮어써서 지우지 않는다
    if (err.code !== 'ENOENT') throw err;
  }
  return {};
}

export function recordLandingEvent(event, { now = Date.now() } = {}) {
  if (!LANDING_EVENTS.includes(event)) throw new Error('허용되지 않은 이벤트입니다.');
  const all = load();
  const oldest = kstDay(now - KEEP_DAYS * DAY_MS);
  const days = Object.fromEntries(Object.entries(all).filter(([day]) => day >= oldest));
  const today = kstDay(now);
  days[today] = { ...days[today], [event]: (Number(days[today]?.[event]) || 0) + 1 };
  fs.mkdirSync(dataDir(), { recursive: true });
  const tmp = `${filePath()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ days }));
  fs.renameSync(tmp, filePath());
}

/** @param {{ days?: number|null, ago?: number, now?: number }} options days: 최근 N일 (null/0 = 전체), ago: 며칠 전에서 끝낼지 */
export function getLandingReport({ days = 30, ago = 0, now = Date.now() } = {}) {
  const since = days ? kstDay(now - (ago + days - 1) * DAY_MS) : '';
  const until = days ? kstDay(now - ago * DAY_MS) : '9999';
  const totals = Object.fromEntries(LANDING_EVENTS.map((e) => [e, 0]));
  let all = {};
  try {
    all = load();
  } catch (err) {
    // 이 숫자를 못 읽어도 관리자 화면의 나머지는 보여야 한다
    console.warn('landing stats read failed:', err.message || err);
  }
  for (const [day, counts] of Object.entries(all)) {
    if (day < since || day > until) continue;
    for (const e of LANDING_EVENTS) totals[e] += Number(counts?.[e]) || 0;
  }
  return totals;
}
