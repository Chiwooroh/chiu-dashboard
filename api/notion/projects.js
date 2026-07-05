import { notionQuery, DB_IDS, cors, nTxt, nSel, nNum, nMSel, nDate } from '../_utils.js';

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  try {
    const cat = req.query.category, st = req.query.status;
    const conds = [];
    if (cat) conds.push({ property: 'Category', select: { equals: cat } });
    if (st) conds.push({ property: 'Status', select: { equals: st } });
    const filter = conds.length === 1 ? conds[0] : conds.length > 1 ? { and: conds } : null;
    const results = await notionQuery(DB_IDS.projects, filter, [{ property: 'Priority', direction: 'ascending' }]);
    const projects = results.map(r => { const p = r.properties; return {
      id: r.id, name: nTxt(p,'Name'), category: nSel(p,'Category'), status: nSel(p,'Status'),
      progress: nNum(p,'Progress'), lead: nTxt(p,'Lead'), members: nTxt(p,'Members'),
      description: nTxt(p,'Description'), priority: nSel(p,'Priority'), tags: nMSel(p,'Tags'),
      start_date: nDate(p,'StartDate'), end_date: nDate(p,'EndDate'), blockers: nTxt(p,'Blockers'),
    }; });
    res.json({ projects, count: projects.length, source: 'notion' });
  } catch (e) { res.json({ projects: [], error: e.message }); }
}
