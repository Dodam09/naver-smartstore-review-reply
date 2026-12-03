/**
 * 이메일 로그인·가입 시도 횟수 제한 (서버 메모리, 재시작하면 초기화).
 * - 같은 이메일로 비밀번호를 연속으로 틀리면 잠깐 막는다 (계정 보호).
 * - 같은 접속 주소에서 너무 많이 시도하면 잠깐 막는다 (대량 시도 방지).
 */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS_PER_EMAIL = 5;
const MAX_TRIES_PER_IP = 30;
const MAX_REGISTER_PER_IP = 5;

const buckets = new Map();

function hit(key, now) {
  const entry = buckets.get(key);
  if (!entry || now - entry.start >= WINDOW_MS) {
    const fresh = { start: now, count: 1 };
    buckets.set(key, fresh);
    return fresh;
  }
  entry.count += 1;
  return entry;
}

function peek(key, now) {
  const entry = buckets.get(key);
  if (!entry || now - entry.start >= WINDOW_MS) return null;
  return entry;
}

function retryMinutes(entry, now) {
  return Math.max(1, Math.ceil((entry.start + WINDOW_MS - now) / 60000));
}

function sweep(now) {
  if (buckets.size < 5000) return;
  for (const [key, entry] of buckets) {
    if (now - entry.start >= WINDOW_MS) buckets.delete(key);
  }
}

export function clientIp(req) {
  const forwarded = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || req.socket?.remoteAddress || 'unknown';
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase().slice(0, 254);
}

function blocked(entry, now) {
  return {
    ok: false,
    error: `로그인 시도가 너무 많습니다. ${retryMinutes(entry, now)}분 뒤에 다시 해 주세요.`,
  };
}

/** 로그인 전에 부른다. 막혀 있으면 { ok:false, error } */
export function checkLoginAllowed(req, email, now = Date.now()) {
  sweep(now);
  const ipEntry = hit(`login-ip:${clientIp(req)}`, now);
  if (ipEntry.count > MAX_TRIES_PER_IP) return blocked(ipEntry, now);
  const mail = normalizeEmail(email);
  const failEntry = mail ? peek(`login-fail:${mail}`, now) : null;
  if (failEntry && failEntry.count >= MAX_FAILS_PER_EMAIL) return blocked(failEntry, now);
  return { ok: true };
}

export function recordLoginFailure(email, now = Date.now()) {
  const mail = normalizeEmail(email);
  if (mail) hit(`login-fail:${mail}`, now);
}

export function recordLoginSuccess(email) {
  buckets.delete(`login-fail:${normalizeEmail(email)}`);
}

export function checkRegisterAllowed(req, now = Date.now()) {
  sweep(now);
  const entry = hit(`register-ip:${clientIp(req)}`, now);
  if (entry.count > MAX_REGISTER_PER_IP) {
    return {
      ok: false,
      error: `가입 시도가 너무 많습니다. ${retryMinutes(entry, now)}분 뒤에 다시 해 주세요.`,
    };
  }
  return { ok: true };
}

export function resetLoginLimitsForTests() {
  buckets.clear();
}
