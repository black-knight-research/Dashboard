/* FX tab: commentary, dollar-top scorecard, candlestick chart with MA/SAR/MACD/RSI, SOFR and payrolls overlays,
   carry board, cross relative value, trade ideas and a Garman-Kohlhagen option pricer (vanilla, digital, touch) */
(() => {
const TA = window.MacroTA, RM = window.RatesModel;
const V = "?v=" + Math.floor(Date.now() / 6e5);
const get = (p) => fetch(p + V).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const f = (x, d = 2) => (x == null || !isFinite(x) ? "–" : (+x).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }));
const sgn = (x, d = 1) => (x == null || !isFinite(x) ? "–" : (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(d));
const fmtD = (s, y = true) => (s ? new Date(s.slice(0, 10) + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(y ? { year: "numeric" } : {}), timeZone: "UTC" }) : "–");
const ord = (n) => n + ([, "st", "nd", "rd"][(n % 100 >> 3 ^ 1) && n % 10] || "th");
const col = (v) => { const e = document.createElement("i"); e.style.color = `var(${v})`; document.body.appendChild(e); const c = getComputedStyle(e).color; e.remove(); return c; };
const alpha = (c, a) => c.replace(/^rgb\(/, "rgba(").replace(/\)$/, `, ${a})`);
const seg = (el, keys, def, cb) => { el.innerHTML = keys.map((k) => `<button type="button" data-k="${k}" aria-pressed="${k === def}">${k}</button>`).join(""); el.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; el.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); cb(b.dataset.k); }; };

let D, CM, IT = {}, YL = {}, C = {};
const GROUPS = [["idx", "Dollar index"], ["g10", "G10 dollar pairs"], ["asia", "Asia"], ["em", "Emerging markets"], ["cross", "Crosses"]];
const at = (h, d) => { let i = h.d.length - 1; while (i >= 0 && h.d[i] > d) i--; return i >= 0 ? h.c[i] : null; };
const back = (h, n) => h.c[Math.max(0, h.c.length - 1 - n)];
const pct = (a, b) => (a == null || b == null ? null : (a / b - 1) * 100);
// decimals by quote currency: full precision for prices, and a coarser one for trade levels and strikes
const DPQ = { JPY: 3, KRW: 2, IDR: 0, INR: 3, TWD: 3, THB: 3 };
const dpOf = (x) => (x.k === "dxy" ? 3 : DPQ[x.quote] ?? 4);
const dpLo = (x) => (x.quote === "JPY" ? 2 : dpOf(x));
// one pip (forward point) in price units
const PIP = { JPY: 0.01, KRW: 0.01, IDR: 1, INR: 0.01, TWD: 0.001, THB: 0.01 };
const pipOf = (x) => PIP[x.quote] ?? 1e-4;

// ---------------------------------------------------------------- maths
const Ncdf = (x) => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989423 * Math.exp(-x * x / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
function rvol(h, n) { const r = []; for (let i = h.c.length - n; i < h.c.length; i++) r.push(Math.log(h.c[i] / h.c[i - 1])); const m = r.reduce((a, b) => a + b, 0) / r.length; return Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1) * 252) * 100; }
const yld = (ccy) => YL[ccy]?.live?.px ?? YL[ccy]?.hist?.c?.at(-1) ?? null;
function carry(x) { const b = yld(x.base), q = yld(x.quote); return b == null || q == null ? null : b - q; }
function fwd(x, T) { const b = yld(x.base), q = yld(x.quote); return b == null || q == null ? null : x.hist.c.at(-1) * Math.exp(((q - b) / 100) * T); }
// Garman-Kohlhagen. rd = quote-currency rate, rf = base-currency rate (decimals). Prices in quote currency per 1 base.
function gk({ S, K, K2, H, T, rd, rf, v, type }) {
  const F = S * Math.exp((rd - rf) * T), sv = v * Math.sqrt(T), df = Math.exp(-rd * T);
  const call = (k) => { const d1 = (Math.log(F / k) + sv * sv / 2) / sv; return df * (F * Ncdf(d1) - k * Ncdf(d1 - sv)); };
  const put = (k) => { const d1 = (Math.log(F / k) + sv * sv / 2) / sv; return df * (k * Ncdf(-(d1 - sv)) - F * Ncdf(-d1)); };
  const dig = (k, c) => { const d2 = (Math.log(F / k) - sv * sv / 2) / sv; return df * (c ? Ncdf(d2) : Ncdf(-d2)); };
  const touch = (h) => { const mu = rd - rf - v * v / 2, up = h > S, b = up ? Math.log(h / S) : Math.log(S / h), m = up ? mu : -mu; return Math.min(1, Ncdf((-b + m * T) / sv) + Math.exp(2 * m * b / (v * v)) * Ncdf((-b - m * T) / sv)); };
  switch (type) {
    case "call": return { px: call(K), F };
    case "put": return { px: put(K), F };
    case "cs": return { px: call(K) - call(K2), max: (K2 - K) * df, F };
    case "ps": return { px: put(K) - put(K2), max: (K - K2) * df, F };
    case "dcall": return { px: dig(K, true), digital: true, F };
    case "dput": return { px: dig(K, false), digital: true, F };
    case "ot": return { px: df * touch(H), prob: touch(H), digital: true, F };
    case "nt": return { px: df * (1 - touch(H)), prob: 1 - touch(H), digital: true, F };
  }
}
function optInputs(x, expiry, vol) {
  const T = Math.max(1, (Date.parse(expiry) - Date.parse(x.hist.d.at(-1))) / 864e5) / 365;
  const v = vol ?? Math.max(rvol(x.hist, 21), rvol(x.hist, 63)) + 1;
  return { S: x.hist.c.at(-1), T, rd: (yld(x.quote) ?? 0) / 100, rf: (yld(x.base) ?? 0) / 100, v: v / 100, volPct: v };
}
const TYPE = { call: "Call", put: "Put", cs: "Call spread", ps: "Put spread", dcall: "Digital call", dput: "Digital put", ot: "One-touch", nt: "No-touch" };

// ---------------------------------------------------------------- commentary and figures
function recap() {
  const dx = IT.dxy, eu = IT.eurusd, jp = IT.usdjpy, last = (x) => x.hist.c.at(-1);
  const wk = (x) => pct(last(x), back(x.hist, 5));
  const figs = [
    ["Dollar index", f(last(dx), 2), `${sgn(pct(last(dx), back(dx.hist, 1)), 2)}% day, ${sgn(wk(dx), 2)}% week`],
    ["EUR/USD", f(last(eu), 4), `${sgn(pct(last(eu), back(eu.hist, 1)), 2)}% day, ${sgn(wk(eu), 2)}% week`],
    ["USD/JPY", f(last(jp), 2), `${sgn(pct(last(jp), back(jp.hist, 1)), 2)}% day, ${sgn(wk(jp), 2)}% week`],
    ["Dollar-top score", CM?.top ? `${CM.top.score} / 100` : "–", CM?.top?.zone || ""],
  ];
  $("#recap-figs").innerHTML = figs.map(([a, b, c]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b><span>${esc(c)}</span></div>`).join("");
  const ts = new Date(D.updated);
  $("#data-when").innerHTML = `Closes as of <b>${fmtD(dx.hist.d.at(-1))}</b>, refreshed ${ts.toLocaleString("en-GB", { timeZone: "Asia/Singapore", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} SGT.`;
  if (!CM) { $("#recap-when").textContent = "Commentary not available."; return; }
  $("#recap-when").innerHTML = `<b>${esc(CM.session)}</b>, written ${esc(CM.written)}`;
  $("#recap-head").textContent = CM.headline;
  // the reason and the view read side by side; the other sections follow in order
  const S = CM.sections || [], vi = S.findIndex((x, n) => n > 1 && /view|verdict/i.test(x.h || "")), O = vi > 0 ? [S[0], S[vi], ...S.filter((_, n) => n && n !== vi)] : S;
  $("#recap-body").innerHTML = O.map((x) => `<section${vi > 0 && x === S[vi] ? ' class="view"' : ""}>${x.h ? `<h3>${esc(x.h)}</h3>` : ""}${(x.p || []).map((p) => `<p>${p}</p>`).join("")}${x.list ? `<ul>${x.list.map((y) => `<li>${y}</li>`).join("")}</ul>` : ""}</section>`).join("");
}
// each currency's move against the dollar on the latest New York day, best to worst
// onshore currencies are left out: they close in local hours, so their last New York bar can mix two sessions
const ONSHORE = ["usdcny", "usdkrw", "usdtwd", "usdinr", "usdidr", "usdmyr", "usdthb"];
function strength() {
  const day = IT.dxy.hist.d.at(-1), rows = D.items.filter((x) => x.k !== "dxy" && !ONSHORE.includes(x.k) && (x.base === "USD" || x.quote === "USD") && x.hist.d.at(-1) === day)
    .map((x) => { const r = x.hist.c.at(-1) / back(x.hist, 1), usd = x.base === "USD"; return { k: x.k, c: usd ? x.quote : x.base, v: ((usd ? 1 / r : r) - 1) * 100 }; }).sort((a, b) => b.v - a.v);
  const hi = Math.max(0, ...rows.map((r) => r.v)), lo = Math.min(0, ...rows.map((r) => r.v)), w = hi - lo || 1, z = (-lo / w) * 100;
  $("#str-cap").textContent = `New York close, ${fmtD(day)}. Blue gained, red lost.`;
  $("#str").innerHTML = rows.map((r) => `<button type="button" data-k="${r.k}" class="${r.v >= 0 ? "u" : "d"}"><b>${r.c}</b><span style="--z:${z}%"><i style="left:${r.v >= 0 ? z : z + (r.v / w) * 100}%;width:${(Math.abs(r.v) / w) * 100}%"></i></span><em>${sgn(r.v, 2)}%</em></button>`).join("");
  $("#str").onclick = (e) => { const b = e.target.closest("button"); if (b) { pick(b.dataset.k); $("#chart").scrollIntoView(); } };
}
function top() {
  const T = CM?.top; if (!T) { $("#top-gauge").textContent = "Not available."; return; }
  const Z = [["Low", "#4f9d8f"], ["Early signs", "#d9a53b"], ["High", "#dd6f4b"], ["Forming", "#b3273a"]];
  $("#top-gauge").innerHTML = `<span class="lab">Dollar-top score, ${esc(T.asof || "")}</span><b class="big">${T.score}</b><p class="zone">${esc(T.zone)}</p><div class="meter">${Z.map(([a, c]) => `<span style="--c:${c}">${a}</span>`).join("")}<i class="pin" style="left:${T.score}%"></i></div><p class="vd">${T.verdict}</p>`;
  $("#t-top").innerHTML = T.components.map((c) => `<div class="cmp"><div><b>${esc(c.name)}<span class="num">${c.score}</span></b><span class="bar5"><i style="width:${c.score}%"></i></span><small>${c.weight}% of the score</small></div><p>${c.read}</p></div>`).join("");
  $("#top-trig").innerHTML = (T.triggers || []).map((x) => `<li>${x}</li>`).join("");
  $("#scen").innerHTML = (CM.scenarios || []).map((x) => `<div style="--p:${x.prob}%"><em>${x.prob}%</em><b>${esc(x.name)}</b><span class="rg">${esc(x.range)}</span><p>${x.story}</p></div>`).join("");
}

// ---------------------------------------------------------------- board and relative value
function signals(r) {
  const s = [["50d", r.last > r.sma50], ["200d", r.sma200 == null ? null : r.last > r.sma200], ["MACD", r.macdUp], ["SAR", r.sarUp], ["RSI", r.rsi > 50]].filter((z) => z[1] != null);
  return { s, n: s.filter((z) => z[1]).length, of: s.length };
}
const BSEG = { "Dollar pairs": ["idx", "g10"], "Asia and Mexico": ["asia", "em"], Crosses: ["cross"], All: null };
let bseg = "Dollar pairs";
function board() {
  if (!$("#bd-seg").innerHTML) seg($("#bd-seg"), Object.keys(BSEG), bseg, (k) => { bseg = k; board(); document.querySelectorAll("#t-board tr[data-k]").forEach((t) => t.classList.toggle("on", t.dataset.k === cur)); });
  $("#t-board thead").innerHTML = `<tr><th>Pair</th><th class="r">Last</th><th class="r">1D</th><th class="r">1M</th><th class="r">3M</th><th class="r">Carry, long base</th><th class="r">3M forward</th><th class="r">Vol 3M</th><th class="r">Carry / vol</th><th class="r">RSI</th><th>Trend signals, blue = up</th></tr>`;
  let html = "";
  for (const [g, gn] of GROUPS) {
    if (BSEG[bseg] && !BSEG[bseg].includes(g)) continue;
    const xs = D.items.filter((z) => z.grp === g); if (!xs.length) continue;
    html += `<tr class="grp"><td colspan="11">${gn}</td></tr>`;
    for (const x of xs) {
      const r = TA.read(x), sg = signals(r), h = x.hist, dp = dpOf(x), cy = x.k === "dxy" ? null : carry(x), fw = x.k === "dxy" ? null : fwd(x, 0.25), vol = rvol(h, 63);
      const cc = (v) => (v == null ? "" : v > 0 ? "pos" : v < 0 ? "neg" : "");
      html += `<tr data-k="${x.k}"><td class="c"><b>${esc(x.name)}</b></td><td class="r num">${f(r.last, dp)}</td>
        ${[1, 21, 63].map((n) => { const v = pct(r.last, back(h, n)); return `<td class="r num ${cc(v)}">${sgn(v, 2)}%</td>`; }).join("")}
        <td class="r num ${cc(cy)}">${cy == null ? "–" : sgn(cy, 2) + "%"}</td><td class="r num">${fw == null ? "–" : f(fw, dp)}</td><td class="r num">${f(vol, 1)}%</td>
        <td class="r num ${cc(cy)}">${cy == null ? "–" : sgn(cy / vol, 2)}</td><td class="r num">${f(r.rsi, 0)}</td>
        <td><b class="num">${sg.n}/${sg.of}</b> ${sg.s.map(([n, b]) => `<span class="sig ${b ? "b" : "s"}">${n}</span>`).join("")}</td></tr>`;
    }
  }
  $("#t-board tbody").innerHTML = html;
  $("#board-cap").textContent = "Positive carry (blue) means holding the base currency against the quote currency earns the yield gap. Forwards use the same yields, so they are a proxy for dealer forward points. For CNY, KRW, TWD, INR, IDR and MYR, offshore NDF-implied yields can sit well away from onshore government yields, so their carry and forwards are indicative. Click a row to chart it.";
  $("#t-board tbody").onclick = (e) => { const t = e.target.closest("tr[data-k]"); if (t) { pick(t.dataset.k); $("#chart").scrollIntoView(); } };
}
const CROSSES = [["AUD/NZD", "AUD", "NZD", ["audusd", 1], ["nzdusd", -1]], ["AUD/CAD", "AUD", "CAD", ["audusd", 1], ["usdcad", 1]], ["EUR/SGD", "EUR", "SGD", ["eurusd", 1], ["usdsgd", 1]],
  ["CHF/JPY", "CHF", "JPY", ["usdjpy", 1], ["usdchf", -1]], ["GBP/JPY", "GBP", "JPY", ["gbpusd", 1], ["usdjpy", 1]], ["GBP/CHF", "GBP", "CHF", ["gbpusd", 1], ["usdchf", 1]],
  ["EUR/AUD", "EUR", "AUD", ["eurusd", 1], ["audusd", -1]], ["CAD/JPY", "CAD", "JPY", ["usdjpy", 1], ["usdcad", -1]], ["SGD/JPY", "SGD", "JPY", ["usdjpy", 1], ["usdsgd", -1]],
  ["EUR/GBP", "EUR", "GBP", ["eurgbp", 1]], ["EUR/CHF", "EUR", "CHF", ["eurchf", 1]], ["EUR/JPY", "EUR", "JPY", ["eurjpy", 1]], ["AUD/JPY", "AUD", "JPY", ["audjpy", 1]],
  ["NZD/JPY", "NZD", "JPY", ["nzdusd", 1], ["usdjpy", 1]], ["GBP/AUD", "GBP", "AUD", ["gbpusd", 1], ["audusd", -1]], ["GBP/CAD", "GBP", "CAD", ["gbpusd", 1], ["usdcad", 1]],
  ["GBP/NZD", "GBP", "NZD", ["gbpusd", 1], ["nzdusd", -1]], ["EUR/CAD", "EUR", "CAD", ["eurusd", 1], ["usdcad", 1]], ["EUR/NZD", "EUR", "NZD", ["eurusd", 1], ["nzdusd", -1]],
  ["AUD/CHF", "AUD", "CHF", ["audusd", 1], ["usdchf", 1]], ["NZD/CAD", "NZD", "CAD", ["nzdusd", 1], ["usdcad", 1]], ["NZD/CHF", "NZD", "CHF", ["nzdusd", 1], ["usdchf", 1]],
  ["CAD/CHF", "CAD", "CHF", ["usdchf", 1], ["usdcad", -1]]];
const realX = (name) => D.items.find((x) => x.name === name);
function crossSeries([name, b, q, ...legs]) {
  const real = realX(name); if (real) return real;   // quoted with its own daily candles  if (legs.length === 1 && legs[0][1] === 1) return IT[legs[0][0]];   // a quoted cross: use its real candles
  const maps = legs.map(([k]) => new Map(IT[k].hist.d.map((d, i) => [d, i])));
  const d = IT[legs[0][0]].hist.d.filter((x) => maps.every((m) => m.has(x)));
  const val = (fld) => d.map((x) => legs.reduce((a, [k, p], j) => a * IT[k].hist[fld][maps[j].get(x)] ** p, 1));
  const c = val("c");
  // highs/lows of a synthetic cross are not observable; use the close for all four so indicators stay honest
  return { k: "x:" + name, name, base: b, quote: q, grp: "cross", hist: { d, o: c, h: c, l: c, c }, line: legs.length > 1 };
}
function rv() {
  $("#t-rv thead").innerHTML = `<tr><th>Cross</th><th class="r">Last</th><th class="r">1M</th><th class="r">z (1Y)</th><th class="r">z (3M)</th><th class="r">Vol 3M</th><th class="r">Carry, long</th><th class="r">Carry / vol</th><th class="r">RSI</th><th>Setup</th></tr>`;
  $("#t-rv tbody").innerHTML = CROSSES.map((cx) => {
    const x = crossSeries(cx), c = x.hist.c, n = c.length - 1, dp = dpLo(x);
    const z = (k) => { const y = c.slice(-k), m = y.reduce((a, b) => a + b, 0) / y.length, s = Math.sqrt(y.reduce((a, b) => a + (b - m) ** 2, 0) / (y.length - 1)); return (c[n] - m) / s; };
    const z1 = z(252), z3 = z(63), vol = rvol(x.hist, 63), cy = (yld(x.base) ?? NaN) - (yld(x.quote) ?? NaN), r = TA.rsi(c)[n];
    let setup = "";
    if (z1 <= -1.5) setup = cy > 0 ? "Stretched low, carry pays to buy: long" : "Stretched low, but buying pays carry";
    else if (z1 >= 1.5) setup = cy < 0 ? "Stretched high, carry pays to sell: short" : "Stretched high, but selling pays carry";
    else setup = Math.abs(cy / vol) > 0.5 ? (cy > 0 ? "Carry trade: long" : "Carry trade: short") : "No edge";
    const cc = (v) => (v > 0 ? "pos" : v < 0 ? "neg" : "");
    return `<tr data-k="${x.k}"><td class="c"><b>${esc(x.name)}</b></td><td class="r num">${f(c[n], dp)}</td><td class="r num ${cc(pct(c[n], c[n - 21]))}">${sgn(pct(c[n], c[n - 21]), 2)}%</td><td class="r num">${sgn(z1, 2)}</td><td class="r num">${sgn(z3, 2)}</td><td class="r num">${f(vol, 1)}%</td><td class="r num ${cc(cy)}">${sgn(cy, 2)}%</td><td class="r num ${cc(cy)}">${sgn(cy / vol, 2)}</td><td class="r num">${f(r, 0)}</td><td class="mut">${setup}</td></tr>`;
  }).join("");
  $("#t-rv tbody").onclick = (e) => { const t = e.target.closest("tr[data-k]"); if (t) { pick(t.dataset.k); $("#chart").scrollIntoView(); } };
}

// ---------------------------------------------------------------- chart
const LW_SRC = "https://cdn.jsdelivr.net/npm/lightweight-charts@4.1.3/dist/lightweight-charts.standalone.production.js";
let LW = null, charts = [], cur = null, range = "6M";
const RANGES = { "1M": 22, "3M": 66, "6M": 130, "1Y": 252, "2Y": 9999 };
const ensureLW = () => new Promise((res, rej) => { if (window.LightweightCharts) return res(window.LightweightCharts); const s = document.createElement("script"); s.src = LW_SRC; s.onload = () => res(window.LightweightCharts); s.onerror = rej; document.head.appendChild(s); });
const series = (k) => (k.startsWith("x:") ? crossSeries(CROSSES.find((c) => c[0] === k.slice(2))) : IT[k]);
const base = () => ({ layout: { background: { color: "transparent" }, textColor: C.mute, fontFamily: "Archivo, Helvetica, Arial, sans-serif", fontSize: 12 }, grid: { vertLines: { color: alpha(C.rule, 0.6) }, horzLines: { color: alpha(C.rule, 0.6) } }, rightPriceScale: { borderColor: C.rule, minimumWidth: 78 }, timeScale: { borderColor: C.rule, rightOffset: 3 }, crosshair: { mode: 0 } });
function pick(k) { if (k.startsWith("x:")) k = realX(k.slice(2))?.k ?? k; cur = k; const sel = $("#ch-sel"); if ([...sel.options].some((o) => o.value === k)) sel.value = k; document.querySelectorAll("#t-board tr[data-k], #t-rv tr[data-k]").forEach((t) => t.classList.toggle("on", t.dataset.k === k)); draw(); techRead(); }
async function draw() {
  try { LW = await ensureLW(); } catch (e) { $("#ch-main").textContent = "Chart library could not load."; return; }
  charts.forEach((c) => c.remove()); charts = [];
  const x = series(cur), h = x.hist, n = h.d.length, dp = dpOf(x);
  $("#chart-h").textContent = x.name;
  const B = base();
  const main = LW.createChart($("#ch-main"), { ...B, timeScale: { ...B.timeScale, visible: false }, autoSize: true, localization: { priceFormatter: (p) => p.toFixed(dp) } });
  const up = C.blue, dn = C.red;
  const ps = x.line ? main.addLineSeries({ color: C.ink, lineWidth: 2, priceLineVisible: false })
    : main.addCandlestickSeries({ upColor: up, downColor: dn, borderUpColor: up, borderDownColor: dn, wickUpColor: up, wickDownColor: dn });
  ps.setData(x.line ? h.d.map((d, i) => ({ time: d, value: h.c[i] })) : h.d.map((d, i) => ({ time: d, open: h.o[i], high: h.h[i], low: h.l[i], close: h.c[i] })));
  const ma = (len, color) => { const s = TA.sma(h.c, len); const l = main.addLineSeries({ color, lineWidth: 1.2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }); l.setData(h.d.map((d, i) => (s[i] == null ? { time: d } : { time: d, value: s[i] }))); return s; };
  const s20 = ma(20, C.gold), s50 = ma(50, C.green), s200 = ma(200, C.ink);
  const p = TA.psar(h.h, h.l);
  if (!x.line) { const sar = main.addLineSeries({ color: C.violet, lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 1.6, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }); sar.setData(h.d.map((d, i) => (i < 2 ? { time: d } : { time: d, value: p.sar[i] }))); }
  charts.push(main);
  const m = TA.macd(h.c), mc = LW.createChart($("#ch-macd"), { ...B, timeScale: { ...B.timeScale, visible: false }, autoSize: true, localization: { priceFormatter: (v) => v.toFixed(dp) } });
  const hs = mc.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false });
  hs.setData(h.d.map((d, i) => (m.hist[i] == null ? { time: d } : { time: d, value: m.hist[i], color: m.hist[i] >= 0 ? alpha(C.blue, 0.55) : alpha(C.red, 0.55) })));
  const ml = mc.addLineSeries({ color: C.ink, lineWidth: 1.4, priceLineVisible: false, lastValueVisible: false }), sl = mc.addLineSeries({ color: C.red, lineWidth: 1.2, priceLineVisible: false, lastValueVisible: false });
  ml.setData(h.d.map((d, i) => (m.macd[i] == null ? { time: d } : { time: d, value: m.macd[i] })));
  sl.setData(h.d.map((d, i) => (m.signal[i] == null ? { time: d } : { time: d, value: m.signal[i] })));
  charts.push(mc);
  const r = TA.rsi(h.c), rc = LW.createChart($("#ch-rsi"), { ...B, autoSize: true, localization: { priceFormatter: (v) => v.toFixed(0) } });
  const rl = rc.addLineSeries({ color: C.violet, lineWidth: 1.4, priceLineVisible: false });
  rl.setData(h.d.map((d, i) => (r[i] == null ? { time: d } : { time: d, value: r[i] })));
  [70, 50, 30].forEach((v) => rl.createPriceLine({ price: v, color: v === 50 ? alpha(C.mute, 0.5) : alpha(C.red, 0.5), lineWidth: 1, lineStyle: 2, axisLabelVisible: false }));
  charts.push(rc);
  let busy = false;
  charts.forEach((c) => c.timeScale().subscribeVisibleLogicalRangeChange((lr) => { if (busy || !lr) return; busy = true; charts.forEach((o) => o !== c && o.timeScale().setVisibleLogicalRange(lr)); busy = false; }));
  const setRange = () => { const k = Math.min(RANGES[range], n); charts[0].timeScale().setVisibleLogicalRange({ from: n - k, to: n + 2 }); };
  setRange(); draw.setRange = setRange;
  const ok = (v) => (v == null ? "–" : v.toFixed(dp));
  const leg = (i) => {
    $("#ch-legend").innerHTML = `<span><b>${fmtD(h.d[i])}</b></span>${x.line ? `<span>Close <b>${ok(h.c[i])}</b></span>` : `<span>O <b>${ok(h.o[i])}</b> H <b>${ok(h.h[i])}</b> L <b>${ok(h.l[i])}</b> C <b>${ok(h.c[i])}</b></span>`}
      <span><i style="background:${C.gold}"></i>MA20 ${ok(s20[i])}</span><span><i style="background:${C.green}"></i>MA50 ${ok(s50[i])}</span><span><i style="background:${C.ink}"></i>MA200 ${ok(s200[i])}</span>
      ${x.line ? "" : `<span><i style="background:${C.violet};height:4px;width:4px;border-radius:50%"></i>SAR ${ok(p.sar[i])}</span>`}<span>MACD ${m.macd[i] == null ? "–" : m.macd[i].toFixed(dp)} / ${m.signal[i] == null ? "–" : m.signal[i].toFixed(dp)}</span><span>RSI ${r[i] == null ? "–" : r[i].toFixed(0)}</span>`;
  };
  leg(n - 1);
  const idx = new Map(h.d.map((d, i) => [d, i]));
  // Hover: link the crosshair across price, MACD and RSI panes; update the legend and a floating date/level label.
  const host = $("#ch-main"); if (getComputedStyle(host).position === "static") host.style.position = "relative";
  const tip = document.createElement("div");
  tip.style.cssText = "position:absolute;z-index:5;pointer-events:none;display:none;background:var(--bg,#fff);border:1px solid " + C.rule + ";border-radius:4px;padding:5px 8px;font-size:12.5px;line-height:1.4;color:" + C.ink + ";box-shadow:0 2px 6px rgba(0,0,0,.08);white-space:nowrap";
  host.appendChild(tip);
  const panes = [[main, ps, (i) => h.c[i]], [mc, ml, (i) => m.macd[i]], [rc, rl, (i) => r[i]]];
  const keyOf = (t) => (t == null ? null : typeof t === "object" ? `${t.year}-${String(t.month).padStart(2, "0")}-${String(t.day).padStart(2, "0")}` : t);
  let syncing = false;
  panes.forEach(([c], k) => c.subscribeCrosshairMove((pm) => {
    if (syncing) return;
    let i = pm?.time != null ? idx.get(keyOf(pm.time)) : null;
    if (i == null && pm?.logical != null && pm.point && pm.logical >= 0 && pm.logical < n) i = Math.round(pm.logical);
    syncing = true;
    panes.forEach(([o, s, val], j) => { if (j === k) return; if (i == null || val(i) == null) o.clearCrosshairPosition(); else o.setCrosshairPosition(val(i), h.d[i], s); });
    syncing = false;
    leg(i ?? n - 1);
    if (i == null || !pm.point) { tip.style.display = "none"; return; }
    const prev = i > 0 ? h.c[i - 1] : null, chg = prev == null ? null : h.c[i] - prev, pct = prev ? (chg / prev) * 100 : null;
    tip.innerHTML = `<b>${fmtD(h.d[i])}</b><br>Close <b>${ok(h.c[i])}</b>${chg == null ? "" : ` <span style="color:${chg >= 0 ? C.blue : C.red}">${chg >= 0 ? "+" : ""}${chg.toFixed(dp)} (${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%)</span>`}${x.line ? "" : `<br><span style="color:${C.mute}">O ${ok(h.o[i])} H ${ok(h.h[i])} L ${ok(h.l[i])}</span>`}`;
    tip.style.display = "block";
    const W = host.clientWidth, tw = tip.offsetWidth, px = k === 0 ? pm.point.x : main.timeScale().logicalToCoordinate(i) ?? pm.point.x;
    tip.style.left = Math.max(4, px + 14 + tw > W - 80 ? px - tw - 14 : px + 14) + "px";
    tip.style.top = "8px";
  }));
}
function techRead() {
  const x = series(cur), r = TA.read(x), dp = dpOf(x), lv = (v) => f(v, dp), dist = (a) => sgn((r.last / a - 1) * 100, 2) + "%";
  const trend = r.sma200 == null ? "" : r.last > r.sma50 && r.last > r.sma200 ? "above both its 50 and 200-day averages, an uptrend" : r.last < r.sma50 && r.last < r.sma200 ? "below both its 50 and 200-day averages, a downtrend" : "between its 50 and 200-day averages, a trend in transition";
  const histTrend = r.hist > r.histPrev ? "rising" : "falling";
  const rsiTxt = r.rsi >= 70 ? "overbought" : r.rsi <= 30 ? "oversold" : r.rsi > 50 ? "on the buyers' side of 50" : "on the sellers' side of 50";
  $("#ch-read").innerHTML = `<p>${esc(x.name)} closed at <b>${lv(r.last)}</b> on ${fmtD(r.d)}, ${trend} (50-day ${lv(r.sma50)}, ${dist(r.sma50)}; 200-day ${r.sma200 == null ? "–" : lv(r.sma200) + ", " + dist(r.sma200)}). MACD is ${r.macdUp ? "above" : "below"} its signal line since ${fmtD(r.macdSince, false)} with the histogram ${histTrend}. RSI is ${f(r.rsi, 0)}, ${rsiTxt}.${x.line ? "" : ` Parabolic SAR is ${r.sarUp ? "below price (uptrend)" : "above price (downtrend)"} since ${fmtD(r.sarSince, false)}; the stop is ${lv(r.sar)}.`}</p>
    <p>Over the past year it ranged ${lv(r.lo52)} to ${lv(r.hi52)}; today sits at the ${ord(Math.round(r.pct52))} percentile.${r.atr == null || x.line ? "" : ` The 14-day average true range is ${lv(r.atr)}, so a one-day move beyond ${lv(2 * r.atr)} would be unusual.`}</p>`;
  const rows = [["Trend vs 50-day", r.last > r.sma50 ? "Above" : "Below", dist(r.sma50)], ["Trend vs 200-day", r.sma200 == null ? "–" : r.last > r.sma200 ? "Above" : "Below", r.sma200 == null ? "" : dist(r.sma200)],
    ["MACD", r.macdUp ? "Above signal" : "Below signal", `since ${fmtD(r.macdSince, false)}, hist ${histTrend}`], ["RSI 14", f(r.rsi, 0), rsiTxt],
    ...(x.line ? [] : [["Parabolic SAR", r.sarUp ? "Up" : "Down", `stop ${lv(r.sar)}, since ${fmtD(r.sarSince, false)}`]]), ["52-week position", ord(Math.round(r.pct52)) + " pct", `${lv(r.lo52)} – ${lv(r.hi52)}`]];
  $("#sigtab tbody").innerHTML = rows.map(([a, b, c]) => `<tr><td class="mut">${a}</td><td><b>${b}</b></td><td class="mut">${c}</td></tr>`).join("");
}

// ---------------------------------------------------------------- SOFR and payrolls overlays
async function overlaySofr(S) {
  if (!S || !RM) { $("#ov-foot").textContent = "SOFR futures data not available."; return; }
  try { LW = await ensureLW(); } catch (e) { return; }
  const TD = RM.tradeDates(S).filter((d) => d >= IT.dxy.hist.d[Math.max(0, IT.dxy.hist.d.length - 140)]);
  const pts = [];
  for (const d of TD) { try { const m = RM.marketPath(S, d), fo = m.path.filter((n) => n.kind === "fomc").slice(0, 10), by = Object.fromEntries(m.path.map((n) => [n.label, n.mid])); pts.push({ d, peak: Math.max(...fo.map((n) => n.mid)), ease: (Math.max(...fo.map((n) => n.mid)) - (by["Dec 28"] ?? NaN)) * 100 }); } catch (e) {} }
  const dx = new Map(IT.dxy.hist.d.map((d, i) => [d, IT.dxy.hist.c[i]]));
  const P = pts.filter((p) => dx.has(p.d) && isFinite(p.peak) && p.peak < 8);
  if (P.length < 5) return;
  const B = base(), ch = LW.createChart($("#ov-sofr"), { ...B, autoSize: true, leftPriceScale: { visible: true, borderColor: C.rule }, rightPriceScale: { ...B.rightPriceScale, visible: true } });
  const a = ch.addLineSeries({ color: C.ink, lineWidth: 2, priceScaleId: "left", title: "DXY", priceFormat: { type: "price", precision: 2, minMove: 0.01 } });
  const b = ch.addLineSeries({ color: C.hl, lineWidth: 2, priceScaleId: "right", title: "Fed peak %", priceFormat: { type: "price", precision: 2, minMove: 0.01 } });
  a.setData(P.map((p) => ({ time: p.d, value: dx.get(p.d) }))); b.setData(P.map((p) => ({ time: p.d, value: p.peak })));
  ch.timeScale().fitContent();
  const L = P.at(-1), mx = P.reduce((m, p) => (p.peak > m.peak ? p : m), P[0]), p20 = P[Math.max(0, P.length - 21)];
  const xs = P.slice(-60).map((p) => dx.get(p.d)), ys = P.slice(-60).map((p) => p.peak), mxv = xs.reduce((s, v) => s + v, 0) / xs.length, myv = ys.reduce((s, v) => s + v, 0) / ys.length;
  const corr = xs.reduce((s, v, i) => s + (v - mxv) * (ys[i] - myv), 0) / Math.sqrt(xs.reduce((s, v) => s + (v - mxv) ** 2, 0) * ys.reduce((s, v) => s + (v - myv) ** 2, 0));
  $("#ov-cap").textContent = `${fmtD(P[0].d, false)} – ${fmtD(L.d, false)}`;
  $("#ov-foot").innerHTML = `Gold line: highest Fed rate priced at any meeting to January 2028 (right scale). The other line: dollar index (left scale). The priced peak is <b>${f(L.peak, 3)}%</b>, ${sgn((L.peak - mx.peak) * 100, 1)}bp from its high of ${f(mx.peak, 3)}% on ${fmtD(mx.d, false)}; easing priced after the peak is <b>${f(L.ease, 1)}bp</b> against ${f(p20.ease, 1)}bp a month ago. 60-day correlation of the two levels: ${sgn(corr, 2)}.`;
}
function nfpTable(B, M) {
  if (!B) return;
  const dx = IT.dxy.hist, jp = IT.usdjpy.hist, chg = (h, d) => { const i = h.d.indexOf(d); return i > 0 ? (h.c[i] / h.c[i - 1] - 1) * 100 : null; };
  const rows = B.filter((r) => r.actual != null).map((r) => ({ ...r, surp: r.actual - r.v3, dxy: chg(dx, r.release), jpy: chg(jp, r.release) })).filter((r) => r.dxy != null);
  $("#t-nfp tbody").innerHTML = rows.slice().reverse().map((r) => `<tr><td>${fmtD(r.month + "-01", true).replace(/^1 /, "")}</td><td>${fmtD(r.release, false)}</td><td class="r num">${sgn(r.actual, 0)}k</td><td class="r num">${sgn(r.v3, 0)}k</td><td class="r num ${r.surp > 0 ? "pos" : "neg"}">${sgn(r.surp, 0)}k</td><td class="r num ${r.dxy > 0 ? "pos" : "neg"}">${sgn(r.dxy, 2)}%</td><td class="r num ${r.jpy > 0 ? "pos" : "neg"}">${sgn(r.jpy, 2)}%</td></tr>`).join("");
  const n = rows.length, mx = rows.reduce((s, r) => s + r.surp, 0) / n, my = rows.reduce((s, r) => s + r.dxy, 0) / n;
  const beta = rows.reduce((s, r) => s + (r.surp - mx) * (r.dxy - my), 0) / rows.reduce((s, r) => s + (r.surp - mx) ** 2, 0);
  const corr = rows.reduce((s, r) => s + (r.surp - mx) * (r.dxy - my), 0) / Math.sqrt(rows.reduce((s, r) => s + (r.surp - mx) ** 2, 0) * rows.reduce((s, r) => s + (r.dxy - my) ** 2, 0));
  const L = rows.at(-1), implied = my + beta * (L.surp - mx);
  $("#nfp-foot").innerHTML = `Over ${n} reports the dollar index moved <b>${sgn(beta * 100, 2)}%</b> per 100k of surprise (correlation ${f(corr, 2)}). The latest print (${sgn(L.actual, 0)}k, ${sgn(L.surp, 0)}k against the nowcast) implied ${sgn(implied, 2)}%; the dollar moved ${sgn(L.dxy, 2)}%.` +
    (M ? ` Next report ${fmtD(M.now_release, false)}: nowcast <b>${sgn(M.now_v3, 0)}k</b> (80% range ${sgn(M.now_v3 + M.band.q10, 0)}k to ${sgn(M.now_v3 + M.band.q90, 0)}k)${M.rev_next ? `, with about ${sgn(M.rev_next.expected, 0)}k of revisions expected to the two prior months` : ""}.` : "");
}

// ---------------------------------------------------------------- ideas and options
function ideas() {
  $("#i-spot").innerHTML = (CM?.ideas?.spot || []).map((x) => {
    const s = x.k && (x.k.startsWith("x:") ? crossSeries(CROSSES.find((c) => c[0] === x.k.slice(2))) : IT[x.k]);
    const last = s ? s.hist.c.at(-1) : null, cy = s && s.base && s.quote ? (yld(s.base) ?? NaN) - (yld(s.quote) ?? NaN) : null, sign = x.side === "short" ? -1 : 1;
    const dp = s && dpLo(s);
const lq = ONSHORE.includes(x.k) ? LV.q[x.k]?.px : null;   // onshore closes can carry a stray New York print
    const sym = s ? s.name : String(x.k || "").replace("x:", ""), tm = String(x.title || "").match(/^(?:Long|Short) \S+ \(([^)]+)\):?\s*(\S.*)$/);
    return `<li><div class="tk"><span class="side ${x.side === "short" ? "short" : "long"}">${x.side === "short" ? "Short" : "Long"}</span><b>${esc(sym)}</b>${tm ? `<span class="stt">${esc(tm[1][0].toUpperCase() + tm[1].slice(1))}</span>` : ""}</div><div class="bd"><h4>${esc(tm ? tm[2][0].toUpperCase() + tm[2].slice(1) : x.title)}</h4><dl><dt>${lq ? "Last price" : "Last close"}</dt><dd>${lq ? f(lq, dp) : last != null ? f(last, dp) : "–"}</dd>${cy != null && isFinite(cy) ? `<dt>Carry a year</dt><dd class="${sign * cy < 0 ? "neg" : "pos"}">${sgn(sign * cy, 2)}%</dd>` : ""}</dl><p>${esc(x.levels || "")}</p><details><summary>Why this trade</summary><p>${x.why}</p></details></div></li>`;
  }).join("");
  const O = CM?.ideas?.options || [];
  $("#t-opt thead").innerHTML = `<tr><th>Structure</th><th>Pair</th><th class="r">Strike / barrier</th><th>Expiry</th><th class="r">Spot</th><th class="r">Forward</th><th class="r">Vol used</th><th class="r">Price</th><th class="r">Payout ratio</th></tr>`;
  $("#t-opt tbody").innerHTML = O.map((o) => {
    const x = IT[o.k]; if (!x) return "";
    const inp = optInputs(x, o.expiry), g = gk({ ...inp, K: o.K, K2: o.K2, H: o.H, type: o.type }), dp = dpLo(x);
    const price = g.digital ? `${f(g.px * 100, 1)}%` : `${f(g.px / inp.S * 100, 2)}% of notional`;
    const ratio = g.digital ? `${f(1 / g.px, 1)}x` : g.max ? `${f(g.max / g.px, 1)}x` : "–";
    const strike = o.type === "cs" || o.type === "ps" ? `${f(o.K, dp)} / ${f(o.K2, dp)}` : f(o.K ?? o.H, dp);
    return `<tr class="hw"><td><b>${o.side === "sell" ? "Sell " : "Buy "}${TYPE[o.type]}</b></td><td>${esc(x.name)}</td><td class="r num">${strike}</td><td>${fmtD(o.expiry, false)}</td><td class="r num">${f(inp.S, dp)}</td><td class="r num">${f(g.F, dp)}</td><td class="r num">${f(inp.volPct, 1)}%</td><td class="r num"><b>${price}</b></td><td class="r num">${ratio}</td></tr><tr class="why"><td colspan="9"><details><summary>Why this option</summary><p>${o.why}</p></details></td></tr>`;
  }).join("");
  $("#opt-foot").innerHTML = "Digital and touch prices are the cost per unit of payout (25% = pay 25 to receive 100). Payout ratio is payout ÷ cost (for spreads, the maximum value ÷ cost). " + (CM?.ideas?.optNote || "");
}
function pricer() {
  const pairs = D.items.filter((x) => x.k !== "dxy");
  const sel = (id, opts, v) => `<select id="${id}">${opts.map(([k, t]) => `<option value="${k}"${k === v ? " selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
  $("#pr-in").innerHTML = `<label>Pair${sel("p-k", pairs.map((x) => [x.k, x.name]), "usdjpy")}</label><label>Type${sel("p-t", Object.entries(TYPE), "dput")}</label>
    <label>Strike / barrier<input id="p-K" type="number" step="any"></label><label>Second strike<input id="p-K2" type="number" step="any"></label>
    <label>Expiry<input id="p-e" type="date"></label><label>Volatility %<input id="p-v" type="number" step="0.1"></label>
    <label>Quote ccy rate %<input id="p-rd" type="number" step="0.01"></label><label>Base ccy rate %<input id="p-rf" type="number" step="0.01"></label><label>Notional or payout<input id="p-n" type="number" step="any" value="1000000"></label>`;
  const set = () => {
    const x = IT[$("#p-k").value], inp = optInputs(x, $("#p-e").value || addDays(91));
    $("#p-v").value = inp.volPct.toFixed(1); $("#p-rd").value = (inp.rd * 100).toFixed(2); $("#p-rf").value = (inp.rf * 100).toFixed(2);
    const s = x.hist.c.at(-1), t = $("#p-t").value, dn = t === "put" || t === "dput" || t === "ps" ? -1 : 1;
    $("#p-K").value = (s * (1 + dn * 0.03)).toFixed(dpLo(x)); $("#p-K2").value = (s * (1 + dn * 0.06)).toFixed(dpLo(x));
    calc();
  };
  const addDays = (n) => new Date(Date.parse(IT.dxy.hist.d.at(-1)) + n * 864e5).toISOString().slice(0, 10);
  $("#p-e").value = addDays(91);
  const calc = () => {
    const x = IT[$("#p-k").value], t = $("#p-t").value, K = +$("#p-K").value, K2 = +$("#p-K2").value, S = x.hist.c.at(-1), dp = dpLo(x);
    const T = Math.max(1, (Date.parse($("#p-e").value) - Date.parse(x.hist.d.at(-1))) / 864e5) / 365, N = +$("#p-n").value || 0;
    const g = gk({ S, K, K2, H: K, T, rd: +$("#p-rd").value / 100, rf: +$("#p-rf").value / 100, v: +$("#p-v").value / 100, type: t });
    const cost = g.digital ? g.px * N : g.px * N; // quote currency
    const out = [
      ["Price", g.digital ? f(g.px * 100, 2) + "%" : f(g.px, dp + 1) + " " + x.quote, g.digital ? "cost per 100 of payout" : `${f(g.px / S * 100, 3)}% of base notional`],
      ["Premium", f(cost, 0) + " " + x.quote, g.digital ? `for a payout of ${f(N, 0)} ${x.quote}` : `on ${f(N, 0)} ${x.base}`],
      ["Forward", f(g.F, dp), `spot ${f(S, dp)}; ${sgn((g.F - S) / pipOf(x), 1)} pips`],
      [g.prob != null ? "Probability" : g.digital ? "Risk-neutral prob." : g.max ? "Max payout ÷ cost" : "Breakeven", g.prob != null ? f(g.prob * 100, 1) + "%" : g.digital ? f(g.px / Math.exp(-(+$("#p-rd").value / 100) * T) * 100, 1) + "%" : g.max ? f(g.max / g.px, 2) + "x" : f(t === "call" ? K + g.px : K - g.px, dp), g.prob != null ? (t === "ot" ? "of touching before expiry" : "of never touching") : g.digital ? "of finishing in the money" : g.max ? "if spot finishes beyond the second strike" : "at expiry"],
    ];
    $("#pr-out").innerHTML = out.map(([a, b, c]) => `<div><span>${a}</span><b>${b}</b><span>${c}</span></div>`).join("");
    $("#pr-foot").textContent = `${TYPE[t]} on ${x.name}, ${f(T * 365, 0)} days. Digitals and touches pay in ${x.quote}. The second strike is used only by spreads. Indicative model value, not a dealer quote.`;
  };
  ["#p-k", "#p-t"].forEach((s) => ($(s).onchange = set));
  ["#p-K", "#p-K2", "#p-e", "#p-v", "#p-rd", "#p-rf", "#p-n"].forEach((s) => ($(s).oninput = calc));
  $("#p-e").onchange = () => { const x = IT[$("#p-k").value]; $("#p-v").value = optInputs(x, $("#p-e").value).volPct.toFixed(1); calc(); };
  set();
}

// ---------------------------------------------------------------- live quotes
// The panel opens on the server snapshot (data/quotes.json, refreshed every 15 minutes), then polls the same
// real-time feeds straight from the browser: CNBC every 15 seconds, TradingView for any pair CNBC lacks or has
// not updated. Each row is tagged Live (traded in the last 20 minutes), Delayed (the browser cannot reach the
// feeds, so the price is the snapshot) or Last (no trade for 20 minutes or more: the market is shut).
const LIVE_MIN = 20, POLL_MS = 15e3;
const CNBC_Q = "https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&events=1&symbols=";
const TV_SCAN = "https://scanner.tradingview.com/global/scan";
const LV = { q: {}, snapAt: null, liveAt: 0, tvAt: 0, fails: 0, n: 0 };
const numS = (x) => { const v = parseFloat(String(x ?? "").replace(/[^0-9.\-]/g, "")); return isFinite(v) ? v : null; };
// CNBC stamps end in -0500; add the colon so Safari parses them too
const tParse = (s) => { if (!s) return null; const t = Date.parse(String(s).replace(/([+-]\d{2})(\d{2})$/, "$1:$2")); return isFinite(t) ? t : null; };
// TradingView re-stamps some onshore pairs over the weekend without a trade; such a stamp is not a trade time
const wkStamp = (t) => { const d = new Date(t), wd = d.getUTCDay(); return wd === 6 || (wd === 0 && d.getUTCHours() < 20); };
const sgt = (t, o) => new Date(t).toLocaleString("en-GB", { timeZone: "Asia/Singapore", ...o });
function takeQuote(k, px, t, src, live) {
  const x = LV.q[k]; if (!x || px == null) return;
  // a newer trade wins; a quote with no trade time only fills a gap
  if (x.px == null || (t && (!x.t || t >= x.t))) Object.assign(x, { px, t: t || x.t, src, live });
  else if (live && t && x.t - t < 2 * 6e4) x.live = true;   // the feed confirms the price we hold (CNBC stamps whole minutes)
}
function snapshot(S) {
  // quotes.json if present; otherwise the quotes stored with the two-hourly build in fx.json
  for (const x of D.items) LV.q[x.k] = LV.q[x.k] || { k: x.k, name: x.name, grp: x.grp, base: x.base, quote: x.quote, cn: x.cn, tv: x.tv, px: null, t: null };
  if (S?.q) for (const [k, s] of Object.entries(S.q)) {
    if (!LV.q[k]) LV.q[k] = { k, name: s.name, grp: s.grp, base: s.base, quote: s.quote, px: null, t: null, prev: s.prev };
    LV.q[k].cn = LV.q[k].cn || s.cn; LV.q[k].tv = LV.q[k].tv || s.tv;
    takeQuote(k, s.px, s.time ? Date.parse(s.time) : null, s.src, false);
  }
  for (const x of D.items) if (x.live?.px != null) takeQuote(x.k, x.live.px, x.live.time && !(x.live.src === "TradingView" && wkStamp(Date.parse(x.live.time))) ? Date.parse(x.live.time) : null, x.live.src, false);
  const su = S?.updated || D.updated; if (su && (!LV.snapAt || Date.parse(su) > LV.snapAt)) LV.snapAt = Date.parse(su);
}
async function poll() {
  const xs = Object.values(LV.q); let ok = false;
  const cn = xs.filter((x) => x.cn).map((x) => x.cn);
  try {
    const r = await fetch(CNBC_Q + encodeURIComponent(cn.join("|")), { cache: "no-store" });
    if (r.ok) {
      const j = await r.json(), by = {};
      for (const q of j?.FormattedQuoteResult?.FormattedQuote || []) by[q.symbol] = q;
      for (const x of xs) { const q = by[x.cn]; if (q && numS(q.last) != null) { takeQuote(x.k, numS(q.last), tParse(q.last_time), "CNBC", true); ok = true; } }
    }
  } catch (e) { /* blocked or offline: keep the snapshot */ }
  // TradingView, at most once a minute, for pairs that CNBC did not update in the last 20 minutes
  const now = Date.now(), need = xs.filter((x) => x.tv && (!x.live || !x.t || now - x.t > LIVE_MIN * 6e4));
  if (need.length && now - LV.tvAt > 60e3) {
    LV.tvAt = now;
    try {
      const r = await fetch(TV_SCAN, { method: "POST", headers: { "Content-Type": "text/plain;charset=UTF-8" }, body: JSON.stringify({ symbols: { tickers: need.map((x) => x.tv) }, columns: ["close", "update_time"] }) });
      if (r.ok) {
        const j = await r.json(), by = Object.fromEntries((j.data || []).map((d) => [d.s, d.d]));
        for (const x of need) { const d = by[x.tv]; if (d?.[0] != null) { const t = d[1] ? d[1] * 1000 : null; takeQuote(x.k, d[0], t && !wkStamp(t) ? t : null, "TradingView", true); ok = true; } }
      }
    } catch (e) { /* ignore */ }
  }
  if (ok) { LV.liveAt = Date.now(); LV.fails = 0; } else LV.fails++;
}
// the global FX week runs from Sunday 21:00 to Friday 22:00 UTC (Wellington open to the New York close)
const fxWeekend = (t) => { const d = new Date(t), wd = d.getUTCDay(), h = d.getUTCHours(); return wd === 6 || (wd === 5 && h >= 22) || (wd === 0 && h < 21); };
function status(x, now, streaming) {
  if (!x.t || fxWeekend(now)) return ["last", "Last"];
  const age = Math.max(0, (now - x.t) / 6e4);   // a device clock running slow must not give negative ages
  if (streaming && x.live) return age <= LIVE_MIN ? ["live", "Live"] : ["last", "Last"];
  // snapshot: a price that was trading when the snapshot was taken is delayed; one that was not is the last trade
  if (LV.snapAt && (LV.snapAt - x.t) / 6e4 > LIVE_MIN) return ["last", "Last"];
  return ["del", "Delayed", age < 60 ? Math.round(age) + " min" : Math.floor(age / 60) + " h " + Math.round(age % 60) + " min"];
}
function prevClose(x) {
  // previous New York close from the daily history, dated before the quote's New York trading day
  const h = IT[x.k]?.hist; if (!h || !x.t) return x.prev ?? null;
  const day = new Date(x.t).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  let i = h.d.length - 1; while (i >= 0 && h.d[i] >= day) i--;
  return i >= 0 ? h.c[i] : null;
}
let lseg = "Dollar";
function liveQuotes() {
  const now = Date.now(), streaming = LV.liveAt && now - LV.liveAt < 90e3, tags = [];
  const rows = GROUPS.map(([g, gn]) => {
    const xs = Object.values(LV.q).filter((x) => x.grp === g && x.px != null); if (!xs.length) return "";
    const cells = xs.map((x) => {
      const dp = dpOf(x), pc = prevClose(x), d = pc ? (x.px / pc - 1) * 100 : null, [cls, lab, ago] = status(x, now, streaming);
      tags.push(cls);
      const t = x.t ? (now - x.t > 12 * 36e5 ? sgt(x.t, { weekday: "short", day: "numeric", month: "short" }) + " " : "") + sgt(x.t, { hour: "2-digit", minute: "2-digit" }) : "";
      return `<button type="button" data-k="${x.k}" title="${lab}${ago ? ", " + ago : ""}${t ? `, ${t} SGT` : ""}"><b>${esc(x.name.replace("Dollar index (DXY)", "Dollar index"))}</b><span>${f(x.px, dp)}</span><span class="${d > 0 ? "pos" : d < 0 ? "neg" : ""}">${d == null ? "–" : sgn(d, 2) + "%"}</span></button>`;
    });
    return [g, cells];
  }).filter(Boolean);
  const by = Object.fromEntries(rows), cr = by.cross || [], half = Math.ceil(cr.length / 2);
  const blocks = [["Dollar", "Dollar pairs", [...(by.idx || []), ...(by.g10 || [])]], ["Asia", "Asia and Mexico", [...(by.asia || []), ...(by.em || [])]], ["Crosses", "Crosses", cr.slice(0, half)], ["Crosses", "More crosses", cr.slice(half)]].filter((b) => b[2].length);
  if (!$("#lq-seg").innerHTML) seg($("#lq-seg"), ["Dollar", "Asia", "Crosses"], lseg, (v) => { lseg = v; document.querySelectorAll("#lq-body .lqg").forEach((b) => b.classList.toggle("sel", b.dataset.g === lseg)); });
  const had = document.activeElement?.closest?.("#lq-body button")?.dataset.k;
  $("#lq-body").innerHTML = blocks.map(([g, n, c]) => `<div class="lqg${g === lseg ? " sel" : ""}" data-g="${g}"><h3>${n}</h3>${c.join("")}</div>`).join("") || "<p>Quotes not available yet.</p>";
  if (had) $(`#lq-body button[data-k="${had}"]`)?.focus({ preventScroll: true });
  const mode = tags.includes("live") && streaming ? "live" : tags.includes("del") || tags.includes("live") ? "del" : "last";
  const m = $("#lq-mode"); if (m) { m.className = "st " + mode; m.textContent = { live: "Live", del: "Delayed", last: "Closed" }[mode]; }
  const nLive = tags.filter((c) => c === "live").length;
  $("#lq-when").innerHTML = fxWeekend(now)
    ? `<b>Weekend: FX is shut</b>, last trades shown, checked ${sgt(now, { hour: "2-digit", minute: "2-digit" })} SGT`
    : streaming
    ? `<b>Streaming, ${sgt(LV.liveAt, { hour: "2-digit", minute: "2-digit", second: "2-digit" })} SGT</b>, ${nLive} of ${tags.length} trading now`
    : `<b>Prices from ${LV.snapAt ? sgt(LV.snapAt, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "–"} SGT</b>, ${LV.n ? "live feed unreachable from this browser" : "connecting to the live feed…"}`;
}
function startLive() {
  const tick = async () => {
    if (document.hidden) return;
    LV.n++;
    // back off to once a minute after repeated failures (blocked by a network or an extension)
    if (LV.fails >= 4 && LV.n % 4) { liveQuotes(); return; }
    await poll(); liveQuotes();
  };
  tick(); setInterval(tick, POLL_MS);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
  // refresh the snapshot too, in case the browser cannot reach the feeds
  setInterval(() => { if (document.hidden) return; fetch("data/quotes.json?t=" + Date.now(), { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((S) => { if (S) { snapshot(S); liveQuotes(); } }).catch(() => {}); }, 5 * 6e4);
  $("#lq-body").onclick = (e) => { const r = e.target.closest("button[data-k]"); if (!r || !IT[r.dataset.k]) return; pick(r.dataset.k); $("#chart").scrollIntoView({ behavior: "smooth" }); };
}

function palette() { C = { ink: col("--ink"), red: col("--red"), blue: col("--blue"), mute: col("--mute"), rule: col("--rule"), hl: col("--gold"), gold: "#c98a1b", green: "#1f9a7f", violet: "#8a63c9" }; }
const getQ = () => fetch("data/quotes.json?t=" + Date.now(), { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
Promise.all([get("data/fx.json"), get("data/commentary.json"), get("../us-rates/data/sofr.json"), get("../payrolls/data/backtest.json"), get("../payrolls/data/meta.json"), getQ()]).then(([d, c, s, b, m, q]) => {
  if (!d) { $("#recap-when").textContent = "Data not available yet."; return; }
  D = d; CM = c; IT = Object.fromEntries(d.items.map((x) => [x.k, x])); YL = Object.fromEntries((d.yields || []).map((y) => [y.ccy, y]));
  palette();
  const run = (fn, ...a) => { try { return fn(...a); } catch (e) { console.error(e); } };
  run(recap); run(strength); run(top); run(board); run(rv); run(snapshot, q); run(liveQuotes); run(startLive); run(nfpTable, b, m); run(ideas); run(pricer);
  $("#ch-sel").innerHTML = GROUPS.map(([g, gn]) => `<optgroup label="${gn}">${d.items.filter((x) => x.grp === g).map((x) => `<option value="${x.k}">${esc(x.name)}</option>`).join("")}</optgroup>`).join("") +
    ((syn) => (syn.length ? `<optgroup label="Synthetic crosses">${syn.map((cx) => `<option value="x:${cx[0]}">${esc(cx[0])}</option>`).join("")}</optgroup>` : ""))(CROSSES.filter((cx) => !realX(cx[0])));
  $("#ch-sel").onchange = (e) => pick(e.target.value);
  seg($("#ch-range"), Object.keys(RANGES), range, (k) => { range = k; draw.setRange && draw.setRange(); });
  pick(c?.focus && (IT[c.focus] || c.focus.startsWith("x:")) ? c.focus : "dxy");
  run(overlaySofr, s);
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => { palette(); draw(); });
});
})();
