const utils = require('../_utils');

module.exports = async function(req, res) {
  utils.cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  try {
    const cat = req.query.category, st = req.query.status;
    const conds = [];
    if (cat) conds.push({ property: 'Category', select: { equals: cat } });
    if (st) conds.push({ property: 'Status', select: { equals: st } });
    const filter = conds.length === 1 ? conds[0] : conds.length > 1 ? { and: conds } : null;
    const results = await utils.notionQuery(utils.DB_IDS.projects, filter, [{ property: 'Priority', direction: 'ascending' }]);
    const projects = results.map(r => { const p = r.properties; return {
      id: r.id, name: utils.nTxt(p,'Name'), category: utils.nSel(p,'Category'), status: utils.nSel(p,'Status'),
      progress: utils.nNum(p,'Progress'), lead: utils.nTxt(p,'Lead'), members: utils.nTxt(p,'Members'),
      description: utils.nTxt(p,'Description'), priority: utils.nSel(p,'Priority'), tags: utils.nMSel(p,'Tags'),
      start_date: utils.nDate(p,'StartDate'), end_date: utils.nDate(p,'EndDate'), blockers: utils.nTxt(p,'Blockers'),
    }; });
    res.json({ projects, count: projects.length, source: 'notion' });
  } catch (e) { res.json({ projects: [], error: e.message }); }
}
