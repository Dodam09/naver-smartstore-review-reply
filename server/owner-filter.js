/**
 * 사장님(운영자) 기록 거르기
 * - 사장님 계정(userIds)과 사장님 PC(installIds)를 서버 폴더의 작은 파일에 둔다 (DB 구조 변경 없음)
 * - 사장님 계정으로 한 번 로그인한 PC → 사장님 PC, 사장님 PC에서 로그인한 계정 → 사장님 계정 (서로 번진다)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function dataDir() {
  return process.env.DATA_DIR || path.join(__dirname, 'data');
}
function filePath() {
  return path.join(dataDir(), 'owner-filter.json');
}

let cache = null;
let cachePath = '';

function load() {
  const p = filePath();
  if (cache && cachePath === p) return cache;
  let raw = {};
  try {
    raw = JSON.parse(fs.readFileSync(p, 'utf8')) || {};
  } catch (_) {}
  cache = {
    userIds: new Set((raw.userIds || []).map(Number).filter(Boolean)),
    installIds: new Set((raw.installIds || []).map(String).filter(Boolean)),
  };
  cachePath = p;
  return cache;
}

function save() {
  const c = load();
  fs.mkdirSync(dataDir(), { recursive: true });
  const tmp = `${filePath()}.tmp`;
  fs.writeFileSync(
    tmp,
    JSON.stringify({ userIds: [...c.userIds], installIds: [...c.installIds], updatedAt: new Date().toISOString() }, null, 2)
  );
  fs.renameSync(tmp, filePath());
}

export function isOwnerUser(userId) {
  const id = Number(userId);
  return !!id && load().userIds.has(id);
}

export function isOwnerInstall(installId) {
  const id = String(installId || '').trim();
  return !!id && load().installIds.has(id);
}

/** 사장님 계정 · PC 추가. 새로 늘었으면 true */
export function addOwners({ userIds = [], installIds = [] } = {}) {
  const c = load();
  const before = c.userIds.size + c.installIds.size;
  for (const u of userIds) if (Number(u)) c.userIds.add(Number(u));
  for (const i of installIds) if (String(i || '').trim()) c.installIds.add(String(i).trim());
  const changed = c.userIds.size + c.installIds.size !== before;
  if (changed) save();
  return changed;
}

/** 사장님 계정 · PC 빼기(다시 손님으로). 줄었으면 true */
export function removeOwners({ userIds = [], installIds = [] } = {}) {
  const c = load();
  const before = c.userIds.size + c.installIds.size;
  for (const u of userIds) c.userIds.delete(Number(u));
  for (const i of installIds) c.installIds.delete(String(i || '').trim());
  const changed = c.userIds.size + c.installIds.size !== before;
  if (changed) save();
  return changed;
}

export function ownerUserIds() {
  return [...load().userIds];
}

export function ownerCounts() {
  const c = load();
  return { users: c.userIds.size, installs: c.installIds.size };
}

/** 테스트용: 캐시 비우기 */
export function resetOwnerCacheForTest() {
  cache = null;
  cachePath = '';
}
