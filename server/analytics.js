import {
  getAnalyticsFunnel,
  getDb,
  insertAnalyticsEvent,
  linkAnalyticsInstallUser,
  upsertAnalyticsInstall,
} from './db.js';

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

export function getFunnelSummary() {
  return getAnalyticsFunnel();
}
