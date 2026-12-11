import { key, daysIn, holiday, todayKey, sortPair, tapesOn, esc, WD } from './date.js';

export function renderMonth(el, S, ui) {
  const y = S.year, m = ui.month;
  const today = todayKey();
  const hab = Object.fromEntries(S.habits.map((h) => [h.id, h]));
  const prev = ui.preview ? sortPair(ui.preview) : null;
  const first = new Date(y, m, 1).getDay();
  const out = [
    `<div class="mv-nav"><button class="btn ghost" data-act="mprev" aria-label="이전 달">‹</button>`,
    `<h2><span class="mono">${y}.</span>${m + 1}월</h2>`,
    `<button class="btn ghost" data-act="mnext" aria-label="다음 달">›</button></div>`,
    `<div class="mv">`,
    ...WD.map((w, i) => `<div class="mv-head ${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${w}</div>`),
  ];
  for (let i = 0; i < first; i++) out.push('<div class="mv-cell void"></div>');
  for (let d = 1; d <= daysIn(y, m); d++) {
    const k = key(y, m, d);
    const wd = (first + d - 1) % 7;
    const hol = holiday(k);
    const cls = ['mv-cell'];
    if (wd === 6) cls.push('sat');
    if (wd === 0 || hol) cls.push('sun');
    if (k === today) cls.push('today');
    if (k === ui.sel) cls.push('sel');
    if (prev && prev[0] <= k && k <= prev[1]) cls.push('pv');
    const on = tapesOn(S, k);
    const fill = on.find((t) => t.fill);
    if (fill) cls.push('filled');
    const tapes = on.map((t) => `<i class="mtape ${t === fill ? 'fl' : ''} ${t.gcal ? 'gcal' : ''}" style="--c:${t.color}">${t.time ? `<span class="mono">${t.time}</span> ` : ''}${esc(t.label)}</i>`).join('');
    const marks = (S.marks[k] || []).map((id) => hab[id] ? `<b style="color:${hab[id].color}">${hab[id].sym}</b>` : '').join('');
    out.push(`<div class="${cls.join(' ')}" data-date="${k}"${fill ? ` style="--fc:${fill.color}"` : ''}>
      <div class="mv-day"><span class="mono">${d}</span>${hol ? `<small>${hol}</small>` : ''}<span class="marks">${marks}</span></div>
      ${tapes}${S.memos[k] ? `<p class="mv-memo">${esc(S.memos[k])}</p>` : ''}</div>`);
  }
  out.push('</div>');
  el.innerHTML = out.join('');
}
