import { key, daysIn, holiday, todayKey, sortPair, tapesOn, esc, WD } from './date.js';

export function renderYear(el, S, ui) {
  const today = todayKey();
  const hab = Object.fromEntries(S.habits.map((h) => [h.id, h]));
  const prev = ui.preview ? sortPair(ui.preview) : null;
  const out = [`<div class="yg">`, `<div class="yg-corner mono">${S.year}</div>`];
  for (let d = 1; d <= 31; d++) out.push(`<div class="yg-head mono">${d}</div>`);

  for (let m = 0; m < 12; m++) {
    out.push(`<div class="yg-month"><b class="mono">${m + 1}</b>월</div>`);
    const n = daysIn(S.year, m);
    for (let d = 1; d <= 31; d++) {
      if (d > n) { out.push(`<div class="yg-cell void"></div>`); continue; }
      const k = key(S.year, m, d);
      const wd = new Date(S.year, m, d).getDay();
      const hol = holiday(k);
      const cls = ['yg-cell'];
      if (wd === 6) cls.push('sat');
      if (wd === 0 || hol) cls.push('sun');
      if (k === today) cls.push('today');
      if (k === ui.sel) cls.push('sel');
      if (prev && prev[0] <= k && k <= prev[1]) cls.push('pv');

      const on = tapesOn(S, k);
      // filled periods paint the whole cell (first one wins); the rest stay thin bars
      const fill = on.find((t) => t.fill);
      if (fill) cls.push('filled');
      const head = (t) => k === t.start || d === 1;
      const fillLbl = fill && head(fill) ? `<em class="flbl">${esc(fill.label)}</em>` : '';
      const tapes = on.filter((t) => t !== fill).slice(0, 2).map((t, i) =>
        `<i class="tape ${t.gcal ? 'gcal' : ''}" style="--c:${t.color};--i:${i}">${head(t) ? `<em>${esc(t.label)}</em>` : ''}</i>`).join('');
      const marks = (S.marks[k] || []).map((id) => hab[id] ? `<b style="color:${hab[id].color}">${hab[id].sym}</b>` : '').join('');
      const memo = S.memos[k];
      const title = [k, WD[wd], hol, ...on.map((t) => (t.time ? t.time + ' ' : '') + t.label), memo].filter(Boolean).join(' · ');
      out.push(`<div class="${cls.join(' ')}" data-date="${k}" title="${esc(title)}"${fill ? ` style="--fc:${fill.color}"` : ''}>${fillLbl}${tapes}<span class="marks">${marks}</span>${memo ? '<span class="memo-dot"></span>' : ''}</div>`);
    }
  }
  out.push('</div>');
  el.innerHTML = out.join('');
}
