// Retro answers (GET) and Plan2027 status updates (POST). Data lives in Notion only.
const L = require("./_lib");

const STATUSES = ["예정", "진행중", "완료", "보류", "확인필요"];
const norm = (id) => String(id || "").replace(/-/g, "");

module.exports = async (req, res) => {
  try {
    if (!(await L.authed(req))) return L.send(res, 401, { error: "로그인이 필요해요." });

    if (req.method === "POST") {
      const b = await L.readJson(req);
      if (!b.id || !STATUSES.includes(b.status)) return L.send(res, 400, { error: "잘못된 요청이에요." });
      const page = await L.notion("GET", `/pages/${encodeURIComponent(b.id)}`);
      if (norm(page.parent && page.parent.database_id) !== norm(L.DB.Plan2027)) return L.send(res, 403, { error: "계획 항목만 바꿀 수 있어요." });
      await L.notion("PATCH", `/pages/${encodeURIComponent(b.id)}`, { properties: { 상태: { select: { name: b.status } } } });
      return L.send(res, 200, { ok: true });
    }

    const rows = await L.queryAll(L.DB.Retro, { sorts: [{ property: "순서", direction: "ascending" }] });
    const retro = rows.map(L.flat).map((r) => ({
      id: r.id, url: r.url, q: r["질문"], section: r["섹션"], kind: r["구분"], area: r["영역"],
      status: r["상태"], answer: r["답변"], extra: r["보충"], order: r["순서"], year: r["연도"],
    }));
    return L.send(res, 200, { retro });
  } catch (e) {
    return L.send(res, 500, { error: "회고 데이터를 불러오지 못했어요: " + e.message });
  }
};
