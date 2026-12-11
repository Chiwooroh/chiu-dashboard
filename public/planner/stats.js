import { key, daysIn, todayKey, esc } from './date.js';

function habitStats(S, id) {
  const months = Array(12).fill(0);
  let longest = 0, run = 0, total = 0;
  const today = todayKey();
  let current = 0;
  for (let m = 0; m < 12; m++) {
    for (let d = 1; d <= daysIn(S.year, m); d++) {
      const k = key(S.year, m, d);
      const on = (S.marks[k] || []).includes(id);
      if (on) { months[m]++; total++; run++; longest = Math.max(longest, run); } else run = 0;
      if (k <= today) current = run;
    }
  }
  return { months, total, longest, current };
}

export function renderStats(el, S) {
  const keys = Object.keys(S.marks).filter((k) => k.startsWith(S.year) && S.marks[k].length);
  const memoN = Object.keys(S.memos).filter((k) => k.startsWith(S.year) && S.memos[k]).length;
  const tapeN = S.tapes.filter((t) => t.start.startsWith(S.year) || t.end.startsWith(S.year)).length;
  const days = new Set([...keys, ...Object.keys(S.memos).filter((k) => k.startsWith(S.year) && S.memos[k])]).size;

  const summary = [
    ['기록한 날', days, '일'], ['스티커', keys.reduce((a, k) => a + S.marks[k].length, 0), '개'],
    ['메모', memoN, '개'], ['테이프', tapeN, '줄'],
  ].map(([l, v, u]) => `<div class="pl-kpi"><span>${l}</span><b class="mono">${v}</b><small>${u}</small></div>`).join('');

  const cards = S.habits.map((h) => {
    const st = habitStats(S, h.id);
    const max = Math.max(1, ...st.months);
    const bars = st.months.map((v, i) =>
      `<div class="pl-bar" title="${i + 1}월 ${v}일"><i style="height:${(v / max) * 100}%;background:${h.color}"></i><span class="mono">${i + 1}</span></div>`).join('');
    return `<section class="pl-habit" style="--c:${h.color}">
      <header><b style="color:${h.color}">${h.sym}</b><h3>${esc(h.name)}</h3><span class="mono">${st.total}일</span></header>
      <div class="pl-bars">${bars}</div>
      <footer><span>최장 연속 <b class="mono">${st.longest}</b>일</span><span>현재 연속 <b class="mono">${st.current}</b>일</span></footer>
    </section>`;
  }).join('');

  el.innerHTML = `<div class="pl-stats"><h2><span class="mono">${S.year}</span> 기록</h2>
    <div class="pl-kpis">${summary}</div><div class="pl-habits">${cards}</div></div>`;
}
