import { getGoogleToken, cors } from '../_utils.js';

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  try {
    const token = await getGoogleToken();
    const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages?q=is:unread+is:inbox&maxResults=1',
      { headers: { Authorization: `Bearer ${token}` } });
    const d = await r.json();
    res.json({ unread: d.resultSizeEstimate || 0, source: 'google' });
  } catch (e) { res.json({ unread: 0, error: e.message }); }
}
