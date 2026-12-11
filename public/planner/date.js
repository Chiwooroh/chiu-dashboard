export const pad = (n) => String(n).padStart(2, '0');
// m is 0-based
export const key = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
export const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();
export const WD = ['일', '월', '화', '수', '목', '금', '토'];

// Fixed solar holidays only. Lunar holidays (설날·추석·부처님오신날) are not included yet.
const FIXED = {
  '01-01': '신정', '03-01': '삼일절', '05-05': '어린이날', '06-06': '현충일',
  '08-15': '광복절', '10-03': '개천절', '10-09': '한글날', '12-25': '성탄절',
};
export const holiday = (k) => FIXED[k.slice(5)] || null;

export const todayKey = () => { const t = new Date(); return key(t.getFullYear(), t.getMonth(), t.getDate()); };

export const sortPair = ([a, b]) => (a <= b ? [a, b] : [b, a]);

export function rangeKeys(a, b) {
  [a, b] = sortPair([a, b]);
  const out = [];
  for (let d = parseKey(a); ; d.setDate(d.getDate() + 1)) {
    const k = key(d.getFullYear(), d.getMonth(), d.getDate());
    out.push(k);
    if (k >= b) break;
  }
  return out;
}

export const tapesOn = (S, k) => S.tapes.filter((t) => t.start <= k && k <= t.end).sort((a, b) => a.start.localeCompare(b.start));

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const fmtLong = (k) => { const d = parseKey(k); return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 (${WD[d.getDay()]})`; };
export const fmtShort = (k) => { const d = parseKey(k); return `${d.getMonth() + 1}.${d.getDate()}`; };
