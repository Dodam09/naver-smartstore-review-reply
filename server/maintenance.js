/**
 * 점검 모드 — 켜져 있으면 AI 기능(답글 생성·말투 분석·지식 초안)을 막고,
 * 확장은 켜질 때 /api/maintenance 를 보고 화면 전체에 점검 안내를 띄운다.
 *
 * 설정은 관리자 화면에서 한다(DATA_DIR/maintenance.json 에 저장, 시작·종료 시각 예약 가능).
 * Railway 환경변수 MAINTENANCE_MESSAGE 가 있으면 그것이 우선이며 시각과 상관없이 바로 점검이다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_MESSAGE = 'AI 답글 생성 점검 중입니다.';
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

function settingsPath() {
  const dir = process.env.DATA_DIR || path.join(__dirname, 'data');
  return path.join(dir, 'maintenance.json');
}

function toIsoOrNull(value) {
  if (value == null || value === '') return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) throw new Error('시각 형식이 올바르지 않습니다.');
  return d.toISOString();
}

export function readMaintenanceSettings() {
  try {
    const raw = JSON.parse(fs.readFileSync(settingsPath(), 'utf8'));
    return {
      enabled: raw.enabled === true,
      message: String(raw.message || '').trim(),
      startAt: raw.startAt || null,
      endAt: raw.endAt || null,
      updatedAt: raw.updatedAt || null,
    };
  } catch {
    return { enabled: false, message: '', startAt: null, endAt: null, updatedAt: null };
  }
}

export function saveMaintenanceSettings(input = {}) {
  // 켜면서 시작을 비우면 지금 시각을 시작으로 적는다(안내 화면에 시작 시각이 보이도록).
  const startAt = toIsoOrNull(input.startAt) || (input.enabled === true ? new Date().toISOString() : null);
  const endAt = toIsoOrNull(input.endAt);
  if (startAt && endAt && Date.parse(endAt) <= Date.parse(startAt)) {
    throw new Error('끝나는 시각은 시작 시각보다 뒤여야 합니다.');
  }
  const settings = {
    enabled: input.enabled === true,
    message: String(input.message || '').trim().slice(0, 500),
    startAt,
    endAt,
    updatedAt: new Date().toISOString(),
  };
  const file = settingsPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(settings, null, 2));
  fs.renameSync(tmp, file);
  return settings;
}

function formatKst(iso) {
  const d = new Date(Date.parse(iso) + 9 * 3600 * 1000);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일(${WEEKDAYS[d.getUTCDay()]}) ${hh}:${mm}`;
}

function periodText(startAt, endAt) {
  if (!startAt && !endAt) return '';
  if (startAt && endAt) return `점검 기간: ${formatKst(startAt)} ~ ${formatKst(endAt)}`;
  if (endAt) return `점검 기간: ~ ${formatKst(endAt)}`;
  return `점검 시작: ${formatKst(startAt)}`;
}

/** 지금 점검 중인지와 보여 줄 글. status: off | scheduled | active | ended */
export function getMaintenanceState(now = Date.now()) {
  const envMessage = String(process.env.MAINTENANCE_MESSAGE || '').trim();
  if (envMessage) {
    return { active: true, status: 'active', source: 'env', message: envMessage, notice: envMessage, startAt: null, endAt: null };
  }
  const s = readMaintenanceSettings();
  const notice = s.message || DEFAULT_MESSAGE;
  const base = { source: 'admin', notice, startAt: s.startAt, endAt: s.endAt };
  const text = [notice, periodText(s.startAt, s.endAt)].filter(Boolean).join('\n');
  if (!s.enabled) return { ...base, active: false, status: 'off', message: '' };
  if (s.endAt && now >= Date.parse(s.endAt)) return { ...base, active: false, status: 'ended', message: '' };
  if (s.startAt && now < Date.parse(s.startAt)) return { ...base, active: false, status: 'scheduled', message: text };
  return { ...base, active: true, status: 'active', message: text };
}

export function getMaintenanceMessage() {
  const state = getMaintenanceState();
  return state.active ? state.message : '';
}

export function maintenanceGate(_req, res, next) {
  const message = getMaintenanceMessage();
  if (!message) {
    next();
    return;
  }
  res.status(503).json({ ok: false, error: message, code: 'MAINTENANCE', retryable: false });
}
