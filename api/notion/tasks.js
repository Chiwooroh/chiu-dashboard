const utils = require('../_utils');

module.exports = async function(req, res) {
  utils.cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  try {
    const st = req.query.status, cat = req.query.category;
    const conds = [];
    if (st) conds.push({ property: 'Status', select: { equals: st } });
    if (cat) conds.push({ property: 'Category', select: { equals: cat } });
    const filter = conds.length === 1 ? conds[0] : conds.length > 1 ? { and: conds } : null;
    const results = await utils.notionQuery(utils.DB_IDS.tasks, filter);
    const tasks = results.map(r => { const p = r.properties; return {
      id: r.id, title: utils.nTxt(p,'Name'), status: utils.nSel(p,'Status'), priority: utils.nSel(p,'Priority'),
      category: utils.nSel(p,'Category'), assignee: utils.nTxt(p,'Assignee'), due_date: utils.nDate(p,'DueDate'),
    }; });
    res.json({ tasks, count: tasks.length, source: 'notion' });
  } catch (e) { res.json({ tasks: [], error: e.message }); }
}
