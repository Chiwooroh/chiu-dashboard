const L = require("./_lib");

const d = (x) => (x ? x.start : null);
const de = (x) => (x ? x.end || x.start : null);

module.exports = async (req, res) => {
  try {
    if (!(await L.authed(req))) return L.send(res, 401, { error: "로그인이 필요해요." });
    const s = await L.getSettings();
    const now = new Date();
    // calendar window: Monday of last week .. +4 weeks (KST)
    const k = new Date(now.getTime() + 9 * 3600e3);
    const mon = new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate() - ((k.getUTCDay() + 6) % 7)) - 9 * 3600e3);
    const from = new Date(mon.getTime() - 7 * 864e5), to = new Date(mon.getTime() + 35 * 864e5);

    const [projects, papers, milestones, people, deadlines, blocks, ics, plans] = await Promise.all([
      L.queryAll(L.DB.Projects), L.queryAll(L.DB.Papers), L.queryAll(L.DB.Milestones), L.queryAll(L.DB.People),
      L.queryAll(L.DB.Deadlines), L.queryAll(L.DB.WorkBlocks, { filter: { property: "시간", date: { on_or_after: from.toISOString() } } }),
      s.ics ? fetch(s.ics).then((r) => (r.ok ? r.text() : "")).catch(() => "") : Promise.resolve(""),
      L.queryAll(L.DB.Plan2027, { sorts: [{ property: "순서", direction: "ascending" }] }).catch(() => []),
    ]);
    const PL = plans.map(L.flat).map((x) => ({
      id: x.id, url: x.url, title: x["할 일"], q: x["분기"], area: x["영역"], branch: x["갈래"],
      status: x["상태"], due: d(x["기한"]), memo: x["메모"], order: x["순서"],
    }));

    const P = projects.map(L.flat).map((p) => ({
      id: p.id, url: p.url, name: p.Name, status: p["상태"], category: p["분류"], priority: p["우선순위"],
      progress: p["진행률"] || 0, start: d(p["시작"]), end: d(p["마감"]), next: p["다음 결과물"], blocker: p["블로커"], memo: p["메모"],
      people: p["협업자"] || [], papers: p["논문"] || [], milestones: p["세부일정"] || [],
    }));
    const PA = papers.map(L.flat).map((p) => ({
      id: p.id, url: p.url, title: p.Title, stage: p["단계"], role: p["저자역할"], journal: p["타깃저널"], rank: p["등급"],
      progress: p["진행률"] || 0, due: d(p["마감"]), submitted: d(p["투고일"]), published: d(p["게재일"]),
      coauthorsText: p["공저자"], corresponding: p["교신저자"], doi: p.DOI, memo: p["메모"],
      people: p["공동연구자"] || [], projects: p["프로젝트"] || [], milestones: p["세부일정"] || [],
    }));
    const M = milestones.map(L.flat).map((m) => ({
      id: m.id, url: m.url, name: m.Name, start: d(m["기간"]), end: de(m["기간"]), kind: m["종류"], status: m["상태"],
      projects: m["프로젝트"] || [], papers: m["논문"] || [], owners: m["담당"] || [], output: m["결과물"], gcal: m.GCalEventId, memo: m["메모"],
    }));
    const PE = people.map(L.flat).map((p) => ({
      id: p.id, url: p.url, name: p.Name, org: p["소속"], titleText: p["직함"], relation: p["관계"], email: p["이메일"], memo: p["메모"],
      projects: p["프로젝트"] || [], papers: p["논문"] || [], milestones: p["담당 일정"] || [],
    }));
    const DL = deadlines.map(L.flat).map((x) => ({ id: x.id, url: x.url, name: x.Name, date: d(x["마감"]), kind: x["종류"], status: x["상태"], projects: x["프로젝트"] || [], papers: x["논문"] || [], gcal: x.GCalEventId }));
    const WB = blocks.map(L.flat).map((x) => ({ id: x.id, name: x["결과물"], start: d(x["시간"]), end: de(x["시간"]), status: x["상태"], projects: x["프로젝트"] || [], papers: x["논문"] || [], gcal: x.GCalEventId }));

    // classify calendar events: linked via GCalEventId, else by name match, else personal
    const byGcal = new Map();
    for (const x of [...M, ...DL, ...WB]) if (x.gcal) byGcal.set(x.gcal, x);
    const projNames = P.map((p) => [p.id, (p.name || "").toLowerCase()]);
    const events = L.parseICS(ics, from, to).map((e) => {
      const link = byGcal.get(e.id);
      let kind = "life", ref = null;
      if (link) {
        if (link.papers && link.papers.length) { kind = "paper"; ref = link.papers[0]; }
        else if (link.projects && link.projects.length) { kind = "proj"; ref = link.projects[0]; }
      }
      if (kind === "life") {
        const t = e.title.toLowerCase();
        const hit = projNames.find(([, n]) => n && n.length >= 2 && t.includes(n));
        if (hit) { kind = "proj"; ref = hit[0]; }
        else if (/^\[(블록|마감)\]/.test(e.title)) kind = "proj";
      }
      return { ...e, kind, ref };
    });
    // Plan2027 deadlines inside the calendar window show up as all-day "plan" events.
    for (const p of PL) {
      if (!p.due || p.status === "완료") continue;
      const st = new Date(p.due.slice(0, 10) + "T00:00:00+09:00");
      if (st < from || st >= to) continue;
      events.push({ id: "plan-" + p.id, title: "[계획] " + p.title, start: st.toISOString(), end: new Date(st.getTime() + 864e5).toISOString(), allDay: true, kind: "plan", ref: p.id });
    }

    return L.send(res, 200, {
      generatedAt: now.toISOString(), weekStart: mon.toISOString(), calendar: !!s.ics,
      projects: P, papers: PA, milestones: M, people: PE, deadlines: DL, blocks: WB, events, plan: PL,
    });
  } catch (e) {
    return L.send(res, 500, { error: "데이터를 불러오지 못했어요: " + e.message });
  }
};
