/**
 * 써 본 사람의 의견 받기.
 * DB 구조를 바꾸지 않고 서버 폴더의 feedback.jsonl 에 한 줄씩 쌓는다.
 * 평가를 누른 순간 한 줄, 자세히 적으면 같은 계정으로 한 줄 더 → 읽을 때 하나로 합친다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { dataDir } from './owner-filter.js';

export const FEEDBACK_RATINGS = ['good', 'soso', 'bad'];
const MAX_TEXT = 1000;
/** 한 계정이 남길 수 있는 줄 수 (장난 · 반복 전송 막기) */
const MAX_LINES_PER_USER = 20;

function filePath() {
  return path.join(dataDir(), 'feedback.jsonl');
}

function readLines() {
  let raw = '';
  try {
    raw = fs.readFileSync(filePath(), 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  const rows = [];
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    try {
      rows.push(JSON.parse(line));
    } catch (_) {}
  }
  return rows;
}

export function saveFeedback({ userId, rating, text = '', version = '', now = new Date() }) {
  const uid = Number(userId);
  if (!uid) throw new Error('로그인이 필요합니다.');
  if (!FEEDBACK_RATINGS.includes(rating)) throw new Error('평가 값이 올바르지 않습니다.');
  if (readLines().filter((r) => r.userId === uid).length >= MAX_LINES_PER_USER) {
    throw new Error('의견을 너무 많이 보냈습니다.');
  }
  const row = {
    userId: uid,
    rating,
    text: String(text || '').trim().slice(0, MAX_TEXT),
    version: String(version || '').slice(0, 32),
    at: now.toISOString(),
  };
  fs.mkdirSync(dataDir(), { recursive: true });
  fs.appendFileSync(filePath(), `${JSON.stringify(row)}\n`);
  return row;
}

/** 계정마다 하나로 합친 목록 (최근 것 먼저). 평가는 마지막 것, 글은 모두 남긴다 */
export function listFeedback() {
  const byUser = new Map();
  for (const r of readLines()) {
    const cur = byUser.get(r.userId) || { userId: r.userId, texts: [] };
    cur.rating = r.rating;
    cur.version = r.version;
    cur.at = r.at;
    if (r.text && !cur.texts.includes(r.text)) cur.texts.push(r.text);
    byUser.set(r.userId, cur);
  }
  return [...byUser.values()].sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
