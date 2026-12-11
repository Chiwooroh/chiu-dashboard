// Google Calendar write access for planner periods (all-day events on the primary calendar).
// Client id/secret come from Vercel env; the refresh token is kept in the encrypted Notion settings (gRefresh).
const L = require("./_lib");

const SCOPE = "https://www.googleapis.com/auth/calendar.events";
const API = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const configured = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
const redirectUri = (req) => `https://${req.headers.host}/api/google`;

async function token() {
  const s = await L.getSettings();
  if (!configured() || !s.gRefresh) return null;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, refresh_token: s.gRefresh, grant_type: "refresh_token" }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error("Google 인증 만료 — 다시 연결해 주세요 (" + (j.error || r.status) + ")");
  return j.access_token;
}
async function gapi(tok, method, path = "", body) {
  const r = await fetch(API + path, { method, headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 204 || r.status === 410) return null; // deleted / already gone
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("Google Calendar " + r.status + ": " + (j.error?.message || ""));
  return j;
}

const addDay = (k, n) => { const d = new Date(k + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const evDates = (ev) => {
  const s = ev.start.date || ev.start.dateTime.slice(0, 10);
  const e = ev.end.date ? addDay(ev.end.date, -1) : ev.end.dateTime.slice(0, 10);
  return [s, e < s ? s : e];
};

// every event the planner created, keyed by planner period id
async function tagged(tok) {
  const out = new Map(); let page;
  do {
    const q = new URLSearchParams({ privateExtendedProperty: "chiuPlanner=1", maxResults: "2500", singleEvents: "true", ...(page ? { pageToken: page } : {}) });
    const j = await gapi(tok, "GET", "?" + q);
    for (const ev of j.items || []) if (ev.status !== "cancelled") out.set(ev.extendedProperties?.private?.plannerId, ev);
    page = j.nextPageToken;
  } while (page);
  return out;
}

const body = (t) => ({
  summary: t.label, start: { date: t.start }, end: { date: addDay(t.end, 1) }, transparency: "transparent",
  description: "Chiu 플래너 › 기간 입력으로 만든 일정입니다.",
  extendedProperties: { private: { chiuPlanner: "1", plannerId: t.id } },
});

// planner → Google: create / update / delete so the calendar matches the planner's periods
async function push(tapes) {
  const tok = await token(); if (!tok) return null;
  const evs = await tagged(tok), n = { created: 0, updated: 0, deleted: 0 };
  for (const t of tapes) {
    const ev = evs.get(t.id); evs.delete(t.id);
    if (!ev) { await gapi(tok, "POST", "", body(t)); n.created++; }
    else {
      const [s, e] = evDates(ev);
      if (ev.summary !== t.label || s !== t.start || e !== t.end) { await gapi(tok, "PATCH", "/" + ev.id, body(t)); n.updated++; }
    }
    t.synced = true;
  }
  for (const ev of evs.values()) { await gapi(tok, "DELETE", "/" + ev.id); n.deleted++; }
  return n;
}

// Google → planner: adopt title/date edits made in Google Calendar; drop periods deleted there
async function pull(tapes) {
  const tok = await token(); if (!tok) return { tapes, changed: false };
  const evs = await tagged(tok); let changed = false;
  const out = [];
  for (const t of tapes) {
    const ev = evs.get(t.id);
    if (!ev) { if (t.synced) { changed = true; continue; } out.push(t); continue; }
    const [s, e] = evDates(ev);
    if (ev.summary !== t.label || s !== t.start || e !== t.end) { changed = true; out.push({ ...t, label: ev.summary || t.label, start: s, end: e }); }
    else out.push(t);
  }
  return { tapes: out, changed };
}

module.exports = { SCOPE, configured, redirectUri, token, push, pull };
