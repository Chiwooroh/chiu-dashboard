// Macro overview (개요) + yearly 회고·계획 with archive. Classic script loaded after app.js (shares its globals).
// Personal content (retro answers, plan items) comes from Notion at runtime; nothing personal lives in this file.
const RP = { retro: null, loading: false, branches: new Set(["공통", "합격"]), area: "전체", sel: null };
const RP_Q = ["Q1", "Q2", "Q3", "Q4"];
const RP_STEMS = [
  { k: "A", name: "A · 운전자 모사", desc: "사람마다, 상황마다 다른 운전 판단을 데이터로 재현하는 시뮬레이션 모델", codes: ["P2", "P3"], c: "a" },
  { k: "B", name: "B · 의사결정", desc: "그 모델 위에서 자율주행차(차량 측)와 신호제어(인프라 측)의 결정을 학습", codes: ["#5", "#6"], c: "b" },
  { k: "C", name: "C · 적용·검증", desc: "실제 주행·영상 데이터로 위험을 찾고 모사 결과를 검증", codes: ["P1", "#4"], c: "c" },
];
const rpCode = (t) => (String(t || "").match(/^(P\d+|#\d+)/) || [])[1] || null;
const rpStrip = (t) => String(t || "").replace(/^(P\d+|#\d+)\s*/, "");
// research topics: plain names shown instead of the internal codes (P1, P2, #4 ...) used only for linking
const RP_NAME = { P1: "충돌위험 분석", P2: "LLM 운전자 모델", P3: "주변 운전자 반응 예측", "#4": "VLM 사고영상 분석", "#5": "배출 고려 신호제어", "#6": "협력 주행제어" };
const rpName = (x) => RP_NAME[x?.code] || "";
const rpPaperFor = (x) => (x?.code ? DATA.papers.find((p) => p.code === x.code) : null);
const rpIsSubmit = (p) => p.area === "연구" && /투고|제출/.test(p.title || "");
const rpYears = () => [...new Set((DATA.plan || []).map((p) => p.year).filter(Boolean))].sort();
const rpActive = () => { const ys = rpYears(); return ys.length ? ys[ys.length - 1] : new Date().getFullYear() + 1; };
const rpPlanAll = (y) => (DATA.plan || []).filter((p) => p.year === y);
// 2027 premise: PhD starts in September, so the "불합격" contingency branch is not shown anywhere
const rpPlan = (y) => rpPlanAll(y).filter((p) => p.branch !== "불합격");
const rpRetroOf = (y) => (RP.retro || []).filter((r) => r.year === y);
const rpAns = (y, n) => rpRetroOf(y).find((r) => r.order === n)?.answer || "";
const rpPct = (xs) => (xs.length ? Math.round((xs.filter((p) => p.status === "완료").length / xs.length) * 100) : 0);
function rpNowQ(y) {
  const kn = k(new Date());
  if (kn.getUTCFullYear() < y) return "Q1";
  if (kn.getUTCFullYear() > y) return "Q4";
  return RP_Q[Math.floor(kn.getUTCMonth() / 3)];
}

function rpItem(p) {
  const n = p.due ? dDays(p.due) : null, done = p.status === "완료";
  const paper = rpPaperFor(p);
  const late = !done && n !== null && n < 0;
  return `<li class="rp-it ${done ? "done" : ""}">
    <input type="checkbox" ${done ? "checked" : ""} data-pid="${p.id}" aria-label="${esc(p.title)} 완료">
    <div class="rp-tx"><span class="t">${esc(p.title)}</span>
      <span class="s">${p.due ? `<span class="num ${late ? "late" : n <= 14 ? "hot" : ""}">~${md(p.due)} · ${ddayTxt(n)}</span>` : '<span class="num">기한 없음</span>'}${p.status === "확인필요" ? '<span class="rp-br b-chk">확인필요</span>' : ""}${paper ? `<button class="rp-link" data-paper="${paper.id}">📄 논문</button>` : ""}</span>
      ${p.memo ? `<span class="m">${esc(p.memo)}</span>` : ""}</div></li>`;
}

// ---------- monthly full-paper strip ----------
function rpMonths(y) {
  const now = k(new Date()), nowKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const subs = rpPlan(y).filter((p) => rpIsSubmit(p) && p.due);
  let filled = 0, done = 0;
  const cells = Array.from({ length: 12 }, (_, m) => {
    const key = `${y}-${String(m + 1).padStart(2, "0")}`, xs = subs.filter((p) => p.due.slice(0, 7) === key);
    if (xs.length) filled++;
    done += xs.filter((p) => p.status === "완료").length;
    return `<div class="rp-m ${xs.length ? "on" : "void"} ${key === nowKey ? "now" : ""} ${key < nowKey ? "past" : ""}"><b class="num">${m + 1}월</b>${xs.length ? xs.map((p) => `<span class="${p.status === "완료" ? "ok" : ""}" title="${esc(p.title)}">${p.code ? `<i>${esc(rpName(p))}</i>` : ""}${esc((rpName(p) && p.title.startsWith(rpName(p)) ? p.title.slice(rpName(p).length) : p.title).split(/[:(]/)[0].trim())}</span>`).join("") : '<span class="meta">빈 달</span>'}</div>`;
  }).join("");
  return { html: `<div class="rp-ms">${cells}</div>`, filled, done, planned: subs.length };
}

// ---------- 개요: macro progress ----------
function renderMacro() {
  const el = $("#macro"); if (!el || !DATA) return;
  const y = rpActive(), PL = rpPlan(y);
  const S = Date.parse(`${y}-01-01T00:00:00+09:00`), E = Date.parse(`${y + 1}-01-01T00:00:00+09:00`), now = Date.now();
  const elapsed = Math.max(0, Math.min(1, (now - S) / (E - S))), done = rpPct(PL);
  const before = now < S;
  const mo = rpMonths(y), q = rpNowQ(y), qx = PL.filter((p) => p.q === q);
  const gates = PL.filter((p) => p.due && !["완료", "보류"].includes(p.status) && ["연구", "커리어"].includes(p.area) && dDays(p.due) <= 60)
    .sort((a, b) => parse(a.due) - parse(b.due));
  const PA = DATA.papers, activePa = PA.filter((p) => !["게재완료", "리젝"].includes(p.stage));
  const next = gates[0];
  $("#todaySub").textContent = `${y} 거시 진행 · 상세 일정은 Google 캘린더에서`;

  const kpis = [
    [`${y} 계획 달성`, `${done}<small>%</small>`, `${PL.filter((p) => p.status === "완료").length}/${PL.length} 항목`],
    ["올해 풀페이퍼", `${mo.done}<small>/12</small>`, `계획된 투고 ${mo.planned}편 · 채운 달 ${mo.filled}`],
    [`${q} 마일스톤`, `${qx.filter((p) => p.status === "완료").length}<small>/${qx.length}</small>`, `분기 달성 ${rpPct(qx)}%`],
    ["다음 관문", next ? ddayTxt(dDays(next.due)) : "–", next ? esc(next.title) : "60일 안 큰 기한 없음"],
  ].map(([l, v, s]) => `<div class="kpi"><span class="l">${l}</span><span class="v">${v}</span><span class="s">${s}</span></div>`).join("");

  const stem = (s) => {
    const rows = s.codes.map((c) => {
      const paper = PA.find((p) => p.code === c);
      const items = PL.filter((p) => p.code === c);
      const open = items.filter((p) => p.status !== "완료" && p.due).sort((a, b) => parse(a.due) - parse(b.due))[0];
      const gate = items.find((p) => /gap/i.test(p.title));
      const nm = paper ? paper.title : (items[0] ? rpStrip(items[0].title).split(/[·:]/)[0] : (c === "#6" ? "자율주행차 협력 주행제어와 사람 참여 실험" : RP_NAME[c] || c));
      const sum = paper?.summary || (c === "#6" ? "주변 운전자 반응 예측 결과를 받아 자율주행차 협력 주행제어를 설계하고, 사람이 참여하는 시뮬레이터 실험으로 검증한다. 박사 과정에서 시작한다." : "");
      return `<div class="st-row"><div class="st-tx"><b>${esc(nm)}</b>${sum ? `<p class="st-sum">${esc(sum)}</p>` : ""}<span class="st-next">${open ? `다음 단계 · ${esc(open.title)} (~${md(open.due)})` : items.length ? "남은 기한 없음" : "2027 계획에는 아직 없음"}</span></div><div class="st-pills">${gate ? `<span class="rp-br ${gate.status === "완료" ? "b-합격" : ""}">gap ${gate.status === "완료" ? "통과" : "판정 전"}</span>` : ""}${paper ? `<button class="rp-link" data-paper="${paper.id}"><span class="pill" style="--sc:var(--paper)">${esc(paper.stage || "–")}</span></button>` : ""}</div></div>`;
    }).join("");
    return `<div class="st st-${s.c}"><div class="st-h">${esc(s.name)}</div><div class="st-d">${esc(s.desc)}</div>${rows}</div>`;
  };

  const shown = STAGES.filter((s) => !["재투고", "게재확정"].includes(s) || PA.some((p) => p.stage === s));
  const pipe = `<div class="mp">${shown.map((s) => { const xs = PA.filter((p) => p.stage === s); return `<div class="mp-c ${xs.length ? "on" : ""}"><span class="mp-h">${STAGE_SHORT[s]} <b class="num">${xs.length}</b></span>${xs.map((p) => `<button class="mp-p" data-paper="${p.id}" title="${esc(p.title)}">${esc(rpName(p) || p.title.slice(0, 10))}</button>`).join("")}</div>`; }).join("")}</div>`;

  el.innerHTML = `
  <div class="card c-plan">
    <div class="ch"><h2><span class="sq"></span>${y} 진행 시계</h2><span class="meta">${before ? `시작까지 ${ddayTxt(dDays(`${y}-01-01`))}` : `연도 경과 ${Math.round(elapsed * 100)}%`} · 계획 달성 ${done}%</span></div>
    <div class="clock"><div class="clock-bar"><i style="width:${done}%"></i><b style="left:${elapsed * 100}%" title="오늘"></b></div>
    <div class="clock-m">${Array.from({ length: 12 }, (_, i) => `<span>${i + 1}</span>`).join("")}</div></div>
    <div class="kpis k4">${kpis}</div>
  </div>
  <div class="card c-plan">
    <div class="ch"><h2><span class="sq"></span>연구 줄기</h2><span class="meta">하나의 운전자 모사 모델(A)을 차량·인프라 의사결정(B)이 함께 쓰고, 실제 데이터로 적용·검증(C)</span></div>
    <div class="sts">${RP_STEMS.map(stem).join("")}</div>
  </div>
  <div class="card c-plan">
    <div class="ch"><h2><span class="sq"></span>월별 풀페이퍼</h2><span class="meta">월 1편 목표 · 연구 항목 중 ‘투고·제출’ 기한 기준</span></div>
    ${mo.html}
  </div>
  <div class="g g-2">
    <div class="card c-paper"><div class="ch"><h2><span class="sq"></span>논문 파이프라인</h2><span class="meta">진행 중 ${activePa.length}편</span></div>${PA.length ? pipe : empty("논문이 아직 없어요", "논문 DB에 등록하면 여기에 단계별로 쌓여요.")}</div>
    <div class="card c-life"><div class="ch"><h2><span class="sq"></span>다가오는 관문</h2><span class="meta">60일 안 · 연구·커리어</span></div>
      <div class="rows">${gates.length ? gates.slice(0, 7).map((p) => { const n = dDays(p.due); return `<div class="r" data-goto="retro" style="cursor:pointer"><span class="kind k-plan">${esc(p.q)}</span><div style="min-width:0"><div class="t">${esc(p.title)}</div><div class="s">${esc([p.area].filter(Boolean).join(" · "))}</div></div>${n < 0 ? `<span class="pill st-지연">지연 ${-n}일</span>` : `<span class="dday ${n <= 14 ? "hot" : ""}">${ddayTxt(n)}</span>`}</div>`; }).join("") : empty("60일 안에 큰 기한이 없어요", "Plan의 연구·커리어 항목 기한이 가까워지면 여기에 나와요.")}</div></div>
  </div>
  <div class="card c-plan">
    <div class="ch"><h2><span class="sq"></span>${q} 마일스톤</h2><span class="meta">체크하면 Notion Plan에 저장 · 전체는 회고·계획 탭</span></div>
    <ul class="rp-grid">${qx.map(rpItem).join("") || '<li class="meta">이번 분기 항목 없음</li>'}</ul>
  </div>`;
}

// ---------- 회고·계획: cycles + archive ----------
function rpCycles() {
  const ys = new Set(rpYears());
  (RP.retro || []).forEach((r) => r.year && ys.add(r.year + 1));
  return [...ys].sort();
}
function rpBoard(y) {
  const vis = rpPlan(y).filter((p) => RP.branches.has(p.branch || "공통") && (RP.area === "전체" || p.area === RP.area));
  const col = (q) => {
    const xs = vis.filter((p) => p.q === q), d = xs.filter((p) => p.status === "완료").length;
    return `<div class="rp-q"><div class="rp-qh"><b>${q}</b><span class="num meta">${d}/${xs.length}</span></div><span class="bar"><i style="width:${xs.length ? (d / xs.length) * 100 : 0}%"></i></span><ul>${xs.map(rpItem).join("") || '<li class="meta">항목 없음</li>'}</ul></div>`;
  };
  const yearly = vis.filter((p) => p.q === "연간");
  return `${yearly.length ? `<div class="rp-yr"><div class="rp-qh"><b>연간</b><span class="meta">루틴·원칙</span></div><ul>${yearly.map(rpItem).join("")}</ul></div>` : ""}<div class="rp-qs">${RP_Q.map(col).join("")}</div>`;
}
function rpRetroHtml(y) {
  if (!RP.retro) return `<div class="meta">${RP.loading ? "불러오는 중…" : "펼치면 불러와요."}</div>`;
  const xs0 = rpRetroOf(y);
  if (!xs0.length) return empty(`${y} 회고가 아직 없어요`, `${y}년 12월 회고 인터뷰를 하면 여기에 쌓여요.`);
  const secs = [...new Set(xs0.map((r) => r.section).filter(Boolean))];
  return secs.map((s, i) => {
    const xs = xs0.filter((r) => r.section === s), ok = xs.filter((r) => r.status === "답변완료").length;
    return `<details class="rp-sec" ${i === 0 ? "open" : ""}><summary><b>${esc(s)}</b><span class="num meta">${ok}/${xs.length}</span></summary>${xs.map((r) => `<div class="rp-qa"><div class="qq"><span class="rp-br">${esc(r.kind || "")}</span>${esc(r.q)}${r.status !== "답변완료" ? ` <span class="rp-br b-chk">${esc(r.status || "")}</span>` : ""}</div><div class="aa">${esc(r.answer || "–").replace(/\n/g, "<br>")}</div>${r.extra ? `<div class="meta">${esc(r.extra)}</div>` : ""}</div>`).join("")}</details>`;
  }).join("");
}
const rpLine = (lb, v) => (v ? `<span class="lb">${lb}</span>${esc(v)}` : "");

function rpCycleBody(y, live) {
  const ry = y - 1, PL = rpPlan(y), mo = rpMonths(y);
  const color = rpAns(ry, 103), not = rpAns(ry, 604), one = rpAns(ry, 101), chg = rpAns(ry, 102);
  const areas = ["전체", ...new Set(PL.map((p) => p.area).filter(Boolean))];
  return `
  <div class="card c-plan">
    <div class="ch"><h2><span class="sq"></span>${y} 계획</h2><span class="meta">Plan ${y} · ${PL.filter((p) => p.status === "완료").length}/${PL.length} 완료 · 투고 ${mo.done}/${mo.planned}</span></div>
    ${RP.retro ? (color || not ? `<div class="rp-one">${rpLine("나만의 색깔", color)}${not ? `<span class="sub">${rpLine("하지 않을 것", not)}</span>` : ""}</div>` : "") : '<div class="rp-one"><span class="meta">불러오는 중…</span></div>'}
    ${live ? `<div class="rp-wv">
      <div class="w a"><b>A · 운전자 모사</b><span>사람마다 다른 운전 판단을 LLM 운전자 모델로 재현하고, 자율주행차 주변 운전자의 반응 예측으로 넓힌다</span></div>
      <div class="w b"><b>B1 · 차량 측 결정</b><span>예측된 반응을 받아 자율주행차의 협력 주행을 제어한다</span></div>
      <div class="w b"><b>B2 · 인프라 측 결정</b><span>CCTV로 만든 환경에서 배출을 고려한 신호제어를 역강화학습으로 배운다</span></div>
      <div class="w c"><b>C · 적용·검증</b><span>주행기록 충돌위험 분석·VLM 사고영상 분석·사람이 참여하는 시뮬레이터 실험</span></div>
    </div>` : ""}
    <div class="ch"><span class="meta">분기 보드</span>
      <div class="rp-f">${areas.map((a) => `<button class="chip" data-ar="${esc(a)}" aria-pressed="${RP.area === a}">${esc(a)}</button>`).join("")}</div></div>
    <div id="rpBoard">${PL.length ? rpBoard(y) : empty(`${y} 계획이 아직 없어요`, "Notion Plan DB에 연도를 넣어 항목을 추가하면 여기에 나와요.")}</div>
  </div>
  <div class="card c-life">
    <div class="ch"><h2><span class="sq"></span>${ry} 회고</h2><span class="meta">Notion Retro · ${ry}</span></div>
    ${one ? `<div class="rp-one past">${rpLine(`${ry} 한 문장`, one)}${chg ? `<span class="sub">${rpLine("가장 크게 달라진 것", chg)}</span>` : ""}</div>` : ""}
    <div>${rpRetroHtml(ry)}</div>
  </div>`;
}

function renderRetro() {
  const el = $("#retroView"); if (!el || !DATA || !DATA.plan) return;
  const act = rpActive(), cycles = rpCycles();
  const sel = RP.sel && cycles.includes(RP.sel) ? RP.sel : act;
  const hasRetro = (y) => !!rpRetroOf(y).length;
  const tl = cycles.map((y) => {
    const PL = rpPlan(y);
    return `<button class="yc ${y === sel ? "sel" : ""} ${y === act ? "now" : ""}" data-cyc="${y}"><span class="meta">${y - 1} 회고 → ${y} 계획</span><b class="num">${y}</b><span>${PL.length ? `달성 ${rpPct(PL)}%` : "계획 없음"}${y === act ? " · 진행 중" : ""}</span></button>`;
  }).join("") + (!hasRetro(act) ? `<div class="yc ghost"><span class="meta">${act} 회고</span><b class="num">${act + 1}</b><span>${act}년 12월에 작성</span></div>` : "");
  const past = cycles.filter((y) => y !== act).sort((a, b) => b - a);
  const arch = past.length ? past.map((y) => {
    const PL = rpPlan(y), mo = rpMonths(y), one = rpAns(y - 1, 101);
    return `<details class="ar"><summary><span class="num ar-y">${y}</span><span class="ar-t">${esc(one || `${y - 1} 회고 → ${y} 계획`)}</span><span class="ar-k">달성 <b class="num">${rpPct(PL)}%</b></span><span class="ar-k">투고 <b class="num">${mo.done}/${mo.planned}</b></span></summary>
      <div class="ar-b"><button class="chip" data-cyc="${y}">이 해 크게 보기</button>${mo.html}</div></details>`;
  }).join("") : empty("아카이브가 아직 비어 있어요", `${act}년 말에 회고를 쓰고 ${act + 1} 계획을 Plan DB에 넣으면, ${act} 사이클이 자동으로 이곳에 쌓여요.`);

  el.innerHTML = `
  <div class="card c-plan">
    <div class="ch"><h2><span class="sq"></span>사이클</h2><span class="meta">회고 → 계획이 해마다 한 칸씩 쌓여요 · 칸을 누르면 그 해로 전환</span></div>
    <div class="ycs">${tl}</div>
  </div>
  ${rpCycleBody(sel, sel === act)}
  <div class="card c-arch">
    <div class="ch"><h2><span class="sq"></span>아카이브</h2><span class="meta">지난 사이클 · 최신순</span></div>
    ${arch}
  </div>`;
  if (!$("[data-view='retro']").hidden) rpLoadRetro();
  rpMarkPlanner();
}

async function rpLoadRetro() {
  if (RP.retro || RP.loading) return;
  RP.loading = true;
  try { RP.retro = (await api("/api/retro")).retro; } catch (e) { RP.retro = []; }
  RP.loading = false; renderRetro();
}

document.addEventListener("click", async (e) => {
  const cy = e.target.closest("[data-cyc]");
  if (cy) { RP.sel = +cy.dataset.cyc; renderRetro(); window.scrollTo(0, 0); return; }
  const br = e.target.closest("#retroView [data-br]");
  if (br) { const b = br.dataset.br; RP.branches.has(b) ? RP.branches.delete(b) : RP.branches.add(b); renderRetro(); return; }
  const ar = e.target.closest("#retroView [data-ar]");
  if (ar) { RP.area = ar.dataset.ar; renderRetro(); return; }
  const pl = e.target.closest("[data-paper]");
  if (pl) { showTab("paper"); paperDetail(pl.dataset.paper); window.scrollTo(0, 0); return; }
  const go = e.target.closest("[data-goto]");
  if (go) { showTab(go.dataset.goto); if (go.dataset.goto === "retro") rpLoadRetro(); window.scrollTo(0, 0); }
});
document.addEventListener("change", async (e) => {
  const cb = e.target.closest("input[data-pid]"); if (!cb) return;
  const p = DATA.plan.find((x) => x.id === cb.dataset.pid); if (!p) return;
  const prev = p.status, next = cb.checked ? "완료" : "예정";
  p.status = next; cb.disabled = true;
  try { await api("/api/retro", { id: p.id, status: next }); renderRetro(); renderMacro(); }
  catch (err) { p.status = prev; cb.checked = prev === "완료"; cb.disabled = false; alert("저장하지 못했어요: " + err.message); }
});
new MutationObserver(() => { const s = $("[data-view='retro']"); if (s && !s.hidden && DATA) rpLoadRetro(); })
  .observe(document.querySelector("[data-view='retro']"), { attributes: true, attributeFilter: ["hidden"] });

// ---------- planner overlay: plan deadlines as labeled badges on the planner grid (planner data untouched) ----------
const RP_TINY = { P1: "충돌위험", P2: "LLM운전", P3: "반응예측", "#4": "VLM영상", "#5": "신호제어", "#6": "협력주행" };
function rpShort(p) {
  const t = p.title;
  const kind = /TRB/i.test(t) ? "TRB" : /ITSC 2027/i.test(t) ? "ITSC" : /심사|리비전/.test(t) ? "리비전" : /투고|제출/.test(t) ? "투고" : /gap|공백/i.test(t) ? "gap" : /실험|구축|학습|라벨링/.test(t) ? "실험" : "";
  if (p.code) return [RP_TINY[p.code] || p.code, kind];
  return [t.split(/[ ·:(]/).filter(Boolean).slice(0, 2).join(" "), ""];
}
function rpMarkPlanner() {
  if (!DATA || !DATA.plan) return;
  const by = {};
  for (const p of DATA.plan) if (p.due && p.status !== "완료" && p.branch !== "불합격") (by[p.due.slice(0, 10)] ||= []).push(p);
  document.querySelectorAll("#planner [data-date]").forEach((c) => {
    const xs = by[c.dataset.date] || [];
    const sig = xs.map((p) => p.id).join(",");
    if ((c.dataset.rpSig || "") === sig) return;
    c.dataset.rpSig = sig;
    c.querySelector(".rp-due-b")?.remove();
    c.classList.toggle("rp-due", !!xs.length);
    if (!xs.length) return;
    const sub = xs.some((p) => p.code && (rpIsSubmit(p) || /ITSC|TRB/i.test(p.title)));
    c.classList.toggle("rp-sub", sub);
    const b = document.createElement("span");
    b.className = "rp-due-b" + (sub ? " sub" : "");
    b.dataset.rpDate = c.dataset.date;
    b.setAttribute("role", "button");
    b.tabIndex = 0;
    xs.sort((a, b) => (!!b.code - !!a.code) || (/투고|제출|ITSC|TRB/.test(b.title) - /투고|제출|ITSC|TRB/.test(a.title)));
    const [nm, kd] = rpShort(xs[0]);
    b.innerHTML = `<b>${esc(nm)}</b>${kd || xs.length > 1 ? `<small>${esc(kd)}${xs.length > 1 ? ` +${xs.length - 1}` : ""}</small>` : ""}`;
    b.title = "계획: " + xs.map((p) => p.title).join(" · ");
    c.appendChild(b);
    if (!c.dataset.rpTitle) c.dataset.rpTitle = c.title || "";
    c.title = (c.dataset.rpTitle ? c.dataset.rpTitle + " · " : "") + "계획: " + xs.map((p) => p.title).join(" · ");
  });
}
let rpRaf = 0;
new MutationObserver(() => { cancelAnimationFrame(rpRaf); rpRaf = requestAnimationFrame(rpMarkPlanner); })
  .observe(document.querySelector("#planner"), { childList: true, subtree: true });

// clicking a deadline badge on the planner opens a small card with the plan items of that day
function rpPop(badge) {
  document.querySelector(".rp-pop")?.remove();
  const d = badge.dataset.rpDate;
  const xs = (DATA.plan || []).filter((p) => p.due && p.due.slice(0, 10) === d && p.status !== "완료" && p.branch !== "불합격");
  const pop = document.createElement("div");
  pop.className = "rp-pop";
  pop.innerHTML = `<div class="rp-pop-h"><b>${esc(md(d))} 계획 기한</b><button class="rp-pop-x" aria-label="닫기">✕</button></div>` +
    xs.map((p) => `<div class="rp-pop-i"><span class="meta">${esc([p.q, p.area, rpName(p)].filter(Boolean).join(" · "))}</span><div>${esc(p.title)}</div>${p.memo ? `<div class="meta">${esc(p.memo)}</div>` : ""}</div>`).join("") +
    `<button class="rp-pop-go" data-goto="retro">회고·계획에서 보기 →</button>`;
  document.body.appendChild(pop);
  const r = badge.getBoundingClientRect();
  const w = Math.min(320, innerWidth - 16);
  pop.style.width = w + "px";
  pop.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + "px";
  const top = r.bottom + 6;
  pop.style.top = (top + pop.offsetHeight > innerHeight ? Math.max(8, r.top - pop.offsetHeight - 6) : top) + "px";
}
document.addEventListener("pointerdown", (e) => {
  const b = e.target.closest("#planner .rp-due-b");
  if (b) { e.stopPropagation(); e.preventDefault(); rpPop(b); return; }
  if (!e.target.closest(".rp-pop")) document.querySelector(".rp-pop")?.remove();
}, true);
document.addEventListener("click", (e) => {
  if (e.target.closest(".rp-pop-x") || e.target.closest(".rp-pop-go")) document.querySelector(".rp-pop")?.remove();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") document.querySelector(".rp-pop")?.remove();
  const b = e.target.closest?.("#planner .rp-due-b");
  if (b && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); rpPop(b); }
});
addEventListener("scroll", () => document.querySelector(".rp-pop")?.remove(), true);
