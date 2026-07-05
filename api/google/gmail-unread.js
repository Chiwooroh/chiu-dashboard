const utils = require('../_utils');

module.exports = async function(req, res) {
  utils.cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  try {
    const token = await utils.getGoogleToken();
    const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages?q=is:unread+is:inbox&maxResults=1',
      { headers: { Authorization: `Bearer ${token}` } });
    const d = await r.json();
    res.json({ unread: d.resultSizeEstimate || 0, source: 'google' });
  } catch (e) { res.json({ unread: 0, error: e.message }); }
}
