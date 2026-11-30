/**
 * 자동 말투 진행 표시 (사이드 패널 · 말투 만들기 화면 공용)
 * 흐르는 막대 + 3단계(예전 답글 찾기 → 말투 분석 → 저장) + 몇 초마다 바뀌는 안내 문구.
 * 스타일은 lib/theme.css 의 .auto-tone-progress / .atp-* 규칙.
 */
(function initAutoToneProgress(global) {
  const DEFAULT_TIPS = [
    '최근 3개월부터 거슬러 올라가며 예전 답글을 찾고 있어요',
    '자주 쓰는 인사와 마무리 표현을 살펴보고 있어요',
    '문장 길이, 존댓말, 이모지 쓰는 습관도 같이 배워요',
    '끝나면 바로 이 말투로 답글을 만들 수 있어요',
  ];

  function createAutoToneProgress(host, options = {}) {
    const tips = options.tips || DEFAULT_TIPS;
    // 리뷰는 답글·말투, 상품문의는 답변·지침
    const item = options.itemNoun || '답글';
    const analyzeLabel = options.analyzeLabel || '말투 분석';
    const el = document.createElement('div');
    el.className = 'auto-tone-progress';
    if (options.id) el.id = options.id;
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.innerHTML = `
      <div class="atp-bar" aria-hidden="true"></div>
      <ol class="atp-steps">
        <li class="atp-step" data-step="1"><span class="atp-dot" aria-hidden="true"></span><span class="atp-label">예전 ${item} 찾기</span></li>
        <li class="atp-step" data-step="2"><span class="atp-dot" aria-hidden="true"></span><span class="atp-label">${analyzeLabel}</span></li>
        <li class="atp-step" data-step="3"><span class="atp-dot" aria-hidden="true"></span><span class="atp-label">저장</span></li>
      </ol>
      <div class="atp-tip"></div>`;
    host.appendChild(el);

    let phase = 0;
    let tipIndex = 0;
    const tipEl = el.querySelector('.atp-tip');

    function setTip(text) {
      if (!tipEl || tipEl.textContent === text) return;
      tipEl.textContent = text;
      tipEl.classList.remove('atp-tip-in');
      void tipEl.offsetWidth; // 문구가 바뀔 때마다 살짝 떠오르게
      tipEl.classList.add('atp-tip-in');
    }

    /** 1 찾기 · 2 분석 · 3 완료. 뒤로 돌아가지 않는다. count 는 찾은 답글 수 */
    function setPhase(next, count = 0) {
      if (next < phase) next = phase;
      phase = next;
      el.querySelectorAll('.atp-step').forEach((step) => {
        const n = Number(step.dataset.step);
        step.classList.toggle('done', n < phase || phase === 3);
        step.classList.toggle('active', n === phase && phase !== 3);
      });
      const label1 = el.querySelector('[data-step="1"] .atp-label');
      if (label1 && count > 0) label1.textContent = `${item} ${count}개 찾음`;
      el.classList.toggle('finished', phase === 3);
    }

    setPhase(1);
    setTip(tips[0]);
    const timer = setInterval(() => {
      if (phase === 3) return;
      tipIndex = (tipIndex + 1) % tips.length;
      setTip(tips[tipIndex]);
    }, 3500);

    return {
      el,
      get phase() {
        return phase;
      },
      setPhase,
      finish(text = '다 됐어요! 내 말투를 만들었어요') {
        setPhase(3);
        setTip(text);
      },
      destroy() {
        clearInterval(timer);
        el.remove();
      },
    };
  }

  global.createAutoToneProgress = createAutoToneProgress;
})(typeof globalThis !== 'undefined' ? globalThis : window);
