import { getGoogleToken, cors } from '../_utils.js';

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  try {
    const token = await getGoogleToken();
    const max = parseInt(req.query.max_results || '10');
    const q = req.query.query || 'is:inbox';
    const lr = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent(q)}&maxResults=${max}`,
      { headers: { Authorization: `Bearer ${token}` } });
    const ld = await lr.json();
    const emails = [];
    for (const ref of (ld.messages || []).slice(0, max)) {
      const mr = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${ref.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`,
        { headers: { Authorization: `Bearer ${token}` } });
      const msg = await mr.json();
      const h = {}; for (const x of (msg.payload?.headers || [])) h[x.name] = x.value;
      emails.push({ id: msg.id, from: h.From || '', subject: h.Subject || '', date: h.Date || '',
        snippet: msg.snippet || '', unread: (msg.labelIds || []).includes('UNREAD') });
    }
    res.json({ emails, count: emails.length, source: 'google' });
  } catch (e) { res.json({ emails: [], error: e.message }); }
}
