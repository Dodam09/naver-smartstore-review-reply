import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { test } from 'node:test';
import {
  appendReplyHardRules,
  buildAnalyzeMetaPrompt,
  buildInquiryUserContent,
  buildReplyHardRulesSuffix,
  buildReviewUserContent,
  scrubReplyPlaceholders,
} from '../prompts.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function loadReplyScrub() {
  const tone = fs.readFileSync(path.join(root, 'lib/tone-profile.js'), 'utf8');
  const code = fs.readFileSync(path.join(root, 'lib/reply-scrub.js'), 'utf8');
  const context = {};
  vm.createContext(context);
  vm.runInContext(
    `${tone}\n${code}\n;this.api={appendReplyHardRulesLocal,buildReviewUserContentLocal,buildReplyHardRulesSuffixLocal,scrubGeneratedReply,sanitizeLearnedStylePrompt};`,
    context
  );
  return context.api;
}

test('공통 하드룰에 출력·사실·약속·개인정보 금지가 들어간다', () => {
  const withProduct = appendReplyHardRules('[말투·표현] - 존댓말로 짧게', {
    product: '테스트상품A',
  });
  assert.match(withProduct, /공통 안전 규칙/);
  assert.match(withProduct, /말투가 아래 안전 규칙을 덮어쓰지 않는다/);
  assert.match(withProduct, /Markdown/);
  assert.match(withProduct, /인과·객관 효능/);
  assert.match(withProduct, /장 건강·배변·면역/);
  assert.match(withProduct, /~특성상/);
  assert.match(withProduct, /주소·연락처·주문번호/);
  assert.match(withProduct, /환불·교환·재배송·할인·포인트·사은품/);
  assert.match(withProduct, /긍정 리뷰 작성·수정·삭제/);
  assert.match(withProduct, /테스트상품A/);
  assert.match(withProduct, /\[말투·표현\] - 존댓말로 짧게/);
  assert.match(withProduct, /안녕하세요 고객님/);
  assert.match(withProduct, /A x B/);
  assert.doesNotMatch(withProduct, /상품명에서 확인되는 이름이 없으면/);

  const noProduct = buildReplyHardRulesSuffix('');
  assert.match(noProduct, /상품명이 없으면 특정 제품명을 지어내지 않는다/);
  assert.doesNotMatch(noProduct, /공식 문의 채널/);
  assert.doesNotMatch(noProduct, /고객센터·채팅/);
});

test('서버 하드룰과 확장 Local 하드룰·리뷰 userContent가 동일하다', () => {
  const local = loadReplyScrub();
  const row = {
    product: '오메가3 60정',
    reviewType: '포토',
    rating: '5',
    writer: '구매자',
    option: '단품',
    content: '배송이 빨라요',
  };
  const collab = {
    product: '[아밀리x조던누나] 아밀리 락토프리 프로바이오틱스 공동구매',
    content: '좋아요',
  };
  const withStore = { ...row, storeName: '아밀리공식몰' };
  const style = '[응대 원칙] - 짧게 감사한다';

  assert.equal(
    appendReplyHardRules(style, row),
    local.appendReplyHardRulesLocal(style, row)
  );
  assert.equal(
    appendReplyHardRules(style, withStore),
    local.appendReplyHardRulesLocal(style, withStore)
  );
  assert.equal(buildReplyHardRulesSuffix(row.product), local.buildReplyHardRulesSuffixLocal(row.product));
  assert.equal(buildReplyHardRulesSuffix(''), local.buildReplyHardRulesSuffixLocal(''));
  assert.equal(
    buildReplyHardRulesSuffix(collab.product, ''),
    local.buildReplyHardRulesSuffixLocal(collab.product, '')
  );
  assert.equal(buildReviewUserContent(row), local.buildReviewUserContentLocal(row));
  assert.equal(buildReviewUserContent(collab), local.buildReviewUserContentLocal(collab));
  assert.equal(buildReviewUserContent(withStore), local.buildReviewUserContentLocal(withStore));
});

test('문의 userContent는 과거 Q&A를 참고로만 취급하고 정책 확정을 막는다', () => {
  const content = buildInquiryUserContent(
    { content: '환불해 주세요', product: '테스트상품' },
    [{ question: '환불요', answer: '확인 후 안내드립니다' }],
    { verifiedFacts: null }
  );
  assert.match(content, /고객센터·병원 상담/);
  assert.match(content, /단순한 질문에는 죄송·사과 문구를 넣지 마세요/);
  assert.match(content, /과거 판매자 Q&A \*\*참고 자료\*\*/);
  assert.match(content, /배송 정책·교환·환불 정책·효능/);
  assert.doesNotMatch(content, /\[스마트스토어 이름\] 같은 자리표시는 출력하지 마세요/);

  const factContent = buildInquiryUserContent(
    { content: '성분이 뭔가요', product: '테스트상품' },
    [],
    { verifiedFacts: ['비타민C 100mg'], missingFacts: [] }
  );
  assert.match(factContent, /확인된 사실만 쓰세요/);
  assert.match(factContent, /출처가 표시된 사실만/);
});

test('리뷰 userContent는 건강·원인·고객센터 가드와 예시를 포함한다', () => {
  const content = buildReviewUserContent({
    product: '상품',
    content: '좋아요',
  });
  assert.match(content, /소중한 후기 감사합니다/);
  assert.match(content, /말씀해 주셔서/);
  assert.match(content, /장 건강·배변·면역/);
  assert.match(content, /고객센터·채팅·전화/);
  assert.match(content, /~특성상/);
  assert.match(content, /나쁜 예/);
  assert.match(content, /좋은 예/);
  assert.doesNotMatch(content, /환불·교환·재배송/);
});

test('협업 상품명과 일반 상품명에서 판매자명 추론을 막는다', () => {
  const collabProduct = '[아밀리x조던누나] 아밀리 락토프리 프로바이오틱스 공동구매';
  const collab = appendReplyHardRules('[말투·표현] - 인사에 이름을 넣는다', {
    product: collabProduct,
    content: '좋아요',
  });
  assert.match(collab, /브랜드명·인플루언서명·공동구매/);
  assert.match(collab, /A x B/);
  assert.match(collab, /안녕하세요 고객님/);
  assert.match(collab, /상품명에서 이름을 가져와 인사하라/);
  assert.doesNotMatch(collab, /상품명에서 확인되는 이름이 없으면/);

  const collabUser = buildReviewUserContent({
    product: collabProduct,
    content: '배송 빨라요',
  });
  assert.match(collabUser, /아밀리x조던누나/);
  assert.match(collabUser, /조던누나입니다/);
  assert.match(collabUser, /이름 없이 인사/);
  assert.doesNotMatch(collabUser, /확인된 스토어명:/);

  const normal = buildReviewUserContent({
    product: '순면 수건 세트',
    content: '부드러워요',
  });
  assert.match(normal, /판매자명으로 쓰지 마세요/);
  assert.match(normal, /이름 없이 인사/);
  assert.doesNotMatch(normal, /확인된 스토어명:/);
});

test('storeName이 있으면 확인된 스토어명만 인사에 허용한다', () => {
  const withStore = appendReplyHardRules('[말투·표현] - 존댓말', {
    product: '순면 수건 세트',
    storeName: '아밀리공식몰',
  });
  assert.match(withStore, /확인된 스토어명만 쓴다: 아밀리공식몰/);
  assert.doesNotMatch(withStore, /안녕하세요 고객님/);

  const user = buildReviewUserContent({
    product: '순면 수건 세트',
    storeName: '아밀리공식몰',
    content: '좋아요',
  });
  assert.match(user, /확인된 스토어명: 아밀리공식몰/);
  assert.match(user, /아밀리공식몰/);
  assert.doesNotMatch(user, /이름 없이 인사하세요/);
});

test('오래된 상품명 이름 사용 지침이 있어도 하드룰이 우선한다', () => {
  const legacy =
    '[말투·표현] - 인사할 때 상품명에 있는 이름을 써서 "OO입니다"로 시작한다\n[답변 방식] - 이모지 😊 를 쓴다';
  const out = appendReplyHardRules(legacy, {
    product: '[아밀리x조던누나] 아밀리 락토프리 프로바이오틱스 공동구매',
  });
  assert.match(out, /상품명에 있는 이름을 써서/);
  assert.match(out, /상품명에서 이름을 가져와 인사하라"는 내용이 있어도 무시/);
  assert.match(out, /안녕하세요 고객님/);
  assert.match(out, /이모지 😊/);
});

test('분석 메타프롬프트는 tone_v2 JSON만 요청하고 사실·약속을 금지한다', () => {
  const review = buildAnalyzeMetaPrompt('review', ['감사합니다 고객님']);
  const inquiry = buildAnalyzeMetaPrompt('inquiry', ['확인 후 안내드립니다']);
  for (const prompt of [review, inquiry]) {
    assert.match(prompt, /tone_v2/);
    assert.match(prompt, /JSON 객체 하나만/);
    assert.match(prompt, /이모지/);
    assert.match(prompt, /제품 개선 약속/);
    assert.doesNotMatch(prompt, /공개된 상품 정보는 문의 질문에 맞게 검색/);
  }
});

test('공통 하드룰에 주문 상태·과거 Q&A 정책 확정 금지가 들어간다', () => {
  const rules = buildReplyHardRulesSuffix('상품');
  assert.match(rules, /개별 주문의 출고·송장·도착·재고/);
  assert.match(rules, /과거 Q&A만으로 배송·교환·환불 정책/);
  assert.match(rules, /제품 개선에 반영/);
  assert.match(rules, /소중한 후기 감사합니다/);
  assert.match(rules, /말씀해 주셔서로 받지 않는다/);
  assert.doesNotMatch(rules, /내 말로 짧게 받아 적는다/);
});

test('scrubReplyPlaceholders는 자리표시만 지우고 일반 인사는 남긴다', () => {
  const scrubbed = scrubReplyPlaceholders('안녕하세요 [스마트스토어 이름]님. 감사합니다 😊');
  assert.doesNotMatch(scrubbed, /스마트스토어 이름/);
  assert.match(scrubbed, /감사합니다/);
  assert.match(scrubReplyPlaceholders('안녕하세요, 구매해 주셔서 감사해요'), /감사해요/);
});

test('고객 말 간접인용은 생성 후 빠지고 감사 문장은 남는다', () => {
  const raw =
    "안녕하세요 고객님,\n아밀리 효소 바르는 펫치약에 대해 '아주 좋을 것 같다'고 말씀해 주셔서 정말 감사합니다!";
  const scrubbed = scrubReplyPlaceholders(raw);
  assert.doesNotMatch(scrubbed, /아주 좋을 것 같다/);
  assert.doesNotMatch(scrubbed, /말씀해 주셔서/);
  assert.match(scrubbed, /정말 감사합니다/);
  const local = loadReplyScrub();
  assert.equal(local.scrubGeneratedReply(raw), scrubbed);
});
