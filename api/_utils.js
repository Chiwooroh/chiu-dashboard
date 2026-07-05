// Shared utilities for Vercel API routes

const NOTION_API = "https://api.notion.com/v1";
const NOTION_VER = "2022-06-28";

// Notion DB IDs
export const DB_IDS = {
  tasks: "394653ed-f64e-8128-8c52-e6ca9a7a9214",
  projects: "394653ed-f64e-8166-8537-f1138153082b",
  papers: "394653ed-f64e-8169-90ef-cfa00cb63c6c",
  daily_plan: "394653ed-f64e-8176-886a-feaf2df798b4",
};

export function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

export async function getGoogleToken() {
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

export async function notionQuery(dbId, filter = null, sorts = null) {
  const body = { page_size: 100 };
  if (filter) body.filter = filter;
  if (sorts) body.sorts = sorts;
  const r = await fetch(`${NOTION_API}/databases/${dbId}/query`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.NOTION_TOKEN}`,
      "Notion-Version": NOTION_VER,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const d = await r.json();
  return d.results || [];
}

// Notion property extractors
export function nTxt(p, k) {
  const v = p[k];
  if (!v) return "";
  if (v.title) return v.title.map(t => t.plain_text).join("");
  if (v.rich_text) return v.rich_text.map(t => t.plain_text).join("");
  return "";
}
export function nSel(p, k) { return p[k]?.select?.name || ""; }
export function nNum(p, k) { return p[k]?.number ?? 0; }
export function nMSel(p, k) { return p[k]?.multi_select?.map(s => s.name) || []; }
export function nDate(p, k) { return p[k]?.date?.start || ""; }
export function nUrl(p, k) { return p[k]?.url || ""; }
