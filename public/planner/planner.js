// 한 해 플래너 — mounted as the "플래너" tab of Chiu Research Desk.
// Source of truth: Notion (/api/planner). localStorage (chiu-planner:v1) is only an offline cache.
// Google Calendar events (/api/calendar) are shown read-only on top of the planner's own periods.
import { load, save, defaults, validate, PALETTE, SYMBOLS } from './store.js';
import { renderYear } from './year.js';
import { renderMonth } from './month.js';
import { renderStats } from './stats.js';
import { sortPair, tapesOn, esc, fmtLong, fmtShort, todayKey, key, daysIn, rangeKeys } from './date.js';

const GCAL_COLOR = 'var(--proj)';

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
  <button class="btn" data-act="period">＋ 기간 입력</button>
  <span id="pl-sync" class="pl-sync"></span>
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
    <h3>Google 캘린더</h3>
    <label class="pl-check"><input type="checkbox" id="pl-gcal"> 일정 겹쳐 보기</label>
    <p id="pl-gcal-msg" class="pl-hint"></p>
    <h3>나의 스티커</h3>
    <div id="pl-habit-edit"></div>
    <p class="pl-hint">기록은 Notion(설정 페이지 › Planner Data)에 저장돼 어느 기기에서든 이어집니다.</p>
  </aside>
  <div id="pl-board" class="card c-life pl-board"></div>
  <aside id="pl-detail" class="card c-life pl-detail"></aside>
</div>
<dialog id="pl-dlg" class="pl-dlg">
  <form method="dialog">
    <h3>기간 붙이기</h3>
    <div class="pl-dates">
      <label>시작일<input id="pl-start" type="date"></label>
      <label>종료일<input id="pl-end" type="date"></label>
    </div>
    <input id="pl-label" maxlength="20" placeholder="예: 학회 출장, 논문 마감">
    <label class="pl-check"><input type="checkbox" id="pl-fill"> 칸을 가득 채우기 <small>(끄면 얇은 띠)</small></label>
    <div id="pl-colors" class="pl-swatches"></div>
    <p id="pl-dlg-err" class="pl-err"></p>
    <menu><button class="btn" value="ok">붙이기</button><button class="btn ghost" value="cancel">취소</button></menu>
  </form>
</dialog>`;

// ISO instant → local YYYY-MM-DD / HH:MM
const localKey = (t) => { const d = new Date(t); return key(d.getFullYear(), d.getMonth(), d.getDate()); };
const hm = (t) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

export function mountPlanner(root) {
  if (root.dataset.mounted) return;
  root.dataset.mounted = '1';
  root.innerHTML = TEMPLATE;

  let S = load();
  if (S.showCal === undefined) S.showCal = true;
  const now = new Date();
  const ui = { view: 'year', tool: 'select', sel: null, month: S.year === now.getFullYear() ? now.getMonth() : 0, preview: null };
  const $ = (s) => root.querySelector(s);
  const board = $('#pl-board');
  const dlg = $('#pl-dlg');
  const visible = () => !root.closest('[hidden]');

  /* ---------- cloud sync (Notion) ---------- */
  const sync = { remote: false, timer: null, dirty: false };
  function setSync(state, at) {
    const el = $('#pl-sync');
    el.textContent = {
      loading: '☁ 불러오는 중…', saving: '☁ 저장 중…', saved: `☁ Notion 저장됨${at ? ' · ' + hm(at) : ''}`,
      offline: '⚠ 서버 연결 안 됨 — 이 기기에만 저장 중', error: '⚠ Notion 저장 실패 — 15초 뒤 다시 시도',
    }[state];
    el.dataset.state = state;
  }
  async function cloudLoad() {
    if (sync.dirty) return;
    setSync('loading');
    try {
      const r = await fetch('/api/planner', { credentials: 'same-origin' });
      if (!r.ok) throw new Error(r.status);
      const j = await r.json();
      sync.remote = true;
      if (j.data) {
        S = validate(j.data); if (S.showCal === undefined) S.showCal = true;
        save(S); setSync('saved', j.updatedAt); renderAll();
      } else {
        await cloudSave(); // first run: move this browser's data up to Notion
      }
    } catch { sync.remote = false; setSync('offline'); }
  }
  async function cloudSave() {
    clearTimeout(sync.timer); sync.timer = null;
    setSync('saving');
    try {
      const r = await fetch('/api/planner', { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: S }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || r.status);
      sync.dirty = false; setSync('saved', j.updatedAt);
    } catch { setSync('error'); sync.timer = setTimeout(cloudSave, 15000); }
  }
  const persist = () => {
    save(S);
    if (!sync.remote) return;
    sync.dirty = true; setSync('saving');
    clearTimeout(sync.timer); sync.timer = setTimeout(cloudSave, 1200);
  };
  // flush pending edits when leaving; pick up other devices' edits when coming back
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && sync.dirty) {
      clearTimeout(sync.timer);
      fetch('/api/planner', { method: 'PUT', keepalive: true, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: S }) });
      sync.dirty = false;
    } else if (document.visibilityState === 'visible' && sync.remote && visible()) cloudLoad();
  });

  /* ---------- Google Calendar (read-only overlay) ---------- */
  const cal = { byYear: {}, loading: null };
  async function loadCal() {
    const y = S.year;
    if (!S.showCal || cal.byYear[y] || cal.loading === y) return;
    cal.loading = y; $('#pl-gcal-msg').textContent = '불러오는 중…';
    try {
      const r = await fetch(`/api/calendar?year=${y}`, { credentials: 'same-origin' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || r.status);
      if (!j.calendar) { $('#pl-gcal-msg').textContent = '대시보드 ⚙︎ 설정에서 iCal 비공개 주소를 넣으면 연결됩니다.'; return; }
      cal.byYear[y] = j.events.map((e) => {
        const start = localKey(e.start), end = localKey(new Date(e.end).getTime() - 1);
        return { id: `g:${e.id}:${e.start}`, gcal: true, start, end: end < start ? start : end, label: e.title, color: GCAL_COLOR,
          fill: e.allDay && end > start, time: e.allDay ? '' : hm(e.start), location: e.location };
      });
      $('#pl-gcal-msg').textContent = `${y}년 일정 ${cal.byYear[y].length}개 · 읽기 전용 (수정은 Google 캘린더에서)`;
      renderMain(); renderDetail();
    } catch (err) { $('#pl-gcal-msg').textContent = `불러오지 못했어요 (${err.message})`; }
    finally { cal.loading = null; }
  }
  // planner periods + calendar events, for rendering only
  const view = () => (S.showCal && cal.byYear[S.year] ? { ...S, tapes: [...S.tapes, ...cal.byYear[S.year]] } : S);

  /* ---------- render ---------- */
  function renderMain() {
    board.classList.toggle('painting', ui.tool !== 'select');
    if (ui.view === 'year') renderYear(board, view(), ui);
    else if (ui.view === 'month') renderMonth(board, view(), ui);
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
      tape: '시작일에서 종료일까지 끌면 기간 입력 창이 열립니다.',
    }[ui.tool] || '날짜를 누르거나 끌어서 스티커를 붙입니다. 다시 누르면 떼어집니다.';
    $('#pl-gcal').checked = !!S.showCal;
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
    const k = ui.sel, marks = S.marks[k] || [], all = tapesOn(view(), k);
    const own = all.filter((t) => !t.gcal), ev = all.filter((t) => t.gcal);
    el.innerHTML = `
      <h2>${fmtLong(k)}</h2>
      <div class="pl-chips">${S.habits.map((h) =>
        `<button class="pl-chip ${marks.includes(h.id) ? 'on' : ''}" data-toggle="${h.id}" style="--c:${h.color}"><b>${h.sym}</b>${esc(h.name)}</button>`).join('')}</div>
      <label class="pl-lbl" for="pl-memo">메모</label>
      <textarea id="pl-memo" rows="5" placeholder="오늘 있었던 일, 기대되는 일…">${esc(S.memos[k] || '')}</textarea>
      <div class="pl-lbl">기간</div>
      ${own.length ? own.map((t) => `
        <div class="pl-dtape" style="--c:${t.color}"><i></i><span>${esc(t.label)}<small class="num">${fmtShort(t.start)}–${fmtShort(t.end)} · ${t.fill ? '가득' : '띠'}</small></span>
        <button class="btn ghost pl-sm" data-filltape="${t.id}" title="가득 채우기 ↔ 얇은 띠">${t.fill ? '띠로' : '채우기'}</button>
        <button class="btn ghost pl-sm" data-deltape="${t.id}">삭제</button></div>`).join('')
        : `<p class="meta">＋ 기간 입력으로 학회·출장 같은 기간을 붙여 보세요.</p>`}
      ${ev.length ? `<div class="pl-lbl">Google 캘린더</div>${ev.map((t) => `
        <div class="pl-dtape" style="--c:${t.color}"><i></i><span>${esc(t.label)}<small class="num">${t.time || (t.start === t.end ? '종일' : `${fmtShort(t.start)}–${fmtShort(t.end)}`)}${t.location ? ' · ' + esc(t.location) : ''}</small></span></div>`).join('')}` : ''}`;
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
    if (dr.type === 'tape') openPeriodDialog(sortPair(ui.preview), false);
    else { persist(); renderDetail(); }
  });

  /* ---------- period dialog (drag with the tape tool, or ＋ 기간 입력) ---------- */
  let tapeColor = PALETTE[1];
  function openPeriodDialog([start, end], fill) {
    $('#pl-start').value = start; $('#pl-end').value = end;
    $('#pl-label').value = ''; $('#pl-fill').checked = fill; $('#pl-dlg-err').textContent = '';
    $('#pl-colors').innerHTML = PALETTE.map((c) =>
      `<button type="button" class="pl-sw lg ${c === tapeColor ? 'on' : ''}" data-color="${c}" style="--c:${c}" aria-label="색"></button>`).join('');
    dlg.showModal();
    $('#pl-label').focus();
  }
  // Enter confirms — but not while a Korean IME composition is being committed
  $('#pl-label').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (!e.isComposing && e.keyCode !== 229) dlg.querySelector('button[value=ok]').click();
  });
  $('#pl-colors').addEventListener('click', (e) => {
    const c = e.target.closest('[data-color]')?.dataset.color; if (!c) return;
    tapeColor = c;
    root.querySelectorAll('#pl-colors .pl-sw').forEach((b) => b.classList.toggle('on', b.dataset.color === c));
  });
  dlg.querySelector('form').addEventListener('submit', (e) => {
    if (e.submitter?.value !== 'ok') return;
    const a = $('#pl-start').value, b = $('#pl-end').value;
    if (!a || !b) { e.preventDefault(); $('#pl-dlg-err').textContent = '시작일과 종료일을 넣어 주세요.'; }
    else if (b < a) { e.preventDefault(); $('#pl-dlg-err').textContent = '종료일이 시작일보다 빠릅니다.'; }
  });
  dlg.addEventListener('close', () => {
    if (dlg.returnValue === 'ok') {
      const [start, end] = sortPair([$('#pl-start').value, $('#pl-end').value]);
      S.tapes.push({ id: crypto.randomUUID(), start, end, label: $('#pl-label').value.trim() || '기간', color: tapeColor, fill: $('#pl-fill').checked });
      const y = Number(start.slice(0, 4)); // jump to the period's year
      if (y !== S.year) S.year = y;
      ui.month = Number(start.slice(5, 7)) - 1; ui.sel = start;
      persist(); renderHeader(); loadCal();
    }
    ui.preview = null; dlg.returnValue = '';
    renderMain(); renderDetail();
  });

  /* ---------- detail panel ---------- */
  $('#pl-detail').addEventListener('click', (e) => {
    const h = e.target.closest('[data-toggle]')?.dataset.toggle;
    if (h) { stamp(ui.sel, h, !(S.marks[ui.sel] || []).includes(h)); persist(); renderMain(); renderDetail(); return; }
    const t = e.target.closest('[data-deltape]')?.dataset.deltape;
    if (t) { S.tapes = S.tapes.filter((x) => x.id !== t); persist(); renderMain(); renderDetail(); return; }
    const f = e.target.closest('[data-filltape]')?.dataset.filltape;
    if (f) { const x = S.tapes.find((y) => y.id === f); if (x) x.fill = !x.fill; persist(); renderMain(); renderDetail(); }
  });
  $('#pl-detail').addEventListener('input', (e) => {
    if (e.target.id !== 'pl-memo') return;
    const v = e.target.value;
    if (v.trim()) S.memos[ui.sel] = v; else delete S.memos[ui.sel];
    persist(); renderMain();
  });

  /* ---------- side panel ---------- */
  $('#pl-gcal').addEventListener('change', (e) => { S.showCal = e.target.checked; persist(); renderMain(); renderDetail(); loadCal(); });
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
    if (act === 'period') { const d = ui.sel || todayKey(); openPeriodDialog([d, d], true); }
    if (act === 'yprev' || act === 'ynext') { S.year += act === 'yprev' ? -1 : 1; ui.sel = null; persist(); renderAll(); loadCal(); }
    if (act === 'mprev' || act === 'mnext') {
      const y0 = S.year;
      ui.month += act === 'mprev' ? -1 : 1;
      if (ui.month < 0) { ui.month = 11; S.year--; } else if (ui.month > 11) { ui.month = 0; S.year++; }
      if (S.year !== y0) persist();
      renderAll(); loadCal();
    }
    if (act === 'today') {
      S.year = now.getFullYear(); ui.month = now.getMonth(); ui.sel = todayKey(); persist(); renderAll(); loadCal();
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
      if (!confirm('플래너 기록을 모두 지울까요? Notion 저장본도 함께 지워집니다. (내보내기로 백업 먼저 권장)')) return;
      S = { ...defaults(S.year), showCal: S.showCal }; persist(); ui.sel = null; renderAll();
    }
  });
  $('#pl-file').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { S = validate(JSON.parse(await f.text())); persist(); ui.sel = null; renderAll(); loadCal(); }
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
      { id: crypto.randomUUID(), start: key(y, 1, 12), end: key(y, 1, 15), label: '제주 여행', color: PALETTE[6], fill: true },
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
  cloudLoad().finally(loadCal);
}
