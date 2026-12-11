// 한 해 플래너 — mounted as the "플래너" tab of Chiu Research Desk.
// Data stays in this browser's localStorage (key chiu-planner:v1); theme follows the dashboard.
import { load, save, defaults, validate, PALETTE, SYMBOLS } from './store.js';
import { renderYear } from './year.js';
import { renderMonth } from './month.js';
import { renderStats } from './stats.js';
import { sortPair, tapesOn, esc, fmtLong, fmtShort, todayKey, key, daysIn, rangeKeys } from './date.js';

const TEMPLATE = `
<div class="pl-top">
  <div class="pl-year">
    <button class="btn ghost" data-act="yprev" aria-label="이전 해">‹</button>
    <b id="pl-year" class="num"></b>
    <button class="btn ghost" data-act="ynext" aria-label="다음 해">›</button>
    <button class="btn ghost" data-act="today">오늘</button>
  </div>
  <div class="pl-views" role="tablist" aria-label="플래너 보기">
    <button data-pv="year">연간</button><button data-pv="month">월간</button><button data-pv="stats">기록</button>
  </div>
  <details class="pl-menu">
    <summary class="btn ghost">메뉴 ▾</summary>
    <div class="pl-pop">
      <button data-menu="sample">샘플 채우기</button>
      <button data-menu="export">내보내기 (JSON)</button>
      <button data-menu="import">가져오기</button>
      <button data-menu="print">연간 인쇄</button>
      <hr><button data-menu="reset" class="pl-danger">모두 지우기</button>
    </div>
  </details>
  <input id="pl-file" type="file" accept="application/json" hidden>
</div>
<div class="pl-layout">
  <aside class="card c-life pl-side">
    <h3>도구</h3>
    <div id="pl-tools" class="pl-tools"></div>
    <p id="pl-hint" class="pl-hint"></p>
    <h3>나의 스티커</h3>
    <div id="pl-habit-edit"></div>
    <p class="pl-hint">기록은 이 브라우저에 저장됩니다. 기기를 바꿀 땐 메뉴 → 내보내기.</p>
  </aside>
  <div id="pl-board" class="card c-life pl-board"></div>
  <aside id="pl-detail" class="card c-life pl-detail"></aside>
</div>
<dialog id="pl-dlg" class="pl-dlg">
  <form method="dialog">
    <h3>테이프 붙이기</h3>
    <p id="pl-range" class="meta"></p>
    <input id="pl-label" maxlength="20" placeholder="예: 학회 출장, 논문 마감">
    <div id="pl-colors" class="pl-swatches"></div>
    <menu><button class="btn" value="ok">붙이기</button><button class="btn ghost" value="cancel">취소</button></menu>
  </form>
</dialog>`;

export function mountPlanner(root) {
  if (root.dataset.mounted) return;
  root.dataset.mounted = '1';
  root.innerHTML = TEMPLATE;

  let S = load();
  const now = new Date();
  const ui = { view: 'year', tool: 'select', sel: null, month: S.year === now.getFullYear() ? now.getMonth() : 0, preview: null };
  const $ = (s) => root.querySelector(s);
  const board = $('#pl-board');
  const dlg = $('#pl-dlg');
  const persist = () => save(S);
  const visible = () => !root.closest('[hidden]');

  /* ---------- render ---------- */
  function renderMain() {
    board.classList.toggle('painting', ui.tool !== 'select');
    if (ui.view === 'year') renderYear(board, S, ui);
    else if (ui.view === 'month') renderMonth(board, S, ui);
    else renderStats(board, S);
  }

  function renderTools() {
    const tools = [
      { id: 'select', label: '선택', icon: '↖', color: 'var(--fg)', kb: 'V' },
      ...S.habits.map((h, i) => ({ id: h.id, label: h.name, icon: h.sym, color: h.color, kb: i + 1 })),
      { id: 'tape', label: '테이프', icon: '▭', color: 'var(--life)', kb: 'T' },
    ];
    $('#pl-tools').innerHTML = tools.map((t) =>
      `<button class="pl-tool ${ui.tool === t.id ? 'on' : ''}" data-tool="${t.id}" title="${esc(t.label)} (${t.kb})">
        <b style="color:${t.color}">${t.icon}</b><span>${esc(t.label)}</span><kbd>${t.kb}</kbd></button>`).join('');
    $('#pl-hint').textContent = {
      select: '날짜를 누르면 오른쪽에서 메모·스티커를 편집합니다.',
      tape: '시작일에서 끝날까지 끌어서 기간(학회·마감·여행)을 붙입니다.',
    }[ui.tool] || '날짜를 누르거나 끌어서 스티커를 붙입니다. 다시 누르면 떼어집니다.';
  }

  function renderHabits() {
    $('#pl-habit-edit').innerHTML = S.habits.map((h, i) => `
      <div class="pl-hrow" data-i="${i}">
        <select data-f="sym" aria-label="기호" style="color:${h.color}">
          ${SYMBOLS.map((s) => `<option ${s === h.sym ? 'selected' : ''}>${s}</option>`).join('')}
        </select>
        <input data-f="name" value="${esc(h.name)}" maxlength="8" aria-label="습관 이름">
        <div class="pl-swatches">${PALETTE.map((c) =>
          `<button class="pl-sw ${c === h.color ? 'on' : ''}" data-color="${c}" style="--c:${c}" aria-label="색"></button>`).join('')}</div>
      </div>`).join('');
  }

  function renderDetail() {
    const el = $('#pl-detail');
    if (!ui.sel) { el.innerHTML = `<div class="pl-empty">날짜를 선택하면<br>여기서 기록을 편집할 수 있어요.</div>`; return; }
    const k = ui.sel, marks = S.marks[k] || [], tapes = tapesOn(S, k);
    el.innerHTML = `
      <h2>${fmtLong(k)}</h2>
      <div class="pl-chips">${S.habits.map((h) =>
        `<button class="pl-chip ${marks.includes(h.id) ? 'on' : ''}" data-toggle="${h.id}" style="--c:${h.color}"><b>${h.sym}</b>${esc(h.name)}</button>`).join('')}</div>
      <label class="pl-lbl" for="pl-memo">메모</label>
      <textarea id="pl-memo" rows="5" placeholder="오늘 있었던 일, 기대되는 일…">${esc(S.memos[k] || '')}</textarea>
      <div class="pl-lbl">테이프</div>
      ${tapes.length ? tapes.map((t) => `
        <div class="pl-dtape" style="--c:${t.color}"><i></i><span>${esc(t.label)}<small class="num">${fmtShort(t.start)}–${fmtShort(t.end)}</small></span>
        <button class="btn ghost pl-sm" data-deltape="${t.id}">삭제</button></div>`).join('')
        : `<p class="meta">테이프 도구로 기간을 붙여 보세요.</p>`}`;
  }

  function renderHeader() {
    $('#pl-year').textContent = S.year;
    root.querySelectorAll('[data-pv]').forEach((b) => b.setAttribute('aria-selected', b.dataset.pv === ui.view));
  }

  const renderAll = () => { renderHeader(); renderTools(); renderHabits(); renderMain(); renderDetail(); };

  /* ---------- mutations ---------- */
  function stamp(k, h, on) {
    const cur = new Set(S.marks[k] || []);
    on ? cur.add(h) : cur.delete(h);
    if (cur.size) S.marks[k] = [...cur]; else delete S.marks[k];
  }

  /* ---------- pointer: select / stamp / tape ---------- */
  let drag = null;
  board.addEventListener('pointerdown', (e) => {
    const d = e.target.closest('[data-date]')?.dataset.date;
    if (!d) return;
    ui.sel = d;
    if (ui.tool === 'select') { renderMain(); renderDetail(); return; }
    e.preventDefault();
    if (ui.tool === 'tape') { drag = { type: 'tape', start: d, last: d }; ui.preview = [d, d]; }
    else { const on = !(S.marks[d] || []).includes(ui.tool); drag = { type: 'stamp', h: ui.tool, on, last: d }; stamp(d, ui.tool, on); }
    renderMain();
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const d = document.elementFromPoint(e.clientX, e.clientY)?.closest('#pl-board [data-date]')?.dataset.date;
    if (!d || d === drag.last) return;
    // fast drags skip cells: fill the gap when moving within the same month
    const span = d.slice(0, 7) === drag.last.slice(0, 7) ? rangeKeys(drag.last, d) : [d];
    drag.last = d;
    if (drag.type === 'stamp') span.forEach((k) => stamp(k, drag.h, drag.on));
    else ui.preview = [drag.start, d];
    renderMain();
  });
  window.addEventListener('pointerup', () => {
    if (!drag) return;
    const dr = drag; drag = null;
    if (dr.type === 'tape') openTapeDialog(sortPair(ui.preview));
    else { persist(); renderDetail(); }
  });

  /* ---------- tape dialog ---------- */
  let tapeColor = PALETTE[1];
  function openTapeDialog([start, end]) {
    $('#pl-range').textContent = start === end ? fmtLong(start) : `${fmtLong(start)} → ${fmtLong(end)}`;
    $('#pl-label').value = '';
    $('#pl-colors').innerHTML = PALETTE.map((c) =>
      `<button type="button" class="pl-sw lg ${c === tapeColor ? 'on' : ''}" data-color="${c}" style="--c:${c}" aria-label="색"></button>`).join('');
    dlg.dataset.start = start; dlg.dataset.end = end;
    dlg.showModal();
    $('#pl-label').focus();
  }
  // Enter confirms — but not while a Korean IME composition is being committed
  $('#pl-label').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (!e.isComposing && e.keyCode !== 229) dlg.close('ok');
  });
  $('#pl-colors').addEventListener('click', (e) => {
    const c = e.target.closest('[data-color]')?.dataset.color; if (!c) return;
    tapeColor = c;
    root.querySelectorAll('#pl-colors .pl-sw').forEach((b) => b.classList.toggle('on', b.dataset.color === c));
  });
  dlg.addEventListener('close', () => {
    if (dlg.returnValue === 'ok') {
      S.tapes.push({ id: crypto.randomUUID(), start: dlg.dataset.start, end: dlg.dataset.end, label: $('#pl-label').value.trim() || '기간', color: tapeColor });
      persist();
    }
    ui.preview = null; dlg.returnValue = '';
    renderMain(); renderDetail();
  });

  /* ---------- detail panel ---------- */
  $('#pl-detail').addEventListener('click', (e) => {
    const h = e.target.closest('[data-toggle]')?.dataset.toggle;
    if (h) { stamp(ui.sel, h, !(S.marks[ui.sel] || []).includes(h)); persist(); renderMain(); renderDetail(); return; }
    const t = e.target.closest('[data-deltape]')?.dataset.deltape;
    if (t) { S.tapes = S.tapes.filter((x) => x.id !== t); persist(); renderMain(); renderDetail(); }
  });
  $('#pl-detail').addEventListener('input', (e) => {
    if (e.target.id !== 'pl-memo') return;
    const v = e.target.value;
    if (v.trim()) S.memos[ui.sel] = v; else delete S.memos[ui.sel];
    persist(); renderMain();
  });

  /* ---------- habits editor ---------- */
  $('#pl-habit-edit').addEventListener('input', (e) => {
    const row = e.target.closest('.pl-hrow'); if (!row) return;
    S.habits[row.dataset.i][e.target.dataset.f] = e.target.value;
    persist(); renderTools(); renderMain(); renderDetail();
    if (e.target.dataset.f === 'sym') renderHabits();
  });
  $('#pl-habit-edit').addEventListener('click', (e) => {
    const c = e.target.closest('[data-color]')?.dataset.color; if (!c) return;
    S.habits[e.target.closest('.pl-hrow').dataset.i].color = c;
    persist(); renderAll();
  });

  /* ---------- toolbar / header ---------- */
  $('#pl-tools').addEventListener('click', (e) => {
    const t = e.target.closest('[data-tool]')?.dataset.tool; if (!t) return;
    ui.tool = t; renderTools(); renderMain();
  });
  root.addEventListener('click', (e) => {
    const v = e.target.closest('[data-pv]')?.dataset.pv;
    if (v) {
      ui.view = v;
      if (v === 'month' && ui.sel?.startsWith(String(S.year))) ui.month = Number(ui.sel.slice(5, 7)) - 1;
      renderAll(); return;
    }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!act) return;
    if (act === 'yprev' || act === 'ynext') { S.year += act === 'yprev' ? -1 : 1; ui.sel = null; persist(); renderAll(); }
    if (act === 'mprev' || act === 'mnext') {
      ui.month += act === 'mprev' ? -1 : 1;
      if (ui.month < 0) { ui.month = 11; S.year--; } else if (ui.month > 11) { ui.month = 0; S.year++; }
      persist(); renderAll();
    }
    if (act === 'today') {
      S.year = now.getFullYear(); ui.month = now.getMonth(); ui.sel = todayKey(); persist(); renderAll();
      root.querySelector('.today')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
  });

  /* ---------- menu ---------- */
  root.querySelector('.pl-menu').addEventListener('click', (e) => {
    const a = e.target.closest('[data-menu]')?.dataset.menu; if (!a) return;
    e.target.closest('details').open = false;
    if (a === 'export') {
      const url = URL.createObjectURL(new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' }));
      Object.assign(document.createElement('a'), { href: url, download: `chiu-planner-${S.year}.json` }).click();
      URL.revokeObjectURL(url);
    }
    if (a === 'import') $('#pl-file').click();
    if (a === 'print') { ui.view = 'year'; renderAll(); document.body.classList.add('pl-printing'); setTimeout(() => { window.print(); document.body.classList.remove('pl-printing'); }, 50); }
    if (a === 'sample') {
      if (Object.keys(S.marks).length && !confirm('지금 기록 위에 샘플을 덧붙일까요?')) return;
      fillSample(); persist(); renderAll();
    }
    if (a === 'reset') {
      if (!confirm('플래너 기록을 모두 지울까요? 되돌릴 수 없습니다. (내보내기로 백업 먼저 권장)')) return;
      S = defaults(S.year); persist(); ui.sel = null; renderAll();
    }
  });
  $('#pl-file').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { S = validate(JSON.parse(await f.text())); persist(); ui.sel = null; renderAll(); }
    catch (err) { alert(`가져오기 실패: ${err.message}`); }
    e.target.value = '';
  });

  function fillSample() {
    const y = S.year, prob = { h1: 0.55, h2: 0.4, h3: 0.5, h4: 0.25 };
    for (let m = 0; m < 3; m++) for (let d = 1; d <= daysIn(y, m); d++) {
      const k = key(y, m, d);
      S.habits.forEach((h) => { if (Math.random() < (prob[h.id] ?? 0.3)) stamp(k, h.id, true); });
    }
    Object.assign(S.memos, {
      [key(y, 0, 1)]: '새해 첫 러닝 5km', [key(y, 0, 17)]: '책 한 권 다 읽음', [key(y, 1, 3)]: '비 와서 집 운동',
      [key(y, 2, 8)]: '오늘은 10분만', [key(y, 2, 21)]: '조금씩 늘었다!',
    });
    S.tapes.push(
      { id: crypto.randomUUID(), start: key(y, 1, 12), end: key(y, 1, 15), label: '제주 여행', color: PALETTE[6] },
      { id: crypto.randomUUID(), start: key(y, 3, 1), end: key(y, 4, 15), label: '논문 마감 스퍼트', color: PALETTE[4] },
      { id: crypto.randomUUID(), start: key(y, 9, 20), end: key(y, 9, 20), label: '마라톤', color: PALETTE[0] },
    );
  }

  /* ---------- keyboard (only while the planner tab is visible) ---------- */
  document.addEventListener('keydown', (e) => {
    if (!visible() || e.target.matches('input, textarea, select') || dlg.open || e.metaKey || e.ctrlKey) return;
    const map = { v: 'select', t: 'tape', 1: 'h1', 2: 'h2', 3: 'h3', 4: 'h4' };
    const t = map[e.key.toLowerCase()];
    if (t) { ui.tool = t; renderTools(); renderMain(); }
    if (e.key === 'Escape') { ui.sel = null; renderMain(); renderDetail(); }
  });

  renderAll();
}
