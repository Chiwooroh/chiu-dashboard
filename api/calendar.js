// Google Calendar events for one whole year (KST), for the planner tab. Read-only, from the private iCal feed in settings.
const L = require("./_lib");

module.exports = async (req, res) => {
  try {
    if (!(await L.authed(req))) return L.send(res, 401, { error: "로그인이 필요해요." });
    const y = Number(new URL(req.url, "http://x").searchParams.get("year")) || new Date().getFullYear();
    if (!Number.isInteger(y) || y < 2000 || y > 2100) return L.send(res, 400, { error: "year 값이 올바르지 않아요." });
    const s = await L.getSettings();
    if (!s.ics) return L.send(res, 200, { calendar: false, year: y, events: [] });
    const r = await fetch(s.ics);
    if (!r.ok) throw new Error(`캘린더 주소 응답 ${r.status}`);
    const from = new Date(Date.UTC(y, 0, 1) - 9 * 3600e3), to = new Date(Date.UTC(y + 1, 0, 1) - 9 * 3600e3);
    return L.send(res, 200, { calendar: true, year: y, events: L.parseICS(await r.text(), from, to) }, { "Cache-Control": "private, max-age=300" });
  } catch (e) {
    return L.send(res, 500, { error: "캘린더를 불러오지 못했어요: " + e.message });
  }
};
