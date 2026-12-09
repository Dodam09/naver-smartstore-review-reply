import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-maint-'));
delete process.env.MAINTENANCE_MESSAGE;
const { getMaintenanceState, saveMaintenanceSettings, readMaintenanceSettings } = await import('../maintenance.js');

const T = Date.parse('2026-12-09T01:00:00Z'); // 한국 10:00

test('설정이 없으면 꺼짐', () => {
  assert.equal(getMaintenanceState(T).active, false);
  assert.equal(getMaintenanceState(T).status, 'off');
});

test('예약 → 시작 → 종료가 시각대로 바뀐다', () => {
  saveMaintenanceSettings({
    enabled: true,
    message: '점검 중',
    startAt: '2026-12-09T02:00:00Z',
    endAt: '2026-12-10T01:00:00Z',
  });
  assert.equal(getMaintenanceState(T).status, 'scheduled');
  assert.equal(getMaintenanceState(T).active, false);
  const on = getMaintenanceState(Date.parse('2026-12-09T03:00:00Z'));
  assert.equal(on.active, true);
  assert.equal(on.notice, '점검 중');
  assert.match(on.message, /12월 9일\(수\) 11:00 ~ 12월 10일\(목\) 10:00/);
  assert.equal(getMaintenanceState(Date.parse('2026-12-10T01:00:00Z')).status, 'ended');
});

test('시작을 비우면 바로, 끄면 꺼진다', () => {
  const saved = saveMaintenanceSettings({ enabled: true, message: '', startAt: null, endAt: null });
  assert.ok(saved.startAt, '시작을 비우면 지금 시각이 들어간다');
  const on = getMaintenanceState(Date.now() + 1000);
  assert.equal(on.active, true);
  assert.equal(on.notice, 'AI 답글 생성 점검 중입니다.');
  saveMaintenanceSettings({ ...readMaintenanceSettings(), enabled: false });
  assert.equal(getMaintenanceState(Date.now()).active, false);
});

test('끝이 시작보다 앞이면 거절', () => {
  assert.throws(() => saveMaintenanceSettings({ enabled: true, startAt: '2026-12-10T00:00:00Z', endAt: '2026-12-09T00:00:00Z' }));
});

test('환경변수가 있으면 그것이 우선', () => {
  process.env.MAINTENANCE_MESSAGE = '변수 점검';
  try {
    const s = getMaintenanceState(T);
    assert.equal(s.active, true);
    assert.equal(s.source, 'env');
  } finally {
    delete process.env.MAINTENANCE_MESSAGE;
  }
});
