// Planner data stored in Notion so it survives across devices.
// Lives in a child page "Planner Data" under the dashboard settings page, as readable JSON in a code block.
const L = require("./_lib");
const G = require("./_google");

const TITLE = "Planner Data";
const CHUNK = 1900, MAX_PARTS = 100; // Notion: ≤2000 chars per text object, ≤100 objects per block

async function findPage() {
  let cursor;
  do {
    const r = await L.notion("GET", `/blocks/${L.SETTINGS_PAGE}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ""}`);
    const hit = r.results.find((b) => b.type === "child_page" && b.child_page.title === TITLE);
    if (hit) return hit.id;
    cursor = r.has_more ? r.next_cursor : null;
  } while (cursor);
  return null;
}
async function findCode(pageId) {
  const r = await L.notion("GET", `/blocks/${pageId}/children?page_size=20`);
  return r.results.find((b) => b.type === "code") || null;
}
const toRich = (text) => (text.match(new RegExp(`[\\s\\S]{1,${CHUNK}}`, "g")) || [""]).map((p) => ({ type: "text", text: { content: p } }));

module.exports = async (req, res) => {
  try {
    if (!(await L.authed(req))) return L.send(res, 401, { error: "로그인이 필요해요." });
    const pageId = await findPage();

    if (req.method === "GET") {
      if (!pageId) return L.send(res, 200, { data: null, updatedAt: null });
      const b = await findCode(pageId);
      const raw = b ? b.code.rich_text.map((t) => t.plain_text).join("") : "";
      let doc = null;
      try { doc = raw ? JSON.parse(raw) : null; } catch { doc = null; }
      let data = doc?.data ?? null, updatedAt = doc?.updatedAt ?? null, gcal = null;
      // pick up edits/deletions made in Google Calendar to planner periods
      if (data) {
        try {
          const r = await G.pull(data.tapes || []);
          if (r.changed) { data = { ...data, tapes: r.tapes }; updatedAt = await write(pageId, data); }
          gcal = { ok: true };
        } catch (e) { gcal = { ok: false, error: e.message }; }
      }
      return L.send(res, 200, { data, updatedAt, gcal });
    }

    if (req.method !== "PUT") return L.send(res, 405, { error: "method" });
    const body = await L.readJson(req);
    const d = body.data;
    if (!d || typeof d !== "object" || !Array.isArray(d.habits) || !Array.isArray(d.tapes) || typeof d.marks !== "object" || typeof d.memos !== "object") {
      return L.send(res, 400, { error: "플래너 데이터 형식이 아니에요." });
    }
    let gcal = null;
    try { const n = await G.push(d.tapes); gcal = n ? { ok: true, ...n } : null; } catch (e) { gcal = { ok: false, error: e.message }; }
    const updatedAt = await write(pageId, d);
    return L.send(res, 200, { ok: true, updatedAt, gcal, synced: d.tapes.filter((t) => t.synced).map((t) => t.id) });
  } catch (e) {
    return L.send(res, e.status || 500, { error: "플래너 저장 실패: " + e.message });
  }
};

async function write(pageId, d) {
    const updatedAt = new Date().toISOString();
    const rich = toRich(JSON.stringify({ v: 1, updatedAt, data: d }));
    if (rich.length > MAX_PARTS) throw Object.assign(new Error("데이터가 너무 커요(약 190KB 한도)."), { status: 413 });

    if (!pageId) {
      await L.notion("POST", "/pages", {
        parent: { page_id: L.SETTINGS_PAGE },
        properties: { title: { title: [{ type: "text", text: { content: TITLE } }] } },
        children: [
          { object: "block", type: "paragraph", paragraph: { rich_text: [{ type: "text", text: { content: "Chiu Research Desk 플래너 탭의 저장소입니다. 대시보드가 자동으로 덮어쓰니 직접 고치지 마세요." } }] } },
          { object: "block", type: "code", code: { language: "json", rich_text: rich } },
        ],
      });
    } else {
      const b = await findCode(pageId);
      if (b) await L.notion("PATCH", `/blocks/${b.id}`, { code: { language: "json", rich_text: rich } });
      else await L.notion("PATCH", `/blocks/${pageId}/children`, { children: [{ object: "block", type: "code", code: { language: "json", rich_text: rich } }] });
    }
    return updatedAt;
}
