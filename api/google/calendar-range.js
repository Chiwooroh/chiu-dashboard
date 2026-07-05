import { getGoogleToken, cors } from '../_utils.js';

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  try {
    const token = await getGoogleToken();
    const start = req.query.start || new Date().toISOString().slice(0, 10);
    const end = req.query.end || new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${start}T00:00:00Z&timeMax=${end}T23:59:59Z&maxResults=50&singleEvents=true&orderBy=startTime`,
      { headers: { Authorization: `Bearer ${token}` } });
    const d = await r.json();
    const events = (d.items || []).map(e => ({
      id: e.id, title: e.summary || '', start: e.start?.dateTime || e.start?.date || '',
      end: e.end?.dateTime || e.end?.date || '', location: e.location || '', all_day: !!e.start?.date,
    }));
    res.json({ events, count: events.length, source: 'google' });
  } catch (e) { res.json({ events: [], error: e.message }); }
}
