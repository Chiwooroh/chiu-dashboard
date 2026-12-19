// Shared helpers for Research Desk API (Vercel Node functions, no dependencies).
const crypto = require("crypto");

const DB = {
  Projects: "426653ed-f64e-812e-93af-d070eaa2e5b5",
  Papers: "426653ed-f64e-81cc-ab29-c2241c2438b7",
  Milestones: "426653ed-f64e-810c-9541-d19a9314e756",
  People: "426653ed-f64e-81ac-8112-e4dab3eba405",
  Deadlines: "426653ed-f64e-8136-957b-e5b5e6a2bb10",
  WorkBlocks: "426653ed-f64e-8188-b03a-effe06734b9e",
  Retro: "43b653ed-f64e-817e-8203-e46df33edf60",
  Plan2027: "43b653ed-f64e-817f-8f91-d75d820d9dd3",
};
const SETTINGS_PAGE = process.env.SETTINGS_PAGE || "426653ed-f64e-817a-9481-d1554e512a6e";
const TZ = "Asia/Seoul";

// ---------- http ----------
function send(res, status, body, headers = {}) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}
async function readJson(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks = [];
  for await (const c of req) chunks.push(c);
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"); } catch { return {}; }
}

// ---------- notion ----------
async function notion(method, path, body) {
  const r = await fetch("https://api.notion.com/v1" + path, {
    method,
    headers: {
      Authorization: "Bearer " + process.env.NOTION_TOKEN,
      "Notion-Version": "2022-06-28",
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error("Notion " + r.status + ": " + (await r.text()).slice(0, 300));
  return r.json();
}
async function queryAll(dbId, body = {}) {
  let out = [], cursor;
  do {
    const r = await notion("POST", `/databases/${dbId}/query`, { page_size: 100, ...body, ...(cursor ? { start_cursor: cursor } : {}) });
    out = out.concat(r.results);
    cursor = r.has_more ? r.next_cursor : null;
  } while (cursor);
  return out;
}
function flat(page) {
  const o = { id: page.id, url: page.url, edited: page.last_edited_time };
  for (const [k, v] of Object.entries(page.properties)) {
    const t = v.type, x = v[t];
    if (t === "title" || t === "rich_text") o[k] = x.map((p) => p.plain_text).join("");
    else if (t === "select" || t === "status") o[k] = x ? x.name : null;
    else if (t === "multi_select") o[k] = x.map((p) => p.name);
    else if (t === "date") o[k] = x ? { start: x.start, end: x.end } : null;
    else if (t === "relation") o[k] = x.map((p) => p.id);
    else if (t === "number" || t === "checkbox" || t === "url" || t === "email") o[k] = x;
    else o[k] = null;
  }
  return o;
}

// ---------- crypto ----------
// SESSION_SECRET if set; otherwise derived from the (already secret) Notion token,
// so the app needs no extra env vars. Rotating either one resets the dashboard setup.
function rootSecret() {
  const s = process.env.SESSION_SECRET || process.env.NOTION_TOKEN;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET / NOTION_TOKEN missing");
  return s;
}
function key() {
  return crypto.createHmac("sha256", rootSecret()).update("research-desk:key:v1").digest();
}
function setupCode() {
  if (process.env.SETUP_CODE) return process.env.SETUP_CODE;
  const h = crypto.createHmac("sha256", rootSecret()).update("research-desk:setup:v1").digest("hex").toUpperCase();
  return `${h.slice(0, 4)}-${h.slice(4, 8)}-${h.slice(8, 12)}`;
}
function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString("base64");
}
function decrypt(b64) {
  const b = Buffer.from(b64, "base64");
  const d = crypto.createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}
function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(pw, salt, 32);
  return salt.toString("base64") + ":" + h.toString("base64");
}
function checkPassword(pw, stored) {
  if (!stored) return false;
  const [s, h] = stored.split(":");
  const got = crypto.scryptSync(pw, Buffer.from(s, "base64"), 32);
  const want = Buffer.from(h, "base64");
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

// ---------- settings (encrypted JSON in a Notion code block) ----------
let settingsCache = null, settingsAt = 0;
async function codeBlock() {
  const r = await notion("GET", `/blocks/${SETTINGS_PAGE}/children?page_size=50`);
  return r.results.find((b) => b.type === "code");
}
async function getSettings(fresh = false) {
  if (!fresh && settingsCache && Date.now() - settingsAt < 60000) return settingsCache;
  const b = await codeBlock();
  const raw = b ? b.code.rich_text.map((t) => t.plain_text).join("") : "{}";
  let s = {};
  try {
    const j = JSON.parse(raw || "{}");
    s = j.enc ? JSON.parse(decrypt(j.enc)) : {};
  } catch { s = {}; }
  settingsCache = s; settingsAt = Date.now();
  return s;
}
async function saveSettings(s) {
  const b = await codeBlock();
  const enc = JSON.stringify({ v: 1, enc: encrypt(JSON.stringify(s)) });
  const parts = enc.match(/.{1,1900}/g) || [""];
  await notion("PATCH", `/blocks/${b.id}`, { code: { language: "json", rich_text: parts.map((p) => ({ type: "text", text: { content: p } })) } });
  settingsCache = s; settingsAt = Date.now();
}

// ---------- session cookie ----------
const COOKIE = "rd_session";
function sign(v) { return crypto.createHmac("sha256", key()).update(v).digest("base64url"); }
function makeSession(ver) {
  const exp = Date.now() + 30 * 864e5;
  const v = `${exp}.${ver}`;
  return `${COOKIE}=${v}.${sign(v)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${30 * 86400}`;
}
function clearSession() { return `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`; }
async function authed(req) {
  const m = (req.headers.cookie || "").match(new RegExp(COOKIE + "=([^;]+)"));
  if (!m) return false;
  const [exp, ver, sig] = m[1].split(".");
  if (!sig || sign(`${exp}.${ver}`) !== sig || Number(exp) < Date.now()) return false;
  const s = await getSettings();
  return String(s.sessionVersion || 1) === ver;
}

// ---------- calendar (ICS) ----------
function unfold(t) { return t.replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, ""); }
function parseDT(val, params) {
  // returns {date: Date (UTC instant), allDay}
  if (/VALUE=DATE(;|$)/.test(params) || /^\d{8}$/.test(val)) {
    const y = +val.slice(0, 4), mo = +val.slice(4, 6) - 1, d = +val.slice(6, 8);
    return { date: new Date(Date.UTC(y, mo, d) - 9 * 3600e3), allDay: true }; // midnight KST
  }
  const m = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (!m) return null;
  const [_, y, mo, d, h, mi, s, z] = m;
  const utc = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s);
  if (z) return { date: new Date(utc), allDay: false };
  const tz = (params.match(/TZID=([^;:]+)/) || [])[1] || TZ;
  return { date: new Date(utc - tzOffset(tz, utc) * 60e3), allDay: false };
}
function tzOffset(tz, utcGuess) {
  // minutes east of UTC for tz at that instant
  try {
    const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
    const p = Object.fromEntries(f.formatToParts(new Date(utcGuess)).map((x) => [x.type, x.value]));
    const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
    return Math.round((asUtc - utcGuess) / 60e3);
  } catch { return 540; }
}
const WD = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
function expand(ev, from, to) {
  const dur = ev.end - ev.start;
  if (!ev.rrule) return ev.start < to && ev.end > from ? [ev] : [];
  const r = Object.fromEntries(ev.rrule.split(";").map((kv) => kv.split("=")));
  const freq = r.FREQ, interval = +(r.INTERVAL || 1);
  const until = r.UNTIL ? parseDT(r.UNTIL, "").date : null;
  const count = r.COUNT ? +r.COUNT : Infinity;
  const byday = r.BYDAY ? r.BYDAY.split(",").map((d) => WD[d.slice(-2)]) : null;
  const out = []; let n = 0;
  const kst = (d) => new Date(d.getTime() + 9 * 3600e3); // shift to read KST wall clock via UTC getters
  const startK = kst(ev.start);
  const push = (t) => {
    n++;
    if (n > count || (until && t > until)) return false;
    const key = t.getTime();
    if (!ev.exdates.has(key) && t < to && new Date(key + dur) > from) out.push({ ...ev, start: new Date(key), end: new Date(key + dur), rrule: null });
    return true;
  };
  const limit = new Date(Math.min(to.getTime(), until ? until.getTime() + 1 : Infinity));
  if (freq === "DAILY") {
    for (let t = new Date(ev.start); t < limit; t = new Date(t.getTime() + interval * 864e5)) if (!push(t)) break;
  } else if (freq === "WEEKLY") {
    const days = byday || [startK.getUTCDay()];
    const weekStart = new Date(ev.start.getTime() - startK.getUTCDay() * 864e5);
    for (let w = 0; ; w += interval) {
      const ws = new Date(weekStart.getTime() + w * 7 * 864e5);
      if (ws > limit) break;
      for (const d of [...days].sort()) {
        const t = new Date(ws.getTime() + d * 864e5);
        if (t < ev.start) continue;
        if (t >= limit) break;
        if (!push(t)) return out;
      }
    }
  } else if (freq === "MONTHLY") {
    for (let i = 0; ; i += interval) {
      const t = new Date(Date.UTC(startK.getUTCFullYear(), startK.getUTCMonth() + i, startK.getUTCDate(), startK.getUTCHours(), startK.getUTCMinutes()) - 9 * 3600e3);
      if (t >= limit) break;
      if (!push(t)) break;
    }
  } else if (freq === "YEARLY") {
    for (let i = 0; ; i += interval) {
      const t = new Date(Date.UTC(startK.getUTCFullYear() + i, startK.getUTCMonth(), startK.getUTCDate(), startK.getUTCHours(), startK.getUTCMinutes()) - 9 * 3600e3);
      if (t >= limit) break;
      if (!push(t)) break;
    }
  }
  return out;
}
function parseICS(text, from, to) {
  const lines = unfold(text).split(/\r?\n/);
  const events = []; const overrides = []; let cur = null;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") { cur = { exdates: new Set() }; continue; }
    if (line === "END:VEVENT") {
      if (cur && cur.start && cur.status !== "CANCELLED") {
        if (!cur.end) cur.end = new Date(cur.start.getTime() + (cur.allDay ? 864e5 : 3600e3));
        (cur.recurrenceId ? overrides : events).push(cur);
      }
      cur = null; continue;
    }
    if (!cur) continue;
    const i = line.indexOf(":"); if (i < 0) continue;
    const head = line.slice(0, i), val = line.slice(i + 1);
    const [name, ...ps] = head.split(";"); const params = ps.join(";");
    if (name === "DTSTART") { const d = parseDT(val, params); if (d) { cur.start = d.date; cur.allDay = d.allDay; } }
    else if (name === "DTEND") { const d = parseDT(val, params); if (d) cur.end = d.date; }
    else if (name === "SUMMARY") cur.title = val.replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\n/gi, " ");
    else if (name === "LOCATION") cur.location = val.replace(/\\,/g, ",").replace(/\\n/gi, " ");
    else if (name === "UID") cur.uid = val;
    else if (name === "RRULE") cur.rrule = val;
    else if (name === "STATUS") cur.status = val;
    else if (name === "RECURRENCE-ID") { const d = parseDT(val, params); if (d) cur.recurrenceId = d.date.getTime(); }
    else if (name === "EXDATE") val.split(",").forEach((v) => { const d = parseDT(v, params); if (d) cur.exdates.add(d.date.getTime()); });
  }
  const ov = new Map(overrides.map((o) => [o.uid + "@" + o.recurrenceId, o]));
  let out = [];
  for (const ev of events) {
    for (const occ of expand(ev, from, to)) {
      const o = ov.get(ev.uid + "@" + occ.start.getTime());
      if (o) continue; // replaced by override below
      out.push(occ);
    }
  }
  for (const o of overrides) if (o.start < to && o.end > from) out.push(o);
  return out
    .map((e) => ({ id: (e.uid || "").split("@")[0], title: e.title || "(제목 없음)", location: e.location || "", start: e.start.toISOString(), end: e.end.toISOString(), allDay: !!e.allDay }))
    .sort((a, b) => a.start.localeCompare(b.start));
}

module.exports = { setupCode, DB, SETTINGS_PAGE, TZ, send, readJson, notion, queryAll, flat, getSettings, saveSettings, hashPassword, checkPassword, encrypt, decrypt, makeSession, clearSession, authed, parseICS };
