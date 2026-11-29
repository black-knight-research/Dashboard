/* Korea tab: KOFIA curves, tenor history, bonds by code/ISIN, KTB futures, KRW FX-swap implied yields, KOSPI <-> KTB rotation */
(() => {
const V = "?v=" + Math.floor(Date.now() / 6e5);
const get = (f) => fetch("data/" + f + V).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const f2 = (x, d = 2) => (x == null || !isFinite(x) ? "–" : (+x).toFixed(d));
const sgn = (x, d = 1) => (x == null || !isFinite(x) ? "–" : (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(d));
const cls = (x) => (x > 0 ? "neg" : x < 0 ? "pos" : ""); // yields up = red
const fmtD = (s) => { if (!s) return "–"; const d = new Date(s + "T00:00:00Z"); return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }); };
const tenLab = (t) => (t === 0.25 ? "3M" : t < 1 ? Math.round(t * 12) + "M" : t + "Y");
const col = (v) => { const e = document.createElement("i"); e.style.color = `var(${v})`; document.body.appendChild(e); const c = getComputedStyle(e).color; e.remove(); return c; };
let C = {};
const palette = () => { C = { ink: col("--ink"), red: col("--red"), blue: col("--blue"), mute: col("--mute"), rule: col("--rule"), gold: "#b7791f", green: "#2f855a" }; return [C.red, C.blue, C.ink, C.gold, C.green, C.mute]; };
let PAL = [];
const charts = {};
function chart(id, cfg) {
  if (charts[id]) charts[id].destroy();
  const el = document.getElementById(id); if (!el) return;
  const base = {
    responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: "index", intersect: false },
    plugins: { legend: { labels: { color: C.mute, boxWidth: 18, boxHeight: 2, font: { family: "Literata", size: 13 } } },
      tooltip: { backgroundColor: getComputedStyle(document.body).backgroundColor, titleColor: C.ink, bodyColor: C.ink, borderColor: C.ink, borderWidth: 1, padding: 10, titleFont: { family: "Literata", weight: "600" }, bodyFont: { family: "Literata" } } },
    scales: { x: { ticks: { color: C.mute, maxTicksLimit: 8, maxRotation: 0, font: { family: "Literata", size: 12 } }, grid: { color: C.rule, drawTicks: false } },
      y: { ticks: { color: C.mute, font: { family: "Literata", size: 12 } }, grid: { color: C.rule } } },
    elements: { point: { radius: 0, hoverRadius: 3 }, line: { borderWidth: 1.8, tension: 0 } },
  };
  const merge = (a, b) => { for (const k in b) a[k] = b[k] && typeof b[k] === "object" && !Array.isArray(b[k]) && a[k] ? merge({ ...a[k] }, b[k]) : b[k]; return a; };
  charts[id] = new Chart(el, { ...cfg, options: merge(base, cfg.options || {}) });
}
const RANGES = { "1M": 22, "3M": 66, "6M": 130, "1Y": 260, "2Y": 520, All: 1e9 };
function rangeBar(el, def, cb) {
  el.innerHTML = Object.keys(RANGES).map((k) => `<button type="button" aria-pressed="${k === def}">${k}</button>`).join("");
  el.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; el.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); cb(RANGES[b.textContent]); };
  return RANGES[def];
}

// ---------------------------------------------------------------- data helpers
let CV, BD, FU, FX, RO, RC;
const ser = (k, t) => { const c = CV?.curves?.[k]; if (!c) return null; const i = CV.key.indexOf(+t); return i < 0 ? null : { d: c.hist.d, v: c.hist.v.map((r) => r?.[i] ?? null) }; };
const at = (k, t, back = 0) => { const s = ser(k, t); if (!s) return null; let n = 0; for (let i = s.d.length - 1; i >= 0; i--) if (s.v[i] != null) { if (n === back) return { d: s.d[i], v: s.v[i] }; n++; } return null; };
const backN = { "1D": 1, "1W": 5, "1M": 21, "3M": 63 };
const chg = (k, t, n) => { const a = at(k, t), b = at(k, t, n); return a && b ? (a.v - b.v) * 100 : null; };
const curveAt = (k, d, t) => { // yield on curve k at date d (or earlier), maturity t (interpolated on key tenors)
  const c = CV?.curves?.[k]; if (!c) return null;
  let i = c.hist.d.length - 1; while (i >= 0 && c.hist.d[i] > d) i--; if (i < 0) return null;
  const row = c.hist.v[i], K = CV.key;
  for (let j = 1; j < K.length; j++) if (K[j] >= t) { const a = row[j - 1], b = row[j]; if (a == null || b == null) return b ?? a; return a + ((b - a) * (t - K[j - 1])) / (K[j] - K[j - 1]); }
  return row.at(-1);
};

// ---------------------------------------------------------------- recap
function recap() {
  const el = $("#recap-body"); if (!el) return;
  const t3 = at("ktb", 3), t10 = at("ktb", 10), t30 = at("ktb", 30), k1 = at("kdb", 1), g1 = at("ktb", 1);
  const d1 = (a, b, ta, tb) => { const x = at(a, ta, 1), y = at(b, tb, 1), p = at(a, ta), q = at(b, tb); return x && y && p && q ? (p.v - q.v - (x.v - y.v)) * 100 : null; };
  $("#recap-figs").innerHTML = [
    ["KTB 3Y", t3 && f2(t3.v, 3) + "%", chg("ktb", 3, 1)],
    ["KTB 10Y", t10 && f2(t10.v, 3) + "%", chg("ktb", 10, 1)],
    ["KTB 3s10s", t10 && t3 && f2((t10.v - t3.v) * 100, 1) + "bp", d1("ktb", "ktb", 10, 3)],
    ["KDB − KTB 1Y", k1 && g1 && f2((k1.v - g1.v) * 100, 1) + "bp", d1("kdb", "ktb", 1, 1)],
  ].map(([l, v, c]) => `<div><b>${v || "–"}</b><span>${l} · <em class="${cls(c)}">${sgn(c)}bp 1D</em></span></div>`).join("");
  if (!RC) { el.innerHTML = "<p class='mute'>Commentary not available yet.</p>"; return; }
  $("#recap-when").innerHTML = `<b>Last updated: ${esc(RC.updatedLabel || RC.updated)}</b>`;
  $("#recap-head").textContent = RC.headline || "Korea bond market recap";
  el.innerHTML = (RC.paras || []).map((p) => `<p>${p}</p>`).join("") +
    (RC.data?.length ? `<h3 class="sub">Data releases and policy</h3><div class="scroll"><table class="mini"><thead><tr><th>Date</th><th>Release</th><th>Actual</th><th>Prior / consensus</th><th>Read-across for bonds</th></tr></thead><tbody>${RC.data.map((r) => `<tr><td>${esc(r.date)}</td><td class="w">${esc(r.name)}</td><td class="w2">${esc(r.actual)}</td><td class="w2">${esc(r.prior)}</td><td class="n">${esc(r.impact)}</td></tr>`).join("")}</tbody></table></div>` : "") +
    (RC.buckets?.length ? `<h3 class="sub">Curve buckets: rich or cheap</h3><div class="buckets">${RC.buckets.map((b) => `<div><b>${esc(b.bucket)}</b><span class="tag ${b.view === "Rich" ? "neg" : b.view === "Cheap" ? "pos" : ""}">${esc(b.view)}</span><p>${b.text}</p></div>`).join("")}</div>` : "") +
    (RC.trades?.length ? `<h3 class="sub">Trade ideas</h3><ul class="trades">${RC.trades.map((t) => `<li><b>${esc(t.name)}</b> ${t.text} <span class="mute">Entry ${esc(t.entry)} · target ${esc(t.target)} · stop ${esc(t.stop)}</span></li>`).join("")}</ul>` : "");
}

// ---------------------------------------------------------------- curves
let pbIssuer = "msb";
const OTHER = [["kdb", 1, "KDB (산금채)"], ["nhb", 5, "National Housing Bond 1"], ["aa", 3, "Corporate AA−"], ["bbb", 3, "Corporate BBB−"], ["msb", 0.25, "MSB 91-day"], ["cd", 0.25, "CD 91-day"], ["cp", 0.25, "CP 91-day"], ["kor", 0.25, "KORIBOR 3M"], ["call", 0.25, "Call (overnight)"], ["kofr", 0.25, "KOFR (overnight repo)"]];
function curveCharts() {
  const kt = CV.curves.ktb;
  const tens = [1, 2, 3, 5, 10, 20, 30, 50], lab = tens.map(tenLab), ix = tens.map((t) => CV.key.indexOf(t));
  const keyRow = (k, back) => { const c = CV.curves[k], i = c.hist.d.length - 1 - back; return i >= 0 ? { d: c.hist.d[i], v: c.hist.v[i] } : null; };
  const mk = (k, back, color, dash, label, T = tens) => { const r = keyRow(k, back); return r && { label: `${label} ${fmtD(r.d)}`, data: T.map((t) => r.v[CV.key.indexOf(t)]), borderColor: color, borderDash: dash || [], borderWidth: dash ? 1.4 : 2.2, pointRadius: dash ? 0 : 2.5, tension: 0.25, spanGaps: true }; };
  const opt = { scales: { x: { title: { display: true, text: "maturity", color: C.mute } }, y: { title: { display: true, text: "yield %", color: C.mute } } },
    plugins: { tooltip: { callbacks: { label: (it) => `${it.dataset.label}: ${f2(it.raw, 3)}%` } } } };
  chart("c-cgb", { type: "line", data: { labels: lab, datasets: [mk("ktb", 0, C.red, null, "KTB"), mk("ktb", 5, C.blue, [5, 4], "1W ago"), mk("ktb", 21, C.mute, [2, 3], "1M ago")].filter(Boolean) }, options: opt });
  const pt = [0.25, 0.5, 1, 2, 3], pc = CV.curves[pbIssuer];
  chart("c-pb", { type: "line", data: { labels: pt.map(tenLab), datasets: [mk(pbIssuer, 0, C.red, null, pc.name, pt), mk(pbIssuer, 5, C.blue, [5, 4], pc.name + " 1W ago", pt), mk("ktb", 0, C.mute, [2, 3], "KTB", pt)].filter(Boolean) }, options: opt });
  const show = [0.25, 0.5, 1, 2, 3, 5, 10, 20, 30, 50];
  $("#t-curves tbody").innerHTML = show.map((t) => {
    const v = (k) => at(k, t)?.v;
    const sp = v("msb") != null && v("ktb") != null ? (v("msb") - v("ktb")) * 100 : null;
    return `<tr><td>${tenLab(t)}</td>${["ktb", "msb", "kor"].map((k) => `<td class="r">${f2(v(k), 3)}</td>`).join("")}<td class="r">${f2(sp, 1)}</td>${["1D", "1W", "1M", "3M"].map((p) => { const c = chg("ktb", t, backN[p]); return `<td class="r ${cls(c)}">${sgn(c)}</td>`; }).join("")}</tr>`;
  }).join("");
  $("#t-other tbody").innerHTML = OTHER.map(([k, t, n]) => {
    const a = at(k, t); if (!a) return "";
    const ref = t < 1 ? curveAt("msb", a.d, 0.25) : curveAt("ktb", a.d, t), vs = ref != null && !(k === "msb" && t < 1) ? (a.v - ref) * 100 : null;
    const s = series(`sp:${k}:${t < 1 ? "msb" : "ktb"}:${t}`), win = s ? s.v.filter((z) => z != null).slice(-250) : [], last = win.at(-1);
    const pct = win.length > 20 && last != null ? Math.round((win.filter((z) => z <= last).length / win.length) * 100) : null;
    return `<tr><td>${esc(n)}</td><td class="r">${tenLab(t)}</td><td class="r">${f2(a.v, 3)}</td><td class="r">${vs == null ? "–" : sgn(vs, 1)}</td>${[1, 5, 21].map((p) => { const c = chg(k, t, p); return `<td class="r ${cls(c)}">${sgn(c)}</td>`; }).join("")}<td class="r">${pct == null ? "–" : pct + "%"}</td></tr>`;
  }).join("");
  $("#curve-date").innerHTML = `<b>Curve date ${fmtD(kt.latest.d)}</b>${CV.provisional ? " (provisional: Naver closes, KOFIA final quotes follow)" : ""} · KOFIA final quotes via the Bank of Korea, refreshed 16:40, 20:40 and 08:40 SGT`;
}

// ---------------------------------------------------------------- tenor history (Line A–D)
const SERIES = [];
function buildSeries() {
  SERIES.length = 0;
  for (const [k, c] of Object.entries(CV.curves)) for (const t of c.tenors || CV.key) SERIES.push({ id: `${k}:${t}`, label: `${c.name} ${tenLab(t)}`, grp: c.name });
  const SP = [["msb", "ktb", 1], ["msb", "ktb", 2], ["kdb", "ktb", 1], ["nhb", "ktb", 5], ["aa", "ktb", 3], ["bbb", "aa", 3], ["cd", "msb", 0.25], ["cp", "cd", 0.25], ["kor", "msb", 0.25], ["kdb", "msb", 1]];
  for (const [a, b, t] of SP) SERIES.push({ id: `sp:${a}:${b}:${t}`, label: `${CV.curves[a].name} ${tenLab(t)} − ${CV.curves[b].name} ${tenLab(t)} (bp)`, grp: "Spreads" });
  for (const [a, b] of [[3, 10], [2, 10], [10, 30], [30, 50], [1, 3], [5, 10]]) SERIES.push({ id: `cs:ktb:${a}:${b}`, label: `KTB ${a}s${b}s (bp)`, grp: "Spreads" });
}
function series(id) {
  const p = id.split(":");
  if (p[0] === "sp") { const a = ser(p[1], p[3]), b = ser(p[2], p[3]); return a && b && { d: a.d, v: a.d.map((d, i) => { const j = b.d.indexOf(d); return a.v[i] != null && j >= 0 && b.v[j] != null ? +((a.v[i] - b.v[j]) * 100).toFixed(2) : null; }), bp: 1 }; }
  if (p[0] === "cs") { const a = ser(p[1], p[3]), b = ser(p[1], p[2]); return { d: a.d, v: a.v.map((x, i) => (x != null && b.v[i] != null ? +((x - b.v[i]) * 100).toFixed(2) : null)), bp: 1 }; }
  return ser(p[0], p[1]);
}
let histN = 260;
function histDraw() {
  const ids = ["A", "B", "C", "D"].map((x) => $("#h" + x).value).filter(Boolean);
  const S = ids.map((id) => ({ id, s: series(id), lab: SERIES.find((x) => x.id === id)?.label })).filter((x) => x.s);
  const dates = [...new Set(S.flatMap((x) => x.s?.d || []))].sort().slice(-histN);
  const anyBp = S.some((x) => x.s?.bp), anyYld = S.some((x) => !x.s?.bp);
  chart("c-hist", { type: "line", data: { labels: dates.map(fmtD), datasets: S.map((x, i) => {
    const m = new Map(x.s.d.map((d, j) => [d, x.s.v[j]]));
    return { label: x.lab, data: dates.map((d) => m.get(d) ?? null), borderColor: PAL[i], spanGaps: true, yAxisID: x.s.bp && anyYld ? "y2" : "y" };
  }) }, options: { scales: { y: { title: { display: true, text: anyYld ? "yield %" : "bp", color: C.mute } }, ...(anyBp && anyYld ? { y2: { position: "right", grid: { display: false }, ticks: { color: C.mute }, title: { display: true, text: "bp", color: C.mute } } } : {}) } } });
  $("#t-hist tbody").innerHTML = S.map((x) => { const v = x.s.v.filter((z) => z != null), last = v.at(-1), m = x.s.bp ? 1 : 100;
    const c = (n) => (v.length > n ? (last - v.at(-1 - n)) * m : null); const win = v.slice(-260), lo = Math.min(...win), hi = Math.max(...win);
    return `<tr><td>${esc(x.lab)}</td><td class="r">${f2(last, x.s.bp ? 1 : 3)}</td>${[1, 5, 21, 63].map((n) => `<td class="r ${cls(c(n))}">${sgn(c(n))}</td>`).join("")}<td class="r">${win.length ? Math.round(((last - lo) / (hi - lo || 1)) * 100) + "%" : "–"}</td></tr>`; }).join("");
}
function histInit() {
  buildSeries();
  const groups = [...new Set(SERIES.map((s) => s.grp))];
  const opts = (sel) => `<option value="">None</option>` + groups.map((g) => `<optgroup label="${esc(g)}">${SERIES.filter((s) => s.grp === g).map((s) => `<option value="${s.id}"${s.id === sel ? " selected" : ""}>${esc(s.label)}</option>`).join("")}</optgroup>`).join("");
  const def = { A: "ktb:3", B: "ktb:10", C: "ktb:30", D: "cs:ktb:3:10" };
  for (const k of "ABCD") { const s = $("#h" + k); s.innerHTML = opts(def[k]); s.onchange = histDraw; }
  histN = rangeBar($("#r-hist"), "1Y", (n) => { histN = n; histDraw(); });
  histDraw();
}

// ---------------------------------------------------------------- bonds by code / ISIN
const SECT = { all: [0, 99], "<2Y": [0, 2], "2–5Y": [2, 5], "5–10Y": [5, 10], "10–20Y": [10, 20], "20–30Y": [20, 30], "30–50Y": [30, 51] };
const CATS = ["All", "KTB", "MSB", "KDB", "IBK", "KEXIM", "Housing", "Local gov", "Public corp", "Financial", "Corporate"];
let bCat = "All", bSort = { k: "amt", dir: -1 }, bRows = [], bLim = 150;
function bondsInit() {
  if (!BD || BD.needsKey || !BD.reg || !Object.keys(BD.reg).length) {
    $("#bonds-when").innerHTML = "<b>Waiting for the data key.</b> Korean bond-by-bond prices come from the Financial Services Commission's open API on data.go.kr, which needs a free service key. Once it is added to the repository as the secret DATA_GO_KR_KEY, the next data run fills this table with every KRX-listed bond by ISIN.";
    document.querySelector("#bonds .filters")?.setAttribute("hidden", ""); document.querySelectorAll("#bonds .filters").forEach((x) => x.setAttribute("hidden", "")); $("#t-bonds").closest(".scroll").setAttribute("hidden", ""); return;
  }
  $("#bonds-when").innerHTML = `<b>Last updated: ${fmtD(BD.asOf)}</b> · ${BD.traded.toLocaleString()} KRX-listed bonds priced`;
  $("#b-cats").innerHTML = CATS.map((c) => `<button type="button" aria-pressed="${c === bCat}">${c}</button>`).join("");
  $("#b-cats").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; bCat = b.textContent; $("#b-cats").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); bondsDraw(); };
  $("#b-sect").innerHTML = Object.keys(SECT).map((k) => `<option value="${k}">${k === "all" ? "All maturities" : k}</option>`).join("");
  ["#b-sect", "#b-q", "#b-today"].forEach((s) => ($(s).oninput = () => { bLim = 150; bondsDraw(); }));
  $("#b-more").onclick = () => { bLim += 300; bondsDraw(); };
  document.querySelectorAll("#t-bonds thead button").forEach((b) => (b.onclick = () => { const k = b.dataset.k; bSort = { k, dir: bSort.k === k ? -bSort.dir : ["name", "code", "isin", "cat"].includes(k) ? 1 : -1 }; bondsDraw(); }));
  $("#b-csv").onclick = () => {
    const H = ["code", "name", "isin", "cat", "mat", "ttm", "y", "px", "chg", "vs", "amt", "date"];
    const csv = [H.join(",")].concat(bRows.map((r) => H.map((h) => `"${String(r[h] ?? "").replace(/"/g, '""')}"`).join(","))).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" })); a.download = `korea-bonds-${BD.asOf}.csv`; a.click();
  };
  bondsDraw();
}
function bondsDraw() {
  const [lo, hi] = SECT[$("#b-sect").value || "all"], q = $("#b-q").value.trim().toLowerCase(), today = $("#b-today").checked;
  const now = Date.parse(BD.asOf);
  bRows = Object.values(BD.reg).map((b) => ({ ...b, rt: b.mat ? (Date.parse(b.mat) - now) / 864e5 / 365.25 : b.ttm }))
    .filter((b) => (bCat === "All" || b.cat === bCat) && (b.rt == null || (b.rt >= lo && b.rt < hi)) && (!today || b.date === BD.asOf)
      && (!q || [b.code, b.name, b.isin].some((s) => String(s || "").toLowerCase().includes(q))));
  const k = bSort.k, dir = bSort.dir;
  bRows.sort((a, b) => { const x = k === "rt" ? a.rt : a[k], y = k === "rt" ? b.rt : b[k]; if (x == null) return 1; if (y == null) return -1; return (typeof x === "string" ? x.localeCompare(y) : x - y) * dir; });
  document.querySelectorAll("#t-bonds thead button").forEach((b) => (b.dataset.k === k ? b.setAttribute("aria-sort", dir > 0 ? "ascending" : "descending") : b.removeAttribute("aria-sort")));
  const show = bRows.slice(0, bLim);
  $("#t-bonds tbody").innerHTML = show.map((b) => `<tr><td>${esc(b.code)}</td><td class="nm">${esc(b.name)}</td><td>${esc(b.isin && b.isin !== "---" ? b.isin : "–")}</td><td>${esc(b.cat)}</td><td>${b.mat ? fmtD(b.mat) : "–"}</td><td class="r">${f2(b.rt, 2)}</td><td class="r">${f2(b.y, 3)}</td><td class="r">${f2(b.px, 2)}</td><td class="r ${cls(b.chg)}">${sgn(b.chg)}</td><td class="r ${b.vs > 0 ? "pos" : b.vs < 0 ? "neg" : ""}">${sgn(b.vs)}</td><td class="r">${b.amt != null ? f2(b.amt, 1) : "–"}</td><td>${b.date === BD.asOf ? "Today" : fmtD(b.date)}</td></tr>`).join("");
  $("#bonds-note").textContent = `${bRows.length.toLocaleString()} bonds match${bRows.length > show.length ? `; showing ${show.length}. Filter, show more, or download the CSV for all.` : "."}`;
  $("#b-more").hidden = bRows.length <= show.length;
}

// ---------------------------------------------------------------- futures
const FUT = ["KTB3", "KTB5", "KTB10", "KTB30"];
// KRX KTB futures: notional 5% semi-annual coupon bond, n years, priced at the basket yield y
const fprice = (y, n) => { const r = y / 200; let p = 0; for (let i = 1; i <= 2 * n; i++) p += 2.5 / Math.pow(1 + r, i); return p + 100 / Math.pow(1 + r, 2 * n); };
const fyield = (px, n) => { let lo = -2, hi = 20; for (let i = 0; i < 70; i++) { const m = (lo + hi) / 2; fprice(m, n) > px ? (lo = m) : (hi = m); } return (lo + hi) / 2; };
let futSel = "KTB10", futN = 260;
function futuresInit() {
  if (!FU) return;
  const L = Object.values(FU.c).map((c) => c.last).filter(Boolean)[0];
  $("#fut-when").innerHTML = `<b>Last update: ${fmtD(L?.date)}</b> · latest front-contract quote, which includes the KRX night session; theoretical prices from the ${fmtD(CV.asOf)} KTB curve`;
  $("#fut-tiles").innerHTML = FUT.map((s) => { const c = FU.c[s]; if (!c) return ""; const n = FU.spec[s].n, th = c.th?.p?.at(-1), thPrev = c.th?.p?.at(-2), last = c.last?.px;
    const px = last ?? th, ch = last != null ? c.last.chg : th != null && thPrev != null ? th - thPrev : null, prev = px - (ch || 0);
    const y = px != null ? fyield(px, n) : null, basis = last != null && th != null ? (last - th) * 100 : null;
    return `<button type="button" class="tile" data-s="${s}" aria-pressed="${s === futSel}"><b>${s}</b><span>${FU.spec[s].name} KTB future${last == null ? " · theoretical" : ""}</span><strong>${f2(px, 2)}</strong><em class="${ch > 0 ? "pos" : ch < 0 ? "neg" : ""}">${sgn(ch, 2)} (${sgn((ch / prev) * 100, 2)}%)</em><small>Yield eq. ${f2(y, 3)}%${basis != null ? ` · basis ${sgn(basis, 0)} ticks` : ""}${c.last?.vol ? ` · vol ${Math.round(c.last.vol).toLocaleString()}` : ""}</small></button>`; }).join("");
  $("#fut-tiles").onclick = (e) => { const b = e.target.closest(".tile"); if (!b) return; futSel = b.dataset.s; $("#fut-tiles").querySelectorAll(".tile").forEach((x) => x.setAttribute("aria-pressed", x === b)); futDraw(); };
  futN = rangeBar($("#r-fut"), "1Y", (n) => { futN = n; futDraw(); });
  futDraw();
}
function futDraw() {
  const c = FU.c[futSel], n = FU.spec[futSel].n, th = c.th || { d: [], p: [] };
  const all = [...new Set([...th.d, ...c.d])].sort(), d = all.slice(-futN);
  const tm = new Map(th.d.map((x, i) => [x, th.p[i]])), am = new Map(c.d.map((x, i) => [x, c.c[i]]));
  chart("c-fut", { type: "line", data: { labels: d.map(fmtD), datasets: [
    { label: `${futSel} theoretical (KTB ${n}Y)`, data: d.map((x) => tm.get(x) ?? null), borderColor: C.ink, borderWidth: 1.6, spanGaps: true },
    { label: `${futSel} traded close`, data: d.map((x) => am.get(x) ?? null), borderColor: C.red, borderWidth: 0, pointRadius: 3.5, pointBackgroundColor: C.red, showLine: false }] },
    options: { scales: { y: { title: { display: true, text: "price", color: C.mute } } } } });
  const ye = d.map((x) => (am.has(x) ? +fyield(am.get(x), n).toFixed(4) : null)), cash = d.map((x) => { const y = curveAt("ktb", x, n); return y == null ? null : +y.toFixed(4); });
  chart("c-futy", { type: "line", data: { labels: d.map(fmtD), datasets: [
    { label: `KTB ${n}Y cash (KOFIA)`, data: cash, borderColor: C.blue, spanGaps: true },
    { label: `${futSel} yield equivalent (traded)`, data: ye, borderColor: C.red, borderWidth: 0, pointRadius: 3.5, pointBackgroundColor: C.red, showLine: false }] },
    options: { scales: { y: { title: { display: true, text: "yield %", color: C.mute } } } } });
  const lastA = c.d.length ? c.c.at(-1) : null, lastT = tm.get(c.d.at(-1));
  $("#fut-basis").textContent = lastA != null && lastT != null ? `Basis ${sgn((lastA - lastT) * 100, 0)} ticks (${sgn((fyield(lastA, n) - curveAt("ktb", c.d.at(-1), n)) * 100, 1)}bp in yield)` : "Theoretical only";
}

// ---------------------------------------------------------------- FX swap implied CNY
function fxInit() {
  if (!FX) return;
  $("#fx-when").innerHTML = `<b>Last updated: ${fmtD(FX.asOf)}</b> · USD/KRW spot ${f2(FX.spot, 2)} · USD leg as of ${fmtD(FX.usdDate)}`;
  const L = FX.latest, h = FX.hist, M = { "1M": 1 / 12, "2M": 2 / 12, "3M": 0.25, "6M": 0.5, "9M": 0.75, "1Y": 1 };
  const ch = (j, n) => (h.d.length > n && h.krw.at(-1 - n)?.[j] != null && L.krw[j] != null ? (L.krw[j] - h.krw.at(-1 - n)[j]) * 100 : null);
  const onshore = (t) => { const m = M[t]; return m <= 0.25 ? curveAt("msb", CV.asOf, 0.25) : m >= 1 ? curveAt("msb", CV.asOf, 1) : curveAt("msb", CV.asOf, 0.25) + (curveAt("msb", CV.asOf, 1) - curveAt("msb", CV.asOf, 0.25)) * (m - 0.25) / 0.75; };
  $("#t-fx tbody").innerHTML = FX.tenors.map((t, j) => `<tr><td>${t}</td><td class="r">${f2(L.pts[j], 2)}</td><td class="r">${f2(L.fwd[j], 2)}</td><td class="r">${f2(L.usd[j], 3)}</td><td class="r"><b>${f2(L.krw[j], 3)}</b></td><td class="r">${sgn(L.krw[j] != null && L.usd[j] != null ? (L.krw[j] - L.usd[j]) * 100 : null, 0)}</td><td class="r">${sgn(L.krw[j] != null ? (L.krw[j] - onshore(t)) * 100 : null, 0)}</td><td class="r ${cls(ch(j, 1))}">${sgn(ch(j, 1))}</td><td class="r ${cls(ch(j, 5))}">${sgn(ch(j, 5))}</td></tr>`).join("");
  chart("c-fxc", { type: "line", data: { labels: FX.tenors, datasets: [
    { label: "KRW implied (FX forwards)", data: L.krw, borderColor: C.red, borderWidth: 2.2, pointRadius: 3 },
    { label: "USD leg (T-bill CMT)", data: L.usd, borderColor: C.blue, pointRadius: 3 },
    { label: "MSB (onshore)", data: FX.tenors.map(onshore), borderColor: C.mute, borderDash: [3, 3], pointRadius: 2 },
    { label: "KORIBOR", data: FX.tenors.map((t) => (M[t] >= 0.25 ? curveAt("kor", CV.asOf, Math.min(1, M[t])) : null)), borderColor: C.gold, borderDash: [2, 2], pointRadius: 2 }] }, options: { scales: { y: { title: { display: true, text: "%", color: C.mute } } } } });
  const sel = $("#fx-ten"); sel.innerHTML = FX.tenors.map((t, j) => `<option value="${j}"${t === "3M" ? " selected" : ""}>${t}</option>`).join("");
  const draw = () => { const j = +sel.value; chart("c-fxh", { type: "line", data: { labels: h.d.map(fmtD), datasets: [
    { label: `KRW implied ${FX.tenors[j]}`, data: h.krw.map((r) => r?.[j]), borderColor: C.red, pointRadius: h.d.length < 30 ? 3 : 0 },
    { label: `USD ${FX.tenors[j]}`, data: h.usd.map((r) => r?.[j]), borderColor: C.blue, pointRadius: h.d.length < 30 ? 3 : 0 },
    { label: "MSB onshore", data: h.d.map((d) => { const m = M[FX.tenors[j]]; return curveAt("msb", d, m <= 0.25 ? 0.25 : Math.min(1, m)); }), borderColor: C.mute, borderDash: [3, 3], pointRadius: h.d.length < 30 ? 3 : 0 }] }, options: { scales: { y: { title: { display: true, text: "%", color: C.mute } } } } }); };
  sel.onchange = draw; draw();
  $("#fx-hist-note").textContent = h.d.length < 20 ? `History starts ${fmtD(h.d[0])}: forward quotes are captured once a day, so the series builds by one point each trading day.` : "";
}

// ---------------------------------------------------------------- rotation
let roN = 260;
function rotInit() {
  if (!RO) return;
  const s = RO.sig.at(-1), reg = s > 0.5 ? "Bond rally" : s < -0.5 ? "Bond sell-off" : "Neutral";
  let streak = 0; for (let i = RO.sig.length - 1; i >= 0; i--) { const r = RO.sig[i] > 0.5 ? 1 : RO.sig[i] < -0.5 ? -1 : 0; if (r === (s > 0.5 ? 1 : s < -0.5 ? -1 : 0)) streak++; else break; }
  const st = RO.stats, u = RO.ust;
  $("#ro-when").innerHTML = `<b>Last updated: ${fmtD(RO.asOf)}</b> · daily, recalculated after each Seoul close`;
  $("#ro-figs").innerHTML = [
    [sgn(s, 2), `Signal · <em>${reg}</em> for ${streak} sessions`],
    [st.rallyHit != null ? Math.round(st.rallyHit * 100) + "%" : "–", `Rally calls right (10-day, n=${st.rallyCalls})`],
    [st.selloffHit != null ? Math.round(st.selloffHit * 100) + "%" : "–", `Sell-off calls right (n=${st.selloffCalls})`],
    [`${sgn(st.lsBp, 0)}bp`, `Signal long/short vs ${sgn(st.bhBp, 0)}bp buy-and-hold; ${sgn(st.hedgedBp, 0)}bp US-hedged`],
  ].map(([b, t]) => `<div><b>${b}</b><span>${t}</span></div>`).join("");
  if (u) $("#ro-ust").innerHTML = [
    [f2(u.y1.beta, 2), `β of KTB 10Y to the prior US 10Y move, 1 year (R² ${f2(u.y1.r2, 2)})`],
    [f2(u.d60.beta, 2), `β over 60 days (R² ${f2(u.d60.r2, 2)})`],
    [u.overnight.ust != null ? `${sgn(u.overnight.ust, 1)}bp` : "–", `Last US 10Y move → implied KTB ${sgn(u.overnight.implied, 1)}bp, actual ${sgn(u.overnight.ktb, 1)}bp`],
    [u.attr20 ? `${sgn(u.attr20.ktb, 1)}bp` : "–", u.attr20 ? `KTB 10Y over 20 days: ${sgn(u.attr20.global, 1)}bp US-linked, ${sgn(u.attr20.local, 1)}bp local` : "20-day split"],
  ].map(([b, t]) => `<div><b>${b}</b><span>${t}</span></div>`).join("");
  const fl = RO.flows || { d: [] };
  $("#t-flows tbody").innerHTML = fl.d.map((d, i) => [d, i]).reverse().slice(0, 10).map(([d, i]) => `<tr><td>${fmtD(d)}</td>${["foreign", "inst", "retail"].map((k) => { const v = fl[k][i] != null ? fl[k][i] / 10 : null; return `<td class="r ${v > 0 ? "pos" : v < 0 ? "neg" : ""}">${sgn(v, 1)}</td>`; }).join("")}</tr>`).join("");
  roN = rangeBar($("#r-ro"), "1Y", (n) => { roN = n; rotDraw(); });
  rotDraw();
}
function rotDraw() {
  const n = RO.d.length, i0 = Math.max(0, n - roN), sl = (a) => a.slice(i0), L = sl(RO.d).map(fmtD);
  chart("c-ro1", { type: "line", data: { labels: L, datasets: [
    { label: "KOSPI", data: sl(RO.kospi), borderColor: C.ink },
    { label: "KTB 10Y % (right, inverted)", data: sl(RO.y10), borderColor: C.red, yAxisID: "y2" }] },
    options: { scales: { y2: { position: "right", reverse: true, grid: { display: false }, ticks: { color: C.mute } } } } });
  chart("c-ro2", { type: "line", data: { labels: L, datasets: [
    { label: "KTB ETF share of ETF turnover % (20-day avg)", data: sl(RO.share.map((_, i) => { const w = RO.share.slice(Math.max(0, i - 19), i + 1).filter((v) => v != null); return w.length ? +(w.reduce((a, b) => a + b, 0) / w.length * 100).toFixed(2) : null; })), borderColor: C.gold, spanGaps: true },
    { label: "USD/KRW (right)", data: sl(RO.usdkrw), borderColor: C.blue, borderWidth: 1.2, yAxisID: "y2", spanGaps: true }] },
    options: { scales: { y2: { position: "right", grid: { display: false }, ticks: { color: C.mute } } } } });
  chart("c-ro3", { type: "line", data: { labels: L, datasets: [
    { label: "Bond Rotation Signal", data: sl(RO.sig), borderColor: C.red, borderWidth: 2,
      segment: { borderColor: (x) => (x.p1.parsed.y > 0.5 ? C.blue : x.p1.parsed.y < -0.5 ? C.red : C.mute) } },
    { label: "+0.5 rally", data: L.map(() => 0.5), borderColor: C.blue, borderDash: [4, 4], borderWidth: 1 },
    { label: "−0.5 sell-off", data: L.map(() => -0.5), borderColor: C.red, borderDash: [4, 4], borderWidth: 1 }] },
    options: { plugins: { legend: { labels: { filter: (l) => !l.text.startsWith("+") && !l.text.startsWith("−") } } } } });
  chart("c-ro4", { type: "line", data: { labels: L, datasets: [
    { label: "Signal long/short (bp)", data: sl(RO.cumLS), borderColor: C.red, spanGaps: true },
    { label: "US-hedged (bp)", data: sl(RO.cumHg), borderColor: C.gold, spanGaps: true },
    { label: "Buy-and-hold 10Y (bp)", data: sl(RO.cumBH), borderColor: C.mute, spanGaps: true }] },
    options: { scales: { y: { title: { display: true, text: "cumulative bp", color: C.mute } } } } });
}

// ---------------------------------------------------------------- boot
async function boot() {
  [CV, BD, FU, FX, RO, RC] = await Promise.all(["curves.json", "bonds.json", "futures.json", "fxswap.json", "rotation.json", "recap.json"].map(get));
  PAL = palette();
  if (window.Chart) { Chart.defaults.font.family = "Literata, Georgia, serif"; Chart.defaults.color = C.mute; }
  const run = (f) => { try { f(); } catch (e) { console.error(f.name, e); } };
  if (CV) { run(recap); run(curveCharts); run(histInit); }
  run(bondsInit); if (CV) run(futuresInit); if (CV) run(fxInit); run(rotInit);
  $("#pb-sw").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; pbIssuer = b.dataset.k; $("#pb-sw").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); curveCharts(); };
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { PAL = palette(); if (CV) { curveCharts(); histDraw(); futDraw(); fxInit(); } rotDraw(); });
}
document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", boot) : boot();
})();
