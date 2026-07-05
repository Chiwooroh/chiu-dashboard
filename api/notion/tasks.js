import { notionQuery, DB_IDS, cors, nTxt, nSel, nDate } from '../_utils.js';

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  try {
    const st = req.query.status, cat = req.query.category;
    const conds = [];
    if (st) conds.push({ property: 'Status', select: { equals: st } });
    if (cat) conds.push({ property: 'Category', select: { equals: cat } });
    const filter = conds.length === 1 ? conds[0] : conds.length > 1 ? { and: conds } : null;
    const results = await notionQuery(DB_IDS.tasks, filter);
    const tasks = results.map(r => { const p = r.properties; return {
      id: r.id, title: nTxt(p,'Name'), status: nSel(p,'Status'), priority: nSel(p,'Priority'),
      category: nSel(p,'Category'), assignee: nTxt(p,'Assignee'), due_date: nDate(p,'DueDate'),
    }; });
    res.json({ tasks, count: tasks.length, source: 'notion' });
  } catch (e) { res.json({ tasks: [], error: e.message }); }
}
