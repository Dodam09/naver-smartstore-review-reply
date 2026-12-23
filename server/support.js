/**
 * 문의 게시판 (글쓴이 본인과 사장님만 본다).
 * DB 구조를 바꾸지 않고 서버 폴더의 support.jsonl 에 글과 답을 한 줄씩 쌓는다.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { dataDir } from './owner-filter.js';

const MAX_TEXT = 2000;
/** 한 계정이 하루(24시간)에 쓸 수 있는 글 수 */
const MAX_POSTS_PER_DAY = 10;

function filePath() {
  return path.join(dataDir(), 'support.jsonl');
}

function append(row) {
  fs.mkdirSync(dataDir(), { recursive: true });
  fs.appendFileSync(filePath(), `${JSON.stringify(row)}\n`);
}

function cleanText(text) {
  const t = String(text || '').trim();
  if (!t) throw new Error('내용을 적어 주세요.');
  if (t.length > MAX_TEXT) throw new Error(`${MAX_TEXT}자까지 적을 수 있습니다.`);
  return t;
}

/** 모든 글 (최근 글 먼저). 답은 오래된 것부터 */
export function listSupportPosts({ userId = null } = {}) {
  let raw = '';
  try {
    raw = fs.readFileSync(filePath(), 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  const posts = new Map();
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    let row;
    try {
      row = JSON.parse(line);
    } catch (_) {
      continue;
    }
    if (row.type === 'post') {
      posts.set(row.id, { id: row.id, userId: row.userId, text: row.text, version: row.version || '', at: row.at, replies: [] });
    } else if (row.type === 'reply') {
      posts.get(row.id)?.replies.push({ text: row.text, at: row.at });
    }
  }
  const list = [...posts.values()].reverse();
  return userId == null ? list : list.filter((p) => p.userId === Number(userId));
}

export function addSupportPost({ userId, text, version = '', now = new Date() }) {
  const uid = Number(userId);
  if (!uid) throw new Error('로그인이 필요합니다.');
  const body = cleanText(text);
  const since = now.getTime() - 86400000;
  if (listSupportPosts({ userId: uid }).filter((p) => Date.parse(p.at) > since).length >= MAX_POSTS_PER_DAY) {
    throw new Error('오늘은 문의를 더 남길 수 없습니다. 내일 다시 남겨 주세요.');
  }
  const id = crypto.randomUUID();
  append({ type: 'post', id, userId: uid, text: body, version: String(version || '').slice(0, 32), at: now.toISOString() });
  return id;
}

export function addSupportReply({ id, text, now = new Date() }) {
  const body = cleanText(text);
  if (!listSupportPosts().some((p) => p.id === id)) throw new Error('문의를 찾을 수 없습니다.');
  append({ type: 'reply', id, text: body, at: now.toISOString() });
}
