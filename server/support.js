/**
 * 문의 게시판 (글쓴이 본인과 사장님만 본다). 한 문의 안에서 채팅처럼 계속 주고받는다.
 * DB 구조를 바꾸지 않고 서버 폴더의 support.jsonl 에 한 줄씩, 사진은 support-images 폴더에 둔다.
 * 줄 종류: post(새 문의) · followup(손님이 이어 쓴 글) · reply(사장님 답)
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { dataDir } from './owner-filter.js';

const MAX_TEXT = 2000;
export const MAX_IMAGES_PER_MESSAGE = 3;
const DAY_MS = 86400000;
/** 한 계정이 24시간에 보낼 수 있는 양 */
const MAX_MESSAGES_PER_DAY = 50;
const MAX_IMAGES_PER_DAY = 30;
/** 사진 이름: <손님 계정>-<무작위>.jpg → 이름만으로 주인을 안다. 사장님이 넣은 것은 가운데 admin- */
const IMAGE_ID = /^(\d+)-(?:admin-)?[0-9a-f-]{36}$/;

const filePath = () => path.join(dataDir(), 'support.jsonl');
const imageDir = () => path.join(dataDir(), 'support-images');
const imagePath = (id) => path.join(imageDir(), `${id}.jpg`);

function append(row) {
  fs.mkdirSync(dataDir(), { recursive: true });
  fs.appendFileSync(filePath(), `${JSON.stringify(row)}\n`);
}

function cleanText(text, { allowEmpty = false } = {}) {
  const t = String(text || '').trim();
  if (!t && !allowEmpty) throw new Error('내용을 적어 주세요.');
  if (t.length > MAX_TEXT) throw new Error(`${MAX_TEXT}자까지 적을 수 있습니다.`);
  return t;
}

/** 그 손님의 문의에 올라온 사진만 쓸 수 있다 */
function cleanImages(images, uid) {
  const ids = Array.isArray(images) ? [...new Set(images.map(String))] : [];
  if (ids.length > MAX_IMAGES_PER_MESSAGE) throw new Error(`사진은 한 번에 ${MAX_IMAGES_PER_MESSAGE}장까지 됩니다.`);
  if (!ids.every((i) => canReadSupportImage(i, uid))) throw new Error('사진을 다시 올려 주세요.');
  return ids;
}

function findPost(id) {
  const post = listSupportPosts().find((p) => p.id === id);
  if (!post) throw new Error('문의를 찾을 수 없습니다.');
  return post;
}

/** 문의 목록 (최근에 말이 오간 것 먼저). 안의 글은 오래된 것부터 */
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
      posts.set(row.id, { id: row.id, userId: row.userId, version: '', messages: [] });
    }
    const post = posts.get(row.id);
    if (!post) continue;
    if (row.version) post.version = row.version;
    post.messages.push({ from: row.type === 'reply' ? 'admin' : 'user', text: row.text, images: row.images || [], at: row.at });
  }
  const list = [...posts.values()]
    .map((p) => ({ ...p, at: p.messages.at(-1).at, waiting: p.messages.at(-1).from === 'user' }))
    .sort((a, b) => b.at.localeCompare(a.at));
  return userId == null ? list : list.filter((p) => p.userId === Number(userId));
}

/** 손님이 쓴다. id가 있으면 그 문의에 이어 쓰고, 없으면 새 문의 */
export function addSupportMessage({ userId, id = null, text, images = [], version = '', now = new Date() }) {
  const uid = Number(userId);
  if (!uid) throw new Error('로그인이 필요합니다.');
  const imageIds = cleanImages(images, uid);
  const body = cleanText(text, { allowEmpty: imageIds.length > 0 });

  const mine = listSupportPosts({ userId: uid });
  if (id && !mine.some((p) => p.id === id)) throw new Error('문의를 찾을 수 없습니다.');
  const since = now.getTime() - DAY_MS;
  const sent = mine.flatMap((p) => p.messages).filter((m) => m.from === 'user' && Date.parse(m.at) > since).length;
  if (sent >= MAX_MESSAGES_PER_DAY) throw new Error('오늘은 더 보낼 수 없습니다. 내일 다시 남겨 주세요.');

  append({
    type: id ? 'followup' : 'post',
    id: id || crypto.randomUUID(),
    userId: uid,
    text: body,
    images: imageIds,
    version: String(version || '').slice(0, 32),
    at: now.toISOString(),
  });
}

export function addSupportReply({ id, text, images = [], now = new Date() }) {
  const imageIds = cleanImages(images, findPost(id).userId);
  const body = cleanText(text, { allowEmpty: imageIds.length > 0 });
  append({ type: 'reply', id, text: body, images: imageIds, at: now.toISOString() });
}

function writeImage(prefix, data) {
  if (!Buffer.isBuffer(data) || data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff) {
    throw new Error('사진 파일이 아닙니다.');
  }
  const id = `${prefix}-${crypto.randomUUID()}`;
  fs.mkdirSync(imageDir(), { recursive: true });
  fs.writeFileSync(imagePath(id), data);
  return id;
}

/** 확장에서 줄여 보낸 JPEG 한 장을 저장하고 이름을 돌려준다 */
export function saveSupportImage({ userId, data, now = Date.now() }) {
  const uid = Number(userId);
  if (!uid) throw new Error('로그인이 필요합니다.');
  fs.mkdirSync(imageDir(), { recursive: true });
  const today = fs
    .readdirSync(imageDir())
    .filter((f) => f.startsWith(`${uid}-`) && !f.startsWith(`${uid}-admin-`) && fs.statSync(path.join(imageDir(), f)).mtimeMs > now - DAY_MS).length;
  if (today >= MAX_IMAGES_PER_DAY) throw new Error('오늘은 사진을 더 올릴 수 없습니다.');
  return writeImage(uid, data);
}

/** 사장님이 답에 넣는 사진. 그 문의를 쓴 손님이 볼 수 있게 손님 계정 이름으로 둔다 */
export function saveSupportReplyImage({ id, data }) {
  return writeImage(`${findPost(id).userId}-admin`, data);
}

/** userId를 주면 그 사람의 사진일 때만 */
export function canReadSupportImage(id, userId = null) {
  const m = IMAGE_ID.exec(String(id || ''));
  if (!m || (userId != null && Number(m[1]) !== Number(userId))) return false;
  return fs.existsSync(imagePath(id));
}

export function readSupportImage(id) {
  return fs.readFileSync(imagePath(id));
}
