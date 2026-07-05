const utils = require('../_utils');

module.exports = async function(req, res) {
  utils.cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  try {
    const stage = req.query.stage;
    const filter = stage ? { property: 'Stage', select: { equals: stage } } : null;
    const results = await utils.notionQuery(utils.DB_IDS.papers, filter, [{ property: 'Priority', direction: 'ascending' }]);
    const papers = results.map(r => { const p = r.properties; return {
      id: r.id, title: utils.nTxt(p,'Title'), stage: utils.nSel(p,'Stage'),
      target_journal: utils.nTxt(p,'TargetJournal'), journal_if: utils.nNum(p,'JournalIF'),
      journal_rank: utils.nSel(p,'JournalRank'), authors: utils.nTxt(p,'Authors'),
      corresponding: utils.nTxt(p,'Corresponding'), research_topic: utils.nTxt(p,'ResearchTopic'),
      keywords: utils.nMSel(p,'Keywords'), submit_date: utils.nDate(p,'SubmitDate'),
      accept_date: utils.nDate(p,'AcceptDate'), publish_date: utils.nDate(p,'PublishDate'),
      deadline: utils.nDate(p,'Deadline'), progress: utils.nNum(p,'Progress'),
      doi: utils.nUrl(p,'DOI'), notes: utils.nTxt(p,'Notes'), priority: utils.nSel(p,'Priority'),
      category: utils.nSel(p,'Category'),
    }; });
    res.json({ papers, count: papers.length, source: 'notion' });
  } catch (e) { res.json({ papers: [], error: e.message }); }
}
