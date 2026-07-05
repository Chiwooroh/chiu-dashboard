import { notionQuery, DB_IDS, cors, nTxt, nSel, nNum, nMSel, nDate, nUrl } from '../_utils.js';

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  try {
    const stage = req.query.stage;
    const filter = stage ? { property: 'Stage', select: { equals: stage } } : null;
    const results = await notionQuery(DB_IDS.papers, filter, [{ property: 'Priority', direction: 'ascending' }]);
    const papers = results.map(r => { const p = r.properties; return {
      id: r.id, title: nTxt(p,'Title'), stage: nSel(p,'Stage'),
      target_journal: nTxt(p,'TargetJournal'), journal_if: nNum(p,'JournalIF'),
      journal_rank: nSel(p,'JournalRank'), authors: nTxt(p,'Authors'),
      corresponding: nTxt(p,'Corresponding'), research_topic: nTxt(p,'ResearchTopic'),
      keywords: nMSel(p,'Keywords'), submit_date: nDate(p,'SubmitDate'),
      accept_date: nDate(p,'AcceptDate'), publish_date: nDate(p,'PublishDate'),
      deadline: nDate(p,'Deadline'), progress: nNum(p,'Progress'),
      doi: nUrl(p,'DOI'), notes: nTxt(p,'Notes'), priority: nSel(p,'Priority'),
      category: nSel(p,'Category'),
    }; });
    res.json({ papers, count: papers.length, source: 'notion' });
  } catch (e) { res.json({ papers: [], error: e.message }); }
}
