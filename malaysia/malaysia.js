/* Malaysia tab: BNM curves, benchmark yields, government securities by stock code, money market and foreign holdings, bond rotation signal */
(() => {
const V = "?v=" + Math.floor(Date.now() / 6e5);
const get = (f) => fetch("data/" + f + V).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const f2 = (x, d = 2) => (x == null || !isFinite(x) ? "–" : (+x).toFixed(d));
const sgn = (x, d = 1) => (x == null || !isFinite(x) ? "–" : (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(d));
const cls = (x) => (x > 0 ? "neg" : x < 0 ? "pos" : ""); // yields up = red
const fmtD = (s) => { if (!s) return "–"; const d = new Date(s + "T00:00:00Z"); return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }); };
const tenLab = (t) => (t < 1 ? Math.round(t * 12) + "M" : t + "Y");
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
let CV, BD, BE, FN, RO, RC, QT = null;
const ser = (k, t) => { const c = CV?.curves?.[k]; if (!c) return null; const i = CV.key.indexOf(+t); return i < 0 ? null : { d: c.hist.d, v: c.hist.v.map((r) => r?.[i] ?? null) }; };
const at = (k, t, back = 0) => { const s = ser(k, t); if (!s) return null; let n = 0; for (let i = s.d.length - 1; i >= 0; i--) if (s.v[i] != null) { if (n === back) return { d: s.d[i], v: s.v[i] }; n++; } return null; };
const backN = { "1D": 1, "1W": 5, "1M": 21, "3M": 63 };
const chg = (k, t, n) => { const a = at(k, t), b = at(k, t, n); return a && b ? (a.v - b.v) * 100 : null; };
const interp = (pts, t) => { if (!pts?.length) return null; if (t <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (pts[i][0] >= t) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + ((y1 - y0) * (t - x0)) / (x1 - x0); } return pts.at(-1)[1]; };
const rowPts = (k, back = 0) => { const c = CV?.curves?.[k]; if (!c) return null; const i = c.hist.d.length - 1 - back; if (i < 0) return null; return { d: c.hist.d[i], pts: CV.key.map((t, j) => [t, c.hist.v[i][j]]).filter((x) => x[1] != null) }; };
const isEst = (k, d) => { const e = CV?.curves?.[k]?.est; return !!e && !!d && d >= e; }; // day not posted by BNM yet: estimated from benchmark closes
const curveNow = (k, t) => interp(rowPts(k)?.pts, t);
const sp = (a, b, t, back = 0) => { const x = at(a, t, back); if (!x) return null; const s2 = ser(b, t); if (!s2) return null; let i = s2.d.length - 1; while (i >= 0 && (s2.d[i] > x.d || s2.v[i] == null)) i--; return i >= 0 && s2.d[i] === x.d ? (x.v - s2.v[i]) * 100 : null; };
const NM = { mgs: "MGS", gii: "GII", cag: "Cagamas", khz: "Khazanah", aaa: "AAA", aa1: "AA+", aa: "AA", a1: "A+" };

// ---------------------------------------------------------------- recap
function recap() {
  const el = $("#recap-body"); if (!el) return;
  const m10 = at("mgs", 10), g10 = at("gii", 10), m3 = at("mgs", 3), a5 = sp("aaa", "mgs", 5);
  const s310 = m10 && m3 ? (m10.v - m3.v) * 100 : null, s310p = at("mgs", 10, 1) && at("mgs", 3, 1) ? (at("mgs", 10, 1).v - at("mgs", 3, 1).v) * 100 : null;
  $("#recap-figs").innerHTML = [
    [isEst("mgs", m10?.d) ? "MGS 10Y (est.)" : "MGS 10Y", m10 && f2(m10.v, 3) + "%", chg("mgs", 10, 1)],
    [isEst("gii", g10?.d) ? "GII 10Y (est.)" : "GII 10Y", g10 && f2(g10.v, 3) + "%", chg("gii", 10, 1)],
    [isEst("mgs", m10?.d) ? "MGS 3s10s (est.)" : "MGS 3s10s", s310 != null && f2(s310, 1) + "bp", s310 != null && s310p != null ? s310 - s310p : null],
    [isEst("mgs", m10?.d) ? `AAA − MGS 5Y (${fmtD(at("aaa", 5)?.d)})` : "AAA − MGS 5Y", a5 != null && f2(a5, 1) + "bp", a5 != null && sp("aaa", "mgs", 5, 1) != null ? a5 - sp("aaa", "mgs", 5, 1) : null],
  ].map(([l, v, c]) => `<div><b>${v || "–"}</b><span>${l}${c != null ? ` · <em class="${cls(c)}">${sgn(c)}bp 1D</em>` : ""}</span></div>`).join("");
  if (!RC) { el.innerHTML = "<p class='mute'>Commentary not available yet.</p>"; $("#recap-when").textContent = "Commentary not available yet."; return; }
  { const bx = $("#rc-buckets"); if (bx) { bx.innerHTML = RC.buckets?.length ? `<h3>Curve buckets: rich or cheap <small>1Y range</small></h3><div class="buckets">${RC.buckets.map((b) => `<div><b>${esc(b.bucket)}</b><span class="tag ${b.view === "Rich" ? "neg" : b.view === "Cheap" ? "pos" : ""}">${esc(b.view)}</span><p>${b.text}</p>${bucketRanges(b.bucket)}</div>`).join("")}</div><p class="fq-note">Bars show each measure's 1-year low–high from BNM curves; the dot is today. Left is rich (lower yield or tighter spread), right is cheap. Pctile is the share of the past year's closes below today.</p>` : ""; bx.hidden = !RC.buckets?.length; } }
  $("#recap-when").innerHTML = `<b>Last updated: ${esc(RC.updatedLabel || RC.updated)}</b>`;
  { // repeat the timestamp right above the commentary headline (it sits far below #recap-when on phones)
    const h = $("#recap-head"); let s = document.getElementById("recap-stamp");
    if (h && !s) { s = document.createElement("p"); s.id = "recap-stamp"; s.className = "when"; s.style.margin = "0 0 6px"; h.parentNode.insertBefore(s, h); }
    if (s) s.innerHTML = $("#recap-when").innerHTML;
  }
  $("#recap-head").textContent = RC.headline || "Malaysia bond market recap";
  el.innerHTML = (RC.paras || []).map((p) => `<p>${p}</p>`).join("") +
    (RC.data?.length ? `<h3 class="sub">Data releases and policy</h3><div class="scroll"><table class="mini"><thead><tr><th>Date</th><th>Release</th><th>Actual</th><th>Prior / consensus</th><th>Read-across for bonds</th></tr></thead><tbody>${RC.data.map((r) => `<tr><td>${esc(r.date)}</td><td class="w">${esc(r.name)}</td><td class="w2">${esc(r.actual)}</td><td class="w2">${esc(r.prior)}</td><td class="n">${esc(r.impact)}</td></tr>`).join("")}</tbody></table></div>` : "") +
    (RC.trades?.length ? `<h3 class="sub">Trade ideas</h3><ul class="trades">${RC.trades.map((t) => `<li><b>${esc(t.name)}</b> ${t.text} <span class="mute">Entry ${esc(t.entry)} · target ${esc(t.target)} · stop ${esc(t.stop)}</span></li>`).join("")}</ul>` : "");
}

// ---------------------------------------------------------------- 1Y ranges for rich/cheap buckets
const BUCKET_RANGES = [
  [/^Short|^1.3Y/, [["MGS 1Y", "%", [["mgs", 1]]], ["MGS 3Y", "%", [["mgs", 3]]]]],
  [/^Belly|^5.7Y/, [["MGS 5Y", "%", [["mgs", 5]]], ["MGS 7Y", "%", [["mgs", 7]]]]],
  [/^10Y/, [["MGS 10Y", "%", [["mgs", 10]]], ["3s10s", "bp", [["mgs", 10], ["mgs", 3, -1]]]]],
  [/^Long|^15.30Y/, [["MGS 20Y", "%", [["mgs", 20]]], ["10s30s", "bp", [["mgs", 30], ["mgs", 10, -1]]]]],
  [/^GII/, [["GII − MGS 5Y", "bp", [["gii", 5], ["mgs", 5, -1]]], ["GII − MGS 10Y", "bp", [["gii", 10], ["mgs", 10, -1]]]]],
  [/^Credit|^Quasi|^AAA/, [["AAA − MGS 5Y", "bp", [["aaa", 5], ["mgs", 5, -1]]], ["Cagamas − MGS 5Y", "bp", [["cag", 5], ["mgs", 5, -1]]]]],
];
function rangeSeries(legs, unit) {
  const maps = legs.map(([c, t]) => { const h = CV?.curves?.[c]?.hist, i = CV?.key?.indexOf(t); const m = new Map(); if (h && i >= 0) h.d.forEach((d, j) => { const v = h.v[j]?.[i]; if (v != null) m.set(d, v); }); return m; });
  if (!maps.length || !maps[0].size) return [];
  const last = [...maps[0].keys()].pop(), cut = new Date(new Date(last).getTime() - 365 * 864e5).toISOString().slice(0, 10);
  const out = [];
  for (const d of maps[0].keys()) { if (d <= cut || !maps.every((m) => m.has(d))) continue; out.push([d, legs.reduce((a, l, k) => a + (l[2] ?? 1) * maps[k].get(d), 0) * (unit === "bp" ? 100 : 1)]); }
  return out;
}
function bucketRanges(name) {
  const hit = BUCKET_RANGES.find(([re]) => re.test(name)); if (!hit || !CV) return "";
  return `<div class="rng">` + hit[1].map(([lab, unit, legs]) => {
    const s = rangeSeries(legs, unit); if (s.length < 20) return "";
    const cur = s[s.length - 1][1]; let lo = s[0], hi = s[0]; s.forEach((x) => { if (x[1] < lo[1]) lo = x; if (x[1] > hi[1]) hi = x; });
    const pos = hi[1] > lo[1] ? (cur - lo[1]) / (hi[1] - lo[1]) * 100 : 50, pct = Math.min(99, Math.max(1, Math.floor(s.filter((x) => x[1] < cur).length / (s.length - 1) * 100)));
    const f = (v) => unit === "%" ? f2(v, 3) + "%" : f2(v, 1) + "bp";
    const zone = pos <= 20 ? "neg" : pos >= 80 ? "pos" : "";
    return `<div class="rng-row"><div class="rng-h"><span>${lab}</span><b class="${zone}">${f(cur)}</b><em>${cur <= lo[1] ? "1Y low" : cur >= hi[1] ? "1Y high" : pct + ([, "st", "nd", "rd"][pct % 100 >> 3 ^ 1 && pct % 10] || "th") + " pctile"}</em></div>` +
      `<div class="rng-bar"><i style="left:${pos.toFixed(1)}%" class="${zone}"></i></div>` +
      `<div class="rng-e"><span title="${lo[0]}">${f(lo[1])} · ${fmtD(lo[0])}</span><span title="${hi[0]}">${f(hi[1])} · ${fmtD(hi[0])}</span></div></div>`;
  }).join("") + `</div>`;
}

// ---------------------------------------------------------------- curves
let pbIssuer = "gii";
function curveCharts() {
  const tens = CV.key, lab = tens.map(tenLab);
  const opt = { scales: { x: { title: { display: true, text: "maturity", color: C.mute } }, y: { title: { display: true, text: "yield %", color: C.mute } } },
    plugins: { tooltip: { callbacks: { label: (it) => `${it.dataset.label}: ${f2(it.raw, 3)}${it.dataset.yAxisID === "y2" ? "bp" : "%"}` } } } };
  const row = (k, back) => { const c = CV.curves[k], i = c.hist.d.length - 1 - back; return i >= 0 ? { d: c.hist.d[i], v: c.hist.v[i] } : null; };
  const mk = (k, back, color, dash, label, w) => { const r = row(k, back); return r && { label: `${label} ${fmtD(r.d)}${isEst(k, r.d) ? " (est.)" : ""}`, data: r.v, borderColor: color, borderDash: dash || [], borderWidth: w || (dash ? 1.4 : 2.2), pointRadius: dash ? 0 : 2.5, tension: 0.25, spanGaps: true }; };
  chart("c-cgb", { type: "line", data: { labels: lab, datasets: [mk("mgs", 0, C.red, null, "MGS"), mk("mgs", 1, C.blue, [5, 4], "MGS"), mk("mgs", 5, C.gold, [3, 3], "MGS"), mk("mgs", 21, C.mute, [2, 3], "MGS")].filter(Boolean) }, options: opt });
  const a = row(pbIssuer, 0), m = rowAt("mgs", a?.d);
  chart("c-pb", { type: "line", data: { labels: lab, datasets: [
    { label: `${NM[pbIssuer]} ${fmtD(a?.d)}${isEst(pbIssuer, a?.d) ? " (est.)" : ""}`, data: a?.v || [], borderColor: C.red, borderWidth: 2.2, pointRadius: 2.5, tension: 0.25, spanGaps: true },
    { label: "MGS", data: m || [], borderColor: C.mute, borderDash: [2, 3], pointRadius: 0, tension: 0.25, spanGaps: true },
    { label: `${NM[pbIssuer]} − MGS, bp (right)`, data: (a?.v || []).map((v, i) => (v != null && m?.[i] != null ? +((v - m[i]) * 100).toFixed(1) : null)), borderColor: C.blue, borderWidth: 1.2, pointRadius: 2, spanGaps: true, yAxisID: "y2" }] },
    options: { ...opt, scales: { ...opt.scales, y2: { position: "right", grid: { display: false }, ticks: { color: C.mute }, title: { display: true, text: "bp", color: C.mute } } } } });
  const show = [0.25, 1, 2, 3, 5, 7, 10, 15, 20, 30];
  $("#t-curves tbody").innerHTML = show.map((t) => {
    const v = (k) => at(k, t)?.v, gm = sp("gii", "mgs", t), am = sp("aaa", "mgs", t);
    return `<tr><td>${tenLab(t)}</td><td class="r">${f2(v("mgs"), 3)}</td><td class="r">${f2(v("gii"), 3)}</td><td class="r">${f2(gm, 1)}</td><td class="r">${f2(v("cag"), 2)}</td><td class="r">${f2(v("aaa"), 2)}</td><td class="r">${f2(am, 1)}</td>${["1D", "1W", "1M"].map((p) => { const c = chg("mgs", t, backN[p]); return `<td class="r ${cls(c)}">${sgn(c)}</td>`; }).join("")}</tr>`;
  }).join("");
  const md = CV.curves.mgs.hist.d.at(-1), cd = fmtD(CV.curves.aaa.hist.d.at(-1));
  $("#curve-date").innerHTML = isEst("mgs", md)
    ? `<b>Curve date ${fmtD(md)} (estimated)</b> · BNM has posted its curves only to ${fmtD(CV.bnmAsOf)}. Later MGS and GII points are estimated from BNM's benchmark closes; Cagamas, Khazanah and corporate curves, and AAA − MGS, are still at ${cd}`
    : `<b>Curve date ${fmtD(md)}</b> · BNM MGS and GII curves; indicative curves to ${cd}`;
}
const rowAt = (k, d) => { const c = CV.curves[k]; if (!d) return null; let i = c.hist.d.length - 1; while (i >= 0 && c.hist.d[i] > d) i--; return i >= 0 ? c.hist.v[i] : null; };

// ---------------------------------------------------------------- tenor history (Line A–D)
const SERIES = [];
function buildSeries() {
  SERIES.length = 0;
  for (const [k, c] of Object.entries(CV.curves)) for (const t of CV.key) if (c.hist.v.at(-1)?.[CV.key.indexOf(t)] != null) SERIES.push({ id: `${k}:${t}`, label: `${c.name} ${tenLab(t)}`, grp: c.name });
  for (const t of [3, 5, 7, 10, 20]) SERIES.push({ id: `sp:gii:mgs:${t}`, label: `GII − MGS ${tenLab(t)} (bp)`, grp: "Spreads" });
  for (const k of ["cag", "khz", "aaa", "aa1", "a1"]) for (const t of [3, 5, 10]) SERIES.push({ id: `sp:${k}:mgs:${t}`, label: `${NM[k]} − MGS ${tenLab(t)} (bp)`, grp: "Spreads" });
  for (const [a, b] of [[3, 10], [2, 10], [5, 10], [10, 30], [10, 20], [1, 3]]) SERIES.push({ id: `cs:mgs:${a}:${b}`, label: `MGS ${a}s${b}s (bp)`, grp: "Spreads" });
}
function series(id) {
  const p = id.split(":");
  if (p[0] === "sp") { const a = ser(p[1], p[3]), b = ser(p[2], p[3]); if (!a || !b) return null; const m = new Map(b.d.map((d, j) => [d, b.v[j]])); return { d: a.d, v: a.d.map((d, i) => (a.v[i] != null && m.get(d) != null ? +((a.v[i] - m.get(d)) * 100).toFixed(2) : null)), bp: 1 }; }
  if (p[0] === "cs") { const a = ser(p[1], p[3]), b = ser(p[1], p[2]); return { d: a.d, v: a.v.map((x, i) => (x != null && b.v[i] != null ? +((x - b.v[i]) * 100).toFixed(2) : null)), bp: 1 }; }
  return ser(p[0], p[1]);
}
let histN = 260;
function histDraw() {
  const ids = ["A", "B", "C", "D"].map((x) => $("#h" + x).value).filter(Boolean);
  const S = ids.map((id) => ({ id, s: series(id), lab: SERIES.find((x) => x.id === id)?.label })).filter((x) => x.s);
  const dates = [...new Set(S.flatMap((x) => x.s.d.filter((d, i) => x.s.v[i] != null)))].sort().slice(-histN);
  const anyBp = S.some((x) => x.s.bp), anyYld = S.some((x) => !x.s.bp);
  chart("c-hist", { type: "line", data: { labels: dates.map(fmtD), datasets: S.map((x, i) => {
    const m = new Map(x.s.d.map((d, j) => [d, x.s.v[j]]));
    return { label: x.lab, data: dates.map((d) => m.get(d) ?? null), borderColor: PAL[i], spanGaps: true, yAxisID: x.s.bp && anyYld ? "y2" : "y" };
  }) }, options: { scales: { y: { title: { display: true, text: anyYld ? "yield %" : "bp", color: C.mute } }, ...(anyBp && anyYld ? { y2: { position: "right", grid: { display: false }, ticks: { color: C.mute }, title: { display: true, text: "bp", color: C.mute } } } : {}) } } });
  $("#t-hist tbody").innerHTML = S.map((x) => { const v = x.s.v.filter((z) => z != null), last = v.at(-1), m = x.s.bp ? 1 : 100;
    const c = (n) => (v.length > n ? (last - v.at(-1 - n)) * m : null); const win = v.slice(-260), lo = Math.min(...win), hi = Math.max(...win);
    return `<tr><td>${esc(x.lab)}</td><td class="r">${f2(last, x.s.bp ? 1 : 3)}</td>${[1, 5, 21, 63].map((n) => `<td class="r ${cls(c(n))}">${sgn(c(n))}</td>`).join("")}<td class="r">${win.length > 20 ? Math.round(((last - lo) / (hi - lo || 1)) * 100) + "%" : "–"}</td></tr>`; }).join("");
}
function histInit() {
  buildSeries();
  const groups = [...new Set(SERIES.map((s) => s.grp))];
  const opts = (sel) => `<option value="">None</option>` + groups.map((g) => `<optgroup label="${esc(g)}">${SERIES.filter((s) => s.grp === g).map((s) => `<option value="${s.id}"${s.id === sel ? " selected" : ""}>${esc(s.label)}</option>`).join("")}</optgroup>`).join("");
  const def = { A: "mgs:10", B: "mgs:3", C: "gii:10", D: "sp:aaa:mgs:5" };
  for (const k of "ABCD") { const s = $("#h" + k); s.innerHTML = opts(def[k]); s.onchange = histDraw; }
  histN = rangeBar($("#r-hist"), "1Y", (n) => { histN = n; histDraw(); });
  histDraw();
}

// ---------------------------------------------------------------- bonds by stock code
const SECT = { all: [0, 99], "<2Y": [0, 2], "2–5Y": [2, 5], "5–10Y": [5, 10], "10–20Y": [10, 20], "20–30Y": [20, 30], "30Y+": [30, 99] };
const CATS = ["All", "MGS", "GII", "Benchmarks"];
let bCat = "All", bSort = { k: "amt", dir: -1 }, bRows = [], bLim = 150;
function bondsInit() {
  if (!BD) { $("#bonds-note").textContent = "Bond list not available yet."; return; }
  $("#bonds-when").innerHTML = `<b>Last updated: ${fmtD(BD.asOf)}</b> · ${Object.keys(BD.reg).length.toLocaleString()} government securities traded in the past year, ${BD.traded.toLocaleString()} on ${fmtD(BD.asOf)}`;
  $("#b-cats").innerHTML = CATS.map((c) => `<button type="button" aria-pressed="${c === bCat}">${c}</button>`).join("");
  $("#b-cats").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; bCat = b.textContent; $("#b-cats").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); bondsDraw(); };
  $("#b-sect").innerHTML = Object.keys(SECT).map((k) => `<option value="${k}">${k === "all" ? "All maturities" : k}</option>`).join("");
  ["#b-sect", "#b-q", "#b-today"].forEach((s) => ($(s).oninput = () => { bLim = 150; bondsDraw(); }));
  $("#b-more").onclick = () => { bLim += 300; bondsDraw(); };
  document.querySelectorAll("#t-bonds thead button").forEach((b) => (b.onclick = () => { const k = b.dataset.k; bSort = { k, dir: bSort.k === k ? -bSort.dir : ["name", "code", "cat"].includes(k) ? 1 : -1 }; bondsDraw(); }));
  $("#b-csv").onclick = () => {
    const H = ["code", "name", "cat", "bmk", "mat", "rt", "cpn", "px", "y", "ylo", "yhi", "chg", "vs", "amt", "n30", "date"];
    const csv = [H.join(",")].concat(bRows.map((r) => H.map((h) => `"${String(r[h] ?? "").replace(/"/g, '""')}"`).join(","))).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" })); a.download = `malaysia-bonds-${BD.asOf}.csv`; a.click();
  };
  $("#t-issues tbody").innerHTML = (BD.issues || []).map((x) => `<tr><td>${esc(x.code)}</td><td>${esc(x.name)}</td><td>${esc(x.cat)}</td><td class="r">${f2(x.cpn, 3)}</td><td>${fmtD(x.mat)}</td><td>${fmtD(x.first)}</td></tr>`).join("") || `<tr><td colspan="6">None.</td></tr>`;
  bondsDraw();
}
function bondsDraw() {
  const [lo, hi] = SECT[$("#b-sect").value || "all"], q = $("#b-q").value.trim().toLowerCase(), today = $("#b-today").checked;
  const now = Date.parse(BD.asOf), cut = new Date(now - 10 * 864e5).toISOString().slice(0, 10);
  bRows = Object.values(BD.reg).map((b) => { const fresh = b.date && b.date >= cut; return { ...b, rt: b.mat ? (Date.parse(b.mat) - now) / 864e5 / 365.25 : null, vs: fresh ? b.vs : null, amt: fresh ? b.amt : null, chg: fresh ? b.chg : null }; })
    .filter((b) => (bCat === "All" || (bCat === "Benchmarks" ? b.bmk : b.cat === bCat)) && (b.rt == null || (b.rt >= lo && b.rt < hi)) && (!today || b.date === BD.asOf)
      && (!q || [b.code, b.name].some((s) => String(s || "").toLowerCase().includes(q))));
  const k = bSort.k, dir = bSort.dir;
  bRows.sort((a, b) => { const x = a[k], y = b[k]; if (x == null) return 1; if (y == null) return -1; return (typeof x === "string" ? x.localeCompare(y) : x - y) * dir; });
  document.querySelectorAll("#t-bonds thead button").forEach((b) => (b.dataset.k === k ? b.setAttribute("aria-sort", dir > 0 ? "ascending" : "descending") : b.removeAttribute("aria-sort")));
  const show = bRows.slice(0, bLim);
  $("#t-bonds tbody").innerHTML = show.map((b) => `<tr><td>${esc(b.code)}${b.bmk ? " ★" : ""}</td><td class="nm" title="${esc(b.name)}">${esc(b.name)}</td><td>${esc(b.cat)}</td><td>${b.mat ? fmtD(b.mat) : "–"}</td><td class="r">${f2(b.rt, 2)}</td><td class="r">${f2(b.cpn, 3)}</td><td class="r">${f2(b.px, 3)}</td><td class="r">${f2(b.y, 2)}</td><td class="r">${b.ylo != null && b.yhi != null ? f2(b.ylo, 2) + "–" + f2(b.yhi, 2) : "–"}</td><td class="r ${cls(b.chg)}">${sgn(b.chg)}</td><td class="r ${b.vs > 0 ? "pos" : b.vs < 0 ? "neg" : ""}">${sgn(b.vs)}</td><td class="r">${b.amt != null ? f2(b.amt, 1) : "–"}</td><td class="r">${b.n30 ?? "–"}</td><td>${b.date === BD.asOf ? "Today" : fmtD(b.date)}</td></tr>`).join("");
  $("#bonds-note").textContent = `${bRows.length.toLocaleString()} bonds match${bRows.length > show.length ? `; showing ${show.length}. Filter, show more, or download the CSV for all.` : "."}`;
  $("#b-more").hidden = bRows.length <= show.length;
}

// ---------------------------------------------------------------- delayed MGS yields and Bursa MGS futures (recap side column)
function fqInit() {
  const body = $("#fq-body"); if (!body) return;
  const rows = [];
  if (QT?.q) {
    const t = new Date(QT.asOf), wk = new Date(Date.now() + 8 * 3600e3), live = Date.now() - t < 3 * 3600e3 && wk.getUTCDay() > 0 && wk.getUTCDay() < 6;
    const sg = t.toLocaleString("en-GB", { timeZone: "Asia/Singapore", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    $("#fq-when").innerHTML = `<b>${live ? "Delayed" : "Last"} · ${esc(sg)} SGT</b> (Kuala Lumpur time)`;
    rows.push(`<tr class="g"><th colspan="4" scope="rowgroup">MGS benchmark yields</th></tr>`);
    for (const [k, q] of Object.entries(QT.q)) rows.push(`<tr data-code="MGS ${esc(k)}" tabindex="0" class="${k === "10Y" ? "act" : ""}" title="Click for the MGS ${esc(k)} candlestick chart"><td>${esc(k)}<small>${q.t ? new Date(q.t).toLocaleTimeString("en-GB", { timeZone: "Asia/Kuala_Lumpur", hour: "2-digit", minute: "2-digit" }) : ""}</small></td><td class="r">${f2(q.y, 3)}%</td><td class="r ${cls(q.chg)}">${q.chg == null ? "–" : sgn(q.chg) + "bp"}</td><td class="r">${q.lo != null && q.hi != null && q.hi !== q.lo ? f2(q.lo, 3) + "–" + f2(q.hi, 3) : "–"}</td></tr>`);
  } else $("#fq-when").textContent = "Delayed quotes are not available yet.";
  const F = QT?.fut || {}, nm = { FMG3: "3Y", FMG5: "5Y", FMGA: "10Y" };
  if (Object.keys(F).length) {
    rows.push(`<tr class="g"><th colspan="4" scope="rowgroup">Bursa MGS futures</th></tr>`);
    for (const k of ["FMG3", "FMG5", "FMGA"]) { const g = F[k]; if (!g) continue; rows.push(`<tr><td>${esc(g.code)}<small>${nm[k]} · vol ${g.vol ?? 0}</small></td><td class="r">${f2(g.px, 2)}</td><td class="r ${g.chg > 0 ? "pos" : g.chg < 0 ? "neg" : ""}">${sgn(g.chg, 2)}</td><td class="r">–</td></tr>`); }
  }
  body.innerHTML = rows.join("") || `<tr><td colspan="4">No quotes.</td></tr>`;
  $("#fq-note").textContent = "MGS yields are TradingView's delayed benchmark quotes, refreshed every 15 minutes from 09:00 to 18:00 Singapore time; change is against the previous close. Bursa MGS futures trade thinly, so their prices often sit at the last settlement (change in price points). Tap a tenor for its candlestick chart.";
  const go = (e) => { const t = e.target.closest("tr[data-code]"); if (!t || (e.type === "keydown" && e.key !== "Enter")) return; kcPick(t.dataset.code); $("#kc").scrollIntoView({ behavior: "smooth", block: "start" }); };
  body.onclick = go; body.onkeydown = go;
}

// ---------------------------------------------------------------- benchmark candles (yield, MA, Parabolic SAR, MACD)
const TA = window.MacroTA;
const LW_SRC = "https://cdn.jsdelivr.net/npm/lightweight-charts@4.1.3/dist/lightweight-charts.standalone.production.js";
const ensureLW = () => new Promise((res, rej) => { if (window.LightweightCharts) return res(window.LightweightCharts); const sc = document.createElement("script"); sc.src = LW_SRC; sc.onload = () => res(window.LightweightCharts); sc.onerror = rej; document.head.appendChild(sc); });
const alpha = (c, a) => { const m = /^#([0-9a-f]{6})$/i.exec(c || ""); if (m) { const n = parseInt(m[1], 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; } const r = /rgba?\(([^)]+)\)/.exec(c || ""); return r ? `rgba(${r[1].split(",").slice(0, 3).join(",")},${a})` : c; };
const KC_R = { "1M": 22, "3M": 66, "6M": 130, "1Y": 260, "All": 9999 };
let kcList = [], kcCode = null, kcRange = "6M", kcCharts = [];
function kcInit() {
  if (!BE?.c || !$("#kc")) return;
  kcList = Object.keys(BE.c).filter((k) => BE.c[k]?.d?.length);
  if (!kcList.length) { $("#kc").hidden = true; return; }
  $("#kc-pick").innerHTML = kcList.map((k) => `<button type="button" data-c="${esc(k)}">${esc(k)}</button>`).join("");
  $("#kc-rng").innerHTML = Object.keys(KC_R).map((k) => `<button type="button" data-r="${k}" aria-pressed="${k === kcRange}">${k}</button>`).join("");
  $("#kc-pick").onclick = (e) => { const b = e.target.closest("button"); if (b) kcPick(b.dataset.c); };
  $("#kc-rng").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; kcRange = b.dataset.r; $("#kc-rng").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); kcSetRange(); };
  kcPick(kcCode || (kcList.includes("MGS 10Y") ? "MGS 10Y" : kcList[0]));
}
function kcPick(code) {
  if (!kcList.includes(code)) return;
  kcCode = code; $("#kc-pick").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.c === code));
  $("#fut-tiles")?.querySelectorAll(".tile").forEach((x) => x.setAttribute("aria-pressed", x.dataset.s === code));
  kcDraw();
}
const kcSeries = () => { const b = BE.c[kcCode]; return { d: b.d, o: b.o, h: b.h, l: b.l, c: b.c, dp: 3, u: "%" }; };
async function kcDraw() {
  let LW; try { LW = await ensureLW(); } catch { $("#kc-main").textContent = "Chart library could not load."; return; }
  if (!TA) { $("#kc-main").textContent = "Indicator library could not load."; return; }
  kcCharts.forEach((c) => c.remove()); kcCharts = [];
  const x = kcSeries(), n = x.d.length;
  $("#kc-sub").textContent = `${kcCode} benchmark · yield, % · daily · ${BE.c[kcCode].mat ? "matures " + BE.c[kcCode].mat : ""}`;
  if (n < 2) { $("#kc-main").textContent = "Not enough history yet."; return; }
  const fmt = (v) => (v == null ? "–" : v.toFixed(x.dp) + x.u);
  const base = { layout: { background: { color: "transparent" }, textColor: C.mute, fontFamily: "Literata, Georgia, serif", fontSize: 12 }, grid: { vertLines: { color: alpha(C.rule, 0.6) }, horzLines: { color: alpha(C.rule, 0.6) } }, rightPriceScale: { borderColor: C.rule, minimumWidth: 78 }, timeScale: { borderColor: C.rule, rightOffset: 3 }, crosshair: { mode: 0 }, localization: { priceFormatter: (p) => p.toFixed(x.dp) } };
  const main = LW.createChart($("#kc-main"), { ...base, timeScale: { ...base.timeScale, visible: false }, autoSize: true });
  const up = C.red, dn = C.blue; // yield up = bond price down
  const cs = main.addCandlestickSeries({ upColor: up, downColor: dn, borderUpColor: up, borderDownColor: dn, wickUpColor: up, wickDownColor: dn, priceLineVisible: true });
  cs.setData(x.d.map((d, i) => ({ time: d, open: x.o[i], high: Math.max(x.h[i], x.o[i], x.c[i]), low: Math.min(x.l[i], x.o[i], x.c[i]), close: x.c[i] })));
  const line = (arr, color, extra = {}) => { const l = main.addLineSeries({ color, lineWidth: 1.2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, ...extra }); l.setData(x.d.map((d, i) => (arr[i] == null ? { time: d } : { time: d, value: arr[i] }))); return arr; };
  const m10 = line(TA.sma(x.c, 10), C.gold), m20 = line(TA.sma(x.c, 20), C.green), m50 = line(TA.sma(x.c, 50), C.ink);
  const p = TA.psar(x.h, x.l), violet = "#7b4fc9";
  line(p.sar.map((v, i) => (i < 2 ? null : v)), violet, { lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 1.6 });
  kcCharts.push(main);
  const m = TA.macd(x.c), mc = LW.createChart($("#kc-macd"), { ...base, autoSize: true, localization: { priceFormatter: (v) => v.toFixed(3) } });
  const hs = mc.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false });
  hs.setData(x.d.map((d, i) => (m.hist[i] == null ? { time: d } : { time: d, value: m.hist[i], color: alpha(m.hist[i] >= 0 ? C.red : C.blue, 0.55) })));
  const ml = mc.addLineSeries({ color: C.ink, lineWidth: 1.4, priceLineVisible: false, lastValueVisible: false }), sl = mc.addLineSeries({ color: C.red, lineWidth: 1.2, priceLineVisible: false, lastValueVisible: false });
  ml.setData(x.d.map((d, i) => (m.macd[i] == null ? { time: d } : { time: d, value: m.macd[i] })));
  sl.setData(x.d.map((d, i) => (m.signal[i] == null ? { time: d } : { time: d, value: m.signal[i] })));
  kcCharts.push(mc);
  let busy = false;
  kcCharts.forEach((c) => c.timeScale().subscribeVisibleLogicalRangeChange((lr) => { if (busy || !lr) return; busy = true; kcCharts.forEach((o) => o !== c && o.timeScale().setVisibleLogicalRange(lr)); busy = false; }));
  kcSetRange();
  const leg = (i) => {
    $("#kc-legend").innerHTML = `<span><b>${fmtD(x.d[i])}</b></span><span>O <b>${fmt(x.o[i])}</b> H <b>${fmt(x.h[i])}</b> L <b>${fmt(x.l[i])}</b> C <b>${fmt(x.c[i])}</b></span>` +
      `<span><i style="background:${C.gold}"></i>MA10 ${fmt(m10[i])}</span><span><i style="background:${C.green}"></i>MA20 ${fmt(m20[i])}</span><span><i style="background:${C.ink}"></i>MA50 ${fmt(m50[i])}</span>` +
      `<span><i style="background:${violet};height:4px;width:4px;border-radius:50%"></i>SAR ${fmt(i < 2 ? null : p.sar[i])}</span><span>MACD ${m.macd[i] == null ? "–" : m.macd[i].toFixed(3)} / ${m.signal[i] == null ? "–" : m.signal[i].toFixed(3)}</span>`;
  };
  leg(n - 1);
  const idx = new Map(x.d.map((d, i) => [d, i]));
  main.subscribeCrosshairMove((pm) => { const i = pm?.time != null ? idx.get(pm.time) : null; leg(i ?? n - 1); });
  const k = n - 1, last = x.c[k];
  const vs = (a) => (a == null ? null : `${(last - a) * 100 > 0 ? "+" : "−"}${Math.abs((last - a) * 100).toFixed(1)}bp`);
  const bits = [`Last yield <b>${fmt(last)}</b> (${fmtD(x.d[k])})`];
  if (m20[k] != null) bits.push(`${last > m20[k] ? "above" : "below"} MA20 (${vs(m20[k])})`);
  if (m50[k] != null) bits.push(`${last > m50[k] ? "above" : "below"} MA50 (${vs(m50[k])})`);
  if (p.sar[k] != null) bits.push(`SAR ${p.up[k] ? "rising" : "falling"}, stop ${fmt(p.sar[k])}`);
  if (m.hist[k] != null) bits.push(`MACD ${m.hist[k] > 0 ? "above" : "below"} signal, histogram ${m.hist[k - 1] != null && Math.abs(m.hist[k]) > Math.abs(m.hist[k - 1]) ? "widening" : "narrowing"}`);
  $("#kc-read").innerHTML = bits.join(" · ") + `. Rising yields are red candles (bond prices falling). ${n} trading days of history.`;
}
function kcSetRange() { const c = kcCharts[0]; if (!c) return; const n = kcSeries().d.length, k = Math.min(KC_R[kcRange], n); c.timeScale().setVisibleLogicalRange({ from: n - k - 0.5, to: n + 2 }); }

// ---------------------------------------------------------------- benchmark tiles and table, Bursa futures, slope chart
let slopeN = 260;
function benchInit() {
  if (!BE) return;
  const last = Object.values(BE.c || {}).map((o) => o.d?.at(-1)).filter(Boolean).sort().at(-1);
  $("#fut-when").innerHTML = `<b>Last close: ${fmtD(last)}</b> · BNM benchmark MGS and GII trading yields`;
  const TEN = (k) => +k.split(" ")[1].replace("Y", "");
  $("#fut-tiles").innerHTML = Object.entries(BE.c || {}).filter(([k]) => k.startsWith("MGS")).map(([k, o]) => { const n = o.c.length, y = o.c[n - 1], d1 = n > 1 ? (y - o.c[n - 2]) * 100 : null, w = n > 5 ? (y - o.c[n - 6]) * 100 : null;
    return `<button type="button" class="tile" data-s="${k}" aria-pressed="${k === kcCode}"><b>${k}</b><span>matures ${esc(o.mat || "–")}</span><strong>${f2(y, 2)}%</strong><em class="${cls(d1)}">${sgn(d1)}bp 1D</em><small>${sgn(w)}bp 1W · ${fmtD(o.d[n - 1])}</small></button>`; }).join("");
  $("#fut-tiles").onclick = (e) => { const b = e.target.closest(".tile"); if (!b) return; kcPick(b.dataset.s); $("#kc").scrollIntoView({ behavior: "smooth", block: "start" }); };
  $("#t-fair tbody").innerHTML = Object.entries(BE.c || {}).map(([k, o]) => { const n = o.c.length, y = o.c[n - 1], c = (j) => (n > j ? (y - o.c[n - 1 - j]) * 100 : null), cv = curveNow(k.startsWith("GII") ? "gii" : "mgs", TEN(k)), ck = k.startsWith("GII") ? "gii" : "mgs", vs = cv != null && !isEst(ck, CV.curves[ck].hist.d.at(-1)) ? (y - cv) * 100 : null;
    return `<tr data-s="${k}" style="cursor:pointer"><td>${esc(k)}</td><td>${esc(o.mat || "–")}</td><td class="r">${f2(o.cpn, 3)}</td><td class="r"><b>${f2(y, 2)}</b></td><td class="r ${cls(c(1))}">${sgn(c(1))}</td><td class="r ${cls(c(5))}">${sgn(c(5))}</td><td class="r ${cls(c(21))}">${sgn(c(21))}</td><td class="r">${f2(o.v.at(-1), 1)}</td><td class="r ${vs > 0 ? "pos" : vs < 0 ? "neg" : ""}">${sgn(vs)}</td></tr>`; }).join("");
  $("#t-fair tbody").onclick = (e) => { const r = e.target.closest("tr[data-s]"); if (!r) return; kcPick(r.dataset.s); $("#kc").scrollIntoView({ behavior: "smooth", block: "start" }); };
  const F = QT?.fut || {};
  $("#t-igbf tbody").innerHTML = ["FMG3", "FMG5", "FMGA"].filter((k) => F[k]).map((k) => { const g = F[k], ex = g.exp ? String(g.exp) : ""; return `<tr><td>${esc(g.code)}</td><td class="r"><b>${f2(g.px, 2)}</b></td><td class="r ${g.chg > 0 ? "pos" : g.chg < 0 ? "neg" : ""}">${sgn(g.chg, 2)}</td><td class="r">${g.vol ?? 0}</td><td>${ex ? fmtD(`${ex.slice(0, 4)}-${ex.slice(4, 6)}-${ex.slice(6, 8)}`) : "–"}</td></tr>`; }).join("") || `<tr><td colspan="5">Not available.</td></tr>`;
  slopeN = rangeBar($("#r-fut"), "1Y", (n) => { slopeN = n; slopeDraw(); });
  slopeDraw();
}
function slopeDraw() {
  const A = series("cs:mgs:3:10"), B = series("cs:mgs:10:30"), G = series("sp:gii:mgs:10"); if (!A) return;
  const i0 = Math.max(0, A.d.length - slopeN), d = A.d.slice(i0), m = (s) => { const mm = new Map(s.d.map((x, j) => [x, s.v[j]])); return d.map((x) => mm.get(x) ?? null); };
  chart("c-futy", { type: "line", data: { labels: d.map(fmtD), datasets: [
    { label: "MGS 3s10s (bp)", data: m(A), borderColor: C.red, spanGaps: true },
    { label: "MGS 10s30s (bp)", data: m(B), borderColor: C.gold, spanGaps: true },
    { label: "GII − MGS 10Y (bp)", data: m(G), borderColor: C.blue, spanGaps: true }] },
    options: { scales: { y: { title: { display: true, text: "bp", color: C.mute } } } } });
}

// ---------------------------------------------------------------- money market and foreign holdings
const FS = { ib_overnight: "Interbank overnight", ib_1w: "Interbank 1W", ib_1m: "Interbank 1M", ib_3m: "Interbank 3M", ib_6m: "Interbank 6M", klibor_1m: "KLIBOR 1M", klibor_3m: "KLIBOR 3M", klibor_6m: "KLIBOR 6M", mtb_up_to_3m: "T-bills up to 3M", mtb_3m_to_6m: "T-bills 3–6M", mtb_6m_to_12m: "T-bills 6–12M" };
function fxInit() {
  if (!FN) return;
  const S = FN.series || {}, opr = FN.opr?.at(-1)?.opr;
  const lastOf = (k) => { const s = S[k]; return s?.v?.length ? { d: s.d.at(-1), v: s.v.at(-1) } : null; };
  const chgOf = (k, n) => { const s = S[k]; if (!s || s.v.length <= n) return null; return (s.v.at(-1) - s.v.at(-1 - n)) * 100; };
  $("#fx-when").innerHTML = `<b>OPR ${f2(opr, 2)}%</b> (corridor ${f2(FN.opr?.at(-1)?.floor, 2)}–${f2(FN.opr?.at(-1)?.ceil, 2)}%, last decision ${fmtD(FN.opr?.at(-1)?.d)}) · interbank to ${fmtD(lastOf("ib_overnight")?.d)} · foreign holdings to ${fmtD(FN.foreign?.d?.at(-1))}`;
  const keys = Object.keys(FS).filter((k) => S[k]);
  $("#t-fx tbody").innerHTML = keys.map((k) => { const l = lastOf(k); return `<tr><td>${FS[k]}</td><td class="r"><b>${f2(l.v, 2)}</b></td><td>${fmtD(l.d)}</td><td class="r">${opr != null ? sgn((l.v - opr) * 100, 0) : "–"}</td>${[1, 5, 21].map((n) => { const c = chgOf(k, n); return `<td class="r ${cls(c)}">${sgn(c)}</td>`; }).join("")}</tr>`; }).join("");
  const B = ["O/N", "1W", "1M", "3M", "6M", "1Y"], v = (k) => lastOf(k)?.v ?? null;
  chart("c-fxc", { type: "line", data: { labels: B, datasets: [
    { label: "Interbank", data: [v("ib_overnight"), v("ib_1w"), v("ib_1m"), v("ib_3m"), v("ib_6m"), null], borderColor: C.red, borderWidth: 2.2, pointRadius: 3, spanGaps: true },
    { label: "KLIBOR", data: [null, null, v("klibor_1m"), v("klibor_3m"), v("klibor_6m"), null], borderColor: C.ink, pointRadius: 3, spanGaps: true },
    { label: "T-bills", data: [null, null, null, v("mtb_up_to_3m"), v("mtb_3m_to_6m"), v("mtb_6m_to_12m")], borderColor: C.gold, pointRadius: 3, spanGaps: true },
    { label: "MGS curve", data: [null, null, null, curveNow("mgs", 0.25), curveNow("mgs", 0.5), curveNow("mgs", 1)], borderColor: C.blue, pointRadius: 3, spanGaps: true },
    { label: "OPR", data: B.map(() => opr), borderColor: C.mute, borderDash: [4, 4], borderWidth: 1, pointRadius: 0 }] }, options: { scales: { y: { title: { display: true, text: "%", color: C.mute } } } } });
  const sel = $("#fx-ten"); sel.innerHTML = keys.map((k) => `<option value="${k}"${k === "klibor_3m" ? " selected" : ""}>${FS[k]}</option>`).join("");
  const draw = () => { const s = S[sel.value]; chart("c-fxh", { type: "line", data: { labels: s.d.map(fmtD), datasets: [{ label: FS[sel.value], data: s.v, borderColor: C.red, spanGaps: true }] }, options: { scales: { y: { title: { display: true, text: "%", color: C.mute } } } } }); };
  sel.onchange = draw; draw();
  const F = FN.foreign; if (F?.d?.length) {
    chart("c-fh", { data: { labels: F.d.map(fmtD), datasets: [
      { type: "line", label: "Government debt held by foreigners (RM bn)", data: F.gov, borderColor: C.red, spanGaps: true },
      { type: "bar", label: "Flow (RM bn, right)", data: F.govFlow, backgroundColor: F.govFlow.map((x) => (x >= 0 ? C.blue : C.red)), yAxisID: "y2" }] },
      options: { scales: { y: { title: { display: true, text: "RM bn", color: C.mute } }, y2: { position: "right", grid: { display: false }, ticks: { color: C.mute }, title: { display: true, text: "RM bn", color: C.mute } } } } });
    const n = F.d.length, sum = (k) => F.govFlow.slice(-k).reduce((a, x) => a + (x || 0), 0);
    $("#fh-note").textContent = `Latest ${fmtD(F.d[n - 1])}: RM${f2(F.gov[n - 1], 1)}bn of government debt held by foreign investors; last flow ${sgn(F.govFlow[n - 1], 2)}bn; sum of the last 5 reported flows ${sgn(sum(5), 2)}bn.`;
  }
}

// ---------------------------------------------------------------- rotation
let roN = 260;
function rotInit() {
  if (!RO) return;
  const s = RO.sig.at(-1), reg = s > 0.5 ? "Bond rally" : s < -0.5 ? "Bond sell-off" : "Neutral";
  let streak = 0; for (let i = RO.sig.length - 1; i >= 0; i--) { const r = RO.sig[i] > 0.5 ? 1 : RO.sig[i] < -0.5 ? -1 : 0; if (r === (s > 0.5 ? 1 : s < -0.5 ? -1 : 0)) streak++; else break; }
  const st = RO.stats;
  $("#ro-when").innerHTML = `<b>Last updated: ${fmtD(RO.asOf)}</b> · daily, recalculated after each Kuala Lumpur close`;
  $("#ro-figs").innerHTML = [
    [sgn(s, 2), `Signal · <em>${reg}</em> for ${streak} sessions`],
    [st.rallyHit != null ? Math.round(st.rallyHit * 100) + "%" : "–", `Rally calls right (10-day, n=${st.rallyCalls})`],
    [st.selloffHit != null ? Math.round(st.selloffHit * 100) + "%" : "–", `Sell-off calls right (n=${st.selloffCalls})`],
    [RO.ust?.beta != null ? f2(RO.ust.beta, 2) : "–", `US beta: bp of MGS 10Y per 1bp of the prior US 10Y move (R² ${RO.ust?.r2 != null ? f2(RO.ust.r2, 2) : "–"})`],
  ].map(([b, t]) => `<div><b>${b}</b><span>${t}</span></div>`).join("");
  roN = rangeBar($("#r-ro"), "1Y", (n) => { roN = n; rotDraw(); });
  rotDraw();
}
function rotDraw() {
  const n = RO.d.length, i0 = Math.max(0, n - roN), sl = (a) => a.slice(i0), L = sl(RO.d).map(fmtD);
  chart("c-ro1", { type: "line", data: { labels: L, datasets: [
    { label: "FBM KLCI", data: sl(RO.klci), borderColor: C.ink },
    { label: "MGS 10Y % (right, inverted)", data: sl(RO.y10), borderColor: C.red, yAxisID: "y2" }] },
    options: { scales: { y2: { position: "right", reverse: true, grid: { display: false }, ticks: { color: C.mute } } } } });
  chart("c-ro2", { type: "line", data: { labels: L, datasets: [
    { label: "USD/MYR", data: sl(RO.usdmyr), borderColor: C.blue, spanGaps: true },
    { label: "US 10Y % (right)", data: sl(RO.ust10), borderColor: C.gold, borderWidth: 1.2, yAxisID: "y2", spanGaps: true }] },
    options: { scales: { y2: { position: "right", grid: { display: false }, ticks: { color: C.mute } } } } });
  chart("c-ro3", { type: "line", data: { labels: L, datasets: [
    { label: "Bond Rotation Signal", data: sl(RO.sig), borderColor: C.red, borderWidth: 2,
      segment: { borderColor: (x) => (x.p1.parsed.y > 0.5 ? C.blue : x.p1.parsed.y < -0.5 ? C.red : C.mute) } },
    { label: "+0.5 rally", data: L.map(() => 0.5), borderColor: C.blue, borderDash: [4, 4], borderWidth: 1 },
    { label: "−0.5 sell-off", data: L.map(() => -0.5), borderColor: C.red, borderDash: [4, 4], borderWidth: 1 }] },
    options: { plugins: { legend: { labels: { filter: (l) => !l.text.startsWith("+") && !l.text.startsWith("−") } } } } });
  chart("c-ro4", { type: "line", data: { labels: L, datasets: [
    { label: "Signal long/short (bp)", data: sl(RO.cumLS), borderColor: C.red, spanGaps: true },
    { label: "Buy-and-hold 10Y (bp)", data: sl(RO.cumBH), borderColor: C.mute, spanGaps: true }] },
    options: { scales: { y: { title: { display: true, text: "cumulative bp", color: C.mute } } } } });
}

// ---------------------------------------------------------------- boot
async function boot() {
  [CV, BD, BE, FN, RO, RC, QT] = await Promise.all(["curves.json", "bonds.json", "bench.json", "funding.json", "rotation.json", "recap.json", "quotes.json"].map(get));
  PAL = palette();
  if (window.Chart) { Chart.defaults.font.family = "Literata, Georgia, serif"; Chart.defaults.color = C.mute; }
  const run = (f) => { try { f(); } catch (e) { console.error(f.name, e); } };
  if (CV) { run(recap); run(curveCharts); run(histInit); }
  run(bondsInit); run(fqInit); run(kcInit); if (CV) run(benchInit); if (CV) run(fxInit); run(rotInit);
  $("#pb-sw").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; pbIssuer = b.dataset.k; $("#pb-sw").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); curveCharts(); };
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { PAL = palette(); if (CV) { curveCharts(); histDraw(); slopeDraw(); fxInit(); } if (RO) rotDraw(); if (kcCode) kcDraw(); });
}
document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", boot) : boot();
})();
