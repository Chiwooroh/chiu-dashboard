// 회고·계획 tab + links into the other tabs. Classic script loaded after app.js (shares its globals).
// Personal content (retro answers, plan items) comes from Notion at runtime; nothing personal lives in this file.
const RP = { retro: null, loading: false, branches: new Set(["공통", "합격", "불합격"]), area: "전체" };
const RP_Q = ["Q1", "Q2", "Q3", "Q4"];
const rpCode = (t) => (String(t || "").match(/^(P\d+|#\d+)/) || [])[1] || null;
const rpPaperFor = (t) => { const c = rpCode(t); return c ? DATA.papers.find((p) => rpCode(p.title) === c) : null; };
const rpIsSubmit = (p) => p.area === "연구" && /투고|제출/.test(p.title || "");
const rpYear = () => { const ys = DATA.plan.map((p) => p.due && +p.due.slice(0, 4)).filter(Boolean); return ys.length ? Math.min(...ys) : new Date().getFullYear() + 1; };

function rpItem(p) {
  const n = p.due ? dDays(p.due) : null, done = p.status === "완료";
  const paper = rpPaperFor(p.title);
  const late = !done && n !== null && n < 0;
  return `<li class="rp-it ${done ? "done" : ""}">
    <input type="checkbox" ${done ? "checked" : ""} data-pid="${p.id}" aria-label="${esc(p.title)} 완료">
    <div class="rp-tx"><span class="t">${esc(p.title)}</span>
      <span class="s">${p.due ? `<span class="num ${late ? "late" : n <= 14 ? "hot" : ""}">~${md(p.due)} · ${ddayTxt(n)}</span>` : '<span class="num">기한 없음</span>'}${p.branch && p.branch !== "공통" ? `<span class="rp-br b-${esc(p.branch)}">${esc(p.branch)}</span>` : ""}${p.status === "확인필요" ? '<span class="rp-br b-chk">확인필요</span>' : ""}${paper ? `<button class="rp-link" data-paper="${paper.id}">📄 논문 탭</button>` : ""}</span>
      ${p.memo ? `<span class="m">${esc(p.memo)}</span>` : ""}</div></li>`;
}

function rpBoard() {
  const vis = DATA.plan.filter((p) => RP.branches.has(p.branch || "공통") && (RP.area === "전체" || p.area === RP.area));
  const col = (q) => {
    const xs = vis.filter((p) => p.q === q), d = xs.filter((p) => p.status === "완료").length;
    return `<div class="rp-q"><div class="rp-qh"><b>${q}</b><span class="num meta">${d}/${xs.length}</span></div><span class="bar"><i style="width:${xs.length ? (d / xs.length) * 100 : 0}%"></i></span><ul>${xs.map(rpItem).join("") || '<li class="meta">항목 없음</li>'}</ul></div>`;
  };
  const yearly = vis.filter((p) => p.q === "연간");
  return `${yearly.length ? `<div class="rp-yr"><div class="rp-qh"><b>연간</b><span class="meta">루틴·원칙</span></div><ul>${yearly.map(rpItem).join("")}</ul></div>` : ""}<div class="rp-qs">${RP_Q.map(col).join("")}</div>`;
}

function rpMonths() {
  const y = rpYear(), now = k(new Date()), nowKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const subs = DATA.plan.filter((p) => rpIsSubmit(p) && p.due);
  let filled = 0;
  const cells = Array.from({ length: 12 }, (_, m) => {
    const key = `${y}-${String(m + 1).padStart(2, "0")}`, xs = subs.filter((p) => p.due.slice(0, 7) === key);
    if (xs.length) filled++;
    return `<div class="rp-m ${xs.length ? "on" : "void"} ${key === nowKey ? "now" : ""}"><b class="num">${m + 1}월</b>${xs.length ? xs.map((p) => `<span class="${p.status === "완료" ? "ok" : ""}" title="${esc(p.title)}">${esc(rpCode(p.title) || "")} ${esc(p.title.replace(/^(P\d+|#\d+)\s*/, "").split(/[·(]/)[0].trim())}</span>`).join("") : '<span class="meta">빈 달</span>'}</div>`;
  }).join("");
  return { html: `<div class="rp-ms">${cells}</div>`, filled, y };
}

function rpRetroHtml() {
  if (!RP.retro) return `<div class="meta">${RP.loading ? "불러오는 중…" : "펼치면 불러와요."}</div>`;
  const secs = [...new Set(RP.retro.map((r) => r.section).filter(Boolean))];
  return secs.map((s, i) => {
    const xs = RP.retro.filter((r) => r.section === s), ok = xs.filter((r) => r.status === "답변완료").length;
    return `<details class="rp-sec" ${i === 0 ? "open" : ""}><summary><b>${esc(s)}</b><span class="num meta">${ok}/${xs.length}</span></summary>${xs.map((r) => `<div class="rp-qa"><div class="qq"><span class="rp-br">${esc(r.kind || "")}</span>${esc(r.q)}${r.status !== "답변완료" ? ` <span class="rp-br b-chk">${esc(r.status || "")}</span>` : ""}</div><div class="aa">${esc(r.answer || "–").replace(/\n/g, "<br>")}</div>${r.extra ? `<div class="meta">${esc(r.extra)}</div>` : ""}</div>`).join("")}</details>`;
  }).join("");
}

async function rpLoadRetro() {
  if (RP.retro || RP.loading) return;
  RP.loading = true;
  try { RP.retro = (await api("/api/retro")).retro; } catch (e) { RP.retro = []; $("#rpRetro").innerHTML = empty("회고를 불러오지 못했어요", esc(e.message)); RP.loading = false; return; }
  RP.loading = false; $("#rpRetro").innerHTML = rpRetroHtml(); rpHeads();
}
// 2027 card shows the plan-side answers; the 2026 one-liner sits on the retro card.
const rpAns = (n) => (RP.retro || []).find((r) => r.order === n)?.answer || "";
function rpHeads() {
  const color = rpAns(103), not = rpAns(604), y26 = rpAns(101), chg = rpAns(102);
  const h = $("#rpOne"); if (h) h.innerHTML = RP.retro ? `<span class="lb">나만의 색깔</span>${esc(color || "–")}${not ? `<span class="sub"><span class="lb">하지 않을 것</span>${esc(not)}</span>` : ""}` : "불러오는 중…";
  const r = $("#rpPast"); if (r) r.innerHTML = y26 ? `<span class="lb">2026 한 문장</span>${esc(y26)}${chg ? `<span class="sub"><span class="lb">가장 크게 달라진 것</span>${esc(chg)}</span>` : ""}` : "";
  if (r) r.hidden = !y26;
}

function renderRetro() {
  const el = $("#retroView"); if (!el || !DATA || !DATA.plan) return;
  const total = DATA.plan.length, done = DATA.plan.filter((p) => p.status === "완료").length;
  const mo = rpMonths();
  const areas = ["전체", ...new Set(DATA.plan.map((p) => p.area).filter(Boolean))];
  el.innerHTML = `
  <div class="card c-plan">
    <div class="ch"><h2><span class="sq"></span>${mo.y} 계획 · 연구 세계관</h2><span class="meta">Plan2027 ${done}/${total} 완료</span></div>
    <div class="rp-one" id="rpOne">불러오는 중…</div>
    <div class="rp-wv">
      <div class="w a"><b>A · 이질적 운전자 모사</b><span>P2 LLM 운전자 → P3 반응예측</span></div>
      <div class="w b"><b>B1 · 차량 측 결정</b><span>#6② 협력 주행제어</span></div>
      <div class="w b"><b>B2 · 인프라 측 결정</b><span>#5 IRL 신호제어</span></div>
      <div class="w c"><b>C · 적용·검증</b><span>P1 충돌위험 · #4 VLM · #6③</span></div>
    </div>
  </div>
  <div class="card c-plan">
    <div class="ch"><h2><span class="sq"></span>월별 풀페이퍼</h2><span class="meta">월 1편 목표 · ${mo.filled}/12달 채움 · 연구 항목 중 ‘투고·제출’ 기한 기준</span></div>
    ${mo.html}
  </div>
  <div class="card c-plan">
    <div class="ch"><h2><span class="sq"></span>분기 보드</h2>
      <div class="rp-f">${["공통", "합격", "불합격"].map((b) => `<button class="chip" data-br="${b}" aria-pressed="${RP.branches.has(b)}">${b}</button>`).join("")}<span class="sep"></span>${areas.map((a) => `<button class="chip" data-ar="${esc(a)}" aria-pressed="${RP.area === a}">${esc(a)}</button>`).join("")}</div></div>
    <div id="rpBoard">${rpBoard()}</div>
    <div class="meta">체크하면 Notion Plan2027 상태가 ‘완료’로 바뀌어요. 기한은 개요·일정·플래너 탭에도 표시돼요.</div>
  </div>
  <div class="card c-life">
    <div class="ch"><h2><span class="sq"></span>2026 회고</h2><span class="meta">Notion Retro 원문</span></div>
    <div class="rp-one past" id="rpPast" hidden></div>
    <div id="rpRetro">${rpRetroHtml()}</div>
  </div>`;
  rpHeads();
  if (!$("[data-view='retro']").hidden) rpLoadRetro();
  rpMarkPlanner();
}

document.addEventListener("click", async (e) => {
  const br = e.target.closest("#retroView [data-br]");
  if (br) { const b = br.dataset.br; RP.branches.has(b) ? RP.branches.delete(b) : RP.branches.add(b); br.setAttribute("aria-pressed", RP.branches.has(b)); $("#rpBoard").innerHTML = rpBoard(); return; }
  const ar = e.target.closest("#retroView [data-ar]");
  if (ar) { RP.area = ar.dataset.ar; $$("#retroView [data-ar]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.ar === RP.area)); $("#rpBoard").innerHTML = rpBoard(); return; }
  const pl = e.target.closest("[data-paper]");
  if (pl) { showTab("paper"); paperDetail(pl.dataset.paper); window.scrollTo(0, 0); return; }
  const go = e.target.closest("[data-goto]");
  if (go) { showTab(go.dataset.goto); if (go.dataset.goto === "retro") rpLoadRetro(); window.scrollTo(0, 0); }
});
document.addEventListener("change", async (e) => {
  const cb = e.target.closest("#retroView input[data-pid]"); if (!cb) return;
  const p = DATA.plan.find((x) => x.id === cb.dataset.pid); if (!p) return;
  const prev = p.status, next = cb.checked ? "완료" : "예정";
  p.status = next; cb.disabled = true;
  try { await api("/api/retro", { id: p.id, status: next }); renderRetro(); renderHome(); }
  catch (err) { p.status = prev; cb.checked = prev === "완료"; cb.disabled = false; alert("저장하지 못했어요: " + err.message); }
});
// Load retro answers the first time the tab is opened.
new MutationObserver(() => { const s = $("[data-view='retro']"); if (s && !s.hidden && DATA) rpLoadRetro(); })
  .observe(document.querySelector("[data-view='retro']"), { attributes: true, attributeFilter: ["hidden"] });

// ---------- planner overlay: plan deadlines as dots on the year/month grid (planner data untouched) ----------
function rpMarkPlanner() {
  if (!DATA || !DATA.plan) return;
  const by = {};
  for (const p of DATA.plan) if (p.due && p.status !== "완료") (by[p.due.slice(0, 10)] ||= []).push(p.title);
  document.querySelectorAll("#planner [data-date]").forEach((c) => {
    const xs = by[c.dataset.date];
    if (!xs) { if (c.classList.contains("rp-due")) { c.classList.remove("rp-due"); c.querySelector(".rp-dot")?.remove(); } return; }
    if (c.classList.contains("rp-due")) return;
    c.classList.add("rp-due");
    const dot = document.createElement("span"); dot.className = "rp-dot"; dot.title = "계획: " + xs.join(" · ");
    c.appendChild(dot);
    c.title = (c.title ? c.title + " · " : "") + "계획: " + xs.join(" · ");
  });
}
let rpRaf = 0;
new MutationObserver(() => { cancelAnimationFrame(rpRaf); rpRaf = requestAnimationFrame(rpMarkPlanner); })
  .observe(document.querySelector("#planner"), { childList: true, subtree: true });
