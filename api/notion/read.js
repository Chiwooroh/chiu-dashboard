const utils = require('../_utils');

// Consolidated Notion reads (Hobby plan function-count limit).
// GET ?kind=tasks|lists|habits|habit-log|projects|papers
module.exports = async function(req, res) {
  utils.cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  const kind = req.query.kind;
  try {
    if (kind === 'tasks') {
      let filter = null;
      if (req.query.done === 'true') filter = { property: 'Done', checkbox: { equals: true } };
      else if (req.query.done === 'false') filter = { property: 'Done', checkbox: { equals: false } };
      const rows = await utils.notionQuery(utils.DB_IDS.tasks, filter);
      const tasks = rows.map(function(r) { const p = r.properties; return {
        id: r.id, title: utils.nTxt(p, 'Name'), listId: (utils.nRel(p, 'List')[0]) || '',
        tags: utils.nMSel(p, 'Tags'), priority: utils.nSel(p, 'Priority'), done: utils.nCheck(p, 'Done'),
        due_date: utils.nDate(p, 'DueDate'), start_time: utils.nTxt(p, 'StartTime'), end_time: utils.nTxt(p, 'EndTime'),
        recurrence: utils.nSel(p, 'Recurrence'), note: utils.nTxt(p, 'Note'),
      }; });
      return res.json({ tasks: tasks, count: tasks.length, source: 'notion' });
    }
    if (kind === 'lists') {
      const rows = await utils.notionQuery(utils.DB_IDS.lists, null, [{ property: 'SortOrder', direction: 'ascending' }]);
      const lists = rows.map(function(r) { const p = r.properties; return {
        id: r.id, name: utils.nTxt(p, 'Name'), folder: utils.nSel(p, 'Folder'), color: utils.nSel(p, 'Color'), sort_order: utils.nNum(p, 'SortOrder'),
      }; });
      return res.json({ lists: lists, count: lists.length, source: 'notion' });
    }
    if (kind === 'habits') {
      const rows = await utils.notionQuery(utils.DB_IDS.habits, null);
      const habits = rows.map(function(r) { const p = r.properties; return {
        id: r.id, name: utils.nTxt(p, 'Name'), icon: utils.nTxt(p, 'Icon'), color: utils.nSel(p, 'Color'),
        freq: utils.nSel(p, 'Freq'), goal: utils.nNum(p, 'Goal'), reminder_time: utils.nTxt(p, 'ReminderTime'), archived: utils.nCheck(p, 'Archived'),
      }; }).filter(function(h) { return !h.archived; });
      return res.json({ habits: habits, count: habits.length, source: 'notion' });
    }
    if (kind === 'habit-log') {
      const conds = [];
      if (req.query.from) conds.push({ property: 'Date', date: { on_or_after: req.query.from } });
      if (req.query.to) conds.push({ property: 'Date', date: { on_or_before: req.query.to } });
      const filter = conds.length === 1 ? conds[0] : conds.length > 1 ? { and: conds } : null;
      const rows = await utils.notionQuery(utils.DB_IDS.habit_log, filter);
      const logs = rows.map(function(r) { const p = r.properties; return {
        id: r.id, habit_id: (utils.nRel(p, 'Habit')[0]) || '', date: utils.nDate(p, 'Date'), done: utils.nCheck(p, 'Done'),
      }; });
      return res.json({ logs: logs, count: logs.length, source: 'notion' });
    }
    if (kind === 'projects') {
      const cat = req.query.category, st = req.query.status;
      const conds = [];
      if (cat) conds.push({ property: 'Category', select: { equals: cat } });
      if (st) conds.push({ property: 'Status', select: { equals: st } });
      const filter = conds.length === 1 ? conds[0] : conds.length > 1 ? { and: conds } : null;
      const rows = await utils.notionQuery(utils.DB_IDS.projects, filter, [{ property: 'Priority', direction: 'ascending' }]);
      const projects = rows.map(function(r) { const p = r.properties; return {
        id: r.id, name: utils.nTxt(p, 'Name'), category: utils.nSel(p, 'Category'), status: utils.nSel(p, 'Status'),
        progress: utils.nNum(p, 'Progress'), priority: utils.nSel(p, 'Priority'), tags: utils.nMSel(p, 'Tags'),
        start_date: utils.nDate(p, 'StartDate'), end_date: utils.nDate(p, 'EndDate'), description: utils.nTxt(p, 'Description'),
      }; });
      return res.json({ projects: projects, count: projects.length, source: 'notion' });
    }
    if (kind === 'papers') {
      const stage = req.query.stage;
      const filter = stage ? { property: 'Stage', select: { equals: stage } } : null;
      const rows = await utils.notionQuery(utils.DB_IDS.papers, filter);
      const papers = rows.map(function(r) { const p = r.properties; return {
        id: r.id, title: utils.nTxt(p, 'Title'), stage: utils.nSel(p, 'Stage'), authors: utils.nTxt(p, 'Authors'),
        venue: utils.nTxt(p, 'Venue'), deadline: utils.nDate(p, 'Deadline'), link: utils.nUrl(p, 'Link'), note: utils.nTxt(p, 'Note'),
      }; });
      return res.json({ papers: papers, count: papers.length, source: 'notion' });
    }
    return res.status(400).json({ error: 'unknown kind: ' + kind });
  } catch (e) { res.json({ error: e.message }); }
};
