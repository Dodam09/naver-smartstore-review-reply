import test from 'node:test';
import assert from 'node:assert/strict';
import { filterDatedPolicyLines, parseDatedLine, lineStatus, kstToday } from '../policy-dates.js';

test('policy-dates: parse tag with both, one or no date', () => {
  assert.deepEqual(parseDatedLine('[2026-12-24~2026-12-31] 연휴 배송 없음'), { from: '2026-12-24', to: '2026-12-31', text: '연휴 배송 없음' });
  assert.deepEqual(parseDatedLine('[~2026-12-31] 마감'), { from: '', to: '2026-12-31', text: '마감' });
  assert.deepEqual(parseDatedLine('기본 배송비 3,000원'), { from: '', to: '', text: '기본 배송비 3,000원' });
});

test('policy-dates: status by KST day, inclusive ends', () => {
  assert.equal(lineStatus({ from: '2026-12-24', to: '2026-12-31' }, '2026-12-24'), 'active');
  assert.equal(lineStatus({ from: '2026-12-24', to: '2026-12-31' }, '2026-12-31'), 'active');
  assert.equal(lineStatus({ from: '2026-12-24', to: '' }, '2026-12-23'), 'upcoming');
  assert.equal(lineStatus({ from: '', to: '2026-12-31' }, '2027-01-01'), 'ended');
  // 2026-12-23 16:00 UTC = 2026-12-24 01:00 KST
  assert.equal(kstToday(new Date('2026-12-23T16:00:00Z')), '2026-12-24');
});

test('policy-dates: only today lines reach the reply, tags removed', () => {
  const policies = {
    shipping: ['기본 배송비 3,000원', '[2026-12-24~2026-12-31] 연휴 기간 배송 없음', '[~2026-12-01] 지난 행사 무료배송', '[2027-01-02~] 새해 배송비 인상'].join('\n'),
    refund: '',
    storeId: 'x',
  };
  const out = filterDatedPolicyLines(policies, new Date('2026-12-25T03:00:00Z'));
  assert.equal(out.shipping, '기본 배송비 3,000원\n연휴 기간 배송 없음');
  assert.equal(out.storeId, 'x');
  assert.equal(policies.shipping.includes('[2026-12-24'), true);
  assert.equal(filterDatedPolicyLines(null), null);
});

test('policy-dates: product lines filtered by today', async () => {
  const { filterDatedProductLines } = await import('../policy-dates.js');
  const item = { productNo: '1', productName: '[2020-01-01~2020-01-02] 이름은 그대로', cautions: '늘 주의\n[~2026-12-01] 지난 안내', extra: null };
  const out = filterDatedProductLines(item, new Date('2026-12-25T03:00:00Z'));
  assert.equal(out.cautions, '늘 주의');
  assert.equal(out.productName, item.productName);
  assert.equal(out.extra, null);
  assert.equal(filterDatedProductLines(null), null);
});
