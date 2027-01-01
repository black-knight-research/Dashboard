/* US Rates tab: SOFR strip sheet, strip curve, market-implied Fed path, forecast lab, spreads, history */
(() => {
const RM = window.RatesModel;
const V = "?v=" + Math.floor(Date.now() / 6e5);
const get = (f) => fetch("data/" + f + V).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const f = (x, d = 2) => (x == null || !isFinite(x) ? "–" : (+x).toFixed(d));
const sgn = (x, d = 1) => (x == null || !isFinite(x) ? "–" : (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(d));
const yc = (bp) => (bp > 0.05 ? "neg" : bp < -0.05 ? "pos" : ""); // yields up = red
const pc = (dp) => (dp > 1e-9 ? "pos" : dp < -1e-9 ? "neg" : "");
const fmtD = (s, y = true) => (s ? new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(y ? { year: "numeric" } : {}), timeZone: "UTC" }) : "–");
const money = (x) => (x == null ? "–" : (x < 0 ? "−$" : "+$") + Math.abs(Math.round(x)).toLocaleString("en-US"));
const col = (v) => { const e = document.createElement("i"); e.style.color = `var(${v})`; document.body.appendChild(e); const c = getComputedStyle(e).color; e.remove(); return c; };
let C = {};
const palette = () => { C = { ink: col("--ink"), red: col("--red"), blue: col("--blue"), mute: col("--mute"), rule: col("--rule"), gold: "#c98a1b", green: "#1f9a7f" }; };
const alpha = (c, a) => c.replace(/^rgb\(/, "rgba(").replace(/\)$/, `, ${a})`);
const charts = {};
function chart(id, cfg) {
  if (charts[id]) charts[id].destroy();
  const el = document.getElementById(id); if (!el) return;
  const base = {
    responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: "index", intersect: false },
    plugins: { legend: { labels: { color: C.mute, boxWidth: 18, boxHeight: 2, font: { family: "Archivo", size: 13 } } },
      tooltip: { backgroundColor: getComputedStyle(document.body).backgroundColor, titleColor: C.ink, bodyColor: C.ink, borderColor: C.ink, borderWidth: 1, padding: 10, titleFont: { family: "Archivo", weight: "600" }, bodyFont: { family: "Archivo" } } },
    scales: { x: { ticks: { color: C.mute, maxTicksLimit: 14, maxRotation: 0, autoSkipPadding: 8, font: { family: "Archivo", size: 12 } }, grid: { color: C.rule, drawTicks: false } },
      y: { ticks: { color: C.mute, font: { family: "Archivo", size: 12 } }, grid: { color: C.rule } } },
    elements: { point: { radius: 0, hoverRadius: 3 }, line: { borderWidth: 1.8, tension: 0 } },
  };
  const merge = (a, b) => { for (const k in b) a[k] = b[k] && typeof b[k] === "object" && !Array.isArray(b[k]) && a[k] ? merge({ ...a[k] }, b[k]) : b[k]; return a; };
  charts[id] = new Chart(el, { ...cfg, options: merge(base, cfg.options || {}) });
}
function seg(el, keys, def, cb, labels = {}) {
  el.innerHTML = keys.map((k) => `<button type="button" data-k="${esc(k)}" aria-pressed="${k === def}">${esc(labels[k] || k)}</button>`).join("");
  el.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; el.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); cb(b.dataset.k); };
}

// ---------------------------------------------------------------- data
let D, VW, CM, TD, AS, MKT = {}, FF;
const H = (s) => D.hist[s];
const px = (s, d) => RM.pxOn(H(s), d);
const pxFresh = (s, d) => { const h = H(s); if (!h || !d) return null; let i = h.d.length - 1; while (i >= 0 && h.d[i] > d) i--; return i >= 0 && Date.parse(d) - Date.parse(h.d[i]) <= 5 * 864e5 ? h.p[i] : null; };
const back = (k) => RM.dateBack(TD, AS, k);
const code = (c) => c.s.slice(c.type.length);
const CMP = { "1D": "1 day", WTD: "Week to date", MTD: "Month to date", "1M": "1 month", "3M": "3 months" };
function chg(s, k) { // {dp (price), bp (yield)} vs comparison date k
  const c = D.contracts.find((x) => x.s === s), last = px(s, AS);
  if (last == null) return { dp: null, bp: null };
  if (k === "1D" && c?.live?.chg != null && c.live.src === "TradingView") return { dp: c.live.chg, bp: -c.live.chg * 100 };
  const d = back(k), p = d ? px(s, d) : null;
  if (p == null) return { dp: null, bp: null };
  // a contract whose history starts after the base date has no fair comparison
  if (H(s).d[0] > d) return { dp: null, bp: null };
  // thin back months: the base price must be a print within 5 days of the base date
  const h = H(s); let i = h.d.length - 1; while (i >= 0 && h.d[i] > d) i--;
  if (i < 0 || Date.parse(d) - Date.parse(h.d[i]) > 5 * 864e5) return { dp: null, bp: null };
  return { dp: last - p, bp: -(last - p) * 100 };
}
const mkt = (k) => (MKT[k] ||= RM.marketPath(D, k === "now" ? AS : back(k)));

// ---------------------------------------------------------------- commentary + figures
function recap() {
  const m = mkt("now"), p0 = m.path[0], w = mkt("WTD");
  const sf = D.fix?.sofr?.at(-1), ef = D.fix?.effr?.at(-1);
  const fomc = m.path.filter((n) => n.kind === "fomc");
  const peak = fomc.slice(0, 10).reduce((a, b) => (b.mid > a.mid ? b : a), fomc[0]);
  const wpeak = w.path.filter((n) => n.kind === "fomc").slice(0, 10).reduce((a, b) => (b.mid > a.mid ? b : a));
  const z26 = "SR3Z26", z27 = "SR3Z27";
  const cal = (px(z26, AS) - px(z27, AS)) * 100, cal1 = (px(z26, back("1D")) - px(z27, back("1D"))) * 100;
  $("#recap-figs").innerHTML = [
    ["SOFR fixing", sf && f(sf[1], 2) + "%", `${fmtD(sf?.[0], false)}, EFFR ${f(ef?.[1], 2)}%`],
    [`${p0.label} FOMC priced`, sgn(p0.step, 1) + "bp", `${Math.round(Math.min(1, Math.abs(p0.step) / 25) * 100)}% of a 25bp ${p0.step >= 0 ? "hike" : "cut"}`],
    ["Peak priced", f(peak.mid, 2) + "%", `${peak.label}, ${sgn(peak.cum, 0)}bp; ${sgn((peak.mid - wpeak.mid) * 100, 0)}bp week`],
    ["Z26–Z27 calendar", sgn(cal, 1) + "bp", `${sgn(cal - cal1, 1)}bp on the day`],
  ].map(([a, b, c]) => `<div><span>${esc(a)}</span><b>${esc(b || "–")}</b><span>${esc(c)}</span></div>`).join("");
  const ts = D.updated ? new Date(D.updated) : null;
  $("#data-when").innerHTML = `Prices as of the <b>${fmtD(AS)}</b> session${ts ? `, refreshed ${ts.toLocaleString("en-GB", { timeZone: "Asia/Singapore", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} SGT` : ""}.`;
  if (!CM) { $("#recap-when").textContent = "Commentary not available."; return; }
  $("#recap-when").innerHTML = `<b>${esc(CM.session)}</b>, written ${esc(CM.written)}`;
  Desk.headline($("#recap-head"), $("#recap-sub"), CM.headline);
  Desk.columns($("#recap-body"), CM.sections || [], (s) => `${s.h ? `<h3>${esc(s.h)}</h3>` : ""}${(s.p || []).map((x) => `<p>${x}</p>`).join("")}${s.list ? `<ul>${s.list.map((x) => `<li>${x}</li>`).join("")}</ul>` : ""}`);
}
// the rate priced after each of the next ten Fed meetings, as basis points from today's target midpoint
function strength() {
  const m = mkt("now"), rows = m.path.filter((n) => n.kind === "fomc").slice(0, 10), v = rows.map((n) => (n.mid - m.mid0) * 100);
  const hi = Math.max(0, ...v), lo = Math.min(0, ...v), w = hi - lo || 1, z = (-lo / w) * 100;
  $("#str-cap").textContent = `Basis points from today's ${f(m.mid0, 3)}% midpoint after each meeting. Red is higher, blue lower.`;
  $("#str").innerHTML = rows.map((n, i) => `<button type="button" class="${v[i] >= 0 ? "d" : "u"}" title="${f(n.mid, 2)}% priced after the meeting"><b>${esc(n.label)}</b><span style="--z:${z}%"><i style="left:${v[i] >= 0 ? z : z + (v[i] / w) * 100}%;width:${(Math.abs(v[i]) / w) * 100}%"></i></span><em>${sgn(v[i], 0)}bp</em></button>`).join("");
  $("#str").onclick = (e) => { if (e.target.closest("button")) $("#path").scrollIntoView(); };
}

// ---------------------------------------------------------------- front SOFR futures quotes (recap side column)
let fqSet = "SR3";
const FQ_YEAR = 2028; // after the front six, list every remaining contract of this year
const cy = (c) => c.y ?? 2000 + +c.s.slice(-2);
function fq() {
  const now = new Date().toISOString().slice(0, 10);
  const all = D.contracts.filter((c) => c.type === fqSet && c.end > now && (c.live?.px != null || H(c.s)?.d?.length));
  const cs = all.filter((c, i) => i < 6 || cy(c) === FQ_YEAR), extra = cs.length > Math.min(6, all.length);
  const t = cs.map((c) => c.live?.time).filter(Boolean).sort().at(-1);
  const tm = t ? new Date(t) : null, fresh = tm && Date.now() - tm < 2.5 * 3600e3;
  const sgt = tm ? tm.toLocaleString("en-GB", { timeZone: "Asia/Singapore", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : null;
  const ct = tm ? tm.toLocaleTimeString("en-GB", { timeZone: "America/Chicago", hour: "2-digit", minute: "2-digit" }) : null;
  $("#fq-when").innerHTML = tm ? `<b>${fresh ? "Delayed" : "Last"}, ${esc(sgt)} SGT</b> (${esc(ct)} Chicago)${fresh ? "" : `, ${fmtD(AS)} session`}` : `<b>Last, ${fmtD(AS)} session</b>`;
  const vmax = Math.max(...cs.map((c) => c.live?.vol ?? 0));
  let yr = null;
  $("#fq-body").innerHTML = cs.map((c) => {
    const p = c.live?.px ?? px(c.s, AS), d = chg(c.s, "1D"), w = chg(c.s, "WTD");
    const prev = p != null && d.dp != null ? p - d.dp : null, vol = c.live?.vol;
    const ref = c.type === "SR3" ? `${fmtD(c.start, false)} → ${fmtD(c.end, false)}` : new Date(c.start + "T00:00:00Z").toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
    const tip = `High ${c.live?.hi ?? "–"} · Low ${c.live?.lo ?? "–"} · Volume ${vol?.toLocaleString("en-US") ?? "–"} · WTD ${sgn(w.bp, 1)}bp · ${c.live?.src || "close"} · click for its history`;
    const g = cy(c) !== yr ? `<tr class="grp"><td colspan="8">${(yr = cy(c))}</td></tr>` : "";
    return g + `<tr data-s="${c.s}" tabindex="0" class="${vol && vol === vmax ? "act" : ""}" title="${esc(tip)}"><td>${code(c)}</td><td class="mut">${esc(ref)}</td><td class="r">${f(p, 4).replace(/0$/, "")}</td><td class="r">${prev != null ? f(prev, 4).replace(/0$/, "") : "–"}</td>` +
      `<td class="r ${pc(d.dp)}">${d.dp == null ? "–" : sgn(d.dp, 4).replace(/0$/, "")}</td><td class="r">${p != null ? f(100 - p, 3) + "%" : "–"}</td>` +
      `<td class="r ${yc(d.bp)}">${d.bp == null ? "–" : sgn(d.bp, 1) + "bp"}</td><td class="r mut">${vol ? vol.toLocaleString("en-US") : "–"}</td></tr>`;
  }).join("") || `<tr><td colspan="8">No quotes.</td></tr>`;
  const nm = fqSet === "SR3" ? "3-month" : "1-month";
  const lead = extra ? `First six listed ${nm} SOFR contracts plus the rest of ${FQ_YEAR}, grouped by contract year.`
    : `First six listed ${nm} SOFR contracts.${fqSet === "SR1" && !all.some((c) => cy(c) >= FQ_YEAR) ? ` 1-month contracts list only 13 months ahead, so ${FQ_YEAR} months start trading in January.` : ""}`;
  $("#fq-note").textContent = `${lead} Bold = most traded today. Delayed CME quotes via TradingView (about 10 minutes), refreshed hourly while Globex is open; after the close they show the last trade. Change is against the previous settlement; yield is 100 − price, with the day's move in bp (red = yields higher). Tap a contract for its history.`;
  const go = (e) => { const r = e.target.closest("tr[data-s]"); if (!r || (e.type === "keydown" && e.key !== "Enter")) return; $("#hist-a").value = r.dataset.s; hist(); $("#history").scrollIntoView({ behavior: "smooth", block: "start" }); };
  $("#fq-body").onclick = go; $("#fq-body").onkeydown = go;
}
// ---------------------------------------------------------------- strip sheet
let stripSet = "SR3";
function strip() {
  const rows = D.contracts.filter((c) => (stripSet === "All" ? true : c.type === stripSet) && H(c.s)?.d?.length);
  $("#t-strip thead").innerHTML = `<tr><th>Contract</th><th>Reference period</th><th class="r">Price</th><th class="r">Rate %</th><th class="r">DTD price</th><th class="r">DTD bp</th><th class="r">WTD bp</th><th class="r">MTD price</th><th class="r">MTD bp</th><th class="r">1M bp</th><th class="r">Volume</th></tr>`;
  let prevType = null;
  $("#t-strip tbody").innerHTML = rows.map((c) => {
    const p = px(c.s, AS), d = chg(c.s, "1D"), w = chg(c.s, "WTD"), m = chg(c.s, "MTD"), mo = chg(c.s, "1M");
    const last = H(c.s).d.at(-1), stale = last < AS;
    const vol = c.live?.vol ?? H(c.s).v.at(-1);
    const sep = prevType && prevType !== c.type ? ' class="sep"' : ""; prevType = c.type;
    const ref = c.type === "SR3" ? `${fmtD(c.start, false)} ${c.start.slice(2, 4)} → ${fmtD(c.end, false)} ${c.end.slice(2, 4)}` : new Date(c.start + "T00:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
    const nm = { SR3: "3M SOFR", SR1: "1M SOFR", ZQ: "Fed funds" }[c.type];
    return `<tr${sep} data-s="${c.s}" style="cursor:pointer"><td class="c">${c.s}<span class="pill">${nm}</span>${stale ? `<span class="pill" title="last trade ${last}">${fmtD(last, false)}</span>` : ""}</td><td class="mut">${ref}</td>
      <td class="r num">${f(p, 4).replace(/0$/, "")}</td><td class="r num">${f(100 - p, 3)}</td>
      <td class="r num ${pc(d.dp)}">${sgn(d.dp, 3)}</td><td class="r num ${yc(d.bp)}">${sgn(d.bp, 1)}</td><td class="r num ${yc(w.bp)}">${sgn(w.bp, 1)}</td>
      <td class="r num ${pc(m.dp)}">${sgn(m.dp, 3)}</td><td class="r num ${yc(m.bp)}">${sgn(m.bp, 1)}</td><td class="r num ${yc(mo.bp)}">${sgn(mo.bp, 1)}</td>
      <td class="r num mut">${vol ? Math.round(vol).toLocaleString("en-US") : "–"}</td></tr>`;
  }).join("");
  $("#strip-asof").textContent = `${rows.length} contracts · ${fmtD(AS)} session · DTD vs ${fmtD(back("1D"), false)}, WTD vs ${fmtD(back("WTD"), false)}, MTD vs ${fmtD(back("MTD"), false)}`;
}

// ---------------------------------------------------------------- strip curve
let curveSet = "SR3", curveCmp = "WTD";
function curve() {
  const cs = D.contracts.filter((c) => c.type === curveSet && H(c.s)?.d?.length && H(c.s).d.at(-1) >= RM.dateBack(TD, AS, "1M"));
  const d0 = back(curveCmp);
  const now = cs.map((c) => 100 - px(c.s, AS)), then = cs.map((c) => { const p = pxFresh(c.s, d0); return p == null ? null : 100 - p; });
  const lab = cs.map(code);
  chart("c-curve", { type: "line", data: { labels: lab, datasets: [
    { label: `Today (${fmtD(AS, false)})`, data: now, borderColor: C.red, pointRadius: 2.5, pointBackgroundColor: C.red },
    { label: `${CMP[curveCmp]} ago (${fmtD(d0, false)})`, data: then, borderColor: C.ink, borderDash: [5, 4], pointRadius: 0 },
    { label: "SOFR fixing", data: cs.map(() => D.fix?.sofr?.at(-1)?.[1]), borderColor: C.mute, borderWidth: 1, borderDash: [2, 3] },
  ] }, options: { scales: { y: { ticks: { callback: (v) => v.toFixed(2) + "%" } } }, plugins: { tooltip: { callbacks: { label: (x) => ` ${x.dataset.label}: ${f(x.raw, 3)}%` } } } } });
  const dd = now.map((v, i) => (then[i] == null ? null : (v - then[i]) * 100));
  chart("c-curve-chg", { type: "bar", data: { labels: lab, datasets: [{ label: `Change since ${fmtD(d0, false)}, bp`, data: dd, backgroundColor: dd.map((v) => (v > 0 ? C.red : C.blue)) }] },
    options: { plugins: { legend: { display: true } }, scales: { y: { ticks: { callback: (v) => v + "bp" } } } } });
  const mx = dd.reduce((a, v, i) => (v != null && (a < 0 || Math.abs(v) > Math.abs(dd[a])) ? i : a), -1);
  $("#curve-note").textContent = mx >= 0 ? `Biggest move: ${cs[mx].s} ${sgn(dd[mx], 1)}bp` : "";
}

// ---------------------------------------------------------------- Fed path
let pathCmp = "WTD";
const probTxt = (st) => {
  if (st == null) return "–";
  const a = Math.abs(st), dir = st >= 0 ? "hike" : "cut";
  if (a < 1) return "hold";
  if (a <= 25) return `${Math.round(a / 25 * 100)}% ${dir} 25`;
  return `25 + ${Math.round((a - 25) / 25 * 100)}% of 50`;
};
function path() {
  const m = mkt("now"), c = mkt(pathCmp), fomc = m.path.filter((n) => n.kind === "fomc");
  const cAt = (n) => c.path.find((x) => x.d === n.d), fAt = (n) => FF?.path.find((x) => x.d === n.d);
  const lab = ["Now", ...fomc.map((n) => n.label)];
  const ffN = fomc.map((n) => fAt(n)?.mid ?? null);
  chart("c-path", { type: "line", data: { labels: lab, datasets: [
    { label: `SOFR futures, ${fmtD(AS, false)}`, data: [m.mid0, ...fomc.map((n) => n.mid)], borderColor: C.red, stepped: "before", pointRadius: 2.5, pointBackgroundColor: C.red, borderWidth: 2.2 },
    { label: `${CMP[pathCmp]} ago (${fmtD(c.asOf, false)})`, data: [c.mid0, ...fomc.map((n) => cAt(n)?.mid ?? null)], borderColor: C.ink, borderDash: [5, 4], stepped: "before" },
    { label: "Fed funds futures (ZQ)", data: [FF?.mid0 ?? null, ...ffN], borderColor: C.blue, borderDash: [2, 3], stepped: "before", spanGaps: false },
    { label: "Current target range", data: lab.map(() => m.band?.[1]), borderColor: C.mute, borderWidth: 1, borderDash: [1, 3], fill: { target: { value: m.band?.[0] } }, backgroundColor: alpha(C.mute, 0.08) },
  ] }, options: { scales: { y: { ticks: { callback: (v) => v.toFixed(2) + "%" } } }, plugins: { legend: { labels: { filter: (i) => i.text !== "Current target range" || true } }, tooltip: { callbacks: { label: (x) => ` ${x.dataset.label}: ${f(x.raw, 3)}%` } } } } });
  chart("c-prob", { type: "bar", data: { labels: fomc.map((n) => n.label), datasets: [
    { label: "bp priced at the meeting, today", data: fomc.map((n) => n.step), backgroundColor: fomc.map((n) => (n.step >= 0 ? C.red : C.blue)) },
    { label: `${CMP[pathCmp]} ago`, data: fomc.map((n) => cAt(n)?.step ?? null), backgroundColor: alpha(C.mute, 0.45) },
  ] }, options: { scales: { y: { ticks: { callback: (v) => v + "bp" } } } } });
  const w = mkt("WTD"), mo = mkt("1M");
  $("#t-path thead").innerHTML = `<tr><th>Meeting</th><th>Decision</th><th class="r">Implied midpoint</th><th class="r">At meeting, bp</th><th>Reads as</th><th class="r">Cumulative, bp</th><th class="r">Δ cum WTD</th><th class="r">Δ cum 1M</th><th class="r">ZQ cum, bp</th><th class="r">ZQ − SOFR, bp</th></tr>`;
  $("#t-path tbody").innerHTML = fomc.map((n) => {
    const a = w.path.find((x) => x.d === n.d), b = mo.path.find((x) => x.d === n.d), z = fAt(n);
    const pr = Math.min(100, Math.abs(n.step) / 25 * 100);
    return `<tr><td class="c"><b>${n.label}</b>${n.sep ? '<span class="pill">SEP</span>' : ""}${n.est ? '<span class="pill est">est. date</span>' : ""}</td><td class="mut">${fmtD(n.d)}</td>
      <td class="r num">${f(n.mid, 3)}%</td><td class="r num ${yc(n.step)}">${sgn(n.step, 1)}</td>
      <td><span class="prob" style="justify-content:flex-start"><i class="${n.step < 0 ? "c" : ""}" style="width:${Math.round(pr * 0.6)}px"></i>${probTxt(n.step)}</span></td>
      <td class="r num">${sgn(n.cum, 1)}</td><td class="r num ${yc(a ? n.cum - a.cum : null)}">${a ? sgn(n.cum - a.cum, 1) : "–"}</td><td class="r num ${yc(b ? n.cum - b.cum : null)}">${b ? sgn(n.cum - b.cum, 1) : "–"}</td>
      <td class="r num">${z ? sgn(z.cum, 1) : "–"}</td><td class="r num">${z ? sgn(z.cum - n.cum, 1) : "–"}</td></tr>`;
  }).join("");
  const rmax = Math.max(...m.resid.map((r) => Math.abs(r.bp)));
  $("#path-cap").textContent = `Current range ${f(m.band?.[0], 2)}–${f(m.band?.[1], 2)}% (midpoint ${f(m.mid0, 3)}%). SOFR has averaged ${sgn(m.spread * 100, 1)}bp over the midpoint in the past 20 fixings and that spread is held constant. "Reads as" turns each meeting's step into a share of 25bp; meetings after the next are conditional on the path before them. Fit error: largest contract residual ${f(rmax, 1)}bp across ${m.resid.length} contracts.`;
}

// ---------------------------------------------------------------- pricing drift (path refitted on every past session)
let dRange = "3M";
const DR = { "1M": 22, "3M": 66, "6M": 130 };
const driftCache = new Map();
function drift() {
  const days = TD.slice(-DR[dRange]);
  const keys = ["Dec 26", "Jan 27", "Mar 27", "Jun 27", "Peak", "Dec 28"];
  const rows = days.map((d) => {
    if (!driftCache.has(d)) {
      let r = null;
      try {
        const m = RM.marketPath(D, d), byL = Object.fromEntries(m.path.map((n) => [n.label, n.mid]));
        const fomc = m.path.filter((n) => n.kind === "fomc").slice(0, 10);
        r = { ...byL, Peak: Math.max(...fomc.map((n) => n.mid)), Now: m.mid0 };
      } catch (e) { r = {}; }
      driftCache.set(d, r);
    }
    return driftCache.get(d);
  });
  const cols = [C.red, C.ink, C.blue, C.gold, C.green, C.mute];
  chart("c-drift", { type: "line", data: { labels: days.map((d) => fmtD(d, false)), datasets: [...keys.map((k, i) => ({ label: k === "Peak" ? "Peak (any meeting to Jan 28)" : `After ${k}`, data: rows.map((r) => r[k] ?? null), borderColor: cols[i], borderWidth: k === "Peak" ? 2.4 : 1.6, borderDash: k === "Dec 28" ? [4, 3] : [] })),
      { label: "Target midpoint in force", data: rows.map((r) => r.Now ?? null), borderColor: C.mute, borderWidth: 1, stepped: true, borderDash: [1, 3] }] },
    options: { scales: { y: { ticks: { callback: (v) => v.toFixed(2) + "%" } } }, plugins: { tooltip: { callbacks: { label: (x) => ` ${x.dataset.label}: ${f(x.raw, 3)}%` } } } } });
  const a = rows[0], b = rows.at(-1);
  $("#drift-foot").textContent = `Since ${fmtD(days[0])}: the priced peak moved ${sgn((b.Peak - a.Peak) * 100, 0)}bp to ${f(b.Peak, 2)}%, and the rate priced after Dec 28 ${sgn(((b["Dec 28"] ?? 0) - (a["Dec 28"] ?? 0)) * 100, 0)}bp to ${f(b["Dec 28"], 2)}%. The gap between the peak and Dec 28 (${f((b.Peak - b["Dec 28"]) * 100, 0)}bp) is the easing priced after the top.`;
}

// ---------------------------------------------------------------- forecast lab
let scn = "exp", moves = {}, unit = "bp", rule = { pce0: 3.3, pceEnd: 2.4, uNow: 4.1, uEnd: 4.3, ustar: 4.2, rstar: 1.0, rho: 0.7 };
const scnMids = (id) => {
  const m = mkt("now");
  if (id === "mkt") return m.path.map((n) => n.mid);
  if (id === "rule") return RM.rulePath(m, rule);
  if (id === "custom") return RM.movesPath(m, m.path.map((n) => moves[n.label] || 0), { tailTo: null });
  if (id === "exp") { const sc = VW.scenarios; const ps = sc.map((s) => scnMids(s.id)); return m.path.map((_, k) => sc.reduce((a, s, j) => a + s.prob * ps[j][k], 0)); }
  const s = VW.scenarios.find((x) => x.id === id);
  return RM.movesPath(m, m.path.map((n) => s.moves[n.label] || 0), { tailTo: s.tail });
};
function labMoves() {
  const m = mkt("now"), fomc = m.path.filter((n) => n.kind === "fomc");
  const mids = scnMids(scn);
  $("#lab-mv").innerHTML = fomc.map((n) => {
    const k = m.path.indexOf(n), prev = k ? mids[k - 1] : m.mid0, mv = (mids[k] - prev) * 100;
    return `<span>${n.label}${n.est ? "*" : ""}</span><button type="button" data-l="${n.label}" data-d="-25" aria-label="Cut 25bp at ${n.label}">−</button><b>${sgn(mv, Math.abs(mv - Math.round(mv)) > 0.05 ? 1 : 0)}</b><button type="button" data-l="${n.label}" data-d="25" aria-label="Hike 25bp at ${n.label}">+</button>`;
  }).join("");
}
function lab() {
  const m = mkt("now"), mids = scnMids(scn), mm = m.path.map((n) => n.mid);
  const s = VW.scenarios.find((x) => x.id === scn);
  $("#lab-story").textContent = scn === "exp" ? `Probability-weighted house view: ${VW.scenarios.map((x) => `${x.name} ${Math.round(x.prob * 100)}%`).join(", ")}. This is the path we compare with the market.`
    : scn === "mkt" ? "The market-implied path from the bootstrap, as a reference: repricing is zero by construction."
    : scn === "rule" ? (() => { const st = (pi, u) => rule.rstar + pi + 0.5 * (pi - 2) + 2 * (rule.ustar - u); return `A mechanical benchmark: where an inertial Taylor rule takes the funds rate on your inputs. Unsmoothed, the rule says ${f(st(rule.pce0, rule.uNow), 2)}% today and ${f(st(rule.pceEnd, rule.uEnd), 2)}% in two years; inertia sets how fast the Fed closes the gap.`; })()
    : scn === "custom" ? "Your path. Far quarterly nodes hold the last meeting's level." : s?.story || "";
  $("#lab-rule").hidden = scn !== "rule";
  labMoves();
  const n = m.path.filter((x) => x.d < "2031-01-01").length, labs = m.path.slice(0, n).map((x) => x.label);
  chart("c-lab", { type: "line", data: { labels: ["Now", ...labs], datasets: [
    { label: "Market", data: [m.mid0, ...mm.slice(0, n)], borderColor: C.ink, stepped: "before", borderWidth: 2 },
    { label: { exp: "House, probability-weighted", mkt: "Market", rule: "Policy rule", custom: "Custom" }[scn] || s?.name, data: [m.mid0, ...mids.slice(0, n)], borderColor: C.red, stepped: "before", borderWidth: 2.4 },
    ...(scn === "exp" ? VW.scenarios.map((x, j) => ({ label: `${x.name} ${Math.round(x.prob * 100)}%`, data: [m.mid0, ...scnMids(x.id).slice(0, n)], borderColor: [C.gold, C.blue, C.green][j], borderDash: [4, 3], borderWidth: 1.2, stepped: "before" })) : []),
  ] }, options: { scales: { y: { ticks: { callback: (v) => v.toFixed(2) + "%" } } }, plugins: { tooltip: { callbacks: { label: (x) => ` ${x.dataset.label}: ${f(x.raw, 3)}%` } } } } });
  const fomcIdx = m.path.map((x, k) => (x.kind === "fomc" ? k : -1)).filter((k) => k >= 0).slice(0, 10);
  const pk = (arr) => fomcIdx.reduce((a, k) => (arr[k] > arr[a] ? k : a), fomcIdx[0]);
  const at = (arr, lbl) => { const k = m.path.findIndex((x) => x.label === lbl); return k < 0 ? null : arr[k]; };
  const ps = pk(mids), pm = pk(mm);
  $("#lab-kpi").innerHTML = [
    ["Peak, this path", `${f(mids[ps], 2)}%`, m.path[ps].label],
    ["Peak, market", `${f(mm[pm], 2)}%`, m.path[pm].label],
    ["End-2027 vs market", sgn((at(mids, "Nov 27") - at(mm, "Nov 27")) * 100, 0) + "bp", `${f(at(mids, "Nov 27"), 2)}% vs ${f(at(mm, "Nov 27"), 2)}%`],
    ["End-2028 vs market", sgn((at(mids, "Dec 28") - at(mm, "Dec 28")) * 100, 0) + "bp", `${f(at(mids, "Dec 28"), 2)}% vs ${f(at(mm, "Dec 28"), 2)}%`],
  ].map(([a, b, c]) => `<div>${esc(a)}<b>${esc(b)}</b>${esc(c)}</div>`).join("");
  $("#lab-sum").textContent = `${m.path.length} nodes · market as of ${fmtD(AS, false)}`;
  // repricing
  const val = RM.valueStrip(D, m, mids);
  const sr3 = val.filter((v) => v.type === "SR3" && v.start < "2031-01-01");
  chart("c-fv", { type: "bar", data: { labels: sr3.map((v) => v.s.slice(3)), datasets: [{ label: unit === "bp" ? "Fair value − market, price bp (+ = futures should rise)" : "P&L per long contract, $", data: sr3.map((v) => (unit === "bp" ? v.dPx * 100 : v.pnl)), backgroundColor: sr3.map((v) => (v.dPx >= 0 ? C.blue : C.red)) }] },
    options: { scales: { y: { ticks: { callback: (v) => (unit === "bp" ? v + "bp" : "$" + v) } } }, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (x) => { const v = sr3[x.dataIndex]; return ` fair ${f(v.fair, 3)} vs ${f(v.mkt, 3)}: ${sgn(v.dPx * 100, 1)}bp, ${money(v.pnl)}`; } } } } } });
  // best calendar spread within the first 12 quarterlies (liquid)
  const liq = sr3.slice(0, 10); let best = null; // through Z28: liquid, little term premium
  for (let i = 0; i < liq.length; i++) for (let j = i + 1; j < liq.length; j++) { const e = (liq[i].dPx - liq[j].dPx) * 100; if (!best || Math.abs(e) > Math.abs(best.e)) best = { a: liq[i], b: liq[j], e }; }
  const ch = [...sr3.slice(0, 12)].sort((a, b) => b.dPx - a.dPx);
  if (scn === "mkt") $("#lab-verdict").textContent = "On the market's own path every contract is at fair value, so there is nothing to trade.";
  else {
    const buy = best.e > 0 ? best.a : best.b, sell = best.e > 0 ? best.b : best.a;
    $("#lab-verdict").innerHTML = `On this path the strip is cheapest at <b>${ch[0].s}</b> (${sgn(ch[0].dPx * 100, 1)}bp, ${money(ch[0].pnl)} a contract) and richest at <b>${ch.at(-1).s}</b> (${sgn(ch.at(-1).dPx * 100, 1)}bp). The largest calendar dislocation in the first two years (U26 to Z28) is <b>buy ${buy.s.slice(3)} / sell ${sell.s.slice(3)}</b>: ${f(Math.abs(best.e), 1)}bp, ${money(Math.abs(best.e) * 25)} per spread if the path is realised.`;
  }
  $("#t-fv thead").innerHTML = `<tr><th>Contract</th><th class="r">Market</th><th class="r">Market rate %</th><th class="r">Fair value</th><th class="r">Fair rate %</th><th class="r">Fair − market, bp</th><th class="r">P&amp;L per long</th><th>Read</th></tr>`;
  $("#t-fv tbody").innerHTML = val.filter((v) => v.start < "2030-01-01").map((v) => {
    const e = v.dPx * 100, rd = Math.abs(e) < 3 ? "fair" : e > 0 ? (e > 10 ? "cheap: buy" : "slightly cheap") : (e < -10 ? "rich: sell" : "slightly rich");
    return `<tr><td class="c">${v.s}</td><td class="r num">${f(v.mkt, 3)}</td><td class="r num">${f(100 - v.mkt, 3)}</td><td class="r num">${f(v.fair, 3)}</td><td class="r num">${f(100 - v.fair, 3)}</td><td class="r num ${e > 0 ? "pos" : e < 0 ? "neg" : ""}">${sgn(e, 1)}</td><td class="r num">${money(v.pnl)}</td><td class="mut">${rd}</td></tr>`;
  }).join("");
}
function labInit() {
  const keys = ["exp", ...VW.scenarios.map((s) => s.id), "mkt", "rule", "custom"];
  const labels = { exp: "House (weighted)", mkt: "Market", rule: "Policy rule", custom: "Custom", ...Object.fromEntries(VW.scenarios.map((s) => [s.id, `${s.name} ${Math.round(s.prob * 100)}%`])) };
  const setScn = (k) => { scn = k; lab(); };
  seg($("#lab-scn"), keys, scn, setScn, labels);
  $("#lab-mv").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const m = mkt("now"), mids = scnMids(scn);
    if (scn !== "custom") { // seed custom from the current path, rounded to 25bp
      moves = {}; let prev = m.mid0, acc = m.mid0;
      m.path.forEach((n, k) => { if (n.kind !== "fomc") return; const target = m.mid0 + Math.round((mids[k] - m.mid0) / 0.25) * 0.25; moves[n.label] = Math.round((target - acc) * 100); acc = target; prev = mids[k]; });
      scn = "custom"; $("#lab-scn").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x.dataset.k === "custom"));
    }
    moves[b.dataset.l] = (moves[b.dataset.l] || 0) + +b.dataset.d;
    lab();
  };
  const SL = [["pce0", "Core PCE now, %", 1.5, 5, 0.1], ["pceEnd", "Core PCE in 2 years, %", 1.5, 4.5, 0.1], ["uNow", "Unemployment now, %", 3, 6, 0.1], ["uEnd", "Unemployment in 2 years, %", 3, 7, 0.1], ["ustar", "Natural unemployment u*, %", 3.5, 5, 0.1], ["rstar", "Neutral real rate r*, %", 0, 2.5, 0.25], ["rho", "Inertia per quarter", 0, 0.95, 0.05]];
  $("#lab-sl").innerHTML = SL.map(([k, l, a, b, s]) => `<label class="sl"><span>${l}</span><output id="o-${k}">${rule[k]}</output><input type="range" min="${a}" max="${b}" step="${s}" value="${rule[k]}" data-k="${k}" aria-label="${l}"></label>`).join("");
  $("#lab-sl").oninput = (e) => { const k = e.target.dataset.k; if (!k) return; rule[k] = +e.target.value; $("#o-" + k).textContent = e.target.value; lab(); };
  seg($("#lab-unit"), ["bp", "$"], "bp", (k) => { unit = k; lab(); }, { bp: "Price bp", $: "$ per contract" });
  lab();
}

// ---------------------------------------------------------------- spreads
const SPREADS = (() => {
  const q = (c) => "SR3" + c;
  const L = [];
  const cal = (a, b, g) => L.push({ id: `${a}/${b}`, g, legs: [[q(a), 1], [q(b), -1]], kind: "spread" });
  ["Z26/H27", "H27/M27", "M27/U27", "U27/Z27"].forEach((s) => cal(...s.split("/"), "3-month calendar"));
  ["Z26/Z27", "H27/H28", "M27/M28", "U27/U28", "Z27/Z28", "Z28/Z29", "Z29/Z30"].forEach((s) => cal(...s.split("/"), "1-year calendar"));
  L.push({ id: "Z26/Z27/Z28", g: "Butterfly", legs: [[q("Z26"), 1], [q("Z27"), -2], [q("Z28"), 1]], kind: "fly" });
  L.push({ id: "M27/Z27/M28", g: "Butterfly", legs: [[q("M27"), 1], [q("Z27"), -2], [q("M28"), 1]], kind: "fly" });
  L.push({ id: "H27/H28/H29", g: "Butterfly", legs: [[q("H27"), 1], [q("H28"), -2], [q("H29"), 1]], kind: "fly" });
  const pack = (n, cs) => L.push({ id: n, g: "Pack (avg rate)", legs: cs.map((c) => [q(c), 0.25]), kind: "pack" });
  pack("Whites", ["Z26", "H27", "M27", "U27"]); pack("Reds", ["Z27", "H28", "M28", "U28"]); pack("Greens", ["Z28", "H29", "M29", "U29"]); pack("Blues", ["Z29", "H30", "M30", "U30"]);
  L.push({ id: "Reds − Whites", g: "Pack spread (rate)", legs: ["Z27", "H28", "M28", "U28"].map((c) => [q(c), 0.25]).concat(["Z26", "H27", "M27", "U27"].map((c) => [q(c), -0.25])), kind: "packsp" });
  L.push({ id: "Greens − Reds", g: "Pack spread (rate)", legs: ["Z28", "H29", "M29", "U29"].map((c) => [q(c), 0.25]).concat(["Z27", "H28", "M28", "U28"].map((c) => [q(c), -0.25])), kind: "packsp" });
  return L;
})();
// level of a spread on date d: spreads/flies in price bp, packs as rate %, pack spreads as rate bp
function spAt(sp, d) {
  let v = 0;
  for (const [s, w] of sp.legs) { const p = px(s, d); if (p == null || H(s).d[0] > d) return null; v += w * p; }
  if (sp.kind === "pack") return 100 - v / 1; // weights sum to 1
  if (sp.kind === "packsp") return -v * 100; // rate bp
  return v * 100;
}
const spSeries = (sp) => { const d = TD.filter((x) => spAt(sp, x) != null); return { d, v: d.map((x) => spAt(sp, x)) }; };
function spreads() {
  const d3 = back("3M");
  $("#t-spreads thead").innerHTML = `<tr><th>Spread</th><th>Type</th><th class="r">Level</th><th class="r">DTD</th><th class="r">WTD</th><th class="r">MTD</th><th class="r">3M low</th><th class="r">3M high</th><th class="r">z (3M)</th><th>Read</th></tr>`;
  $("#t-spreads tbody").innerHTML = SPREADS.map((sp, i) => {
    const s = spSeries(sp), now = spAt(sp, AS);
    const dd = (k) => { const b = back(k), x = b ? spAt(sp, b) : null; return now == null || x == null ? null : (sp.kind === "pack" ? (now - x) * 100 : now - x); };
    const w3 = s.v.filter((_, j) => s.d[j] >= d3), mu = w3.reduce((a, b) => a + b, 0) / (w3.length || 1), sd = Math.sqrt(w3.reduce((a, b) => a + (b - mu) ** 2, 0) / Math.max(1, w3.length - 1));
    const z = sd > 0 ? (now - mu) / sd : null;
    const unitTxt = sp.kind === "pack" ? "%" : "bp";
    const fmt = (x) => (x == null ? "–" : sp.kind === "pack" ? f(x, 3) + "%" : sgn(x, 1));
    let read = "";
    if (sp.kind === "spread") read = now > 0 ? "back contract priced at higher rates" : now < 0 ? "back contract priced at lower rates" : "flat";
    if (sp.kind === "fly") read = now > 0 ? "hump: middle rate above the wings" : "dip: middle rate below the wings";
    if (sp.kind === "pack") read = `${sgn((now - mkt("now").mid0 - mkt("now").spread) * 100, 0)}bp vs spot SOFR`;
    if (sp.kind === "packsp") read = now > 0 ? "curve slopes up between the packs" : "curve slopes down (cuts priced after the hikes)";
    const dcls = (x) => (sp.kind === "pack" || sp.kind === "packsp" ? yc(x) : pc(x));
    return `<tr data-i="${i}" style="cursor:pointer"><td class="c">${sp.id}</td><td class="mut">${sp.g}</td><td class="r num">${fmt(now)}</td>
      ${["1D", "WTD", "MTD"].map((k) => { const x = dd(k); return `<td class="r num ${dcls(x)}">${x == null ? "–" : sgn(x, 1) + (sp.kind === "pack" ? "bp" : "")}</td>`; }).join("")}
      <td class="r num">${fmt(Math.min(...w3))}</td><td class="r num">${fmt(Math.max(...w3))}</td><td class="r num">${z == null ? "–" : sgn(z, 1)}</td><td class="mut">${read}</td></tr>`;
  }).join("");
}

// ---------------------------------------------------------------- history
let hRange = "6M";
const RANGES = { "1M": 22, "3M": 66, "6M": 130, "1Y": 260, All: 1e9 };
function histOpts() {
  const o = (v, t) => `<option value="${v}">${t}</option>`;
  const groups = [["SR3", "3M SOFR (SR3)"], ["SR1", "1M SOFR (SR1)"], ["ZQ", "Fed funds (ZQ)"]].map(([t, n]) => `<optgroup label="${n}">${D.contracts.filter((c) => c.type === t && H(c.s)?.d?.length > 5).map((c) => o(c.s, c.s)).join("")}</optgroup>`).join("");
  const sp = `<optgroup label="Spreads, flies and packs">${SPREADS.map((s, i) => o("sp" + i, s.id + " · " + s.g)).join("")}</optgroup>`;
  $("#hist-a").innerHTML = groups + sp; $("#hist-b").innerHTML = o("", "None") + groups + sp;
  $("#hist-a").value = "SR3Z27";
}
function serOf(k, mode) {
  if (!k) return null;
  if (k.startsWith("sp")) { const sp = SPREADS[+k.slice(2)]; const s = spSeries(sp); return { ...s, name: sp.id, unit: sp.kind === "pack" ? "%" : "bp" }; }
  const h = H(k); if (!h) return null;
  return { d: h.d, v: h.p.map((p) => (mode === "px" ? p : 100 - p)), name: k, unit: mode === "px" ? "" : "%" };
}
function hist() {
  const mode = $("#hist-mode").value, A = serOf($("#hist-a").value, mode), B = serOf($("#hist-b").value, mode);
  if (!A) return;
  const n = RANGES[hRange], days = [...new Set([...A.d.slice(-n), ...(B ? B.d.filter((d) => d >= A.d.slice(-n)[0]) : [])])].sort();
  const mapA = new Map(A.d.map((d, i) => [d, A.v[i]])), mapB = B ? new Map(B.d.map((d, i) => [d, B.v[i]])) : null;
  const a = days.map((d) => mapA.get(d) ?? null);
  const ds = [{ label: A.name, data: a, borderColor: C.red, borderWidth: 2, yAxisID: "y" }];
  if ($("#hist-ov").value === "bb") { // 20-day average and 2 sd bands on the full series, then cut to range
    const ma = [], up = [], lo = [];
    A.v.forEach((_, i) => { if (i < 19) { ma.push(null); up.push(null); lo.push(null); return; } const w = A.v.slice(i - 19, i + 1), m = w.reduce((x, y) => x + y, 0) / 20, s = Math.sqrt(w.reduce((x, y) => x + (y - m) ** 2, 0) / 19); ma.push(m); up.push(m + 2 * s); lo.push(m - 2 * s); });
    const mm = new Map(A.d.map((d, i) => [d, [ma[i], up[i], lo[i]]]));
    ds.push({ label: "20-day average", data: days.map((d) => mm.get(d)?.[0] ?? null), borderColor: C.ink, borderWidth: 1.2, borderDash: [4, 3], yAxisID: "y" });
    ds.push({ label: "±2 sd", data: days.map((d) => mm.get(d)?.[1] ?? null), borderColor: alpha(C.mute, 0.6), borderWidth: 1, yAxisID: "y", fill: "+1", backgroundColor: alpha(C.mute, 0.08) });
    ds.push({ label: "−2 sd", data: days.map((d) => mm.get(d)?.[2] ?? null), borderColor: alpha(C.mute, 0.6), borderWidth: 1, yAxisID: "y" });
  }
  if (B) ds.push({ label: B.name + " (right axis)", data: days.map((d) => mapB.get(d) ?? null), borderColor: C.blue, borderWidth: 1.8, yAxisID: "y1" });
  chart("c-hist", { type: "line", data: { labels: days.map((d) => fmtD(d, hRange === "1Y" || hRange === "All")), datasets: ds },
    options: { plugins: { legend: { labels: { filter: (i) => i.text !== "−2 sd" } } }, scales: { y: { position: "left" }, y1: { display: !!B, position: "right", grid: { drawOnChartArea: false }, ticks: { color: C.mute } } } } });
  const last = A.v.at(-1), first = a.find((x) => x != null);
  $("#hist-title").innerHTML = `<b>${esc(A.name)}</b> ${A.unit === "%" ? "implied rate" : A.unit === "bp" ? "spread, bp" : "price"}`;
  const ch = last - first;
  $("#hist-foot").textContent = `Over the range: ${A.unit === "%" ? sgn(ch * 100, 1) + "bp" : A.unit === "bp" ? sgn(ch, 1) + "bp" : sgn(ch, 3)} · high ${f(Math.max(...a.filter((x) => x != null)), 3)} · low ${f(Math.min(...a.filter((x) => x != null)), 3)}. Closes are the last trade of each CME session.`;
}
function histInit() {
  histOpts();
  seg($("#hist-range"), Object.keys(RANGES), hRange, (k) => { hRange = k; hist(); });
  ["#hist-a", "#hist-b", "#hist-mode", "#hist-ov"].forEach((s) => ($(s).onchange = hist));
  $("#t-strip tbody").onclick = (e) => { const r = e.target.closest("tr[data-s]"); if (!r) return; $("#hist-a").value = r.dataset.s; hist(); $("#history").scrollIntoView(); };
  $("#t-spreads tbody").onclick = (e) => { const r = e.target.closest("tr[data-i]"); if (!r) return; $("#hist-a").value = "sp" + r.dataset.i; hist(); $("#history").scrollIntoView(); };
  hist();
}

// ---------------------------------------------------------------- boot
function renderAll() { palette(); recap(); curve(); path(); drift(); lab(); hist(); }
Promise.all([get("sofr.json"), get("views.json"), get("commentary.json")]).then(([d, v, c]) => {
  if (!d) { $("#recap-when").textContent = "Data not available yet."; return; }
  D = d; VW = v || { scenarios: [] }; CM = c; TD = RM.tradeDates(D); AS = TD.at(-1);
  try { FF = RM.marketPath(D, AS, { src: "FF" }); } catch (e) { FF = null; }
  palette();
  seg($("#strip-set"), ["SR3", "SR1", "ZQ", "All"], stripSet, (k) => { stripSet = k; strip(); }, { SR3: "3M SOFR (SR3)", SR1: "1M SOFR (SR1)", ZQ: "Fed funds (ZQ)", All: "All" });
  seg($("#curve-set"), ["SR3", "SR1", "ZQ"], curveSet, (k) => { curveSet = k; curve(); }, { SR3: "SR3", SR1: "SR1", ZQ: "ZQ" });
  seg($("#curve-cmp"), Object.keys(CMP), curveCmp, (k) => { curveCmp = k; curve(); });
  seg($("#path-cmp"), Object.keys(CMP), pathCmp, (k) => { pathCmp = k; path(); });
  seg($("#drift-range"), Object.keys(DR), dRange, (k) => { dRange = k; drift(); });
  seg($("#fq-set"), ["SR3", "SR1"], fqSet, (k) => { fqSet = k; fq(); }, { SR3: "3M SOFR", SR1: "1M SOFR" });
  recap(); strip(); curve(); path(); drift(); labInit(); spreads(); histInit(); fq(); strength();
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", renderAll);
});
})();
