/**
 * 정책 칸을 「한 줄에 한 가지」 목록으로 보여 준다.
 * 실제 값은 숨긴 textarea(줄바꿈으로 이어 붙인 글)에 그대로 두므로 저장 방식은 바뀌지 않는다.
 */
(function () {
  function splitLines(value) {
    return String(value || '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }

  function writeBack(host, source) {
    const values = [...host.querySelectorAll('.line-row textarea')]
      .map((el) => el.value.replace(/\s*\n\s*/g, ' ').trim())
      .filter(Boolean);
    source.value = values.join('\n');
    source.dispatchEvent(new Event('input', { bubbles: true }));
    document.dispatchEvent(new Event('policylines:change'));
  }

  function makeRow(host, source, text, isAi, placeholder) {
    const row = document.createElement('div');
    row.className = 'line-row' + (isAi ? ' ai' : '');
    const input = document.createElement('textarea');
    input.rows = 1;
    input.value = text || '';
    input.placeholder = placeholder || '';
    if (isAi) input.classList.add('ai-filled');
    input.addEventListener('input', () => {
      row.classList.remove('ai');
      input.classList.remove('ai-filled');
      writeBack(host, source);
    });
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && !ev.isComposing) {
        // 엔터 = 다음 줄 추가
        ev.preventDefault();
        const next = makeRow(host, source, '', false, '');
        row.after(next);
        next.scrollIntoView({ block: 'nearest' });
        next.querySelector('textarea').focus();
      } else if (ev.key === 'Backspace' && !input.value) {
        const rows = host.querySelectorAll('.line-row');
        if (rows.length > 1) {
          ev.preventDefault();
          const prev = row.previousElementSibling?.querySelector?.('textarea');
          row.remove();
          writeBack(host, source);
          prev?.focus();
        }
      }
    });
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'line-del';
    del.title = '이 줄 지우기';
    del.setAttribute('aria-label', '이 줄 지우기');
    del.textContent = '×';
    del.addEventListener('click', () => {
      const rows = host.querySelectorAll('.line-row');
      if (rows.length > 1) row.remove();
      else input.value = '';
      writeBack(host, source);
    });
    row.append(input, del);
    return row;
  }

  function render(host) {
    const source = document.getElementById(host.getAttribute('data-lines-for'));
    if (!source) return;
    const isAi = source.classList.contains('ai-filled');
    const lines = splitLines(source.value);
    host.textContent = '';
    const placeholder = source.getAttribute('placeholder') || '';
    // 줄이 많아지면 이 상자 안에서만 스크롤된다 (저장 버튼은 늘 같은 자리)
    const box = document.createElement('div');
    box.className = 'lines-scroll';
    (lines.length ? lines : ['']).forEach((text, i) => {
      box.append(makeRow(host, source, text, isAi && !!text, i === 0 ? placeholder : ''));
    });
    host.append(box);
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'line-add';
    add.textContent = '+ 한 줄 추가';
    add.addEventListener('click', () => {
      const row = makeRow(host, source, '', false, '');
      box.append(row);
      row.scrollIntoView({ block: 'nearest' });
      row.querySelector('textarea').focus();
    });
    host.append(add);
  }

  function renderAll() {
    document.querySelectorAll('[data-lines-for]').forEach(render);
    document.dispatchEvent(new Event('policylines:change'));
  }

  window.PolicyLines = { renderAll };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderAll);
  } else {
    renderAll();
  }
})();
