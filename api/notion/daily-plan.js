const utils = require('../_utils');

module.exports = async function(req, res) {
  utils.cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();

  try {
    const date = req.query.date; // YYYY-MM-DD
    if (!date) return res.json({ plan: null, error: 'date param required' });

    const filter = {
      property: 'Date',
      date: { equals: date }
    };

    const results = await utils.notionQuery(utils.DB_IDS.daily_plan, filter);

    if (!results.length) {
      return res.json({ plan: null });
    }

    const r = results[0];
    const p = r.properties;

    const title = utils.nTxt(p, 'Title');
    const focusRaw = utils.nTxt(p, 'Focus');
    const timeBlocksRaw = utils.nTxt(p, 'TimeBlocks');
    const preview = utils.nTxt(p, 'Preview');
    const review = utils.nTxt(p, 'Review');

    // Parse Focus into array (split by numbered items or newlines)
    const focus = focusRaw
      ? focusRaw.split(/\s*\d+\)\s*|\n/).filter(Boolean).map(function(s) { return s.trim(); })
      : [];

    // Parse TimeBlocks: "07:20-08:00 아침유산소 | 08:40-09:10 보카복습 | ..."
    const schedule = parseTimeBlocks(timeBlocksRaw);

    res.json({
      plan: {
        title: title,
        date: date,
        focus: focus,
        schedule: schedule,
        preview: preview,
        review: review
      }
    });
  } catch (e) {
    res.json({ plan: null, error: e.message });
  }
};

function parseTimeBlocks(raw) {
  if (!raw) return [];

  var blocks = raw.split('|').map(function(b) { return b.trim(); }).filter(Boolean);

  return blocks.map(function(block) {
    // Match pattern: "HH:MM-HH:MM description" or "HH:MM-HH:MM description"
    var match = block.match(/^(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})\s+(.+)$/);
    if (match) {
      return {
        time_start: match[1],
        time_end: match[2],
        title: match[3].trim(),
        category: detectCategory(match[3])
      };
    }
    // Fallback: just time_start
    var fallback = block.match(/^(\d{1,2}:\d{2})\s+(.+)$/);
    if (fallback) {
      return {
        time_start: fallback[1],
        time_end: '',
        title: fallback[2].trim(),
        category: detectCategory(fallback[2])
      };
    }
    return { time_start: '', time_end: '', title: block, category: '' };
  });
}

function detectCategory(title) {
  var t = title.toLowerCase();
  if (/유산소|운동|걷기|조깅|사이클/.test(t)) return 'personal';
  if (/reading|listening|speaking|writing|toefl|보카|인강|santa|모의고사|오답|shadowing/.test(t)) return 'research';
  if (/논문|paper/.test(t)) return 'research';
  if (/cv|sop|컨택|교수|유학/.test(t)) return 'admin';
  if (/점심|저녁|샤워|휴식|취침/.test(t)) return '';
  return '';
}
