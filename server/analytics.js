import fs from 'node:fs';
import path from 'node:path';
import {
  getAnalyticsFunnel,
  getDb,
  insertAnalyticsEvent,
  linkAnalyticsInstallUser,
  upsertAnalyticsInstall,
} from './db.js';
import { addOwners, dataDir as ownerDataDir, isOwnerInstall, isOwnerUser, removeOwners } from './owner-filter.js';

const ALLOWED_EVENTS = new Set([
  'install',
  'open',
  'login_click',
  'login_success',
  'login_fail',
  'fetch_success',
  'fetch_fail',
  'generate_success',
  'auto_tone_success',
  'auto_tone_fail',
  'welcome_view',
  'welcome_start',
]);

export function recordAnalyticsEvent({ installId, event, userId = null, extensionVersion = null, meta = null }) {
  const ev = String(event || '').trim();
  if (!ALLOWED_EVENTS.has(ev)) {
    throw new Error('허용되지 않은 이벤트입니다.');
  }

  // 사장님 PC · 계정이면 기록하지 않고, 그 PC에 먼저 쌓인 기록(로그인 전)도 지운다
  const rawId = String(installId || '').trim();
  if (rawId) {
    const linked = getDb().prepare('SELECT user_id FROM analytics_installs WHERE install_id = ?').get(rawId);
    const owner = isOwnerInstall(rawId) || isOwnerUser(userId) || isOwnerUser(linked?.user_id);
    if (owner) {
      addOwners({ installIds: [rawId], userIds: [userId, linked?.user_id].filter(Boolean) });
      purgeInstallRecords(rawId);
      return { installId: rawId, event: ev, skipped: true };
    }
  }

  const install = upsertAnalyticsInstall(installId, {
    userId: userId || null,
    extensionVersion: extensionVersion || null,
  });
  if (!install) {
    throw new Error('installId가 올바르지 않습니다.');
  }

  if (userId) {
    linkAnalyticsInstallUser(install.install_id, userId);
  }

  insertAnalyticsEvent(install.install_id, ev, {
    userId: userId || install.user_id || null,
    meta,
  });

  return { installId: install.install_id, event: ev };
}

/**
 * 크롬이 확장을 삭제할 때 여는 주소로 들어온 '삭제' 기록.
 * 아는 설치 ID만 남기고(엉뚱한 ID로 줄이 늘지 않게), 같은 설치는 한 번만 남긴다.
 */
export function recordUninstall({ installId, extensionVersion = null }) {
  const id = String(installId || '').trim().slice(0, 128);
  if (!id) return { recorded: false };
  const db = getDb();
  const install = db.prepare('SELECT install_id, user_id FROM analytics_installs WHERE install_id = ?').get(id);
  if (!install) return { recorded: false };
  if (isOwnerInstall(id) || isOwnerUser(install.user_id)) return { recorded: false };
  const already = db
    .prepare(`SELECT 1 FROM analytics_events WHERE install_id = ? AND event = 'uninstall' LIMIT 1`)
    .get(id);
  if (already) return { recorded: false };
  const ver = extensionVersion ? String(extensionVersion).slice(0, 32) : null;
  insertAnalyticsEvent(id, 'uninstall', {
    userId: install.user_id || null,
    meta: ver ? { version: ver } : null,
  });
  return { recorded: true };
}

function purgeInstallRecords(installId) {
  const db = getDb();
  db.prepare('DELETE FROM analytics_events WHERE install_id = ?').run(installId);
  db.prepare('DELETE FROM analytics_installs WHERE install_id = ?').run(installId);
}

/**
 * 지금 계정 전부를 사장님 것으로 등록하고, 이력(analytics_installs · analytics_events)을
 * 백업 파일로 저장한 뒤 비운다. 계정 · 결제 · 답글 기록은 건드리지 않는다.
 */
export function backupAndResetAnalytics({ dataDir = ownerDataDir(), now = new Date() } = {}) {
  const db = getDb();
  const userIds = db.prepare('SELECT id FROM users').all().map((r) => r.id);
  const installs = db.prepare('SELECT * FROM analytics_installs').all();
  const events = db.prepare('SELECT * FROM analytics_events ORDER BY id ASC').all();
  const ownerUserSet = new Set(userIds);
  const ownerInstallIds = installs.filter((i) => i.user_id && ownerUserSet.has(i.user_id)).map((i) => i.install_id);

  const stamp = now.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const dir = path.join(dataDir, 'backups');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `analytics-${stamp}.json`);
  fs.writeFileSync(file, JSON.stringify({ savedAt: now.toISOString(), installs, events }));

  addOwners({ userIds, installIds: ownerInstallIds });
  db.transaction(() => {
    db.prepare('DELETE FROM analytics_events').run();
    db.prepare('DELETE FROM analytics_installs').run();
  })();

  return {
    backupFile: path.basename(file),
    installs: installs.length,
    events: events.length,
    ownerUsers: userIds.length,
    ownerInstalls: ownerInstallIds.length,
  };
}

export function getFunnelSummary() {
  return getAnalyticsFunnel();
}

/**
 * 관리자 화면에서 한 사람을 「내 기록」으로 표시하거나 되돌린다.
 * 계정이면 그 계정으로 로그인한 PC까지 함께 묶는다. 기록은 지우지 않고 숨기기만 한다.
 */
export function setOwnerMark({ userId = null, installId = null, on = true } = {}) {
  const uid = Number(userId) || null;
  const iid = String(installId || '').trim() || null;
  if (!uid && !iid) throw new Error('계정 또는 설치 ID가 필요합니다.');
  const db = getDb();
  const installIds = new Set(iid ? [iid] : []);
  const userIds = new Set(uid ? [uid] : []);
  if (uid) {
    for (const r of db.prepare('SELECT install_id FROM analytics_installs WHERE user_id = ?').all(uid)) installIds.add(r.install_id);
  }
  if (iid) {
    const r = db.prepare('SELECT user_id FROM analytics_installs WHERE install_id = ?').get(iid);
    if (r?.user_id) userIds.add(Number(r.user_id));
  }
  const args = { userIds: [...userIds], installIds: [...installIds] };
  if (on) addOwners(args);
  else removeOwners(args);
  return { on: !!on, users: args.userIds.length, installs: args.installIds.length };
}
