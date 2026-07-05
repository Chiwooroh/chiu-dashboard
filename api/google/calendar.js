import { getGoogleToken, cors } from '../_utils.js';

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  try {
    const token = await getGoogleToken();
    const days = parseInt(req.query.days || '7');
    const now = new Date();
    const timeMin = now.toISOString();
    const timeMax = new Date(now.getTime() + days * 86400000).toISOString();
    const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${timeMin}&timeMax=${timeMax}&maxResults=30&singleEvents=true&orderBy=startTime`,
      { headers: { Authorization: `Bearer ${token}` } });
    const d = await r.json();
    const events = (d.items || []).map(e => ({
      id: e.id, title: e.summary || '', start: e.start?.dateTime || e.start?.date || '',
      end: e.end?.dateTime || e.end?.date || '', location: e.location || '', all_day: !!e.start?.date,
    }));
    res.json({ events, count: events.length, source: 'google' });
  } catch (e) { res.json({ events: [], error: e.message }); }
}
