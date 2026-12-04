import crypto from 'node:crypto';
import {
  createGoogleUser,
  createKakaoUser,
  createNaverUser,
  createSession,
  createUser,
  deleteSession,
  ensureUserDisplayName,
  findSession,
  findUserByEmail,
  findUserByGoogleId,
  findUserById,
  findUserByKakaoId,
  findUserByNaverId,
  setUserSubscriptionActive,
} from './db.js';
import { DEFAULT_PLAN_ID, getPlan, normalizePlanId } from './plans.js';
import { getSubscriptionSummary, isSubscriptionActive } from './subscription.js';
import { getUsageSummary } from './usage.js';

const SESSION_DAYS = Number(process.env.SESSION_DAYS || 30);
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, expectedHash] = String(stored || '').split(':');
  if (!salt || !expectedHash) return false;
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  if (hash.length !== expectedHash.length) return false;
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(expectedHash, 'hex'));
}

function createToken() {
  return crypto.randomBytes(32).toString('hex');
}

function sessionExpiryIso(days = SESSION_DAYS) {
  const expires = new Date();
  expires.setUTCDate(expires.getUTCDate() + days);
  return expires.toISOString().slice(0, 19).replace('T', ' ');
}

function sanitizeUser(user) {
  if (!user) return null;
  const subscription = getSubscriptionSummary(user);
  const plan = getPlan(user.plan_id);
  return {
    id: user.id,
    email: user.email,
    displayName: user.display_name || null,
    authProvider: user.auth_provider || 'email',
    planId: subscription.active ? user.plan_id : 'none',
    plan: subscription.active ? plan : getPlan('none'),
    subscription,
  };
}

function buildLoginResult(user) {
  const named = ensureUserDisplayName(user);
  const token = createToken();
  createSession(named.id, token, sessionExpiryIso());
  return {
    token,
    user: sanitizeUser(named),
    usage: getUsageSummary(named.id, named.plan_id, undefined, isSubscriptionActive(named)),
    subscription: getSubscriptionSummary(named),
  };
}

function isOAuthOnlyUser(user) {
  return String(user?.password_hash || '').startsWith('oauth:');
}

export function registerUser({ email, password, planId = DEFAULT_PLAN_ID }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const plainPassword = String(password || '');

  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    throw new Error('올바른 이메일을 입력해 주세요.');
  }
  if (plainPassword.length < PASSWORD_MIN_LENGTH) {
    throw new Error(`비밀번호는 ${PASSWORD_MIN_LENGTH}자 이상이어야 합니다.`);
  }
  if (plainPassword.length > PASSWORD_MAX_LENGTH) {
    throw new Error(`비밀번호는 ${PASSWORD_MAX_LENGTH}자 이하로 정해 주세요.`);
  }
  if (findUserByEmail(normalizedEmail)) {
    throw new Error('이미 가입된 이메일입니다.');
  }

  const user = createUser(normalizedEmail, hashPassword(plainPassword), normalizePlanId(planId));
  return sanitizeUser(user);
}

export function loginUser({ email, password }) {
  const user = findUserByEmail(email);
  if (!user) {
    throw new Error('이메일 또는 비밀번호가 올바르지 않습니다.');
  }
  if (isOAuthOnlyUser(user)) {
    const provider = { google: '구글', naver: '네이버' }[user.auth_provider] || '카카오';
    throw new Error(`${provider} 로그인으로 접속해 주세요.`);
  }
  if (String(password || '').length > PASSWORD_MAX_LENGTH || !verifyPassword(password, user.password_hash)) {
    throw new Error('이메일 또는 비밀번호가 올바르지 않습니다.');
  }

  return buildLoginResult(user);
}

export function loginWithKakao({ kakaoId, email }) {
  const normalizedKakaoId = String(kakaoId || '').trim();
  if (!normalizedKakaoId) {
    throw new Error('카카오 계정 정보가 올바르지 않습니다.');
  }

  let user = findUserByKakaoId(normalizedKakaoId);
  if (!user) {
    const preferredEmail = String(email || '').trim().toLowerCase();
    const fallbackEmail = `kakao_${normalizedKakaoId}@kakao.user`;
    let resolvedEmail = preferredEmail && preferredEmail.includes('@') ? preferredEmail : fallbackEmail;
    if (findUserByEmail(resolvedEmail)) {
      resolvedEmail = fallbackEmail;
    }
    if (findUserByEmail(resolvedEmail)) {
      throw new Error('이미 연결된 계정이 있습니다. 관리자에게 문의해 주세요.');
    }

    user = createKakaoUser({
      kakaoId: normalizedKakaoId,
      email: resolvedEmail,
      displayName: null,
    });
  }

  return buildLoginResult(user);
}

/**
 * 네이버 로그인. 네이버 고유 id로만 계정을 찾는다.
 * 같은 이메일의 기존 계정(카카오·이메일)과 자동으로 합치지 않는다(남의 계정 탈취 방지).
 */
export function loginWithNaver({ naverId, email }) {
  const normalizedNaverId = String(naverId || '').trim();
  if (!normalizedNaverId) {
    throw new Error('네이버 계정 정보가 올바르지 않습니다.');
  }

  let user = findUserByNaverId(normalizedNaverId);
  if (!user) {
    const preferredEmail = String(email || '').trim().toLowerCase();
    const safeId = normalizedNaverId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64);
    const fallbackEmail = `naver_${safeId}@naver.user`;
    let resolvedEmail = preferredEmail && preferredEmail.includes('@') ? preferredEmail : fallbackEmail;
    if (findUserByEmail(resolvedEmail)) {
      resolvedEmail = fallbackEmail;
    }
    if (findUserByEmail(resolvedEmail)) {
      throw new Error('이미 연결된 계정이 있습니다. 관리자에게 문의해 주세요.');
    }

    user = createNaverUser({
      naverId: normalizedNaverId,
      email: resolvedEmail,
      displayName: null,
    });
  }

  return buildLoginResult(user);
}

/**
 * 구글 로그인. 구글 고유 id(sub)로만 계정을 찾는다.
 * 같은 이메일의 기존 계정(카카오·네이버·이메일)과 자동으로 합치지 않는다(남의 계정 탈취 방지).
 * 이메일은 구글이 확인한(email_verified) 것만 쓴다.
 */
export function loginWithGoogle({ googleId, email, emailVerified }) {
  const normalizedGoogleId = String(googleId || '').trim();
  if (!normalizedGoogleId) {
    throw new Error('구글 계정 정보가 올바르지 않습니다.');
  }

  let user = findUserByGoogleId(normalizedGoogleId);
  if (!user) {
    const preferredEmail = emailVerified ? String(email || '').trim().toLowerCase() : '';
    const safeId = normalizedGoogleId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64);
    const fallbackEmail = `google_${safeId}@google.user`;
    let resolvedEmail = preferredEmail && preferredEmail.includes('@') ? preferredEmail : fallbackEmail;
    if (findUserByEmail(resolvedEmail)) {
      resolvedEmail = fallbackEmail;
    }
    if (findUserByEmail(resolvedEmail)) {
      throw new Error('이미 연결된 계정이 있습니다. 관리자에게 문의해 주세요.');
    }

    user = createGoogleUser({
      googleId: normalizedGoogleId,
      email: resolvedEmail,
      displayName: null,
    });
  }

  return buildLoginResult(user);
}

export function logoutUser(token) {
  if (token) deleteSession(token);
}

export function getAuthFromToken(token) {
  const session = findSession(token);
  if (!session) return null;
  const user = ensureUserDisplayName(findUserById(session.user_id));
  if (!user) return null;
  return {
    token,
    user: sanitizeUser(user),
    usage: getUsageSummary(user.id, user.plan_id, undefined, isSubscriptionActive(user)),
    subscription: getSubscriptionSummary(user),
  };
}

export function ensureAdminUser(email, password, planId = 'pro') {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const plainPassword = String(password || '');
  if (!normalizedEmail || plainPassword.length < PASSWORD_MIN_LENGTH) return null;

  const existing = findUserByEmail(normalizedEmail);
  if (existing) {
    setUserSubscriptionActive(existing.id, normalizePlanId(planId), 3650);
    return sanitizeUser(findUserById(existing.id));
  }

  const user = createUser(normalizedEmail, hashPassword(plainPassword), normalizePlanId(planId));
  setUserSubscriptionActive(user.id, normalizePlanId(planId), 3650);
  return sanitizeUser(findUserById(user.id));
}

/** 심사용 등 이메일/비밀번호 계정 보장 (구독은 건드리지 않음) */
export function ensurePasswordUser(email, password, planId = DEFAULT_PLAN_ID) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const plainPassword = String(password || '');
  if (!normalizedEmail || !normalizedEmail.includes('@')) return null;
  if (plainPassword.length < PASSWORD_MIN_LENGTH) return null;

  const existing = findUserByEmail(normalizedEmail);
  if (existing) {
    if (isOAuthOnlyUser(existing)) {
      console.warn(`[auth] skip ensurePasswordUser: ${normalizedEmail} is OAuth-only`);
      return null;
    }
    return sanitizeUser(existing);
  }

  const user = createUser(normalizedEmail, hashPassword(plainPassword), normalizePlanId(planId));
  return sanitizeUser(user);
}

export function parseBearerToken(headerValue) {
  const auth = String(headerValue || '');
  return auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
}
