const utils = require('../_utils');

// Field maps for generic create/update: editKey -> [NotionPropName, type]
const SCHEMAS = {
  tasks: { db: utils.DB_IDS.tasks, titleKey: 'title', f: {
    title: ['Name', 'title'], listId: ['List', 'relation'], tags: ['Tags', 'msel'], priority: ['Priority', 'select'],
    done: ['Done', 'checkbox'], dueDate: ['DueDate', 'date'], startTime: ['StartTime', 'text'], endTime: ['EndTime', 'text'],
    recurrence: ['Recurrence', 'select'], note: ['Note', 'text'] } },
  projects: { db: utils.DB_IDS.projects, titleKey: 'name', f: {
    name: ['Name', 'title'], category: ['Category', 'select'], status: ['Status', 'select'], progress: ['Progress', 'number'],
    priority: ['Priority', 'select'], tags: ['Tags', 'msel'], startDate: ['StartDate', 'date'], endDate: ['EndDate', 'date'], description: ['Description', 'text'] } },
  papers: { db: utils.DB_IDS.papers, titleKey: 'title', f: {
    title: ['Title', 'title'], stage: ['Stage', 'select'], authors: ['Authors', 'text'], venue: ['Venue', 'text'],
    deadline: ['Deadline', 'date'], link: ['Link', 'url'], note: ['Note', 'text'] } },
  habits: { db: utils.DB_IDS.habits, titleKey: 'name', f: {
    name: ['Name', 'title'], icon: ['Icon', 'text'], color: ['Color', 'select'], freq: ['Freq', 'select'],
    goal: ['Goal', 'number'], reminderTime: ['ReminderTime', 'text'], archived: ['Archived', 'checkbox'] } },
  lists: { db: utils.DB_IDS.lists, titleKey: 'name', f: {
    name: ['Name', 'title'], folder: ['Folder', 'select'], color: ['Color', 'select'], sortOrder: ['SortOrder', 'number'] } },
};

function specFromFields(schema, fields) {
  const spec = {};
  Object.keys(fields || {}).forEach(function(k) {
    const m = schema.f[k]; if (!m) return;
    const type = m[1], val = fields[k];
    if (type === 'relation') spec[m[0]] = ['relation', val ? [val] : []];
    else spec[m[0]] = [type, val];
  });
  return spec;
}

// Consolidated Notion writes (Hobby plan function-count limit).
// POST body: { action, ... }
//   action: 'create'|'update'|'archive' (generic, needs db) OR legacy 'task-create'|'task-update'|'habit-check'
module.exports = async function(req, res) {
  utils.cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  if (!utils.requireEditKey(req, res)) return;

  const b = utils.readBody(req);
  const action = b.action || req.query.action;
  try {
    if (action === 'create') {
      const sc = SCHEMAS[b.db]; if (!sc) return res.status(400).json({ ok: false, error: 'unknown db' });
      const fields = b.fields || {};
      if (!fields[sc.titleKey] || !String(fields[sc.titleKey]).trim()) return res.status(400).json({ ok: false, error: '제목이 필요합니다' });
      const page = await utils.notionCreate(sc.db, utils.buildProps(specFromFields(sc, fields)));
      return res.json({ ok: true, id: page.id });
    }
    if (action === 'update') {
      const sc = SCHEMAS[b.db]; if (!sc) return res.status(400).json({ ok: false, error: 'unknown db' });
      if (!b.id) return res.status(400).json({ ok: false, error: 'id required' });
      const spec = specFromFields(sc, b.fields || {});
      if (!Object.keys(spec).length) return res.status(400).json({ ok: false, error: 'no fields' });
      await utils.notionUpdate(b.id, utils.buildProps(spec));
      return res.json({ ok: true });
    }
    if (action === 'archive') {
      if (!b.id) return res.status(400).json({ ok: false, error: 'id required' });
      await utils.notionArchive(b.id);
      return res.json({ ok: true });
    }
    if (action === 'task-create') {
      if (!b.title || !String(b.title).trim()) return res.status(400).json({ ok: false, error: 'title required' });
      const props = utils.buildProps({
        Name: ['title', String(b.title).trim()],
        List: b.listId ? ['relation', [b.listId]] : undefined,
        Tags: ['msel', b.tags || []],
        Priority: b.priority ? ['select', b.priority] : undefined,
        Done: ['checkbox', false],
        DueDate: b.dueDate ? ['date', b.dueDate] : undefined,
        StartTime: ['text', b.startTime || ''],
        EndTime: ['text', b.endTime || ''],
        Recurrence: b.recurrence ? ['select', b.recurrence] : undefined,
        Note: ['text', b.note || ''],
      });
      const page = await utils.notionCreate(utils.DB_IDS.tasks, props);
      return res.json({ ok: true, id: page.id });
    }

    if (action === 'task-update') {
      if (!b.id) return res.status(400).json({ ok: false, error: 'id required' });
      const spec = {};
      if (b.title !== undefined) spec.Name = ['title', b.title];
      if (b.listId !== undefined) spec.List = ['relation', b.listId ? [b.listId] : []];
      if (b.tags !== undefined) spec.Tags = ['msel', b.tags];
      if (b.priority !== undefined) spec.Priority = ['select', b.priority];
      if (b.done !== undefined) spec.Done = ['checkbox', !!b.done];
      if (b.dueDate !== undefined) spec.DueDate = ['date', b.dueDate || ''];
      if (b.startTime !== undefined) spec.StartTime = ['text', b.startTime];
      if (b.endTime !== undefined) spec.EndTime = ['text', b.endTime];
      if (b.recurrence !== undefined) spec.Recurrence = ['select', b.recurrence];
      if (b.note !== undefined) spec.Note = ['text', b.note];
      if (!Object.keys(spec).length) return res.status(400).json({ ok: false, error: 'no fields to update' });
      await utils.notionUpdate(b.id, utils.buildProps(spec));
      return res.json({ ok: true });
    }

    if (action === 'habit-check') {
      if (!b.habitId || !b.date) return res.status(400).json({ ok: false, error: 'habitId and date required' });
      const done = b.done !== false;
      const rows = await utils.notionQuery(utils.DB_IDS.habit_log, { property: 'Date', date: { equals: b.date } });
      const existing = rows.find(function(r) {
        return utils.nRel(r.properties, 'Habit').some(function(id) { return id.replace(/-/g, '') === String(b.habitId).replace(/-/g, ''); });
      });
      if (existing) {
        await utils.notionUpdate(existing.id, utils.buildProps({ Done: ['checkbox', done] }));
        return res.json({ ok: true, id: existing.id, created: false });
      }
      const page = await utils.notionCreate(utils.DB_IDS.habit_log, utils.buildProps({
        Name: ['title', b.date], Habit: ['relation', [b.habitId]], Date: ['date', b.date], Done: ['checkbox', done],
      }));
      return res.json({ ok: true, id: page.id, created: true });
    }

    return res.status(400).json({ ok: false, error: 'unknown action: ' + action });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
};
