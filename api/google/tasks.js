import { getGoogleToken, cors } from '../_utils.js';

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  try {
    const token = await getGoogleToken();
    const lr = await fetch('https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=20',
      { headers: { Authorization: `Bearer ${token}` } });
    const ld = await lr.json();
    let all = [];
    for (const tl of (ld.items || [])) {
      const tr = await fetch(`https://tasks.googleapis.com/tasks/v1/lists/${tl.id}/tasks?maxResults=50&showCompleted=false`,
        { headers: { Authorization: `Bearer ${token}` } });
      const td = await tr.json();
      for (const t of (td.items || [])) {
        all.push({ id: t.id, title: t.title || '', notes: t.notes || '', due: t.due || '',
          status: t.status || '', list_name: tl.title, list_id: tl.id });
      }
    }
    res.json({ tasks: all, count: all.length, source: 'google' });
  } catch (e) { res.json({ tasks: [], error: e.message }); }
}
