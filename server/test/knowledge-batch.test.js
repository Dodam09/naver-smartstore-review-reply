import test from 'node:test';
import assert from 'node:assert/strict';
import { knowledgeDraftCharge, chunkPairs, mergeKnowledgeDrafts } from '../knowledge-batch.js';

test('knowledge-batch: first 30 free, then 1 per 30', () => {
  assert.equal(knowledgeDraftCharge(2), 0);
  assert.equal(knowledgeDraftCharge(30), 0);
  assert.equal(knowledgeDraftCharge(31), 1);
  assert.equal(knowledgeDraftCharge(60), 1);
  assert.equal(knowledgeDraftCharge(61), 2);
  assert.equal(knowledgeDraftCharge(200), 6);
});

test('knowledge-batch: chunks of 30', () => {
  const pairs = Array.from({ length: 65 }, (_, i) => i);
  assert.deepEqual(chunkPairs(pairs).map((c) => c.length), [30, 30, 5]);
});

test('knowledge-batch: merge dedupes lines and joins same product', () => {
  const a = {
    policies: { shipping: '오후 2시 전 당일 출고', refund: '', confidence: 'low' },
    products: [{ productNo: '1', productName: '유산균', specs: '30포', confidence: 'low' }],
    warnings: ['w1'],
  };
  const b = {
    policies: { shipping: '오후 2시 전  당일 출고\n제주 추가 3,000원', refund: '3일 안에 환불', confidence: 'high' },
    products: [
      { productNo: '1', productName: '', specs: '30포\n1일 1포', confidence: 'medium' },
      { productNo: '', productName: '간식', usage: '하루 2개' },
    ],
    warnings: ['w1', 'w2'],
  };
  const m = mergeKnowledgeDrafts([a, b]);
  assert.equal(m.policies.shipping, '오후 2시 전 당일 출고\n제주 추가 3,000원');
  assert.equal(m.policies.refund, '3일 안에 환불');
  assert.equal(m.policies.confidence, 'high');
  assert.equal(m.products.length, 2);
  assert.equal(m.products[0].specs, '30포\n1일 1포');
  assert.equal(m.products[0].productName, '유산균');
  assert.equal(m.products[0].confidence, 'medium');
  assert.deepEqual(m.warnings, ['w1', 'w2']);
  assert.equal(m.parseFailed, false);
});
