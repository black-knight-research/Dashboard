/* China tab: CCDC curves, tenor history, bonds by code/ISIN, CGB futures, CNY FX-swap implied yields, bond <-> equity rotation */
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
let CV, BD, FU, FX, RO, RC, FQ = null;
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
  const t10 = at("cgb", 10), t30 = at("cgb", 30), t2 = at("cgb", 2), c10 = at("cdb", 10);
  $("#recap-figs").innerHTML = [
    ["CGB 10Y", t10 && f2(t10.v, 3) + "%", chg("cgb", 10, 1)],
    ["CGB 30Y", t30 && f2(t30.v, 3) + "%", chg("cgb", 30, 1)],
    ["CGB 2s10s", t10 && t2 && f2((t10.v - t2.v) * 100, 1) + "bp", t10 && t2 && at("cgb", 10, 1) && at("cgb", 2, 1) ? (t10.v - t2.v - (at("cgb", 10, 1).v - at("cgb", 2, 1).v)) * 100 : null],
    ["CDB − CGB 10Y", c10 && t10 && f2((c10.v - t10.v) * 100, 1) + "bp", c10 && t10 && at("cdb", 10, 1) && at("cgb", 10, 1) ? (c10.v - t10.v - (at("cdb", 10, 1).v - at("cgb", 10, 1).v)) * 100 : null],
  ].map(([l, v, c]) => `<div><b>${v || "–"}</b><span>${l} · <em class="${cls(c)}">${sgn(c)}bp 1D</em></span></div>`).join("");
  if (!RC) { el.innerHTML = "<p class='mute'>Commentary not available yet.</p>"; return; }
  { const bx = $("#rc-buckets"); if (bx) { bx.innerHTML = RC.buckets?.length ? `<h3>Curve buckets: rich or cheap <small>1Y range</small></h3><div class="buckets">${RC.buckets.map((b) => `<div><b>${esc(b.bucket)}</b><span class="tag ${b.view === "Rich" ? "neg" : b.view === "Cheap" ? "pos" : ""}">${esc(b.view)}</span><p>${b.text}</p>${bucketRanges(b.bucket)}</div>`).join("")}</div><p class="fq-note">Bars show each measure's 1-year low–high from CCDC curves; the dot is today. Left is rich (lower yield or tighter spread), right is cheap. Pctile is the share of the past year's closes below today.</p>`  : ""; bx.hidden = !RC.buckets?.length; } }
  $("#recap-when").innerHTML = `<b>Last updated: ${esc(RC.updatedLabel || RC.updated)}</b>`;
  { // repeat the timestamp right above the commentary headline (it sits far below #recap-when on phones)
    const h = $("#recap-head"); let s = document.getElementById("recap-stamp");
    if (h && !s) { s = document.createElement("p"); s.id = "recap-stamp"; s.className = "when"; s.style.margin = "0 0 6px"; h.parentNode.insertBefore(s, h); }
    if (s) s.innerHTML = $("#recap-when").innerHTML;
  }
  $("#recap-head").textContent = RC.headline || "China bond market recap";
  el.innerHTML = (RC.paras || []).map((p) => `<p>${p}</p>`).join("") +
    (RC.data?.length ? `<h3 class="sub">Data releases and policy</h3><div class="scroll"><table class="mini"><thead><tr><th>Date</th><th>Release</th><th>Actual</th><th>Prior / consensus</th><th>Read-across for bonds</th></tr></thead><tbody>${RC.data.map((r) => `<tr><td>${esc(r.date)}</td><td class="w">${esc(r.name)}</td><td class="w2">${esc(r.actual)}</td><td class="w2">${esc(r.prior)}</td><td class="n">${esc(r.impact)}</td></tr>`).join("")}</tbody></table></div>` : "") +

    (RC.trades?.length ? `<h3 class="sub">Trade ideas</h3><ul class="trades">${RC.trades.map((t) => `<li><b>${esc(t.name)}</b> ${t.text} <span class="mute">Entry ${esc(t.entry)} · target ${esc(t.target)} · stop ${esc(t.stop)}</span></li>`).join("")}</ul>` : "");
}

// ---------------------------------------------------------------- 1Y ranges for rich/cheap buckets
// Each measure: higher = cheaper (yields, spreads, 10s30s steepness, 5s7s10s fly).
const BUCKET_RANGES = [
  [/^1.3Y/, [["2Y yield", "%", [["cgb", 2]]], ["3Y yield", "%", [["cgb", 3]]]]],
  [/^5.7Y/, [["7Y yield", "%", [["cgb", 7]]], ["5s7s10s fly", "bp", [["cgb", 7, 2], ["cgb", 5, -1], ["cgb", 10, -1]]]]],
  [/^10Y/, [["10Y yield", "%", [["cgb", 10]]]]],
  [/^20.30Y/, [["30Y yield", "%", [["cgb", 30]]], ["10s30s", "bp", [["cgb", 30], ["cgb", 10, -1]]]]],
  [/^Policy/, [["CDB−CGB 5Y", "bp", [["cdb", 5], ["cgb", 5, -1]]], ["CDB−CGB 7Y", "bp", [["cdb", 7], ["cgb", 7, -1]]], ["CDB−CGB 10Y", "bp", [["cdb", 10], ["cgb", 10, -1]]]]],
  [/^AAA/, [["Bank 5Y−CGB", "bp", [["bank", 5], ["cgb", 5, -1]]], ["MTN 5Y−CGB", "bp", [["mtn", 5], ["cgb", 5, -1]]]]],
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
let pbIssuer = "cdb";
function curveCharts() {
  const cg = CV.curves.cgb;
  const tens = CV.key, lab = tens.map(tenLab);
  const keyRow = (k, back) => { const c = CV.curves[k], i = c.hist.d.length - 1 - back; return i >= 0 ? { d: c.hist.d[i], v: c.hist.v[i] } : null; };
  const mk = (k, back, color, dash, label, w) => { const r = keyRow(k, back); return r && { label: `${label} ${fmtD(r.d)}`, data: r.v, borderColor: color, borderDash: dash || [], borderWidth: w || (dash ? 1.4 : 2.2), pointRadius: dash ? 0 : 2.5, tension: 0.25, spanGaps: true }; };
  const opt = { scales: { x: { title: { display: true, text: "maturity", color: C.mute } }, y: { title: { display: true, text: "yield %", color: C.mute } } },
    plugins: { tooltip: { callbacks: { label: (it) => `${it.dataset.label}: ${f2(it.raw, 4)}%` } } } };
  chart("c-cgb", { type: "line", data: { labels: lab, datasets: [mk("cgb", 0, C.red, null, "CGB"), mk("cgb", 5, C.blue, [5, 4], "1W ago"), mk("cgb", 21, C.mute, [2, 3], "1M ago")].filter(Boolean) }, options: opt });
  const pb = CV.curves[pbIssuer];
  chart("c-pb", { type: "line", data: { labels: lab, datasets: [mk(pbIssuer, 0, C.red, null, pb.name), mk(pbIssuer, 5, C.blue, [5, 4], pb.name + " 1W ago"), mk("cgb", 0, C.mute, [2, 3], "CGB")].filter(Boolean) }, options: opt });
  // key-tenor table
  const show = [0.25, 1, 2, 3, 5, 7, 10, 20, 30, 50];
  const ks = ["cgb", "cdb", "adbc", "exim"];
  $("#t-curves tbody").innerHTML = show.map((t) => {
    const v = (k) => at(k, t)?.v;
    const sp = v("cdb") != null && v("cgb") != null ? (v("cdb") - v("cgb")) * 100 : null;
    return `<tr><td>${tenLab(t)}</td>${ks.map((k) => `<td class="r">${f2(v(k), 4)}</td>`).join("")}<td class="r">${f2(sp, 1)}</td>${["1D", "1W", "1M"].map((p) => { const c = chg("cgb", t, backN[p]); return `<td class="r ${cls(c)}">${sgn(c)}</td>`; }).join("")}</tr>`;
  }).join("");
  $("#curve-date").innerHTML = `<b>Curve date ${fmtD(cg.latest.d)}</b> · ChinaBond maturity-yield curves, published ~17:30 Beijing time`;
}

// ---------------------------------------------------------------- tenor history (Line A–D)
// Lines can be any CCDC curve tenor, a spread, a CGB future (price or CTD-proxy implied yield),
// or any bond by code, ISIN or name (its own CFETS traded yields, with its CCDC curve at the same maturity dashed).
const SERIES = [];
function buildSeries() {
  SERIES.length = 0;
  for (const [k, c] of Object.entries(CV.curves)) for (const t of CV.key) SERIES.push({ id: `${k}:${t}`, label: `${c.name} ${tenLab(t)}`, grp: c.name });
  for (const pb of ["cdb", "adbc", "exim"]) for (const t of [1, 3, 5, 7, 10, 30]) SERIES.push({ id: `sp:${pb}:cgb:${t}`, label: `${CV.curves[pb].name} ${tenLab(t)} − CGB ${tenLab(t)} (bp)`, grp: "Spreads" });
  for (const [a, b] of [[2, 10], [5, 10], [10, 30], [1, 10]]) SERIES.push({ id: `cs:cgb:${a}:${b}`, label: `CGB ${a}s${b}s (bp)`, grp: "Spreads" });
  for (const k of ["ncd", "bank", "mtn"]) SERIES.push({ id: `sp:${k}:cgb:${k === "ncd" ? 1 : 5}`, label: `${CV.curves[k].name} ${k === "ncd" ? "1Y" : "5Y"} − CGB (bp)`, grp: "Spreads" });
  for (const s of ["TS", "TF", "T", "TL"]) {
    if (!FU?.c?.[s]) continue;
    const nm = `${s} ${FU.spec[s].name} futures`;
    SERIES.push({ id: `fu:${s}:y`, label: `${nm}, main contract, implied yield`, grp: "CGB futures" });
    SERIES.push({ id: `fu:${s}:px`, label: `${nm}, main contract, price`, grp: "CGB futures" });
    for (const q of FQ?.c?.[s] || []) if (q.bars?.d?.length) {
      SERIES.push({ id: `fc:${s}:${q.code}:y`, label: `${q.code} implied yield${q.role ? ` (${q.role.toLowerCase()})` : ""}`, grp: "CGB futures" });
      SERIES.push({ id: `fc:${s}:${q.code}:px`, label: `${q.code} price${q.role ? ` (${q.role.toLowerCase()})` : ""}`, grp: "CGB futures" });
    }
  }
}
// per-bond history shards (bh-NN.json), loaded when a bond is picked
const BH = {}, BH_N = 64, DAY0 = Date.UTC(2020, 0, 1);
const bhShard = (code) => { let h = 5381; for (const ch of String(code)) h = (Math.imul(h, 33) ^ ch.charCodeAt(0)) >>> 0; return String(h % BH_N).padStart(2, "0"); };
const dstr = (n) => new Date(DAY0 + n * 864e5).toISOString().slice(0, 10);
function bondSeries(code) {
  const k = bhShard(code);
  if (!BH[k]) { BH[k] = get(`bh-${k}.json`).then((j) => { BH[k] = j?.h || {}; histDraw(); }); return null; }
  if (BH[k] instanceof Promise) return null;
  const a = BH[k][code] || [];
  return { d: a.map((x) => dstr(x[0])), v: a.map((x) => x[1] / 1e4), bond: 1 };
}
function bondCurve(code) { // the bond's CCDC curve at its remaining maturity, every curve date
  const b = BD?.reg?.[code], c = b?.mat && b.curve ? CV?.curves?.[b.curve] : null; if (!c) return null;
  const m = Date.parse(b.mat), d = [], v = [];
  for (const dd of c.hist.d) { const t = (m - Date.parse(dd)) / 864e5 / 365.25; if (t <= 0) break; const y = curveAt(b.curve, dd, t); d.push(dd); v.push(y == null ? null : +y.toFixed(4)); }
  return { d, v, name: c.name };
}
function series(id) {
  const p = id.split(":");
  if (p[0] === "sp") { const a = ser(p[1], p[3]), b = ser(p[2], p[3]); return a && b && { d: a.d, v: a.d.map((d, i) => { const j = b.d.indexOf(d); return a.v[i] != null && j >= 0 && b.v[j] != null ? +((a.v[i] - b.v[j]) * 100).toFixed(2) : null; }), bp: 1 }; }
  if (p[0] === "cs") { const a = ser(p[1], p[3]), b = ser(p[1], p[2]); return { d: a.d, v: a.v.map((x, i) => (x != null && b.v[i] != null ? +((x - b.v[i]) * 100).toFixed(2) : null)), bp: 1 }; }
  if (p[0] === "fu" || p[0] === "fc") {
    const s = p[1], src = p[0] === "fu" ? FU?.c?.[s] : (FQ?.c?.[s] || []).find((q) => q.code === p[2])?.bars;
    if (!src?.d?.length) return null;
    const d = [...src.d], c = [...src.c];
    if (p[0] === "fu" && src.last?.px && src.last.date > d.at(-1)) { d.push(src.last.date); c.push(src.last.px); } // today's delayed price
    if (p.at(-1) === "px") return { d, v: c, px: 1 };
    return { d, v: c.map((x, i) => { const y = futYield(s, d[i], x); return y == null ? null : +y.toFixed(4); }) };
  }
  if (p[0] === "b") return bondSeries(p[1]);
  return ser(p[0], p[1]);
}
const bondOf = (id) => (id?.startsWith("b:") ? BD?.reg?.[id.slice(2)] : null);
function labelOf(id) {
  if (!id) return "";
  const b = bondOf(id); if (b) return `${b.name} (${b.code})`;
  return SERIES.find((x) => x.id === id)?.label || (id.startsWith("b:") ? id.slice(2) : id);
}
const sel = { A: "cgb:10", B: "cdb:10", C: "cgb:30", D: "sp:cdb:cgb:10" };
let histN = 260;
function histDraw() {
  const S = "ABCD".split("").map((k) => sel[k]).filter(Boolean).map((id) => ({ id, s: series(id), lab: labelOf(id), b: bondOf(id) }));
  const comp = S.map((x) => (x.b ? bondCurve(x.b.code) : null));
  const unit = (s) => (s?.px ? "px" : s?.bp ? "bp" : "%");
  const dates = [...new Set([...S.flatMap((x) => x.s?.d || []), ...comp.flatMap((c) => c?.d || [])])].sort().slice(-histN);
  const units = new Set(S.filter((x) => x.s).map((x) => unit(x.s)));
  if (comp.some(Boolean)) units.add("%");
  const order = ["%", "bp", "px"].filter((u) => units.has(u)), axis = (u) => ["y", "y2", "y3"][Math.max(0, order.indexOf(u))];
  const ttl = { "%": "yield %", bp: "bp", px: "futures price" };
  const ds = [];
  S.forEach((x, i) => {
    if (x.s) { const m = new Map(x.s.d.map((d, j) => [d, x.s.v[j]]));
      ds.push({ label: x.lab, data: dates.map((d) => m.get(d) ?? null), borderColor: PAL[i], backgroundColor: PAL[i], spanGaps: true, yAxisID: axis(unit(x.s)), ...(x.b ? { pointRadius: 2.5, borderWidth: 2 } : {}) }); }
    const c = comp[i];
    if (c) { const m = new Map(c.d.map((d, j) => [d, c.v[j]]));
      ds.push({ label: `${x.lab}: CCDC ${c.name} curve at its maturity`, data: dates.map((d) => m.get(d) ?? null), borderColor: PAL[i], borderDash: [5, 4], borderWidth: 1.2, spanGaps: true, yAxisID: axis("%") }); }
  });
  const scales = { y: { title: { display: true, text: ttl[order[0] || "%"], color: C.mute } } };
  order.slice(1).forEach((u) => (scales[axis(u)] = { position: "right", grid: { display: false }, ticks: { color: C.mute }, title: { display: true, text: ttl[u], color: C.mute } }));
  chart("c-hist", { type: "line", data: { labels: dates.map(fmtD), datasets: ds }, options: { scales } });
  // change table: by calendar date, so bonds that trade on some days only compare like with like
  $("#t-hist tbody").innerHTML = S.map((x) => {
    const pts = (x.s?.d || []).map((d, i) => [Date.parse(d), x.s.v[i]]).filter((q) => q[1] != null);
    const u = unit(x.s), m = u === "%" ? 100 : 1, dp = u === "px" ? 3 : 1;
    if (!pts.length) return `<tr><td>${esc(x.lab)}</td><td class="r" colspan="6">${x.b && !x.s ? "Loading…" : x.b ? "No prints in the history yet" : "No data"}</td></tr>`;
    const [lt, lv] = pts.at(-1), D = 864e5;
    const back = (days, tol) => { const tg = lt - days * D; for (let i = pts.length - 2; i >= 0; i--) if (pts[i][0] <= tg) return tg - pts[i][0] <= tol * D ? pts[i][1] : null; return null; };
    const prev = pts.length > 1 && lt - pts.at(-2)[0] <= 6 * D ? pts.at(-2)[1] : null;
    const cs = [prev, back(7, 6), back(30, 10), back(91, 15)].map((b) => (b == null ? null : (lv - b) * m));
    const win = pts.filter((q) => q[0] >= lt - 365 * D).map((q) => q[1]), lo = Math.min(...win), hi = Math.max(...win);
    const asof = x.b ? ` <span class="mute">· ${fmtD(new Date(lt).toISOString().slice(0, 10))}</span>` : "";
    return `<tr><td>${esc(x.lab)}${asof}</td><td class="r">${f2(lv, u === "%" ? 4 : dp)}</td>${cs.map((c) => `<td class="r ${u === "px" ? (c > 0 ? "pos" : c < 0 ? "neg" : "") : cls(c)}">${sgn(c, dp)}</td>`).join("")}<td class="r">${win.length > 1 ? Math.round(((lv - lo) / (hi - lo || 1)) * 100) + "%" : "–"}</td></tr>`;
  }).join("");
}

// line pickers: type to search curves, spreads, futures and every bond by code, ISIN or name
let BIDX = null;
const bondIdx = () => (BIDX ||= Object.values(BD?.reg || {}).map((b) => ({ code: b.code, isin: b.isin && b.isin !== "---" ? b.isin : "", name: b.name || "", cat: b.cat === "Panda" ? `Panda · ${b.pk || ""}` : b.cat, mat: b.mat, amt: b.amt || 0, date: b.date || "", k: `${b.code} ${b.isin && b.isin !== "---" ? b.isin : ""} ${b.name || ""} ${b.mat || ""} ${b.cat || ""}`.toUpperCase() })));
function pickFind(q) {
  const Q = q.trim().toUpperCase(), toks = Q.split(/\s+/).filter(Boolean);
  if (!toks.length) return { cur: SERIES, bonds: [], total: 0 };
  const cur = SERIES.filter((s) => toks.every((t) => `${s.label} ${s.grp}`.toUpperCase().includes(t))).slice(0, 24);
  const hits = [];
  for (const b of bondIdx()) {
    const r = b.code.startsWith(Q) ? 0 : b.isin.startsWith(Q) ? 1 : toks.every((t) => b.k.includes(t)) ? 2 : -1;
    if (r >= 0) hits.push([r, b]);
  }
  hits.sort((a, b) => a[0] - b[0] || b[1].date.localeCompare(a[1].date) || b[1].amt - a[1].amt);
  return { cur, bonds: hits.slice(0, 40).map((h) => h[1]), total: hits.length };
}
function pickInit(k) {
  const box = $("#p" + k), inp = $("input", box), list = $("ul", box);
  let opts = [], act = -1;
  const PH = inp.placeholder;
  const close = () => { list.hidden = true; inp.setAttribute("aria-expanded", "false"); inp.removeAttribute("aria-activedescendant"); inp.placeholder = PH; act = -1; };
  const choose = (id) => { sel[k] = id || null; inp.value = labelOf(sel[k]); close(); histDraw(); };
  const mark = (i) => {
    act = Math.max(0, Math.min(opts.length - 1, i));
    list.querySelectorAll("li[role=option]").forEach((li, j) => li.setAttribute("aria-selected", j === act));
    const li = $(`#h${k}-o${act}`); if (li) { li.scrollIntoView({ block: "nearest" }); inp.setAttribute("aria-activedescendant", li.id); }
  };
  const render = () => {
    const q = inp.value, r = pickFind(q);
    opts = []; let h = "";
    const opt = (id, main, sub) => { const i = opts.push(id) - 1; return `<li role="option" id="h${k}-o${i}" data-i="${i}" aria-selected="false">${main}${sub ? `<small>${sub}</small>` : ""}</li>`; };
    if (!q) h += `<li class="hint">Type a bond code, ISIN or name to search ${bondIdx().length.toLocaleString()} bonds</li>`;
    let g = null;
    for (const s of r.cur) { if (s.grp !== g) { g = s.grp; h += `<li class="g" role="presentation">${esc(g)}</li>`; } h += opt(s.id, esc(s.label)); }
    if (q) {
      h += `<li class="g" role="presentation">Bonds · ${r.total.toLocaleString()} match${r.total === 1 ? "" : "es"}${r.total > r.bonds.length ? `, top ${r.bonds.length}` : ""}</li>`;
      for (const b of r.bonds) h += opt("b:" + b.code, `${esc(b.code)} · ${esc(b.name)}`, [b.isin, b.cat, b.mat ? "matures " + fmtD(b.mat) : "", b.date ? "last traded " + fmtD(b.date) : ""].filter(Boolean).map(esc).join(" · "));
      if (!r.cur.length && !r.bonds.length) h += `<li class="hint">Nothing matches “${esc(q)}”.</li>`;
    }
    list.innerHTML = h; list.hidden = false; inp.setAttribute("aria-expanded", "true"); act = -1;
  };
  inp.value = labelOf(sel[k]);
  const open = () => { inp.placeholder = labelOf(sel[k]) || PH; inp.value = ""; render(); }; // a fresh search; the current line shows as the placeholder
  inp.onfocus = open;
  inp.onclick = () => { if (list.hidden) open(); };
  inp.oninput = render;
  inp.onblur = () => setTimeout(() => { if (document.activeElement !== inp) { inp.value = labelOf(sel[k]); close(); } }, 150);
  inp.onkeydown = (e) => {
    if (list.hidden && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) open();
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (list.hidden) open(); mark(act + (e.key === "ArrowDown" ? 1 : -1)); }
    else if (e.key === "Enter") { e.preventDefault(); if (opts.length) choose(opts[act >= 0 ? act : 0]); }
    else if (e.key === "Escape") { inp.value = labelOf(sel[k]); close(); }
  };
  list.onmousedown = (e) => e.preventDefault(); // keep focus in the box while choosing
  list.onclick = (e) => { const li = e.target.closest("li[role=option]"); if (li) choose(opts[+li.dataset.i]); };
  $("button", box).onclick = () => choose(null);
}
function histInit() {
  buildSeries();
  for (const k of "ABCD") pickInit(k);
  histN = rangeBar($("#r-hist"), "1Y", (n) => { histN = n; histDraw(); });
  histDraw();
}

// ---------------------------------------------------------------- bonds by code / ISIN
const SECT = { all: [0, 99], "<2Y": [0, 2], "2–5Y": [2, 5], "5–10Y": [5, 10], "10–20Y": [10, 20], "20–30Y": [20, 30], "30–50Y": [30, 51] };
const CATS = ["All", "CGB", "CDB", "ADBC", "EXIM", "NCD", "Local gov", "Financial", "SOE & corporate", "Panda"];
let bCat = "All", bSort = { k: "amt", dir: -1 }, bRows = [], bLim = 150;
function bondsInit() {
  if (!BD) { $("#bonds-note").textContent = "Bond list not available yet."; return; }
  $("#bonds-when").innerHTML = `<b>Last updated: ${esc(BD.stamp ? BD.stamp + " (CFETS, Beijing time)" : fmtD(BD.asOf))}</b> · ${BD.traded.toLocaleString()} bonds traded on ${fmtD(BD.asOf)}`;
  $("#b-cats").innerHTML = CATS.map((c) => `<button type="button" aria-pressed="${c === bCat}">${c}</button>`).join("");
  $("#b-cats").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; bCat = b.textContent; $("#b-cats").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); bondsDraw(); };
  $("#b-sect").innerHTML = Object.keys(SECT).map((k) => `<option value="${k}">${k === "all" ? "All maturities" : k}</option>`).join("");
  ["#b-sect", "#b-q", "#b-today"].forEach((s) => ($(s).oninput = () => { bLim = 150; bondsDraw(); }));
  $("#b-more").onclick = () => { bLim += 300; bondsDraw(); };
  document.querySelectorAll("#t-bonds thead button").forEach((b) => (b.onclick = () => { const k = b.dataset.k; bSort = { k, dir: bSort.k === k ? -bSort.dir : ["name", "code", "isin", "cat"].includes(k) ? 1 : -1 }; bondsDraw(); }));
  $("#b-csv").onclick = () => {
    const H = ["code", "name", "isin", "cat", "pk", "issuer", "cpn", "mat", "ttm", "y", "w", "chg", "vs", "amt", "date"];
    const csv = [H.join(",")].concat(bRows.map((r) => H.map((h) => `"${String(r[h] ?? "").replace(/"/g, '""')}"`).join(","))).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" })); a.download = `china-bonds-${BD.asOf}.csv`; a.click();
  };
  const iss = Object.values(BD.issues || {}).sort((a, b) => (b.issue || "").localeCompare(a.issue || "")).slice(0, 40);
  $("#t-issues tbody").innerHTML = iss.map((x) => `<tr><td>${esc(x.code)}</td><td>${esc(x.isin || "–")}</td><td class="n">${esc(x.issuer)}</td><td>${esc(x.type)}</td><td>${fmtD(x.issue)}</td></tr>`).join("");
  bondsDraw();
}
function bondsDraw() {
  const [lo, hi] = SECT[$("#b-sect").value || "all"], q = $("#b-q").value.trim().toLowerCase(), today = $("#b-today").checked;
  const now = Date.parse(BD.asOf);
  const base = Object.values(BD.reg);
  if (bCat === "Panda" && BD.pandas) { // outstanding pandas that have not traded yet, from CFETS bond information
    const have = new Set(base.map((b) => b.code));
    for (const p of BD.pandas) if (!have.has(p.code)) base.push({ code: p.code, name: p.name || p.code, isin: p.isin, cat: "Panda", pk: p.kind, issuer: p.issuer, cpn: p.cpn, mat: p.mat, date: null });
  }
  bRows = base.map((b) => ({ ...b, rt: b.mat ? (Date.parse(b.mat) - now) / 864e5 / 365.25 : b.ttm }))
    .filter((b) => (bCat === "All" || b.cat === bCat) && (b.rt == null || (b.rt >= lo && b.rt < hi)) && (!today || b.date === BD.asOf)
      && (!q || [b.code, b.name, b.isin, b.issuer].some((s) => String(s || "").toLowerCase().includes(q))));
  const k = bSort.k, dir = bSort.dir;
  bRows.sort((a, b) => { const x = k === "rt" ? a.rt : a[k], y = k === "rt" ? b.rt : b[k]; if (x == null) return 1; if (y == null) return -1; return (typeof x === "string" ? x.localeCompare(y) : x - y) * dir; });
  document.querySelectorAll("#t-bonds thead button").forEach((b) => (b.dataset.k === k ? b.setAttribute("aria-sort", dir > 0 ? "ascending" : "descending") : b.removeAttribute("aria-sort")));
  const show = bRows.slice(0, bLim);
  const pinfo = (b) => (b.cat === "Panda" ? `<small class="pi">${[b.issuer ? esc(b.issuer) : "", b.cpn != null ? `<span style="white-space:nowrap">${f2(b.cpn, 2)}% coupon</span>` : ""].filter(Boolean).join(" · ")}</small>` : "");
  $("#t-bonds tbody").innerHTML = show.map((b) => `<tr><td>${esc(b.code)}</td><td class="nm">${esc(b.name)}${pinfo(b)}</td><td>${esc(b.isin && b.isin !== "---" ? b.isin : "–")}</td><td>${esc(b.cat === "Panda" ? `Panda · ${b.pk || "foreign issuer"}` : b.cat)}</td><td>${b.mat ? fmtD(b.mat) : "–"}</td><td class="r">${f2(b.rt, 2)}</td><td class="r">${f2(b.y, 4)}</td><td class="r">${f2(b.w, 4)}</td><td class="r ${cls(b.chg)}">${sgn(b.chg)}</td><td class="r ${b.vs > 0 ? "pos" : b.vs < 0 ? "neg" : ""}">${sgn(b.vs)}</td><td class="r">${b.amt != null ? f2(b.amt, 1) : "–"}</td><td>${b.date === BD.asOf ? "Today" : fmtD(b.date)}</td></tr>`).join("");
  let pn = "";
  if (bCat === "Panda") { // count by kind, with the median spread over CGB of those that traded on the latest day
    const by = {};
    for (const b of bRows) (by[b.pk || "Foreign issuer"] ||= []).push(b);
    const med = (a) => { const s = a.filter((x) => x != null).sort((x, y) => x - y); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null; };
    pn = " " + Object.entries(by).sort((a, b) => b[1].length - a[1].length).map(([k, a]) => {
      const m = med(a.filter((b) => b.date === BD.asOf).map((b) => b.vs));
      return `${k}: ${a.length}${m != null ? `, median ${sgn(m, 0)}bp over CGB` : ""}`;
    }).join(" · ") + ` · ${bRows.filter((b) => b.date === BD.asOf).length} traded on ${fmtD(BD.asOf)}.`;
  }
  $("#bonds-note").textContent = `${bRows.length.toLocaleString()} bonds match${bRows.length > show.length ? `; showing ${show.length}. Filter, show more, or download the CSV for all.` : "."}${pn}`;
  $("#b-more").hidden = bRows.length <= show.length;
}

// ---------------------------------------------------------------- CGB futures by contract (recap side column)
function fqInit() {
  const body = $("#fq-body"); if (!body) return;
  if (!FQ?.c) { $("#fq-when").textContent = "Contract quotes are not available yet."; return; }
  const NM = { TS: "2Y · TS", TF: "5Y · TF", T: "10Y · T", TL: "30Y · TL" };
  const ymd = (d) => d && new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  const [ad, at] = (FQ.asOf || "").split(" ");
  const live = ad === today && at && at < "15:16";
  $("#fq-when").innerHTML = ad ? `<b>${live ? "Delayed" : "Last"} · ${esc(at?.slice(0, 5) || "")} Beijing, ${esc(ymd(ad))}</b>${live ? "" : " · close"}` : "Timestamp not available";
  const yOf = (s, d, px) => { try { return CV && px ? futYield(s, d, px) : null; } catch { return null; } };
  const rows = [];
  for (const s of ["TS", "TF", "T", "TL"]) {
    const L = (FQ.c[s] || []).filter((q) => q.role === "Active" || q.role === "Following")
      .sort((a, b) => a.code.localeCompare(b.code));
    if (!L.length) continue;
    rows.push(`<tr class="g"><th colspan="4" scope="rowgroup">${NM[s]}</th></tr>`);
    for (const q of L) {
      const ch = q.px != null && q.prev != null ? q.px - q.prev : null;
      const y = yOf(s, q.date || today, q.px), yp = yOf(s, q.prevDate || q.date || today, q.prev);
      const dy = y != null && yp != null ? (y - yp) * 100 : null;
      const tip = `Open ${q.open ?? "–"} · High ${q.high ?? "–"} · Low ${q.low ?? "–"} · Vol ${q.vol?.toLocaleString() ?? "–"} · OI ${q.oi?.toLocaleString() ?? "–"} · Last trading day ${q.exp}`;
      rows.push(`<tr data-code="${esc(q.code)}" tabindex="0" class="${q.role === "Active" ? "act" : ""}" title="${esc(tip + " · click for the candlestick chart")}"><td>${esc(q.code)}<small>${esc(q.role)} · OI ${q.oi ? Math.round(q.oi / 1000) + "k" : "–"}</small></td>` +
        `<td class="r">${q.px != null ? q.px.toFixed(3) : "–"}<small>prev ${q.prev != null ? q.prev.toFixed(3) : "–"}</small></td>` +
        `<td class="r ${ch > 0 ? "pos" : ch < 0 ? "neg" : ""}">${ch == null ? "–" : (ch > 0 ? "+" : ch < 0 ? "−" : "") + Math.abs(ch).toFixed(3)}</td>` +
        `<td class="r">${y != null ? y.toFixed(3) + "%" : "–"}<small class="${dy > 0 ? "neg" : dy < 0 ? "pos" : ""}">${dy == null ? "" : (dy > 0 ? "+" : dy < 0 ? "−" : "") + Math.abs(dy).toFixed(1) + "bp"}</small></td></tr>`);
    }
  }
  body.innerHTML = rows.join("") || `<tr><td colspan="4">No contract quotes.</td></tr>`;
  const go = (e) => { const t = e.target.closest("tr[data-code]"); if (!t || (e.type === "keydown" && e.key !== "Enter")) return; kcPick(t.dataset.code); $("#kc").scrollIntoView({ behavior: "smooth", block: "start" }); };
  body.onclick = go; body.onkeydown = go;
  kcInit();
}

// ---------------------------------------------------------------- contract candlestick chart (price or yield, MA, Parabolic SAR, MACD)
const TA = window.MacroTA;
const LW_SRC = "https://cdn.jsdelivr.net/npm/lightweight-charts@4.1.3/dist/lightweight-charts.standalone.production.js";
const ensureLW = () => new Promise((res, rej) => { if (window.LightweightCharts) return res(window.LightweightCharts); const sc = document.createElement("script"); sc.src = LW_SRC; sc.onload = () => res(window.LightweightCharts); sc.onerror = rej; document.head.appendChild(sc); });
const alpha = (c, a) => { const m = /^#([0-9a-f]{6})$/i.exec(c || ""); if (m) { const n = parseInt(m[1], 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; } const r = /rgba?\(([^)]+)\)/.exec(c || ""); return r ? `rgba(${r[1].split(",").slice(0, 3).join(",")},${a})` : c; };
const KC_R = { "1M": 22, "3M": 66, "6M": 130, "All": 9999 };
let kcList = [], kcCode = null, kcMode = "px", kcRange = "3M", kcCharts = [];
function kcInit() {
  if (!FQ?.c || !$("#kc")) return;
  kcList = [];
  for (const s of ["TS", "TF", "T", "TL"]) for (const q of (FQ.c[s] || []).filter((q) => q.role && q.bars?.d?.length).sort((a, b) => a.code.localeCompare(b.code))) kcList.push({ s, q });
  if (!kcList.length) { $("#kc").hidden = true; return; }
  $("#kc-pick").innerHTML = kcList.map(({ q }) => `<button type="button" data-c="${esc(q.code)}" class="${q.role === "Active" ? "" : "pre"}" title="${esc(q.role)}">${esc(q.code)}</button>`).join("");
  $("#kc-rng").innerHTML = Object.keys(KC_R).map((k) => `<button type="button" data-r="${k}" aria-pressed="${k === kcRange}">${k}</button>`).join("");
  $("#kc-pick").onclick = (e) => { const b = e.target.closest("button"); if (b) kcPick(b.dataset.c); };
  $("#kc-mode").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; kcMode = b.dataset.m; $("#kc-mode").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); kcDraw(); };
  $("#kc-rng").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; kcRange = b.dataset.r; $("#kc-rng").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); kcSetRange(); };
  kcPick(kcCode || (kcList.find((x) => x.s === "T" && x.q.role === "Active") || kcList[0]).q.code);
}
function kcPick(code) {
  if (!kcList.some((x) => x.q.code === code)) return;
  kcCode = code; $("#kc-pick").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.c === code));
  kcDraw();
}
function kcSeries() { // OHLC in price, or converted to the CTD-proxy yield (low price = high yield)
  const { s, q } = kcList.find((x) => x.q.code === kcCode), b = q.bars;
  if (kcMode === "px") return { s, q, d: b.d, o: b.o, h: b.h, l: b.l, c: b.c, dp: 3, u: "" };
  const d = [], o = [], h = [], l = [], c = [];
  b.d.forEach((dd, i) => { const yo = futYield(s, dd, b.o[i]), yh = futYield(s, dd, b.l[i]), yl = futYield(s, dd, b.h[i]), yc = futYield(s, dd, b.c[i]);
    if ([yo, yh, yl, yc].some((v) => v == null || !isFinite(v))) return; d.push(dd); o.push(yo); h.push(Math.max(yh, yl, yo, yc)); l.push(Math.min(yh, yl, yo, yc)); c.push(yc); });
  return { s, q, d, o, h, l, c, dp: 3, u: "%" };
}
async function kcDraw() {
  let LW; try { LW = await ensureLW(); } catch { $("#kc-main").textContent = "Chart library could not load."; return; }
  if (!TA) { $("#kc-main").textContent = "Indicator library could not load."; return; }
  kcCharts.forEach((c) => c.remove()); kcCharts = [];
  const x = kcSeries(), n = x.d.length, Y = kcMode === "y";
  $("#kc-sub").textContent = `${x.q.code} · ${x.q.role} · ${Y ? "yield equivalent, %" : "price"} · daily`;
  if (n < 2) { $("#kc-main").textContent = "Not enough history yet."; return; }
  const fmt = (v) => (v == null ? "–" : v.toFixed(x.dp) + x.u);
  const base = { layout: { background: { color: "transparent" }, textColor: C.mute, fontFamily: "Literata, Georgia, serif", fontSize: 12 }, grid: { vertLines: { color: alpha(C.rule, 0.6) }, horzLines: { color: alpha(C.rule, 0.6) } }, rightPriceScale: { borderColor: C.rule, minimumWidth: 78 }, timeScale: { borderColor: C.rule, rightOffset: 3 }, crosshair: { mode: 0 }, localization: { priceFormatter: (p) => p.toFixed(x.dp) } };
  const main = LW.createChart($("#kc-main"), { ...base, timeScale: { ...base.timeScale, visible: false }, autoSize: true });
  const up = Y ? C.red : C.blue, dn = Y ? C.blue : C.red; // yield up = price down, so it keeps the price colours
  const cs = main.addCandlestickSeries({ upColor: up, downColor: dn, borderUpColor: up, borderDownColor: dn, wickUpColor: up, wickDownColor: dn, priceLineVisible: true });
  cs.setData(x.d.map((d, i) => ({ time: d, open: x.o[i], high: x.h[i], low: x.l[i], close: x.c[i] })));
  const line = (arr, color, extra = {}) => { const l = main.addLineSeries({ color, lineWidth: 1.2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, ...extra }); l.setData(x.d.map((d, i) => (arr[i] == null ? { time: d } : { time: d, value: arr[i] }))); return arr; };
  const m10 = line(TA.sma(x.c, 10), C.gold), m20 = line(TA.sma(x.c, 20), C.green), m50 = line(TA.sma(x.c, 50), C.ink);
  const p = TA.psar(x.h, x.l), violet = "#7b4fc9";
  line(p.sar.map((v, i) => (i < 2 ? null : v)), violet, { lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 1.6 });
  kcCharts.push(main);
  const m = TA.macd(x.c), mc = LW.createChart($("#kc-macd"), { ...base, autoSize: true, localization: { priceFormatter: (v) => v.toFixed(3) } });
  const hs = mc.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false });
  hs.setData(x.d.map((d, i) => (m.hist[i] == null ? { time: d } : { time: d, value: m.hist[i], color: alpha(m.hist[i] >= 0 ? C.blue : C.red, 0.55) })));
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
  // one-line technical read on the latest bar
  const k = n - 1, last = x.c[k], w = Y ? "yield" : "price";
  const vs = (a) => (a == null ? null : Y ? `${(last - a) * 100 > 0 ? "+" : "−"}${Math.abs((last - a) * 100).toFixed(1)}bp` : `${last - a > 0 ? "+" : "−"}${Math.abs(last - a).toFixed(3)}`);
  const bits = [`Last ${w} <b>${fmt(last)}</b> (${fmtD(x.d[k])})`];
  if (m20[k] != null) bits.push(`${last > m20[k] ? "above" : "below"} MA20 (${vs(m20[k])})`);
  if (m50[k] != null) bits.push(`${last > m50[k] ? "above" : "below"} MA50 (${vs(m50[k])})`);
  if (p.sar[k] != null) bits.push(`SAR ${p.up[k] ? "rising" : "falling"}, stop ${fmt(p.sar[k])}`);
  if (m.hist[k] != null) bits.push(`MACD ${m.hist[k] > 0 ? "above" : "below"} signal, histogram ${m.hist[k - 1] != null && Math.abs(m.hist[k]) > Math.abs(m.hist[k - 1]) ? "widening" : "narrowing"}`);
  $("#kc-read").innerHTML = bits.join(" · ") + `. ${n} trading days of history${n < 50 ? ", so the longer averages are still building" : ""}.`;
}
function kcSetRange() { const c = kcCharts[0]; if (!c) return; const n = kcSeries().d.length, k = Math.min(KC_R[kcRange], n); c.timeScale().setVisibleLogicalRange({ from: n - k - 0.5, to: n + 2 }); }


// ---------------------------------------------------------------- futures
const FUT = ["TS", "TF", "T", "TL"];
// price of a bond with annual coupon c (%), maturity m years, at yield y (%), clean, at a coupon date
const price = (c, m, y) => { const r = y / 100; let p = 0; const n = Math.ceil(m - 1e-9), first = m - (n - 1); for (let k = 0; k < n; k++) p += c / Math.pow(1 + r, first + k); return p + 100 / Math.pow(1 + r, m) - c * (1 - first); };
const solveY = (c, m, target) => { let lo = -1, hi = 15; for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; price(c, m, mid) > target ? (lo = mid) : (hi = mid); } return (lo + hi) / 2; };
function futYield(s, d, px) { // CTD-proxy implied yield: par bond at the CTD-proxy maturity, coupon = CGB curve yield
  const m = FU.spec[s].ctd, c = curveAt("cgb", d, m); if (c == null) return null;
  const cf = price(c, m, 3) / 100; return solveY(c, m, px * cf);
}
let futSel = "T", futN = 260, futCmp = "cgb";
function futuresInit() {
  if (!FU) return;
  const L = FU.c.T?.last;
  $("#fut-when").innerHTML = `<b>Last update: ${fmtD(L?.date)} ${esc(L?.time || "")} Beijing time</b> · delayed snapshot of the main continuous contracts`;
  $("#fut-tiles").innerHTML = FUT.map((s) => { const c = FU.c[s]; if (!c) return ""; const n = c.c.length, last = c.last.px, prev = c.d.at(-1) === c.last.date ? c.c[n - 2] : c.c[n - 1], ch = last - prev;
    const y = futYield(s, c.last.date, last);
    return `<button type="button" class="tile" data-s="${s}" aria-pressed="${s === futSel}"><b>${s}</b><span>${FU.spec[s].name} CGB future</span><strong>${f2(last, 3)}</strong><em class="${ch > 0 ? "pos" : ch < 0 ? "neg" : ""}">${sgn(ch, 3)} (${sgn((ch / prev) * 100, 2)}%)</em><small>Yield eq. ${f2(y, 3)}% · OI ${c.last.oi ? Math.round(c.last.oi).toLocaleString() : "–"}</small></button>`; }).join("");
  $("#fut-tiles").onclick = (e) => { const b = e.target.closest(".tile"); if (!b) return; futSel = b.dataset.s; $("#fut-tiles").querySelectorAll(".tile").forEach((x) => x.setAttribute("aria-pressed", x === b)); futDraw(); };
  $("#fut-cmp").innerHTML = ["cgb", "cdb", "adbc", "exim"].map((k) => `<option value="${k}">${CV.curves[k].name} cash</option>`).join("");
  $("#fut-cmp").onchange = (e) => { futCmp = e.target.value; futDraw(); };
  futN = rangeBar($("#r-fut"), "1Y", (n) => { futN = n; futDraw(); });
  futDraw();
}
function futDraw() {
  const c = FU.c[futSel], n = c.d.length, i0 = Math.max(0, n - futN), d = c.d.slice(i0);
  chart("c-fut", { type: "line", data: { labels: d.map(fmtD), datasets: [
    { label: `${futSel} close`, data: c.c.slice(i0), borderColor: C.ink, borderWidth: 1.8 },
    { label: "High", data: c.h.slice(i0), borderColor: C.rule, borderWidth: 1, fill: "+1", backgroundColor: "rgba(127,127,127,.10)" },
    { label: "Low", data: c.l.slice(i0), borderColor: C.rule, borderWidth: 1 }] },
    options: { plugins: { legend: { labels: { filter: (l) => l.text.includes("close") } } }, scales: { y: { title: { display: true, text: "price", color: C.mute } } } } });
  const t = FU.spec[futSel].ctd, ye = d.map((dd, j) => { const y = futYield(futSel, dd, c.c[i0 + j]); return y == null ? null : +y.toFixed(4); });
  const cash = d.map((dd) => { const y = curveAt(futCmp, dd, t); return y == null ? null : +y.toFixed(4); });
  chart("c-futy", { type: "line", data: { labels: d.map(fmtD), datasets: [
    { label: `${futSel} yield equivalent`, data: ye, borderColor: C.red, spanGaps: true },
    { label: `${CV.curves[futCmp].name} ${t}Y cash (CCDC, CTD-proxy maturity)`, data: cash, borderColor: C.blue, spanGaps: true },
    { label: "Futures − cash (bp, right)", data: ye.map((y, j) => (y != null && cash[j] != null ? +((y - cash[j]) * 100).toFixed(1) : null)), borderColor: C.mute, borderDash: [3, 3], borderWidth: 1.2, yAxisID: "y2", spanGaps: true }] },
    options: { scales: { y: { title: { display: true, text: "yield %", color: C.mute } }, y2: { position: "right", grid: { display: false }, ticks: { color: C.mute }, title: { display: true, text: "bp", color: C.mute } } } } });
}

// ---------------------------------------------------------------- FX swap implied CNY
function fxInit() {
  if (!FX) return;
  $("#fx-when").innerHTML = `<b>Last updated: ${fmtD(FX.asOf)}</b> · spot ${f2(FX.spot, 4)} (value ${fmtD(FX.spotDate)}) · USD leg as of ${fmtD(FX.usdDate)}`;
  const L = FX.latest, h = FX.hist;
  const ch = (j, n) => (h.d.length > n && h.cny.at(-1 - n)?.[j] != null ? (L.cny[j] - h.cny.at(-1 - n)[j]) * 100 : null);
  $("#t-fx tbody").innerHTML = FX.tenors.map((t, j) => `<tr><td>${t}</td><td class="r">${f2(L.pts[j], 2)}</td><td class="r">${f2(L.fwd[j], 4)}</td><td class="r">${f2(L.usd[j], 3)}</td><td class="r"><b>${f2(L.cny[j], 3)}</b></td><td class="r">${sgn(L.cny[j] != null && L.usd[j] != null ? (L.cny[j] - L.usd[j]) * 100 : null, 0)}</td><td class="r ${cls(ch(j, 1))}">${sgn(ch(j, 1))}</td><td class="r ${cls(ch(j, 5))}">${sgn(ch(j, 5))}</td></tr>`).join("");
  const ncd = FX.tenors.map((t) => { const m = { "1M": 1 / 12, "2M": 2 / 12, "3M": 0.25, "6M": 0.5, "9M": 0.75, "1Y": 1 }[t]; return curveAt("ncd", FX.asOf, m < 0.25 ? 0.25 : m); });
  chart("c-fxc", { type: "line", data: { labels: FX.tenors, datasets: [
    { label: "CNY implied (FX swap)", data: L.cny, borderColor: C.red, borderWidth: 2.2, pointRadius: 3 },
    { label: "USD leg (T-bill CMT)", data: L.usd, borderColor: C.blue, pointRadius: 3 },
    { label: "NCD AAA (CCDC)", data: ncd, borderColor: C.mute, borderDash: [3, 3], pointRadius: 2 }] }, options: { scales: { y: { title: { display: true, text: "%", color: C.mute } } } } });
  const sel = $("#fx-ten"); sel.innerHTML = FX.tenors.map((t, j) => `<option value="${j}"${t === "3M" ? " selected" : ""}>${t}</option>`).join("");
  const draw = () => { const j = +sel.value; chart("c-fxh", { type: "line", data: { labels: h.d.map(fmtD), datasets: [
    { label: `CNY implied ${FX.tenors[j]}`, data: h.cny.map((r) => r?.[j]), borderColor: C.red, pointRadius: h.d.length < 30 ? 3 : 0 },
    { label: `USD ${FX.tenors[j]}`, data: h.usd.map((r) => r?.[j]), borderColor: C.blue, pointRadius: h.d.length < 30 ? 3 : 0 }] }, options: { scales: { y: { title: { display: true, text: "%", color: C.mute } } } } }); };
  sel.onchange = draw; draw();
  $("#fx-hist-note").textContent = h.d.length < 20 ? `History starts ${fmtD(h.d[0])}: CFETS publishes only the current swap curve, so the series builds by one point each trading day.` : "";
}

// ---------------------------------------------------------------- rotation
let roN = 260;
function rotInit() {
  if (!RO) return;
  const s = RO.sig.at(-1), reg = s > 0.5 ? "Bond rally" : s < -0.5 ? "Bond sell-off" : "Neutral";
  let streak = 0; for (let i = RO.sig.length - 1; i >= 0; i--) { const r = RO.sig[i] > 0.5 ? 1 : RO.sig[i] < -0.5 ? -1 : 0; if (r === (s > 0.5 ? 1 : s < -0.5 ? -1 : 0)) streak++; else break; }
  const st = RO.stats;
  $("#ro-when").innerHTML = `<b>Last updated: ${fmtD(RO.asOf)}</b> · daily, recalculated after each China close`;
  $("#ro-figs").innerHTML = [
    [sgn(s, 2), `Signal · <em>${reg}</em> for ${streak} sessions`],
    [st.rallyHit != null ? Math.round(st.rallyHit * 100) + "%" : "–", `Rally calls right (10-day, n=${st.rallyCalls})`],
    [st.selloffHit != null ? Math.round(st.selloffHit * 100) + "%" : "–", `Sell-off calls right (n=${st.selloffCalls})`],
    [`${sgn(st.lsBp, 0)}bp`, `Signal long/short vs ${sgn(st.bhBp, 0)}bp buy-and-hold 10Y`],
  ].map(([b, t]) => `<div><b>${b}</b><span>${t}</span></div>`).join("");
  roN = rangeBar($("#r-ro"), "1Y", (n) => { roN = n; rotDraw(); });
  rotDraw();
}
function rotDraw() {
  const n = RO.d.length, i0 = Math.max(0, n - roN), sl = (a) => a.slice(i0), L = sl(RO.d).map(fmtD);
  chart("c-ro1", { type: "line", data: { labels: L, datasets: [
    { label: "CSI 300", data: sl(RO.csi), borderColor: C.ink },
    { label: "CGB 10Y % (right, inverted)", data: sl(RO.y10), borderColor: C.red, yAxisID: "y2" }] },
    options: { scales: { y2: { position: "right", reverse: true, grid: { display: false }, ticks: { color: C.mute } } } } });
  chart("c-ro2", { type: "line", data: { labels: L, datasets: [
    { label: "Margin financing balance (CNY bn)", data: sl(RO.margin).map((v) => (v ? +(v / 1e9).toFixed(1) : null)), borderColor: C.blue, spanGaps: true },
    { label: "30Y CGB ETF share of ETF turnover % (right)", data: sl(RO.share).map((v) => (v != null ? +(v * 100).toFixed(2) : null)), borderColor: C.gold, borderWidth: 1.2, yAxisID: "y2" }] },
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
  [CV, BD, FU, FX, RO, RC, FQ] = await Promise.all(["curves.json", "bonds.json", "futures.json", "fxswap.json", "rotation.json", "recap.json", "futlive.json"].map(get));
  PAL = palette();
  if (window.Chart) { Chart.defaults.font.family = "Literata, Georgia, serif"; Chart.defaults.color = C.mute; }
  const run = (f) => { try { f(); } catch (e) { console.error(f.name, e); } };
  if (CV) { run(recap); run(curveCharts); run(histInit); }
  run(bondsInit); run(fqInit); if (CV) run(futuresInit); if (CV) run(fxInit); run(rotInit);
  $("#pb-sw").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; pbIssuer = b.dataset.k; $("#pb-sw").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); curveCharts(); };
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { PAL = palette(); if (CV) { curveCharts(); histDraw(); futDraw(); fxInit(); } rotDraw(); if (kcCode) kcDraw(); });
}
document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", boot) : boot();
})();
