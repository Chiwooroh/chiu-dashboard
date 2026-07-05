const NOTION_API = "https://api.notion.com/v1";
const NOTION_VER = "2022-06-28";

const DB_IDS = {
  tasks: "394653ed-f64e-8128-8c52-e6ca9a7a9214",
  projects: "394653ed-f64e-8166-8537-f1138153082b",
  papers: "394653ed-f64e-8169-90ef-cfa00cb63c6c",
  daily_plan: "394653ed-f64e-8176-886a-feaf2df798b4",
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

module.exports = { DB_IDS, cors, getGoogleToken, notionQuery, nTxt, nSel, nNum, nMSel, nDate, nUrl };
