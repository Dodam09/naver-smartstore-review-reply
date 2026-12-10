/**
 * 정책 칸을 「한 줄에 한 가지」 목록으로 보여 준다.
 * 실제 값은 숨긴 textarea(줄바꿈으로 이어 붙인 글)에 그대로 두므로 저장 방식은 바뀌지 않는다.
 * 줄마다 기간을 붙일 수 있다: "[2026-12-24~2026-12-31] 연휴 기간 배송 없음" (서버가 오늘 적용되는 줄만 AI에 넘김)
 */
(function () {
  const TAG_RE = /^\s*\[(\d{4}-\d{2}-\d{2})?\s*~\s*(\d{4}-\d{2}-\d{2})?\]\s*/;
  const STATUS_LABEL = { active: '적용 중', upcoming: '예정', ended: '끝남' };
  let query = '';
  let filter = 'all';

  function today() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function parseLine(line) {
    const text = String(line || '');
    const m = TAG_RE.exec(text);
    if (!m) return { from: '', to: '', text: text.trim() };
    return { from: m[1] || '', to: m[2] || '', text: text.slice(m[0].length).trim() };
  }

  function statusOf(from, to) {
    const t = today();
    if (from && t < from) return 'upcoming';
    if (to && t > to) return 'ended';
    return 'active';
  }

  function shortDate(d) {
    if (!d) return '';
    const [, m, day] = d.split('-');
    return `${Number(m)}/${Number(day)}`;
  }

  function rangeLabel(from, to) {
    if (!from && !to) return '';
    return `${shortDate(from)}~${shortDate(to)}`;
  }

  function splitLines(value) {
    return String(value || '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }

  function rowValue(row) {
    const text = row.querySelector('textarea').value.replace(/\s*\n\s*/g, ' ').trim();
    if (!text) return '';
    const { from, to } = row.dataset;
    return from || to ? `[${from || ''}~${to || ''}] ${text}` : text;
  }

  function writeBack(host, source) {
    source.value = [...host.querySelectorAll('.line-row')].map(rowValue).filter(Boolean).join('\n');
    source.dispatchEvent(new Event('input', { bubbles: true }));
    applyView(host);
    document.dispatchEvent(new Event('policylines:change'));
  }

  function paintRow(row) {
    const { from, to } = row.dataset;
    const has = !!(from || to);
    const status = has ? statusOf(from, to) : 'always';
    row.dataset.status = status;
    const chip = row.querySelector('.line-date');
    chip.textContent = has ? `📅 ${rangeLabel(from, to)}` : '📅';
    chip.title = has ? '기간 바꾸기' : '기간 정하기 (비워 두면 늘 적용)';
    chip.classList.toggle('set', has);
    const badge = row.querySelector('.line-status');
    badge.hidden = !has;
    badge.textContent = STATUS_LABEL[status] || '';
    badge.className = `line-status ${status}`;
  }

  function openDateEditor(host, source, row) {
    host.querySelectorAll('.line-date-editor').forEach((el) => el.remove());
    const box = document.createElement('div');
    box.className = 'line-date-editor';
    box.innerHTML = `
      <label>언제부터 <input type="date" data-k="from" /></label>
      <label>언제까지 <input type="date" data-k="to" /></label>
      <button type="button" class="ld-ok">적용</button>
      <button type="button" class="ld-clear">기간 없애기</button>`;
    box.querySelector('[data-k="from"]').value = row.dataset.from || '';
    box.querySelector('[data-k="to"]').value = row.dataset.to || '';
    box.querySelector('.ld-ok').addEventListener('click', () => {
      let from = box.querySelector('[data-k="from"]').value;
      let to = box.querySelector('[data-k="to"]').value;
      if (from && to && from > to) [from, to] = [to, from];
      row.dataset.from = from;
      row.dataset.to = to;
      paintRow(row);
      box.remove();
      writeBack(host, source);
    });
    box.querySelector('.ld-clear').addEventListener('click', () => {
      row.dataset.from = '';
      row.dataset.to = '';
      paintRow(row);
      box.remove();
      writeBack(host, source);
    });
    row.after(box);
    box.querySelector('[data-k="from"]').focus();
  }

  function makeRow(host, source, line, isAi, placeholder) {
    const { from, to, text } = parseLine(line);
    const row = document.createElement('div');
    row.className = 'line-row' + (isAi ? ' ai ai-filled' : '');
    row.dataset.from = from;
    row.dataset.to = to;
    const input = document.createElement('textarea');
    input.rows = 1;
    input.value = text;
    input.placeholder = placeholder || '';
    input.addEventListener('input', () => {
      row.classList.remove('ai', 'ai-filled');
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
    const badge = document.createElement('span');
    badge.className = 'line-status';
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'line-date';
    chip.addEventListener('click', () => openDateEditor(host, source, row));
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'line-del';
    del.title = '이 줄 지우기';
    del.setAttribute('aria-label', '이 줄 지우기');
    del.textContent = '×';
    del.addEventListener('click', () => {
      const rows = host.querySelectorAll('.line-row');
      if (rows.length > 1) row.remove();
      else {
        input.value = '';
        row.dataset.from = '';
        row.dataset.to = '';
        paintRow(row);
      }
      writeBack(host, source);
    });
    row.append(input, badge, chip, del);
    paintRow(row);
    return row;
  }

  // 검색어·기간 거르기에 맞춰 줄을 보이거나 숨긴다 (지우지는 않는다)
  function rowVisible(row) {
    if (filter !== 'all') {
      const st = row.dataset.status === 'always' ? 'active' : row.dataset.status;
      if (st !== filter) return false;
    }
    if (query) {
      const text = row.querySelector('textarea').value.toLowerCase();
      if (!text.includes(query)) return false;
    }
    return true;
  }

  function applyView(host) {
    let shown = 0;
    host.querySelectorAll('.line-row').forEach((row) => {
      const v = rowVisible(row);
      row.hidden = !v;
      row.classList.toggle('hit', !!query && v);
      if (v) shown += 1;
    });
    const empty = host.querySelector('.lines-empty');
    if (empty) empty.hidden = shown > 0 || (!query && filter === 'all');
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
    const empty = document.createElement('p');
    empty.className = 'lines-empty';
    empty.textContent = '맞는 줄이 없어요.';
    box.append(empty);
    host.append(box);
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'line-add';
    add.textContent = '+ 한 줄 추가';
    add.addEventListener('click', () => {
      const row = makeRow(host, source, '', false, '');
      box.insertBefore(row, empty);
      row.scrollIntoView({ block: 'nearest' });
      row.querySelector('textarea').focus();
    });
    host.append(add);
    applyView(host);
  }

  function renderAll() {
    document.querySelectorAll('[data-lines-for]').forEach(render);
    document.dispatchEvent(new Event('policylines:change'));
  }

  function setQuery(q) {
    query = String(q || '').trim().toLowerCase();
    document.querySelectorAll('[data-lines-for]').forEach(applyView);
    document.dispatchEvent(new Event('policylines:change'));
  }

  function setFilter(f) {
    filter = ['active', 'upcoming', 'ended'].includes(f) ? f : 'all';
    document.querySelectorAll('[data-lines-for]').forEach(applyView);
    document.dispatchEvent(new Event('policylines:change'));
  }

  /** 탭 표시용: 전체 줄 수, 검색에 맞는 줄 수, 기간 상태별 줄 수 */
  function stats(id) {
    const host = document.querySelector(`[data-lines-for="${id}"]`);
    const rows = host
      ? [...host.querySelectorAll('.line-row')].filter((r) => r.querySelector('textarea').value.trim())
      : [];
    const st = (r) => (r.dataset.status === 'always' ? 'active' : r.dataset.status);
    return {
      total: rows.length,
      matches: query
        ? rows.filter((r) => r.querySelector('textarea').value.toLowerCase().includes(query)).length
        : rows.length,
      dated: rows.filter((r) => r.dataset.status !== 'always').length,
      active: rows.filter((r) => st(r) === 'active').length,
      upcoming: rows.filter((r) => st(r) === 'upcoming').length,
      ended: rows.filter((r) => st(r) === 'ended').length,
    };
  }

  window.PolicyLines = { renderAll, setQuery, setFilter, stats, getQuery: () => query };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderAll);
  } else {
    renderAll();
  }
})();
