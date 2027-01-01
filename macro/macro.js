/* Macro tab: commentary, market board, candlestick chart with MA/SAR/MACD/RSI, spreads */
(() => {
const TA = window.MacroTA;
const V = "?v=" + Math.floor(Date.now() / 6e5);
const get = (f) => fetch("data/" + f + V).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const $ = (s) => document.querySelector(s);
const ord = (n) => n + ([, 'st', 'nd', 'rd'][(n % 100 >> 3 ^ 1) && n % 10] || 'th');
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const f = (x, d = 2) => (x == null || !isFinite(x) ? "–" : (+x).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }));
const sgn = (x, d = 1) => (x == null || !isFinite(x) ? "–" : (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(d));
const fmtD = (s, y = true) => (s ? new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(y ? { year: "numeric" } : {}), timeZone: "UTC" }) : "–");
const col = (v) => { const e = document.createElement("i"); e.style.color = `var(${v})`; document.body.appendChild(e); const c = getComputedStyle(e).color; e.remove(); return c; };
const alpha = (c, a) => c.replace(/^rgb\(/, "rgba(").replace(/\)$/, `, ${a})`);
const seg = (el, keys, def, cb) => { el.innerHTML = keys.map((k) => `<button type="button" data-k="${k}" aria-pressed="${k === def}">${k}</button>`).join(""); el.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; el.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); cb(b.dataset.k); }; };

let D, CM, IT = {}, C = {};
const GROUPS = [["cmd", "Commodities"], ["us", "US Treasuries"], ["de", "German Bunds"], ["fr", "French OATs"], ["jp", "Japanese JGBs"]];
const isY = (x) => x.unit === "%";
// value at or before date d
const at = (h, d) => { let i = h.d.length - 1; while (i >= 0 && h.d[i] > d) i--; return i >= 0 ? h.c[i] : null; };
const lastFri = (d) => { const t = new Date(d + "T12:00:00Z"), wd = t.getUTCDay(), back = ((wd + 2) % 7) || 7; return new Date(t - back * 864e5).toISOString().slice(0, 10); };
const prevMonthEnd = (d) => d.slice(0, 7) + "-00";
function chg(x, base) { // yields bp, others %
  const h = x.hist, last = h.c.at(-1); if (base == null || last == null) return null;
  return isY(x) ? (last - base) * 100 : (last / base - 1) * 100;
}
function changes(x) {
  const h = x.hist, d = h.d.at(-1);
  return { d1: chg(x, h.c.at(-2)), wtd: chg(x, at(h, lastFri(d))), mtd: chg(x, at(h, prevMonthEnd(d))), ytd: chg(x, at(h, (+d.slice(0, 4) - 1) + "-12-31")) };
}
const unitTxt = (x) => (isY(x) ? "bp" : "%");
const cls = (x, v) => (v == null || Math.abs(v) < 1e-9 ? "" : v > 0 ? "pos" : "neg");

// spreads and ratios built from closes
const SPREADS = [
  ["fr10y-de10y", "OAT − Bund 10Y", "fr10y", "de10y", "bp", "French risk premium"],
  ["fr2y-de2y", "OAT − Bund 2Y", "fr2y", "de2y", "bp", "Front-end French premium"],
  ["us10y-de10y", "US − Bund 10Y", "us10y", "de10y", "bp", "Transatlantic gap"],
  ["us10y-jp10y", "US − JGB 10Y", "us10y", "jp10y", "bp", "Dollar-yen carry anchor"],
  ["us2s10s", "US 2s10s", "us10y", "us2y", "bp", "Curve slope"],
  ["us2s30s", "US 2s30s", "us30y", "us2y", "bp", "Curve slope"],
  ["us5s10s", "US 5s10s", "us10y", "us5y", "bp", "Belly slope"],
  ["us5s30s", "US 5s30s", "us30y", "us5y", "bp", "Long-end slope"],
  ["us10s30s", "US 10s30s", "us30y", "us10y", "bp", "Term-premium slope"],
  ["de2s10s", "Bund 2s10s", "de10y", "de2y", "bp", "Curve slope"],
  ["fr2s10s", "OAT 2s10s", "fr10y", "fr2y", "bp", "Curve slope"],
  ["jp2s10s", "JGB 2s10s", "jp10y", "jp2y", "bp", "Curve slope"],
  ["brent-wti", "Brent − WTI", "brent", "wti", "$", "Seaborne supply premium"],
  ["gold/silver", "Gold / silver ratio", "gold", "silver", "x", "Fear vs industrial demand"],
];
function spreadSeries(s) {
  const [k, name, a, b, u] = s; if (!IT[a] || !IT[b]) return null; const A = IT[a].hist, B = IT[b].hist, mb = new Map(B.d.map((d, i) => [d, B.c[i]]));
  const d = [], c = [];
  A.d.forEach((x, i) => { const y = mb.get(x); if (y == null) return; d.push(x); c.push(u === "bp" ? (A.c[i] - y) * 100 : u === "x" ? A.c[i] / y : A.c[i] - y); });
  return { k, name, unit: u, dp: u === "x" ? 1 : u === "$" ? 2 : 1, hist: { d, o: c, h: c, l: c, c }, line: true };
}

// ---------------------------------------------------------------- commentary
function recap() {
  const r = (k) => IT[k], last = (k) => r(k).hist.c.at(-1);
  const sp = SPREADS.map(spreadSeries), oat = sp[0];
  // the boxes use the latest quotes, as the live panel does: the daily history can lag the newest session
  const L = (k) => { const m = MV[k]; return m ? m : { px: last(k), d: changes(r(k)).d1 }; };
  const figs = [
    ["Brent / WTI", `$${f(L("brent").px)} / $${f(L("wti").px)}`, `${sgn(L("brent").d, 1)}% / ${sgn(L("wti").d, 1)}% day`],
    ["Gold", `$${f(L("gold").px, 0)}`, `${sgn(L("gold").d, 1)}% day`],
    ["US 10Y / Bund 10Y", `${f(L("us10y").px, 2)}% / ${f(L("de10y").px, 2)}%`, `${sgn(L("us10y").d, 1)} / ${sgn(L("de10y").d, 1)}bp day`],
    ["OAT − Bund 10Y", `${f(oat.hist.c.at(-1), 0)}bp`, `${sgn(oat.hist.c.at(-1) - at(oat.hist, lastFri(oat.hist.d.at(-1))), 0)}bp week`],
  ];
  $("#recap-figs").innerHTML = figs.map(([a, b, c]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b><span>${esc(c)}</span></div>`).join("");
  const asof = D.items.map((x) => x.hist.d.at(-1)).sort().at(-1), ts = new Date(D.updated);
  $("#data-when").innerHTML = `Closes as of <b>${fmtD(asof)}</b>, refreshed ${ts.toLocaleString("en-GB", { timeZone: "Asia/Singapore", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} SGT.`;
  if (!CM) { $("#recap-when").textContent = "Commentary not available."; return; }
  $("#recap-when").innerHTML = `<b>${esc(CM.session)}</b>, written ${esc(CM.written)}`;
  Desk.headline($("#recap-head"), $("#recap-sub"), CM.headline);
  Desk.columns($("#recap-body"), CM.sections || [], (s) => `${s.h ? `<h3>${esc(s.h)}</h3>` : ""}${(s.p || []).map((x) => `<p>${x}</p>`).join("")}${s.list ? `<ul>${s.list.map((x) => `<li>${x}</li>`).join("")}</ul>` : ""}`);
}

// ---------------------------------------------------------------- board
function signals(x, r) {
  const y = isY(x), up = (b) => (y ? !b : b); // bullish for the price; for yields, falling yield
  const s = [
    ["50d", up(r.last > r.sma50)], ["200d", r.sma200 == null ? null : up(r.last > r.sma200)],
    ["MACD", up(r.macdUp)], ["SAR", up(r.sarUp)], ["RSI", up(r.rsi > 50)],
  ].filter((z) => z[1] != null);
  return { s, n: s.filter((z) => z[1]).length, of: s.length };
}
function board() {
  $("#t-board thead").innerHTML = `<tr><th>Instrument</th><th class="r">Last</th><th class="r">1D</th><th class="r">WTD</th><th class="r">MTD</th><th class="r">YTD</th><th>52-week range</th><th class="r">RSI</th><th>Signals (bull for the price)</th></tr>`;
  let html = "";
  for (const [g, gn] of GROUPS) {
    html += `<tr class="grp"><td colspan="9">${gn}</td></tr>`;
    for (const x of D.items.filter((z) => z.grp === g)) {
      const r = TA.read(x), c = changes(x), sg = signals(x, r), u = unitTxt(x);
      const pos = Math.max(0, Math.min(100, (r.last - r.lo52) / (r.hi52 - r.lo52) * 100));
      const lastTxt = isY(x) ? f(r.last, 3) + "%" : (x.k === "silver" ? "$" + f(r.last, 2) : "$" + f(r.last, x.dp > 1 ? 2 : 1));
      html += `<tr data-k="${x.k}"><td class="c"><b>${esc(x.name)}</b> <span class="mut" style="font-size:12.5px">${fmtD(x.hist.d.at(-1), false)}</span></td><td class="r num">${lastTxt}</td>
        ${["d1", "wtd", "mtd", "ytd"].map((k) => `<td class="r num ${cls(x, c[k])}">${c[k] == null ? "–" : sgn(c[k], 1) + u}</td>`).join("")}
        <td><span class="rng" title="${f(r.lo52, isY(x) ? 3 : 2)} – ${f(r.hi52, isY(x) ? 3 : 2)}"><i style="left:calc(${pos}% - 1px)"></i></span> <span class="mut" style="font-size:12.5px">${ord(Math.round(r.pct52))} pct</span></td>
        <td class="r num">${f(r.rsi, 0)}</td>
        <td><b class="num">${sg.n}/${sg.of}</b> ${sg.s.map(([n, b]) => `<span class="sig ${b ? "b" : "s"}">${n}</span>`).join("")}</td></tr>`;
    }
  }
  $("#t-board tbody").innerHTML = html;
  $("#board-cap").textContent = "Blue = bullish for the price (for bonds, yields falling), red = bearish. The marker on the range bar is today's level within the 52-week low–high; percentile is the share of the past year's closes at or below today.";
  $("#t-board tbody").onclick = (e) => { const t = e.target.closest("tr[data-k]"); if (t) { pick(t.dataset.k); $("#chart").scrollIntoView(); } };
}

// ---------------------------------------------------------------- spreads table
function spreads() {
  $("#t-spr thead").innerHTML = `<tr><th>Spread or ratio</th><th>What it tells you</th><th class="r">Level</th><th class="r">1D</th><th class="r">WTD</th><th class="r">MTD</th><th class="r">1Y low</th><th class="r">1Y high</th><th class="r">z (1Y)</th></tr>`;
  $("#t-spr tbody").innerHTML = SPREADS.map((s) => {
    const x = spreadSeries(s); if (!x) return ""; const h = x.hist, c = h.c, n = c.length - 1, d = h.d[n];
    const fmt = (v) => (v == null ? "–" : s[4] === "x" ? f(v, 1) + "x" : s[4] === "$" ? (v < 0 ? "−$" : "$") + f(Math.abs(v), 2) : f(v, 1) + "bp");
    const dd = (b) => (b == null ? null : c[n] - b);
    const yr = c.slice(-252), mu = yr.reduce((a, b) => a + b, 0) / yr.length, sd = Math.sqrt(yr.reduce((a, b) => a + (b - mu) ** 2, 0) / (yr.length - 1));
    const ch = (v) => `<td class="r num">${v == null ? "–" : sgn(v, s[4] === "x" ? 2 : 1)}</td>`;
    return `<tr data-k="sp:${s[0]}"><td class="c"><b>${s[1]}</b></td><td class="mut">${s[5]}</td><td class="r num">${fmt(c[n])}</td>${ch(dd(c[n - 1]))}${ch(dd(at(h, lastFri(d))))}${ch(dd(at(h, prevMonthEnd(d))))}<td class="r num">${fmt(Math.min(...yr))}</td><td class="r num">${fmt(Math.max(...yr))}</td><td class="r num">${sgn((c[n] - mu) / sd, 1)}</td></tr>`;
  }).join("");
  $("#t-spr tbody").onclick = (e) => { const t = e.target.closest("tr[data-k]"); if (t) { pick(t.dataset.k); $("#chart").scrollIntoView(); } };
}

// ---------------------------------------------------------------- chart
const LW_SRC = "https://cdn.jsdelivr.net/npm/lightweight-charts@4.1.3/dist/lightweight-charts.standalone.production.js";
let LW = null, charts = [], cur = null, range = "6M";
const RANGES = { "1M": 22, "3M": 66, "6M": 130, "1Y": 252, "2Y": 9999 };
const ensureLW = () => new Promise((res, rej) => { if (window.LightweightCharts) return res(window.LightweightCharts); const s = document.createElement("script"); s.src = LW_SRC; s.onload = () => res(window.LightweightCharts); s.onerror = rej; document.head.appendChild(s); });
const series = (k) => (k.startsWith("sp:") ? (SPREADS.find((s) => s[0] === k.slice(3)) ? spreadSeries(SPREADS.find((s) => s[0] === k.slice(3))) : null) : IT[k]);
function pick(k) {
  cur = k; if (STRAT && STRAT.k !== k) { STRAT = null; $("#st-sel").value = ""; } $("#ch-sel").value = k;
  document.querySelectorAll("#t-board tr[data-k], #t-spr tr[data-k]").forEach((t) => t.classList.toggle("on", t.dataset.k === k));
  draw(); techRead(); fundRead(); stratBox();
}
async function draw() {
  try { LW = await ensureLW(); } catch (e) { $("#ch-main").textContent = "Chart library could not load."; return; }
  charts.forEach((c) => c.remove()); charts = [];
  const x = series(cur), h = x.hist, n = h.d.length;
  const y = x.unit === "%" || x.unit === "bp", dp = x.unit === "%" ? 3 : x.unit === "bp" ? 1 : x.k === "silver" ? 3 : x.unit === "x" ? 2 : 2;
  $("#chart-h").textContent = `${x.name}${x.line ? "" : x.unit === "%" ? " yield" : ""}`;
  const t = (d) => d; // business-day strings
  const base = { layout: { background: { color: "transparent" }, textColor: C.mute, fontFamily: "Archivo, Helvetica, Arial, sans-serif", fontSize: 12 }, grid: { vertLines: { color: alpha(C.rule, 0.6) }, horzLines: { color: alpha(C.rule, 0.6) } }, rightPriceScale: { borderColor: C.rule, minimumWidth: 78 }, timeScale: { borderColor: C.rule, rightOffset: 3 }, crosshair: { mode: 0 }, localization: { priceFormatter: (p) => p.toFixed(dp) } };
  const main = LW.createChart($("#ch-main"), { ...base, timeScale: { ...base.timeScale, visible: false }, autoSize: true });
  const up = C.blue, dn = C.red; // for yields, colors stay price-of-yield (up candle = yield up)
  const ps = x.line
    ? main.addLineSeries({ color: C.ink, lineWidth: 2, priceLineVisible: false })
    : main.addCandlestickSeries({ upColor: up, downColor: dn, borderUpColor: up, borderDownColor: dn, wickUpColor: up, wickDownColor: dn, priceLineVisible: true });
  ps.setData(x.line ? h.d.map((d, i) => ({ time: t(d), value: h.c[i] })) : h.d.map((d, i) => ({ time: t(d), open: h.o[i], high: h.h[i], low: h.l[i], close: h.c[i] })));
  const ma = (len, color) => { const s = TA.sma(h.c, len); const l = main.addLineSeries({ color, lineWidth: 1.2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }); l.setData(h.d.map((d, i) => (s[i] == null ? { time: t(d) } : { time: t(d), value: s[i] }))); return s; };
  const s20 = ma(20, C.gold), s50 = ma(50, C.green), s200 = ma(200, C.ink);
  const p = TA.psar(h.h, h.l), sar = main.addLineSeries({ color: C.violet, lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 1.6, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
  sar.setData(h.d.map((d, i) => (p.sar[i] == null || i < 2 ? { time: t(d) } : { time: t(d), value: p.sar[i] })));
  if (STRAT && STRAT.k === cur) { const vs = STRAT.lines.map((l) => l.v), g = main.addLineSeries({ lineVisible: false, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }); g.setData([{ time: h.d[0], value: Math.min(...vs) }, { time: h.d[n - 1], value: Math.max(...vs) }]); } if (STRAT && STRAT.k === cur) STRAT.lines.forEach((l) => ps.createPriceLine({ price: l.v, color: C[l.c] || l.c, lineWidth: l.w || 2, lineStyle: l.s ?? 2, axisLabelVisible: true, title: l.t }));
  charts.push(main);
  const m = TA.macd(h.c), mc = LW.createChart($("#ch-macd"), { ...base, timeScale: { ...base.timeScale, visible: false }, autoSize: true, localization: { priceFormatter: (v) => v.toFixed(y ? 3 : 2) } });
  const hs = mc.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false });
  hs.setData(h.d.map((d, i) => (m.hist[i] == null ? { time: t(d) } : { time: t(d), value: m.hist[i], color: m.hist[i] >= 0 ? alpha(C.blue, 0.55) : alpha(C.red, 0.55) })));
  const ml = mc.addLineSeries({ color: C.ink, lineWidth: 1.4, priceLineVisible: false, lastValueVisible: false }), sl = mc.addLineSeries({ color: C.red, lineWidth: 1.2, priceLineVisible: false, lastValueVisible: false });
  ml.setData(h.d.map((d, i) => (m.macd[i] == null ? { time: t(d) } : { time: t(d), value: m.macd[i] })));
  sl.setData(h.d.map((d, i) => (m.signal[i] == null ? { time: t(d) } : { time: t(d), value: m.signal[i] })));
  charts.push(mc);
  const r = TA.rsi(h.c), rc = LW.createChart($("#ch-rsi"), { ...base, autoSize: true, localization: { priceFormatter: (v) => v.toFixed(0) } });
  const rl = rc.addLineSeries({ color: C.violet, lineWidth: 1.4, priceLineVisible: false });
  rl.setData(h.d.map((d, i) => (r[i] == null ? { time: t(d) } : { time: t(d), value: r[i] })));
  [70, 50, 30].forEach((v) => rl.createPriceLine({ price: v, color: v === 50 ? alpha(C.mute, 0.5) : alpha(C.red, 0.5), lineWidth: 1, lineStyle: 2, axisLabelVisible: false }));
  charts.push(rc);
  // sync panes
  let busy = false;
  charts.forEach((c) => c.timeScale().subscribeVisibleLogicalRangeChange((lr) => { if (busy || !lr) return; busy = true; charts.forEach((o) => o !== c && o.timeScale().setVisibleLogicalRange(lr)); busy = false; }));
  const setRange = () => { const k = Math.min(RANGES[range], n); charts[0].timeScale().setVisibleLogicalRange({ from: n - k, to: n + 2 }); };
  setRange();
  // legend follows crosshair
  const leg = (i) => {
    const d = h.d[i], ok = (v) => (v == null ? "–" : v.toFixed(dp));
    $("#ch-legend").innerHTML = `<span><b>${fmtD(d)}</b></span>${x.line ? `<span>Close <b>${ok(h.c[i])}</b></span>` : `<span>O <b>${ok(h.o[i])}</b> H <b>${ok(h.h[i])}</b> L <b>${ok(h.l[i])}</b> C <b>${ok(h.c[i])}</b></span>`}
      <span><i style="background:${C.gold}"></i>MA20 ${ok(s20[i])}</span><span><i style="background:${C.green}"></i>MA50 ${ok(s50[i])}</span><span><i style="background:${C.ink}"></i>MA200 ${ok(s200[i])}</span>
      <span><i style="background:${C.violet};height:4px;width:4px;border-radius:50%"></i>SAR ${ok(p.sar[i])}</span><span>MACD ${m.macd[i] == null ? "–" : m.macd[i].toFixed(3)} / ${m.signal[i] == null ? "–" : m.signal[i].toFixed(3)}</span><span>RSI ${r[i] == null ? "–" : r[i].toFixed(0)}</span>`;
  };
  leg(n - 1);
  const idx = new Map(h.d.map((d, i) => [d, i]));
  main.subscribeCrosshairMove((pm) => { const i = pm?.time != null ? idx.get(pm.time) : null; leg(i ?? n - 1); });
  draw.setRange = setRange;
}
function techRead() {
  const x = series(cur), r = TA.read(x), y = x.unit === "%" || x.unit === "bp", dp = x.unit === "%" ? 3 : x.unit === "bp" ? 1 : 2;
  const u = x.unit === "%" ? "%" : x.unit === "bp" ? "bp" : x.unit === "x" ? "x" : "";
  const lv = (v) => (x.unit === "$/bbl" || x.unit === "$/oz" || x.unit === "$" ? "$" + f(v, dp) : f(v, dp) + u);
  const dist = (a) => (y ? sgn((r.last - a) * (x.unit === "%" ? 100 : 1), 1) + "bp" : sgn((r.last / a - 1) * 100, 1) + "%");
  const trend = r.sma200 == null ? "" : r.last > r.sma50 && r.last > r.sma200 ? "above both its 50 and 200-day averages, an uptrend" : r.last < r.sma50 && r.last < r.sma200 ? "below both its 50 and 200-day averages, a downtrend" : "between its 50 and 200-day averages, a trend in transition";
  const histTrend = r.hist > r.histPrev ? "rising" : "falling";
  const rsiTxt = r.rsi >= 70 ? "overbought" : r.rsi <= 30 ? "oversold" : r.rsi > 50 ? "on the buyers' side of 50" : "on the sellers' side of 50";
  const what = y && !x.line ? "the yield" : x.line ? "the spread" : "the price";
  $("#ch-read").innerHTML = `<p>${esc(x.name)} closed at <b>${lv(r.last)}</b> on ${fmtD(r.d)}, ${trend} (50-day ${lv(r.sma50)}, ${dist(r.sma50)}; 200-day ${r.sma200 == null ? "–" : lv(r.sma200)}${r.sma200 == null ? "" : ", " + dist(r.sma200)}). MACD is ${r.macdUp ? "above" : "below"} its signal line since ${fmtD(r.macdSince, false)} with the histogram ${histTrend}${(r.hist > 0) !== (r.histPrev > 0) ? ", a fresh cross" : ""}. RSI is ${f(r.rsi, 0)}, ${rsiTxt}. Parabolic SAR has ${what} in ${r.sarUp ? "an uptrend" : "a downtrend"} since ${fmtD(r.sarSince, false)}, with the stop at ${lv(r.sar)}.</p>
    <p>Over the past year ${what} ranged ${lv(r.lo52)} to ${lv(r.hi52)}; today sits at the ${ord(Math.round(r.pct52))} percentile. ${r.atr == null ? "" : `The 14-day average true range is ${y ? f(r.atr * (x.unit === "%" ? 100 : 1), 1) + "bp" : lv(r.atr)}, so a one-day move beyond ${y ? f(2 * r.atr * (x.unit === "%" ? 100 : 1), 0) + "bp" : lv(2 * r.atr)} would be unusual.`} A close through ${lv(r.sar)} would flip the SAR ${r.sarUp ? "down" : "up"}.</p>`;
  const rows = [
    ["Trend vs 50-day", r.last > r.sma50 ? "Above" : "Below", dist(r.sma50)],
    ["Trend vs 200-day", r.sma200 == null ? "–" : r.last > r.sma200 ? "Above" : "Below", r.sma200 == null ? "" : dist(r.sma200)],
    ["MACD", r.macdUp ? "Above signal" : "Below signal", `since ${fmtD(r.macdSince, false)}, hist ${histTrend}`],
    ["RSI 14", f(r.rsi, 0), rsiTxt],
    ["Parabolic SAR", r.sarUp ? "Up" : "Down", `stop ${lv(r.sar)}, since ${fmtD(r.sarSince, false)}`],
    ["52-week position", ord(Math.round(r.pct52)) + " pct", `${lv(r.lo52)} – ${lv(r.hi52)}`],
  ];
  $("#sigtab tbody").innerHTML = rows.map(([a, b, c]) => `<tr><td class="mut">${a}</td><td><b>${b}</b></td><td class="mut">${c}</td></tr>`).join("");
}

// ---------------------------------------------------------------- boot
function palette() { C = { ink: col("--ink"), red: col("--red"), blue: col("--blue"), mute: col("--mute"), rule: col("--rule"), gold: "#c98a1b", green: "#1f9a7f", violet: "#8a63c9" }; }
// ---------------------------------------------------------------- live (delayed) quotes panel
// MV holds each instrument's latest price and its move on the previous session's close (bp for yields, % otherwise)
let MV = {}, LQ = null;
function readQuotes(Q) {
  let q = Q?.q, upd = Q?.updated;
  if (!q) { // fall back to the quotes stored with the hourly build
    q = {}; for (const x of D.items) if (x.live?.px != null) q[x.k] = { ...x, px: x.live.px, chg: x.live.chg, prev: x.live.chg != null ? x.live.px - x.live.chg : null, time: x.live.time ? new Date(x.live.time).toISOString() : null };
    upd = D.updated;
  }
  for (const [k, x] of Object.entries(q)) {
    const y = x.unit === "%", tz = { jp: "Asia/Tokyo", de: "Europe/Berlin", fr: "Europe/Paris" }[x.grp] || "America/New_York";
    // previous session close from the daily history, dated before the quote's local trading day
    const day = x.time ? new Date(x.time).toLocaleDateString("en-CA", { timeZone: tz }) : null, h = IT[k]?.hist; let pc = null, d = null;
    if (h && day) { let i = h.d.length - 1; while (i >= 0 && h.d[i] >= day) i--; if (i >= 0) pc = h.c[i]; }
    if (y) d = pc != null ? (x.px - pc) * 100 : x.chg != null ? x.chg * 100 : null;
    else if (x.chg != null && x.prev) d = (x.chg / x.prev) * 100;
    else if (pc) d = (x.px / pc - 1) * 100;
    MV[k] = { ...x, d };
  }
  LQ = { upd };
}
function strength() {
  const block = (title, ks, unit, dp) => {
    const rows = ks.map((k) => ({ k, n: (MV[k]?.name || "").replace(" crude", ""), v: MV[k]?.d })).filter((r) => r.v != null).sort((a, b) => b.v - a.v); if (!rows.length) return "";
    const hi = Math.max(0, ...rows.map((r) => r.v)), lo = Math.min(0, ...rows.map((r) => r.v)), w = hi - lo || 1, z = (-lo / w) * 100;
    return `<h3>${title}</h3>` + rows.map((r) => `<button type="button" data-k="${r.k}" class="${r.v >= 0 ? "u" : "d"}"><b>${esc(r.n)}</b><span style="--z:${z}%"><i style="left:${r.v >= 0 ? z : z + (r.v / w) * 100}%;width:${(Math.abs(r.v) / w) * 100}%"></i></span><em>${sgn(r.v, dp)}${unit}</em></button>`).join("");
  };
  const ts = Object.values(MV).map((x) => x.time).filter(Boolean).sort().at(-1);
  $("#str-cap").textContent = `Against the previous close${ts ? ", at " + new Date(ts).toLocaleString("en-GB", { timeZone: "Asia/Singapore", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) + " SGT" : ""}. Blue rose, red fell.`;
  $("#str").innerHTML = block("Oil and metals", ["wti", "brent", "gold", "silver"], "%", 1) + block("Bond yields", ["us2y", "us10y", "de2y", "de10y", "fr2y", "fr10y", "jp2y", "jp10y"], "bp", 1);
  $("#str").onclick = (e) => { const b = e.target.closest("button"); if (b && IT[b.dataset.k]) { pick(b.dataset.k); $("#chart").scrollIntoView(); } };
}
function liveQuotes() {
  const body = $("#lq-body"), sg = (t, o) => new Date(t).toLocaleString("en-GB", { timeZone: "Asia/Singapore", ...o });
  body.innerHTML = GROUPS.map(([g, gn]) => {
    const xs = Object.entries(MV).filter(([, x]) => x.grp === g); if (!xs.length) return "";
    return `<div class="lqg"><h3>${esc(gn)}</h3>${xs.map(([k, x]) => `<button type="button" data-k="${k}" title="${x.time ? esc(sg(x.time, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })) + " SGT" : ""}${x.stale ? ", stale" : ""}"><b>${esc(x.name.replace(" crude", ""))}</b><span>${x.unit === "%" ? f(x.px, 3) + "%" : (x.unit.startsWith("$") ? "$" : "") + f(x.px, Math.min(2, x.dp))}</span><span class="${cls(x, x.d)}">${x.d == null ? "–" : sgn(x.d, x.unit === "%" ? 1 : 2) + (x.unit === "%" ? "bp" : "%")}</span></button>`).join("")}</div>`;
  }).join("") || "<p>Quotes not available yet.</p>";
  const ts = Object.values(MV).map((x) => x.time).filter(Boolean).sort().at(-1);
  $("#lq-when").innerHTML = `<b>As of ${ts ? sg(ts, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "–"} SGT</b>, refreshed ${LQ.upd ? sg(LQ.upd, { hour: "2-digit", minute: "2-digit" }) : "–"} SGT`;
  body.onclick = (e) => { const r = e.target.closest("button[data-k]"); if (!r || !IT[r.dataset.k]) return; pick(r.dataset.k); $("#chart").scrollIntoView({ behavior: "smooth" }); };
}

let FUND = {}, STRATS = [], STRAT = null;
function stratBox() {
  const b = $("#st-box"); if (!STRAT) { b.hidden = true; return; }
  const last = series(STRAT.k).hist.c.at(-1);
  b.hidden = false;
  b.innerHTML = `<b>${esc(STRAT.name)}</b>, now ${last.toFixed(1)}bp. <span class="mute">${esc(STRAT.status)}</span>
    <table><tbody>${STRAT.lines.map((l) => `<tr><td><i class="st-sw" style="color:${C[l.c] || l.c}"></i>${esc(l.t)}</td><td><b>${l.v.toFixed(1)}bp</b></td><td class="mut">${esc(l.why)}</td></tr>`).join("")}</tbody></table>
    ${STRAT.notes.map((n) => `<p>${n}</p>`).join("")}`;
}
// rule-based levels for curves without hand-set levels: trade with the Parabolic SAR trend, sell/buy bounces, stop beyond SAR, 2:1 target
function autoLines(st) {
  const x = series(st.k), r = TA.read(x), L = r.last, S = r.sar, A = Math.max(r.atr || 1, 0.5), M = r.sma50, flat = st.side === "flat";
  const withTrend = flat ? !r.sarUp : r.sarUp, sg = flat ? 1 : -1, R = (v) => Math.round(v * 2) / 2;
  let e, stop, tgt, status, whyE, whyS;
  if (withTrend) {
    e = R(flat ? Math.min(L + 1.5 * A, S - 0.5 * A) : Math.max(L - 1.5 * A, S + 0.5 * A)); if (flat ? e < L : e > L) e = R(L);
    stop = R(S + sg * A); tgt = R(e - sg * 2 * Math.abs(stop - e));
    status = "With the trend: SAR favours this side. Enter on a bounce, not at the extreme.";
    whyE = `${flat ? "Sell" : "Buy"} a ${flat ? "bounce" : "dip"} of about 1.5 ATR (ATR ${A.toFixed(1)}bp), kept inside the SAR stop`;
    whyS = `Beyond the SAR stop (${S.toFixed(1)}bp) by 1 ATR. A close there flips the trend`;
  } else {
    e = R(S - sg * 0.5 * A); stop = R(e + sg * 2 * A); tgt = R(M != null && (flat ? e - M : M - e) >= 1.5 * Math.abs(stop - e) ? M : e - sg * 2 * Math.abs(stop - e));
    status = "Contingent: against the current trend. Only act on a close through the SAR stop.";
    whyE = `A close ${flat ? "below" : "above"} the SAR (${S.toFixed(1)}bp) flips the trend your way`;
    whyS = `2 ATR back through the trigger means the break failed and the old trend has resumed`;
  }
  const rr = Math.abs(e - tgt) / Math.max(Math.abs(stop - e), 0.1);
  return { status, lines: [
    { t: `Entry (${flat ? "sell" : "buy"} the spread)`, v: e, c: "blue", why: whyE },
    { t: "Target", v: tgt, c: "green", why: `${withTrend ? "2:1 on the risk" : M != null && tgt === R(M) ? "Back to the 50-day average" : "2:1 on the risk"}; reward/risk about ${rr.toFixed(1)}:1` },
    { t: "Stop", v: stop, c: "red", why: whyS }] };
}
function pickStrat(id) { STRAT = STRATS.find((s) => s.id === id) || null; if (STRAT && STRAT.auto && series(STRAT.k)) Object.assign(STRAT, autoLines(STRAT)); if (STRAT) pick(STRAT.k); else draw(); stratBox(); }
function fundRead() { const t = FUND[cur]; $("#ch-fund").hidden = !t; $("#ch-fund-txt").innerHTML = t || ""; }
Promise.all([get("macro.json"), get("commentary.json"), get("quotes.json"), get("fundamentals.json")]).then(([d, c, lq, fu]) => {
  FUND = fu?.reads || {}; STRATS = fu?.strategies || [];
  if (!d) { $("#recap-when").textContent = "Data not available yet."; return; }
  // defensive bad-tick filter for yields (same rule as the data job)
  for (const x of d.items) if (x.unit === "%") { const h = x.hist; for (let i = 0; i < h.d.length; i++) { const top = Math.max(h.o[i], h.c[i]), bot = Math.min(h.o[i], h.c[i]); if (h.h[i] - top > 0.25) h.h[i] = top; if (bot - h.l[i] > 0.25) h.l[i] = bot; } }
  D = d; CM = c; IT = Object.fromEntries(d.items.map((x) => [x.k, x]));
  palette(); try { readQuotes(lq); } catch (e) { console.error(e); }
  recap(); board(); spreads();
  $("#st-sel").innerHTML = `<option value="">None</option>` + STRATS.filter((s) => series(s.k)).map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join("");
  $("#st-sel").onchange = (e) => pickStrat(e.target.value);
  try { strength(); liveQuotes(); } catch (e) { console.error(e); }
  const opts = GROUPS.map(([g, gn]) => `<optgroup label="${gn}">${d.items.filter((x) => x.grp === g).map((x) => `<option value="${x.k}">${esc(x.name)}</option>`).join("")}</optgroup>`).join("") + `<optgroup label="Spreads and ratios">${SPREADS.filter((s) => IT[s[2]] && IT[s[3]]).map((s) => `<option value="sp:${s[0]}">${esc(s[1])}</option>`).join("")}</optgroup>`;
  $("#ch-sel").innerHTML = opts; $("#ch-sel").onchange = (e) => pick(e.target.value);
  seg($("#ch-range"), Object.keys(RANGES), range, (k) => { range = k; draw.setRange && draw.setRange(); });
  const focus = c?.focus && (IT[c.focus] || c.focus.startsWith("sp:")) ? c.focus : "us10y";
  $("#ch-focus").innerHTML = c?.focusWhy ? `<b>Chart of the day:</b> ${esc(c.focusWhy)}` : "";
  pick(focus);
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => { palette(); draw(); });
});
})();
