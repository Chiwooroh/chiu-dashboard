// Connect / disconnect Google Calendar write access (OAuth 2.0 web flow, offline access).
//   GET  /api/google?status=1   → { configured, connected }
//   GET  /api/google?start=1    → redirect to Google consent
//   GET  /api/google?code=…     → OAuth callback, stores the refresh token in Notion settings
//   POST /api/google {action:"disconnect"}
const crypto = require("crypto");
const L = require("./_lib");
const G = require("./_google");

const back = (res, msg) => { res.statusCode = 302; res.setHeader("Location", "/#plan"); res.setHeader("Set-Cookie", [`g_state=; Path=/api/google; HttpOnly; Secure; SameSite=Lax; Max-Age=0`, `g_msg=${encodeURIComponent(msg)}; Path=/; Secure; SameSite=Lax; Max-Age=60`]); res.end(); };

module.exports = async (req, res) => {
  try {
    if (!(await L.authed(req))) return L.send(res, 401, { error: "로그인이 필요해요." });
    const q = new URL(req.url, "http://x").searchParams;

    if (req.method === "POST") {
      const b = await L.readJson(req);
      if (b.action !== "disconnect") return L.send(res, 400, { error: "unknown action" });
      const s = await L.getSettings(true); delete s.gRefresh; await L.saveSettings(s);
      return L.send(res, 200, { ok: true });
    }

    if (q.get("status")) {
      const s = await L.getSettings();
      return L.send(res, 200, { configured: G.configured(), connected: G.configured() && !!s.gRefresh });
    }

    if (q.get("start")) {
      if (!G.configured()) return L.send(res, 503, { error: "서버에 GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET 이 없어요." });
      const state = crypto.randomBytes(16).toString("hex");
      const u = "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: G.redirectUri(req), response_type: "code",
        scope: G.SCOPE, access_type: "offline", prompt: "consent", include_granted_scopes: "true", state,
      });
      res.statusCode = 302;
      res.setHeader("Set-Cookie", `g_state=${state}; Path=/api/google; HttpOnly; Secure; SameSite=Lax; Max-Age=600`);
      res.setHeader("Location", u); return res.end();
    }

    if (q.get("error")) return back(res, "Google 연결 취소됨");
    if (q.get("code")) {
      const want = ((req.headers.cookie || "").match(/g_state=([a-f0-9]+)/) || [])[1];
      if (!want || want !== q.get("state")) return back(res, "Google 연결 실패: 상태값 불일치");
      const r = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        body: new URLSearchParams({ code: q.get("code"), client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, redirect_uri: G.redirectUri(req), grant_type: "authorization_code" }),
      });
      const j = await r.json();
      if (!r.ok || !j.refresh_token) return back(res, "Google 연결 실패: " + (j.error || "refresh token 없음"));
      const s = await L.getSettings(true); s.gRefresh = j.refresh_token; await L.saveSettings(s);
      return back(res, "Google 캘린더 연결됨");
    }
    return L.send(res, 400, { error: "unknown request" });
  } catch (e) {
    return L.send(res, 500, { error: "Google 연결 오류: " + e.message });
  }
};
