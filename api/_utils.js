const NOTION_API = "https://api.notion.com/v1";
const NOTION_VER = "2022-06-28";

const DB_IDS = {
  tasks: "63d27f76-2a8d-4eae-b45f-44376e021279",
  lists: "2d234d40-e575-4a08-b26a-37777bb2daf3",
  habits: "720ce4ea-03a1-454f-9685-607fe5112bd9",
  habit_log: "3f3da609-aa2e-4595-8b85-e11e05e45ee5",
  projects: "de8c6bbc-cd92-4e86-89d5-8afe491c5f0a",
  papers: "05566a08-2514-4ddd-9a7b-6b07cf20ff94",
};

function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

async function getGoogleToken() {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      refresh_token: process.env.GOOGLE_REFRESH_TOKEN,
      grant_type: "refresh_token",
    }),
  });
  const d = await r.json();
  return d.access_token;
}

async function notionQuery(dbId, filter, sorts) {
  const body = { page_size: 100 };
  if (filter) body.filter = filter;
  if (sorts) body.sorts = sorts;
  const r = await fetch(NOTION_API + "/databases/" + dbId + "/query", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + process.env.NOTION_TOKEN,
      "Notion-Version": NOTION_VER,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const d = await r.json();
  return d.results || [];
}

function nTxt(p, k) {
  const v = p[k]; if (!v) return "";
  if (v.title) return v.title.map(function(t){return t.plain_text}).join("");
  if (v.rich_text) return v.rich_text.map(function(t){return t.plain_text}).join("");
  return "";
}
function nSel(p, k) { return (p[k] && p[k].select && p[k].select.name) || ""; }
function nNum(p, k) { return (p[k] && p[k].number != null) ? p[k].number : 0; }
function nMSel(p, k) { return (p[k] && p[k].multi_select) ? p[k].multi_select.map(function(s){return s.name}) : []; }
function nDate(p, k) { return (p[k] && p[k].date && p[k].date.start) || ""; }
function nUrl(p, k) { return (p[k] && p[k].url) || ""; }
function nCheck(p, k) { return !!(p[k] && p[k].checkbox); }
function nRel(p, k) { return (p[k] && p[k].relation) ? p[k].relation.map(function(r){return r.id}) : []; }

// ── Write layer ──────────────────────────────────────────────
// Property builders (Notion 2022-06-28 format). Pass undefined/"" to skip.
const P = {
  title: function(v) { return { title: [{ text: { content: String(v || "") } }] }; },
  text: function(v) { return { rich_text: v ? [{ text: { content: String(v) } }] : [] }; },
  select: function(v) { return v ? { select: { name: String(v) } } : { select: null }; },
  msel: function(arr) { return { multi_select: (arr || []).map(function(n){ return { name: String(n) }; }) }; },
  checkbox: function(v) { return { checkbox: !!v }; },
  number: function(v) { return { number: (v == null || v === "") ? null : Number(v) }; },
  url: function(v) { return { url: v || null }; },
  date: function(start, end) { return start ? { date: { start: start, end: end || null } } : { date: null }; },
  relation: function(ids) { return { relation: (ids || []).filter(Boolean).map(function(id){ return { id: id }; }) }; },
};

// Build a Notion properties object from a spec map, skipping undefined values.
// spec = { PropName: ["type", value, extra?] }  e.g. { Name:["title","x"], Done:["checkbox",true] }
function buildProps(spec) {
  const out = {};
  Object.keys(spec).forEach(function(key) {
    const s = spec[key];
    if (!s) return;
    const type = s[0], val = s[1];
    if (val === undefined) return;
    out[key] = type === "date" ? P.date(val, s[2]) : P[type](val);
  });
  return out;
}

async function notionCreate(dbId, properties) {
  const r = await fetch(NOTION_API + "/pages", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + process.env.NOTION_TOKEN,
      "Notion-Version": NOTION_VER,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ parent: { database_id: dbId }, properties: properties }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d.message || ("Notion create failed " + r.status));
  return d;
}

async function notionUpdate(pageId, properties) {
  const r = await fetch(NOTION_API + "/pages/" + pageId, {
    method: "PATCH",
    headers: {
      Authorization: "Bearer " + process.env.NOTION_TOKEN,
      "Notion-Version": NOTION_VER,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ properties: properties }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d.message || ("Notion update failed " + r.status));
  return d;
}

async function notionArchive(pageId) {
  const r = await fetch(NOTION_API + "/pages/" + pageId, {
    method: "PATCH",
    headers: {
      Authorization: "Bearer " + process.env.NOTION_TOKEN,
      "Notion-Version": NOTION_VER,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ archived: true }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d.message || ("Notion archive failed " + r.status));
  return d;
}

// Edit-Key gate for write endpoints. Returns true if OK, else writes 401 and returns false.
function requireEditKey(req, res) {
  const expected = process.env.EDIT_KEY;
  if (!expected) return true; // not configured → allow (dev)
  const got = req.headers["x-edit-key"] || (req.query && req.query.key);
  if (got !== expected) {
    res.status(401).json({ ok: false, error: "invalid edit key" });
    return false;
  }
  return true;
}

// Parse a JSON body that may arrive as a string (Vercel serverless).
function readBody(req) {
  if (!req.body) return {};
  if (typeof req.body === "string") { try { return JSON.parse(req.body); } catch (e) { return {}; } }
  return req.body;
}

module.exports = {
  DB_IDS, cors, getGoogleToken, notionQuery, nTxt, nSel, nNum, nMSel, nDate, nUrl, nCheck, nRel,
  P, buildProps, notionCreate, notionUpdate, notionArchive, requireEditKey, readBody,
};
