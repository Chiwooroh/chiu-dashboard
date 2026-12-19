// Chiu Research Desk — client
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const DAY = 864e5, KST = 9 * 3600e3;
const WD = ["일", "월", "화", "수", "목", "금", "토"];
const STAGES = ["아이디어", "집필중", "내부검토", "투고완료", "심사중", "리비전", "재투고", "게재확정", "게재완료"];
const STAGE_SHORT = { 아이디어: "아이디어", 집필중: "집필", 내부검토: "검토", 투고완료: "투고", 심사중: "심사", 리비전: "리비전", 재투고: "재투고", 게재확정: "확정", 게재완료: "게재" };

// ---------- date helpers (all display in KST) ----------
const k = (x) => new Date(new Date(x).getTime() + KST); // read with getUTC*
const ymd = (x) => k(x).toISOString().slice(0, 10);
const dayStart = (x) => new Date(Date.parse(ymd(x) + "T00:00:00+09:00"));
const parse = (s) => (s ? (s.length === 10 ? new Date(s + "T00:00:00+09:00") : new Date(s)) : null);
const md = (s) => { if (!s) return "–"; const d = k(parse(s)); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`; };
const hm = (x) => k(x).toISOString().slice(11, 16);
const dDays = (s) => Math.round((dayStart(parse(s)) - dayStart(new Date())) / DAY);
const ddayTxt = (n) => (n === 0 ? "D-day" : n > 0 ? `D-${n}` : `D+${-n}`);
const pct = (v) => Math.round((v || 0) * (v > 1 ? 1 : 100));

let DATA = null, weekOffset = 0;
const byId = (arr) => new Map(arr.map((x) => [x.id, x]));
let PM, PAM, PEM;

// ---------- api ----------
async function api(path, body) {
  const r = await fetch(path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin" } : { credentials: "same-origin" });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || r.statusText), { status: r.status });
  return j;
}

// ---------- gate (setup / login) ----------
function gate(mode) {
  $("#app").hidden = true;
  const g = $("#gate"); g.hidden = false;
  g.className = "gate pad";
  g.innerHTML = mode === "setup" ? `
  <form id="gf" autocomplete="on">
    <h1>Research Desk 처음 설정</h1>
    <p>한 번만 하면 돼요. 비밀번호를 정하고, 원하면 Google 캘린더도 연결하세요.</p>
    <div class="field"><label for="code">설정 코드</label><input id="code" autocomplete="one-time-code" required><small>Claude가 알려준 일회용 코드예요.</small></div>
    <div class="field"><label for="pw">새 비밀번호</label><input id="pw" type="password" autocomplete="new-password" minlength="8" required><small>8자 이상</small></div>
    <div class="field"><label for="ics">Google 캘린더 비공개 주소 (선택)</label><input id="ics" type="url" inputmode="url" placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"><small>캘린더 설정 › 캘린더 통합 › iCal 형식의 비공개 주소. 나중에 설정에서 넣어도 돼요.</small></div>
    <div class="err" id="gerr"></div>
    <button class="btn" id="gbtn">설정 완료</button>
  </form>` : `
  <form id="gf" autocomplete="on">
    <h1>Chiu Research Desk</h1>
    <p>프로젝트 · 논문 · 일정</p>
    <input type="text" name="username" value="chiu" autocomplete="username" hidden>
    <div class="field"><label for="pw">비밀번호</label><input id="pw" type="password" autocomplete="current-password" required autofocus></div>
    <div class="err" id="gerr"></div>
    <button class="btn" id="gbtn">들어가기</button>
  </form>`;
  $("#gf").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#gbtn"); btn.disabled = true; $("#gerr").textContent = "";
    try {
      if (mode === "setup") await api("/api/auth", { action: "setup", code: $("#code").value.trim(), password: $("#pw").value, ics: $("#ics").value.trim() });
      else await api("/api/auth", { action: "login", password: $("#pw").value });
      boot();
    } catch (err) { $("#gerr").textContent = err.message; btn.disabled = false; }
  });
}

// ---------- tooltip ----------
const tip = $("#tip");
document.addEventListener("mousemove", (e) => {
  const g = e.target.closest && e.target.closest("[data-tip]");
  if (g) { tip.textContent = g.dataset.tip; tip.style.left = e.clientX + 12 + "px"; tip.style.top = e.clientY + 12 + "px"; tip.style.opacity = 1; } else tip.style.opacity = 0;
});

// ---------- tabs ----------
$$(".tabs button").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.v)));
function showTab(v) {
  $$(".tabs button").forEach((x) => x.setAttribute("aria-selected", x.dataset.v === v));
  $$(".view").forEach((s) => (s.hidden = s.dataset.view !== v));
  history.replaceState(null, "", "#" + v);
}

// ---------- shared bits ----------
const ini = (n) => { n = String(n || "?").replace(/^(Prof\.|Dr\.)\s*/, ""); const w = n.split(/\s+/); if (/^[A-Za-z]/.test(w[0])) return (w[0][0] + (w[1] || "")[0]).toUpperCase(); return w[0].length >= 3 ? w[0].slice(1, 3) : w[0]; };
const person = (id) => PEM.get(id);
const avs = (ids) => `<span class="avs">${ids.map(person).filter(Boolean).slice(0, 5).map((p) => `<span class="av" data-tip="${esc(p.name)} · ${esc(p.relation || "")}">${esc(ini(p.name))}</span>`).join("")}</span>`;
const empty = (title, hint) => `<div class="empty"><b>${esc(title)}</b><span>${hint}</span></div>`;
const isOpen = (m) => !["완료", "취소"].includes(m.status);
const isLate = (m) => m.status === "지연" || (isOpen(m) && m.end && dDays(m.end) < 0);
const msStatus = (m) => (isLate(m) ? "지연" : m.status || "예정");
const srcOf = (m) => {
  if (m.papers?.length && PAM.get(m.papers[0])) return { k: "paper", name: PAM.get(m.papers[0]).title };
  if (m.projects?.length && PM.get(m.projects[0])) return { k: "proj", name: PM.get(m.projects[0]).name };
  return { k: "proj", name: "" };
};
const openLink = (url) => (url ? `<a class="open" href="${esc(url)}" target="_blank" rel="noopener">Notion ↗</a>` : "");

// ---------- overview ----------
function renderHome() {
  const now = new Date(), kn = k(now);
  $("#today").textContent = `${kn.getUTCMonth() + 1}월 ${kn.getUTCDate()}일 ${WD[kn.getUTCDay()]}요일`;
  const P = DATA.projects, PA = DATA.papers, M = DATA.milestones;
  const activeP = P.filter((p) => !["완료", "보류"].includes(p.status));
  const activePa = PA.filter((p) => !["게재완료", "리젝"].includes(p.stage));
  const ws = new Date(DATA.weekStart), we = new Date(ws.getTime() + 7 * DAY);
  const weekMs = M.filter((m) => m.end && parse(m.end) >= ws && parse(m.end) < we && m.status !== "취소");
  const late = M.filter(isLate);
  const dues = [
    ...DATA.deadlines.filter((d) => d.date && d.status !== "완료").map((d) => ({ n: d.name, s: d.date })),
    ...PA.filter((p) => p.due && !["게재완료", "리젝"].includes(p.stage)).map((p) => ({ n: p.title, s: p.due })),
    ...M.filter((m) => m.kind === "제출" && isOpen(m) && m.end).map((m) => ({ n: m.name, s: m.end })),
  ].filter((x) => dDays(x.s) >= 0).sort((a, b) => parse(a.s) - parse(b.s));
  const avg = activeP.length ? Math.round(activeP.reduce((a, p) => a + pct(p.progress), 0) / activeP.length) : 0;
  const cnt = (st) => activePa.filter((p) => p.stage === st).length;
  $("#todaySub").textContent = `이번 주 ${md(ws.toISOString())}–${md(new Date(we - DAY).toISOString())}` + (late.length ? ` · 지연된 세부 일정 ${late.length}건` : " · 지연 없음");
  $("#kpis").innerHTML = [
    ["진행 중 프로젝트", activeP.length, activeP.length ? `평균 진행률 ${avg}%` : "아직 없음", ""],
    ["진행 중 논문", activePa.length, `심사 ${cnt("심사중")} · 리비전 ${cnt("리비전")}`, ""],
    ["이번 주 세부 일정", `${weekMs.filter((m) => m.status === "완료").length}<small style="font-size:14px;color:var(--muted)">/${weekMs.length}</small>`, "완료 / 전체", ""],
    ["지연", late.length, late[0] ? `${esc(late[0].name)}${late[0].owners[0] && person(late[0].owners[0]) ? " · " + esc(person(late[0].owners[0]).name) : ""}` : "없음", late.length ? "alert" : ""],
    ["다음 마감", dues[0] ? ddayTxt(dDays(dues[0].s)) : "–", dues[0] ? esc(dues[0].n) : "예정된 마감 없음", ""],
    planKpi(),
  ].map(([l, v, s, c]) => `<div class="kpi ${c}" ${c === "plan" ? 'data-goto="retro" role="button" tabindex="0" style="cursor:pointer"' : ""}><span class="l">${l}</span><span class="v">${v}</span><span class="s">${s}</span></div>`).join("");

  // agenda (this week, from calendar)
  $("#agendaTitle").textContent = `이번 주 일정 · ${md(ws.toISOString())}–${md(new Date(we - DAY).toISOString())}`;
  if (!DATA.calendar) $("#agenda").outerHTML = `<div id="agenda">${empty("Google 캘린더가 아직 연결되지 않았어요", "오른쪽 위 ⚙︎ 설정에서 iCal 비공개 주소를 붙여 넣으면 이번 주 일정이 여기 나와요.")}</div>`;
  else {
    const todayY = ymd(now);
    $("#agenda").className = "agenda";
    $("#agenda").innerHTML = Array.from({ length: 7 }, (_, i) => {
      const day = new Date(ws.getTime() + i * DAY), y = ymd(day), kd = k(day);
      const evs = DATA.events.filter((e) => (e.allDay ? y >= ymd(e.start) && y < ymd(e.end) : ymd(e.start) === y));
      return `<div class="day ${y === todayY ? "today" : ""}"><h3><span>${WD[kd.getUTCDay()]} ${kd.getUTCDate()}</span>${y === todayY ? "<span>오늘</span>" : ""}</h3>${evs.length ? evs.map((e) => `<div class="ev ${e.kind}">${esc(e.title)}<small>${e.allDay ? "종일" : hm(e.start) + "–" + hm(e.end)}${e.location ? " · " + esc(e.location) : ""}</small></div>`).join("") : '<span class="meta">일정 없음</span>'}</div>`;
    }).join("");
  }

  const soonMs = M.filter((m) => isLate(m) || (isOpen(m) && m.end && dDays(m.end) >= 0 && dDays(m.end) <= 14));
  const soonPl = (DATA.plan || []).filter((p) => p.due && !["완료", "보류"].includes(p.status) && dDays(p.due) <= 14).map((p) => ({ plan: true, ...p, name: p.title, end: p.due }));
  const soon = [...soonMs, ...soonPl].sort((a, b) => parse(a.end) - parse(b.end)).slice(0, 8);
  $("#soon").innerHTML = soon.length ? soon.map((m) => { if (m.plan) { const n = dDays(m.end);
    return `<div class="r" data-goto="retro" style="cursor:pointer"><span class="kind k-plan">계획</span><div style="min-width:0"><div class="t">${esc(m.name)}</div><div class="s">${esc([m.q, m.area, m.branch !== "공통" ? m.branch : ""].filter(Boolean).join(" · "))}</div></div>${n < 0 ? `<span class="pill st-지연">지연 ${-n}일</span>` : `<span class="dday ${n <= 7 ? "hot" : ""}">${ddayTxt(n)}</span>`}</div>`; } const s = srcOf(m), n = dDays(m.end), o = m.owners.map(person).filter(Boolean)[0];
    return `<div class="r"><span class="kind k-${s.k}">${s.k === "paper" ? "논문" : "프로젝트"}</span><div style="min-width:0"><div class="t">${esc(m.name)}</div><div class="s">${esc(s.name)}${o ? " · " + esc(o.name) : ""}</div></div>${isLate(m) ? `<span class="pill st-지연">지연 ${-n}일</span>` : `<span class="dday ${n <= 7 ? "hot" : ""}">${ddayTxt(n)}</span>`}</div>`; }).join("")
    : empty("14일 안에 끝나야 할 세부 일정이 없어요", "일정 매니저에게 “○○ 프로젝트 세부 일정 잡아줘”라고 말하면 여기에 나타나요.");

  const wait = M.filter((m) => m.owners.length && isOpen(m) && m.kind !== "회의").sort((a, b) => parse(a.end || "9999-12-31") - parse(b.end || "9999-12-31")).slice(0, 7);
  $("#waiting").innerHTML = wait.length ? wait.map((m) => { const o = person(m.owners[0]); const s = srcOf(m);
    return `<div class="r"><span class="av">${esc(ini(o?.name))}</span><div style="min-width:0"><div class="t">${esc(m.name)}</div><div class="s">${esc(o?.name || "")} · ${esc(s.name)}</div></div><span class="pill st-${msStatus(m)}">${msStatus(m)} · ${md(m.end)}</span></div>`; }).join("")
    : empty("협업자가 맡은 일이 없어요", "세부 일정의 ‘담당’에 사람을 연결하면 누구를 기다리는지 여기서 보여요.");
}

function planKpi() {
  const PL = DATA.plan || [];
  if (!PL.length) return ["2027 계획", "–", "Plan2027 없음", ""];
  const done = PL.filter((p) => p.status === "완료").length;
  const next = PL.filter((p) => p.area === "연구" && /투고|제출/.test(p.title || "") && p.due && p.status !== "완료" && dDays(p.due) >= 0).sort((a, b) => parse(a.due) - parse(b.due))[0];
  return ["2027 계획", `${Math.round((done / PL.length) * 100)}<small style="font-size:14px;color:var(--muted)">%</small>`, next ? `다음 투고 ${esc((next.title.match(/^(P\d+|#\d+)/) || [""])[0])} ${ddayTxt(dDays(next.due))}` : `${done}/${PL.length} 완료`, "plan"];
}

// ---------- gantt ----------
function gantt(ms) {
  const rows = ms.filter((m) => m.start || m.end).map((m) => ({ ...m, s: parse(m.start || m.end), e: parse(m.end || m.start) }));
  if (!rows.length) return empty("세부 일정이 아직 없어요", "일정 매니저에게 단계(예: 데이터 수집 12/1–12/10, 담당 ○○)를 알려 주세요.");
  rows.sort((a, b) => a.s - b.s);
  const today = dayStart(new Date());
  const min = new Date(Math.min(...rows.map((r) => r.s), today)), max = new Date(Math.max(...rows.map((r) => r.e), today));
  const km = k(min), kx = k(max);
  const S = new Date(Date.UTC(km.getUTCFullYear(), km.getUTCMonth(), 1) - KST), E = new Date(Date.UTC(kx.getUTCFullYear(), kx.getUTCMonth() + 1, 1) - KST);
  const span = E - S, P = (x) => ((x - S) / span) * 100;
  let grid = "", months = "";
  for (let i = 0; ; i++) {
    const a = new Date(Date.UTC(km.getUTCFullYear(), km.getUTCMonth() + i, 1) - KST); if (a >= E) break;
    const b = new Date(Date.UTC(km.getUTCFullYear(), km.getUTCMonth() + i + 1, 1) - KST), ka = k(a);
    grid += `<div class="gweek" style="left:${P(a)}%"></div>`;
    months += `<span style="left:${(P(a) + P(b)) / 2}%">${String(ka.getUTCFullYear()).slice(2)}.${String(ka.getUTCMonth() + 1).padStart(2, "0")}</span>`;
  }
  const todayLine = `<div class="gtoday" style="left:${P(new Date())}%"></div>`;
  let html = `<div class="gh">세부 일정 · 담당</div><div class="gscale">${months}</div>`;
  for (const m of rows) {
    const st = msStatus(m), o = m.owners.map(person).filter(Boolean)[0], one = +m.s === +m.e;
    const t = `${m.name} · ${md(m.start || m.end)}${one ? "" : "–" + md(m.end)} · ${st}${o ? " · " + o.name : " · 나"}${m.output ? " · 결과물: " + m.output : ""}`;
    html += `<div class="gl"><span class="nm" title="${esc(m.name)}">${esc(m.name)}</span>${o ? `<span class="av" style="width:24px;height:24px;font-size:10px;margin-left:auto" data-tip="${esc(o.name)}">${esc(ini(o.name))}</span>` : '<span class="meta" style="margin-left:auto">나</span>'}</div>`;
    const bc = st === "완료" ? "done" : st === "지연" ? "late" : st === "예정" ? "todo" : "doing";
    html += `<div class="gtrack">${grid}${todayLine}${one || ["회의", "제출", "마일스톤"].includes(m.kind) && one ? `<div class="gdia" style="left:${P(m.s)}%;--bc:var(--${bc})" data-tip="${esc(t)}"></div>` : `<div class="gbar ${st}" style="left:${P(m.s)}%;width:${Math.max(1.2, P(new Date(+m.e + DAY)) - P(m.s))}%" data-tip="${esc(t)}">${st === "지연" ? "지연" : ""}</div>`}</div>`;
  }
  return `<div class="gantt"><div class="gt">${html}</div></div><div class="legend"><span style="--k:var(--done)"><i></i>완료</span><span style="--k:var(--doing)"><i></i>진행중</span><span style="--k:var(--todo)"><i></i>예정</span><span style="--k:var(--late)"><i></i>지연</span><span style="--k:var(--doing)"><i style="transform:rotate(45deg);width:9px;height:9px"></i>하루짜리(회의·제출)</span><span><i style="width:2px;height:12px;background:var(--late)"></i>오늘</span></div>`;
}
const peopleRow = (ids, sub) => { const ps = ids.map(person).filter(Boolean); return ps.length ? `<div class="people-row">${ps.map((p) => `<span class="person"><span class="av">${esc(ini(p.name))}</span><b>${esc(p.name)}</b><span>${esc(sub(p) || "")}</span></span>`).join("")}</div>` : '<span class="meta">아직 연결된 사람이 없어요</span>'; };

// ---------- projects ----------
let curProj = null;
function renderProjects() {
  const P = [...DATA.projects].sort((a, b) => (["완료", "보류"].includes(a.status) - ["완료", "보류"].includes(b.status)) || ((a.end || "9") > (b.end || "9") ? 1 : -1));
  if (!P.length) { $("#projPicker").innerHTML = ""; $("#projDetail").innerHTML = empty("프로젝트가 아직 없어요", "일정 매니저에게 “진행 중인 프로젝트 등록해줘: 이름, 기간, 함께하는 사람”이라고 말해 보세요."); return; }
  $("#projPicker").innerHTML = P.map((p) => `<button class="pick" style="--c:var(--proj)" data-id="${p.id}" aria-pressed="false"><span class="ln"><span class="t">${esc(p.name)}</span><span class="pill st-${esc(p.status)}">${esc(p.status || "–")}</span></span><span class="bar"><i style="width:${pct(p.progress)}%"></i></span><span class="ln"><span class="meta num">${pct(p.progress)}%${p.end ? " · ~" + md(p.end) : ""}</span>${avs(p.people)}</span></button>`).join("");
  $$("#projPicker .pick").forEach((b) => b.addEventListener("click", () => projDetail(b.dataset.id)));
  projDetail(curProj && PM.has(curProj) ? curProj : P[0].id);
}
function projDetail(id) {
  curProj = id; const p = PM.get(id);
  $$("#projPicker .pick").forEach((b) => b.setAttribute("aria-pressed", b.dataset.id === id));
  const ms = DATA.milestones.filter((m) => m.projects.includes(id));
  const done = ms.filter((m) => m.status === "완료").length, late = ms.filter(isLate);
  const blockers = [p.blocker, ...late.map((m) => `${m.name} 지연${m.owners[0] && person(m.owners[0]) ? " (" + person(m.owners[0]).name + ")" : ""}`)].filter(Boolean);
  const papers = p.papers.map((i) => PAM.get(i)).filter(Boolean);
  $("#projDetail").innerHTML = `<div class="detail-h"><div><span class="meta">${esc(p.category || "프로젝트")}${p.priority ? " · 우선순위 " + esc(p.priority) : ""}</span><h2>${esc(p.name)}</h2></div><div class="row-actions" style="align-items:center"><span class="pill st-${esc(p.status)}">${esc(p.status || "–")}</span>${openLink(p.url)}</div></div>
  <div class="facts"><div class="fact"><span class="l">진행률</span><span class="v num">${pct(p.progress)}%</span></div><div class="fact"><span class="l">기간</span><span class="v num">${md(p.start)}–${md(p.end)}</span></div><div class="fact"><span class="l">세부 일정</span><span class="v num">${done}/${ms.length} 완료</span></div><div class="fact"><span class="l">종료까지</span><span class="v num">${p.end ? ddayTxt(dDays(p.end)) : "–"}</span></div></div>
  ${blockers.length ? `<div class="note"><b>⚠ 막힌 것</b> ${esc(blockers.join(" · "))}</div>` : ""}
  <div><div class="sub-h">함께하는 사람</div>${peopleRow(p.people, (x) => x.relation)}</div>
  <div><div class="sub-h">세부 일정</div>${gantt(ms)}</div>
  <div class="g g-2"><div><div class="sub-h">다음 결과물</div><div style="font-weight:700">${esc(p.next || "–")}</div></div><div><div class="sub-h">연결된 논문</div><div class="links">${papers.length ? papers.map((x) => `<span class="link paper">📄 ${esc(x.title)}</span>`).join("") : '<span class="meta">없음</span>'}</div></div></div>`;
}

// ---------- papers ----------
let curPaper = null;
function renderPapers() {
  const PA = DATA.papers;
  $("#paperCount").textContent = `${PA.length}편`;
  const counts = Object.fromEntries(STAGES.map((s) => [s, PA.filter((p) => p.stage === s).length]));
  const mx = Math.max(1, ...Object.values(counts));
  const shown = STAGES.filter((s) => !["재투고", "게재확정"].includes(s) || counts[s]);
  $("#pipe").style.gridTemplateColumns = `repeat(${shown.length},minmax(0,1fr))`;
  $("#pipe").innerHTML = shown.map((s) => `<div><b>${counts[s]}</b><em><i style="width:${(counts[s] / mx) * 100}%"></i></em><span>${STAGE_SHORT[s]}</span></div>`).join("");
  if (!PA.length) { $("#paperPicker").innerHTML = ""; $("#paperDetail").innerHTML = empty("논문이 아직 없어요", "일정 매니저에게 “논문 등록해줘: 제목, 단계, 타깃 저널, 공저자”라고 말해 보세요."); return; }
  const order = (p) => (["게재완료", "리젝"].includes(p.stage) ? 1 : 0);
  const list = [...PA].sort((a, b) => order(a) - order(b) || STAGES.indexOf(b.stage) - STAGES.indexOf(a.stage));
  $("#paperPicker").innerHTML = list.map((p) => `<button class="pick" style="--c:var(--paper)" data-id="${p.id}" aria-pressed="false"><span class="t">${esc(p.title)}</span><span class="meta">${esc([p.journal, p.role].filter(Boolean).join(" · "))}</span><span class="ln"><span class="pill" style="--sc:var(--${p.stage === "리젝" ? "late" : "paper"})">${esc(p.stage || "–")}</span>${avs(p.people)}</span></button>`).join("");
  $$("#paperPicker .pick").forEach((b) => b.addEventListener("click", () => paperDetail(b.dataset.id)));
  paperDetail(curPaper && PAM.has(curPaper) ? curPaper : list[0].id);
}
function paperDetail(id) {
  curPaper = id; const p = PAM.get(id);
  $$("#paperPicker .pick").forEach((b) => b.setAttribute("aria-pressed", b.dataset.id === id));
  const steps = STAGES.filter((s) => !["재투고", "게재확정"].includes(s) || s === p.stage);
  const ci = steps.indexOf(p.stage);
  const ms = DATA.milestones.filter((m) => m.papers.includes(id));
  const proj = p.projects.map((i) => PM.get(i)).filter(Boolean)[0];
  $("#paperDetail").innerHTML = `<div class="detail-h"><div><span class="meta">${esc([p.role, p.rank].filter(Boolean).join(" · ") || "논문")}</span><h2>${esc(p.title)}</h2></div><div class="row-actions" style="align-items:center"><span class="pill" style="--sc:var(--${p.stage === "리젝" ? "late" : "paper"})">${esc(p.stage || "–")}</span>${openLink(p.url)}</div></div>
  <div class="stepper" style="grid-template-columns:repeat(${steps.length},minmax(0,1fr))">${steps.map((s, i) => `<div class="step ${i < ci ? "on" : i === ci ? "cur" : ""}"><i></i><span>${STAGE_SHORT[s]}</span></div>`).join("")}</div>
  <div class="facts"><div class="fact"><span class="l">진행률</span><span class="v num">${pct(p.progress)}%</span></div><div class="fact"><span class="l">타깃</span><span class="v" title="${esc(p.journal || "")}">${esc(p.journal || "–")}</span></div><div class="fact"><span class="l">다음 마감</span><span class="v num">${p.due ? md(p.due) + " · " + ddayTxt(dDays(p.due)) : "–"}</span></div><div class="fact"><span class="l">프로젝트</span><span class="v">${esc(proj?.name || "–")}</span></div></div>
  <div><div class="sub-h">공동연구자</div>${peopleRow(p.people, (x) => x.org || x.relation)}${p.coauthorsText ? `<div class="meta" style="margin-top:6px">저자 메모: ${esc(p.coauthorsText)}</div>` : ""}</div>
  <div><div class="sub-h">세부 일정</div>${gantt(ms)}</div>`;
}

// ---------- people ----------
function renderPeople() {
  const PE = [...DATA.people];
  $("#peopleCount").textContent = `· ${PE.length}명 · 함께하는 일과 각자 맡은 일`;
  if (!PE.length) { $("#people").innerHTML = empty("협업자가 아직 없어요", "일정 매니저에게 “○○ 교수님, 아주대, 지도교수. ○○ 프로젝트 같이 해”처럼 말하면 등록돼요."); return; }
  const mine = (id) => DATA.milestones.filter((m) => m.owners.includes(id) && isOpen(m)).sort((a, b) => parse(a.end || "9999-12-31") - parse(b.end || "9999-12-31"));
  PE.sort((a, b) => mine(b.id).length - mine(a.id).length);
  $("#people").innerHTML = PE.map((pp) => {
    const pj = DATA.projects.filter((p) => p.people.includes(pp.id) || pp.projects.includes(p.id));
    const pa = DATA.papers.filter((p) => p.people.includes(pp.id) || pp.papers.includes(p.id));
    const my = mine(pp.id), late = my.filter(isLate);
    return `<div class="pc"><div class="top"><span class="av">${esc(ini(pp.name))}</span><div style="min-width:0"><div class="nm">${esc(pp.name)}</div><div class="af">${esc([pp.titleText, pp.org].filter(Boolean).join(" · ") || "–")}</div></div>${pp.relation ? `<span class="pill" style="margin-left:auto">${esc(pp.relation)}</span>` : ""}</div>
    <div class="links">${[...pj.map((p) => `<span class="link proj">📁 ${esc(p.name)}</span>`), ...pa.map((p) => `<span class="link paper">📄 ${esc(p.title.length > 32 ? p.title.slice(0, 32) + "…" : p.title)}</span>`)].join("") || '<span class="meta">연결된 프로젝트·논문 없음</span>'}</div>
    <div class="foot"><span>맡은 일 <b class="num">${my.length}</b>${late.length ? ` · <span class="late">지연 ${late.length}</span>` : ""}</span><span>${my[0] ? `다음 <b>${esc(my[0].name)}</b> ${md(my[0].end)}` : "맡은 일 없음"}</span></div></div>`;
  }).join("");
}

// ---------- week calendar ----------
function renderWeek() {
  const ws = new Date(new Date(DATA.weekStart).getTime() + weekOffset * 7 * DAY), we = new Date(ws.getTime() + 7 * DAY);
  $("#weekTitle").textContent = `주간 일정 · ${md(ws.toISOString())}–${md(new Date(we - DAY).toISOString())}`;
  $("#wkPrev").disabled = weekOffset <= -1; $("#wkNext").disabled = weekOffset >= 3;
  if (!DATA.calendar) { $("#week").parentElement.innerHTML = `<div id="week">${empty("Google 캘린더가 아직 연결되지 않았어요", "⚙︎ 설정에서 iCal 비공개 주소를 붙여 넣어 주세요.")}</div>`; return; }
  const ST = 5, EN = 23, H = 56, todayY = ymd(new Date());
  const days = Array.from({ length: 7 }, (_, i) => new Date(ws.getTime() + i * DAY));
  let g = '<div class="wkh"></div>' + days.map((d) => { const kd = k(d); return `<div class="wkh ${ymd(d) === todayY ? "today" : ""}">${WD[kd.getUTCDay()]}<small>${kd.getUTCMonth() + 1}/${kd.getUTCDate()}</small></div>`; }).join("");
  g += '<div class="wkt" style="height:auto;padding-top:5px">종일</div>' + days.map((d) => { const y = ymd(d); return `<div class="wkall">${DATA.events.filter((e) => e.allDay && y >= ymd(e.start) && y < ymd(e.end)).map((e) => `<div class="wkev ${e.kind}" data-tip="${esc(e.title)}">${esc(e.title)}</div>`).join("")}</div>`; }).join("");
  for (let h = ST; h < EN; h++) { g += `<div class="wkt">${String(h).padStart(2, "0")}</div>`; days.forEach((d, i) => (g += `<div class="wkc ${h >= 22 ? "sleep" : ""}" data-d="${i}" data-h="${h}"></div>`)); }
  const wk = $("#week"); wk.className = "wkg"; wk.innerHTML = g;
  for (const e of DATA.events) {
    if (e.allDay) continue;
    const s = new Date(e.start), en = new Date(e.end), i = Math.floor((dayStart(s) - ws) / DAY);
    if (i < 0 || i > 6) continue;
    const ks = k(s), sh = ks.getUTCHours() + ks.getUTCMinutes() / 60, ke = k(en);
    let eh = ymd(en) === ymd(s) ? ke.getUTCHours() + ke.getUTCMinutes() / 60 : 24;
    const top = Math.max(sh, ST), bot = Math.min(eh, EN); if (bot <= top) continue;
    const cell = wk.querySelector(`.wkc[data-d="${i}"][data-h="${Math.floor(top)}"]`); if (!cell) continue;
    const el = document.createElement("div"); el.className = "wkev " + e.kind;
    el.style.top = (top % 1) * H + 2 + "px"; el.style.height = Math.max(16, (bot - top) * H - 4) + "px";
    el.innerHTML = (bot - top >= 0.75 ? `<small>${hm(e.start)}–${hm(e.end)}</small>` : "") + esc(e.title) + (bot - top >= 1.5 && e.location ? `<small>${esc(e.location)}</small>` : "");
    el.dataset.tip = `${hm(e.start)}–${hm(e.end)} ${e.title}${e.location ? " · " + e.location : ""}`;
    cell.appendChild(el);
  }
  const kn = k(new Date()), nh = kn.getUTCHours() + kn.getUTCMinutes() / 60, ti = days.findIndex((d) => ymd(d) === todayY);
  if (ti >= 0 && nh >= ST && nh < EN) { const c = wk.querySelector(`.wkc[data-d="${ti}"][data-h="${Math.floor(nh)}"]`); if (c) { const n = document.createElement("div"); n.style.cssText = `position:absolute;left:0;right:0;top:${(nh % 1) * H}px;border-top:2px solid var(--late);z-index:2`; c.appendChild(n); } }
}
$("#wkPrev").addEventListener("click", () => { weekOffset--; renderWeek(); });
$("#wkNext").addEventListener("click", () => { weekOffset++; renderWeek(); });
$("#wkNow").addEventListener("click", () => { weekOffset = 0; renderWeek(); });

// ---------- settings ----------
const dlg = $("#settings");
$("#openSettings").addEventListener("click", () => { $("#icsMsg").textContent = DATA?.calendar ? "연결됨 · 바꾸려면 새 주소를 넣으세요" : ""; $("#icsMsg").className = DATA?.calendar ? "okmsg" : "err"; dlg.showModal(); });
$("#closeSettings").addEventListener("click", () => dlg.close());
$("#logout").addEventListener("click", async () => { await api("/api/auth", { action: "logout" }); location.reload(); });
$("#icsSave").addEventListener("click", async () => {
  const m = $("#icsMsg"); m.className = "err"; m.textContent = "확인 중…";
  try { await api("/api/auth", { action: "calendar", ics: $("#icsInput").value.trim() }); $("#icsInput").value = ""; m.className = "okmsg"; m.textContent = "연결했어요"; load(); } catch (e) { m.textContent = e.message; }
});
$("#pwSave").addEventListener("click", async () => {
  const m = $("#pwMsg"); m.className = "err"; m.textContent = "";
  try { await api("/api/auth", { action: "password", current: $("#pwCur").value, next: $("#pwNext").value }); $("#pwCur").value = $("#pwNext").value = ""; m.className = "okmsg"; m.textContent = "변경했어요"; } catch (e) { m.textContent = e.message; }
});

// ---------- load ----------
async function load() {
  try {
    DATA = await api("/api/data");
  } catch (e) {
    if (e.status === 401) return boot();
    $("#sync").innerHTML = `<i style="background:var(--late)"></i><span>불러오기 실패: ${esc(e.message)}</span>`; return;
  }
  PM = byId(DATA.projects); PAM = byId(DATA.papers); PEM = byId(DATA.people);
  $("#sync").innerHTML = `<i></i><span>Notion${DATA.calendar ? " · Google 캘린더" : ""} · ${hm(DATA.generatedAt)} 갱신</span>`;
  renderHome(); renderProjects(); renderPapers(); renderPeople(); renderWeek();
  if (typeof renderRetro === "function") renderRetro();
}
async function boot() {
  let st;
  try { st = await api("/api/auth"); } catch (e) { document.body.innerHTML = `<div class="gate pad"><div class="empty"><b>서버에 연결할 수 없어요</b><span>${esc(e.message)}</span></div></div>`; return; }
  if (!st.setup) return gate("setup");
  if (!st.authed) return gate("login");
  $("#gate").hidden = true; $("#app").hidden = false;
  const h = location.hash.slice(1); if (["home", "proj", "paper", "people", "cal", "plan", "retro"].includes(h)) showTab(h);
  await load();
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && DATA) load(); });
setInterval(() => { if (!document.hidden && DATA) load(); }, 5 * 60e3);
boot();
