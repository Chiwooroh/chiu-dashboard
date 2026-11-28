const crypto = require("crypto");
const L = require("./_lib");

const ICS_RE = /^https:\/\/calendar\.google\.com\/calendar\/ical\/[^\s/]+\/private-[A-Za-z0-9]+\/basic\.ics$/;

async function testIcs(url) {
  const r = await fetch(url);
  if (!r.ok) return false;
  const t = await r.text();
  return t.includes("BEGIN:VCALENDAR");
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = async (req, res) => {
  try {
    const s = await L.getSettings(req.method === "POST");
    if (req.method === "GET") {
      return L.send(res, 200, { setup: !!s.passwordHash, authed: await L.authed(req), calendar: !!s.ics });
    }
    if (req.method !== "POST") return L.send(res, 405, { error: "method" });
    const b = await L.readJson(req);

    if (b.action === "setup") {
      if (s.passwordHash) return L.send(res, 409, { error: "이미 설정되어 있어요. 로그인해 주세요." });
      const code = String(b.code || "").trim().toUpperCase(), want = String(L.setupCode()).toUpperCase();
      if (!want || code.length !== want.length || !crypto.timingSafeEqual(Buffer.from(code), Buffer.from(want))) { await wait(800); return L.send(res, 403, { error: "설정 코드가 맞지 않아요." }); }
      if (String(b.password || "").length < 8) return L.send(res, 400, { error: "비밀번호는 8자 이상으로 정해 주세요." });
      const next = { passwordHash: L.hashPassword(String(b.password)), sessionVersion: 1 };
      if (b.ics) {
        const u = String(b.ics).trim();
        if (!ICS_RE.test(u)) return L.send(res, 400, { error: "캘린더 주소 형식이 아니에요. 'iCal 형식의 비공개 주소'를 붙여 넣어 주세요." });
        if (!(await testIcs(u))) return L.send(res, 400, { error: "캘린더 주소를 열 수 없어요. 주소를 다시 확인해 주세요." });
        next.ics = u;
      }
      await L.saveSettings(next);
      return L.send(res, 200, { ok: true }, { "Set-Cookie": L.makeSession(1) });
    }

    if (b.action === "login") {
      if (!L.checkPassword(String(b.password || ""), s.passwordHash)) { await wait(900); return L.send(res, 401, { error: "비밀번호가 맞지 않아요." }); }
      return L.send(res, 200, { ok: true }, { "Set-Cookie": L.makeSession(s.sessionVersion || 1) });
    }

    if (b.action === "logout") return L.send(res, 200, { ok: true }, { "Set-Cookie": L.clearSession() });

    if (!(await L.authed(req))) return L.send(res, 401, { error: "로그인이 필요해요." });

    if (b.action === "calendar") {
      const u = String(b.ics || "").trim();
      if (!ICS_RE.test(u)) return L.send(res, 400, { error: "캘린더 주소 형식이 아니에요. 'iCal 형식의 비공개 주소'를 붙여 넣어 주세요." });
      if (!(await testIcs(u))) return L.send(res, 400, { error: "캘린더 주소를 열 수 없어요." });
      await L.saveSettings({ ...s, ics: u });
      return L.send(res, 200, { ok: true });
    }
    if (b.action === "password") {
      if (!L.checkPassword(String(b.current || ""), s.passwordHash)) { await wait(900); return L.send(res, 401, { error: "현재 비밀번호가 맞지 않아요." }); }
      if (String(b.next || "").length < 8) return L.send(res, 400, { error: "새 비밀번호는 8자 이상으로 정해 주세요." });
      const ver = (s.sessionVersion || 1) + 1;
      await L.saveSettings({ ...s, passwordHash: L.hashPassword(String(b.next)), sessionVersion: ver });
      return L.send(res, 200, { ok: true }, { "Set-Cookie": L.makeSession(ver) });
    }
    return L.send(res, 400, { error: "unknown action" });
  } catch (e) {
    return L.send(res, 500, { error: "서버 오류: " + e.message });
  }
};
