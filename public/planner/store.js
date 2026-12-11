const KEY = 'chiu-planner:v1';

export const PALETTE = [
  'oklch(0.62 0.18 25)',   // red
  'oklch(0.72 0.15 70)',   // amber
  'oklch(0.68 0.15 145)',  // green
  'oklch(0.62 0.13 245)',  // blue
  'oklch(0.6 0.16 300)',   // violet
  'oklch(0.66 0.16 350)',  // pink
  'oklch(0.65 0.1 200)',   // teal
  'oklch(0.55 0.02 260)',  // gray
];
export const SYMBOLS = ['●', '★', '■', '♥', '▲', '◆', '✚', '✓'];

const defaultYear = () => { const t = new Date(); return t.getFullYear() + (t.getMonth() >= 10 ? 1 : 0); };

export const defaults = (year = defaultYear()) => ({
  year,
  habits: [
    { id: 'h1', sym: '●', name: '운동', color: PALETTE[0] },
    { id: 'h2', sym: '★', name: '독서', color: PALETTE[1] },
    { id: 'h3', sym: '■', name: '공부', color: PALETTE[3] },
    { id: 'h4', sym: '♥', name: '쉼', color: PALETTE[5] },
  ],
  marks: {},  // 'YYYY-MM-DD' -> [habitId]
  memos: {},  // 'YYYY-MM-DD' -> text
  tapes: [],  // {id,start,end,label,color}
  theme: 'auto',
});

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...defaults(), ...JSON.parse(raw) };
  } catch { /* corrupted storage -> defaults */ }
  return defaults();
}

export const save = (S) => localStorage.setItem(KEY, JSON.stringify(S));

export function validate(o) {
  if (!o || typeof o !== 'object') throw new Error('JSON 객체가 아닙니다');
  if (!Array.isArray(o.habits) || typeof o.marks !== 'object' || typeof o.memos !== 'object' || !Array.isArray(o.tapes)) {
    throw new Error('플래너 백업 파일 형식이 아닙니다');
  }
  return { ...defaults(), ...o };
}
