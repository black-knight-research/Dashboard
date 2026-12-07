/* Taiwan tab: TWD IRS term structure and tenor candles, USDTWD with NDF forwards and implied yields,
   foreign equity flows vs the dollar (research and walk-forward backtest), 2330 futures vs spot */
(() => {
const V = "?v=" + Math.floor(Date.now() / 6e5);
const get = (f) => fetch("data/" + f + V).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const f = (x, d = 2) => (x == null || !isFinite(x) ? "–" : (+x).toFixed(d));
const sg = (x, d = 1) => (x == null || !isFinite(x) ? "–" : (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(d));
const num = (x, d = 0) => (x == null || !isFinite(x) ? "–" : (+x).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }));
const ord = (x) => { if (x == null || !isFinite(x)) return "–"; const n = Math.round(x), t = n % 100, u = n % 10; return n + (t >= 11 && t <= 13 ? "th" : u === 1 ? "st" : u === 2 ? "nd" : u === 3 ? "rd" : "th"); };
const ycls = (x) => (x > 0 ? "neg" : x < 0 ? "pos" : "");      // yields up = red
const fmtD = (s) => (!s ? "–" : new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }));
const col = (v) => { const e = document.createElement("i"); e.style.color = `var(${v})`; document.body.appendChild(e); const c = getComputedStyle(e).color; e.remove(); return c; };
let C = {};
const palette = () => (C = { ink: col("--ink"), red: col("--red"), blue: col("--blue"), mute: col("--mute"), rule: col("--rule"), gold: "#b7791f", green: "#2f855a", violet: "#7b4fc9" });
const charts = {};
function chart(id, cfg) {
  if (charts[id]) charts[id].destroy();
  const el = document.getElementById(id); if (!el || !window.Chart) return;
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
const RANGES = { "3M": 66, "6M": 130, "1Y": 260, "2Y": 520, "3Y": 800 };
function rangeBar(el, def, cb) {
  el.innerHTML = Object.keys(RANGES).map((k) => `<button type="button" aria-pressed="${k === def}">${k}</button>`).join("");
  el.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; el.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); cb(RANGES[b.textContent]); };
  return RANGES[def];
}
let IRS, FX, FL, TS, SM;

// ---------------------------------------------------------------- live rates and news (left column)
// live.json and news.json are rewritten every 15 minutes by taiwan/scripts/live.py; the page re-reads them every
// 2 minutes and polls CNBC's real-time USD/TWD quote straight from the browser every 15 seconds.
const sgt = (t, o) => new Date(t).toLocaleString("en-GB", { timeZone: "Asia/Singapore", ...o });
const hm = (t) => sgt(t, { hour: "2-digit", minute: "2-digit" });
const dhm = (t) => (Date.now() - Date.parse(t) > 18 * 36e5 ? sgt(t, { weekday: "short", day: "numeric", month: "short" }) + " " : "") + hm(t);
const agoS = (t) => { const m = (Date.now() - Date.parse(t)) / 6e4; return m < 1 ? "just now" : m < 60 ? Math.round(m) + " min ago" : m < 1440 ? Math.round(m / 60) + "h ago" : Math.round(m / 1440) + "d ago"; };
let LV = null, NW = null;
const TWQ = { px: null, t: null, prev: null, src: null, live: false, at: 0 };
function newsBox(N) {
  if (N) NW = N;
  N = NW; if (!N || !N.items || !N.items.length) return;
  const safe = (u) => (/^https?:\/\//i.test(u || "") ? u : "#");
  $("#news-list").innerHTML = N.items.slice(0, 8).map((r) => `<li${r.tick ? ' class="tick"' : ""}><a href="${esc(safe(r.url))}" target="_blank" rel="noopener noreferrer">${esc(r.title)}</a><small>${esc(r.source)} · <time datetime="${esc(r.at)}">${dhm(r.at)} SGT</time> · ${agoS(r.at)}</small></li>`).join("");
  const ck = N.checked || N.asof;
  $("#news-f").innerHTML = `Newest first: Taiwan FX and rates headlines in English and Chinese from Google News, with times as published. <b>Checked ${ck ? dhm(ck) + " SGT" : "–"}</b>; refreshed every 15 minutes 06:00–24:00 SGT on weekdays, hourly overnight and every 3 hours at weekends.`;
  $("#news").hidden = false;
}
// latest TAIFEX curve published today, if it is newer than the end-of-day history in irs.json
function liveCurve() {
  const S = LV?.irs?.snaps || []; if (!S.length || !IRS) return null;
  const s = S[S.length - 1], base = IRS.d.reduce((k, d, i) => (d < LV.irs.date ? i : k), -1);
  if (base < 0) return null;
  const at = (t) => { const i = s.tenors.indexOf(t); return i < 0 ? null : s.v[i]; };
  return { s, at, base, baseDate: IRS.d[base], chg: (t) => (at(t) == null || IRS.eod[t]?.[base] == null ? null : Math.round((at(t) - IRS.eod[t][base]) * 1e4) / 100) };
}
function snapWhen(s) {
  if (s.type === "B") return "pre-open curve (the last close carried over)";
  return `${s.label.toLowerCase()} curve, ${s.exact ? "published " : "out by "}${hm(s.seen)} SGT`;
}
function liveBox() {
  const now = Date.now(), rows = [], c = liveCurve();
  // USD/TWD: live from the browser, else the 15-minute snapshot
  const fx = TWQ.px != null ? TWQ : LV?.fx ? { ...LV.fx, t: LV.fx.time ? Date.parse(LV.fx.time) : null, live: false } : null;
  if (fx) {
    const age = fx.t ? (now - fx.t) / 6e4 : 1e9, closed = age > 20;
    const tag = closed ? ["last", "Last"] : fx.live ? ["live", "Live"] : ["del", "Delayed"];
    const d = fx.prev ? fx.px - fx.prev : null;
    rows.push(`<tr><td>USD/TWD<small><i class="st ${tag[0]}">${tag[1]}</i>${fx.t ? dhm(fx.t) + " SGT" : ""} · ${esc(fx.src || "")}</small></td><td class="r"><b>${f(fx.px, 3)}</b></td><td class="r ${d > 0 ? "neg" : d < 0 ? "pos" : ""}">${d == null ? "–" : sg(d, 3)}</td></tr>`);
  }
  if (c && !(IRS.asof >= LV.irs.date)) {
    const tag = c.s.type === "B" ? ["last", "Pre-open"] : c.s.type === "E" ? ["last", "Close"] : ["del", "Delayed"];
    for (const t of ["1Y", "2Y", "5Y", "10Y"]) {
      const v = c.at(t), ch = c.chg(t);
      rows.push(`<tr><td>${t} TWD IRS<small><i class="st ${tag[0]}">${tag[1]}</i>${c.s.type === "B" ? "TAIFEX pre-open" : `TAIFEX ${c.s.label.toLowerCase()} ${hm(c.s.seen)} SGT`}</small></td><td class="r"><b>${f(v, 3)}%</b></td><td class="r ${ycls(ch)}">${ch == null ? "–" : sg(ch, 1) + "bp"}</td></tr>`);
    }
  } else if (IRS) {   // nothing published yet today: the last close
    const T = Object.fromEntries(IRS.table.map((r) => [r.t, r]));
    for (const t of ["1Y", "2Y", "5Y", "10Y"]) rows.push(`<tr><td>${t} TWD IRS<small><i class="st last">Close</i>TAIFEX ${fmtD(IRS.asof)}</small></td><td class="r"><b>${f(T[t]?.y, 3)}%</b></td><td class="r ${ycls(T[t]?.d1)}">${T[t]?.d1 == null ? "–" : sg(T[t].d1, 1) + "bp"}</td></tr>`);
  }
  $("#lv-body").innerHTML = rows.join("") || `<tr><td colspan="3">Live levels not available yet.</td></tr>`;
  const m = $("#lv-mode"); if (m) { const on = TWQ.live && TWQ.t && now - TWQ.t < 20 * 6e4; m.className = "st " + (on ? "live" : "del"); m.textContent = on ? "Live" : "Delayed"; }
  const pub = (LV?.published?.I || []).map((x) => x.at).sort(), mid = pub.length ? pub[Math.floor(pub.length / 2)] : null;
  $("#lv-when").innerHTML = `<b>USD/TWD ${TWQ.live ? "streaming" : "snapshot"} · ${TWQ.at ? sgt(TWQ.at, { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : LV?.updated ? hm(LV.updated) : "–"} SGT</b>`;
  $("#lv-note").innerHTML = `USD/TWD: CNBC's real-time quote, checked by this page every 15 seconds; change against the prior close. TWD IRS: there is no free real-time swap feed, so these are TAIFEX's evaluation curves for cleared swaps as TAIFEX publishes them: pre-open (the last close carried over), intraday${mid ? ` (usually out around ${mid} SGT)` : ""} and end of day, each with the time this site first saw it (checked every 15 minutes); change in bp against the last close${c ? ` (${fmtD(c.baseDate)})` : ""}.`;
  // the dated line at the top of the page
  const a = $("#asof-live"); if (a && c && c.s.type !== "B") a.innerHTML = ` · today's ${c.s.label.toLowerCase()} IRS curve <b>${hm(c.s.seen)} SGT</b>`;
}
async function pollTWD() {
  try {
    const r = await fetch("https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&events=1&symbols=TWD%3D", { cache: "no-store" });
    if (!r.ok) return false;
    const q = (await r.json())?.FormattedQuoteResult?.FormattedQuote?.[0], px = parseFloat(String(q?.last ?? "").replace(/[^0-9.\-]/g, ""));
    if (!isFinite(px)) return false;
    const t = Date.parse(String(q.last_time || "").replace(/([+-]\d{2})(\d{2})$/, "$1:$2")), prev = parseFloat(String(q.previous_day_closing ?? "").replace(/[^0-9.\-]/g, ""));
    Object.assign(TWQ, { px, t: isFinite(t) ? t : null, prev: isFinite(prev) ? prev : null, src: "CNBC", live: true, at: Date.now() });
    return true;
  } catch (e) { return false; }
}
function liveInit() {
  let fails = 0, n = 0;
  const tick = async () => { if (document.hidden) return; n++; if (fails >= 4 && n % 4) return; fails = (await pollTWD()) ? 0 : fails + 1; try { liveBox(); } catch (e) { console.error(e); } };
  tick(); setInterval(tick, 15e3);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
  const reread = () => Promise.all(["live.json", "news.json"].map((x) => fetch("data/" + x + "?t=" + Date.now(), { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null)))
    .then(([l, nw]) => { if (l) LV = l; if (nw) newsBox(nw); try { liveBox(); irsLive(); } catch (e) { console.error(e); } });
  setInterval(() => { if (!document.hidden) reread(); }, 120e3);
}
// today's TAIFEX curve beside the end-of-day table
function irsLive() {
  const c = liveCurve(), head = $("#t-irs thead tr"); if (!head) return;
  const on = c && c.s.type !== "B" && c.baseDate === IRS.asof;
  head.querySelectorAll(".lv").forEach((e) => e.remove()); $("#t-irs tbody").querySelectorAll(".lv").forEach((e) => e.remove());
  if (on) {
    head.children[1].insertAdjacentHTML("afterend", `<th class="r lv">Today<small>${esc(c.s.label)} ${hm(c.s.seen)}</small></th><th class="r lv">vs close</th>`);
    $("#t-irs tbody").querySelectorAll("tr").forEach((tr, i) => { const t = IRS.table[i].t, v = c.at(t), ch = c.chg(t);
      tr.children[1].insertAdjacentHTML("afterend", `<td class="r num lv"><b>${f(v, 3)}</b></td><td class="r num lv ${ycls(ch)}">${ch == null ? "–" : sg(ch)}</td>`); });
  }
  const usual = (k) => { const a = (LV?.published?.[k] || []).map((x) => x.at).sort(); return a.length ? a[Math.floor(a.length / 2)] : null; };
  const e = (LV?.irs?.snaps || []).find((x) => x.type === "E");
  $("#irs-live").innerHTML = !c ? "" : IRS.asof >= LV.irs.date
    ? `<b>Today:</b> the table holds today's TAIFEX close${e ? `, ${e.exact ? "published" : "out by"} ${hm(e.seen)} SGT` : ""}.`
    : on
    ? `<b>Today:</b> TAIFEX ${snapWhen(c.s)}, a delayed snapshot of where cleared TWD swaps are marked. Change against the ${fmtD(c.baseDate)} close. The curves below stay on end-of-day data until tonight's update.`
    : `<b>Today:</b> only the ${snapWhen(c.s)} so far${usual("I") ? `; the intraday curve usually appears around ${usual("I")} SGT${usual("E") ? ` and the close around ${usual("E")} SGT` : ""}` : ""}. Times are when this site first saw each curve (checked every 15 minutes).`;
}

// ---------------------------------------------------------------- view (top of page)
function view() {
  const t = Object.fromEntries(IRS.table.map((r) => [r.t, r])), fx = FX, fl = FL;
  const two = t["2Y"], ten = t["10Y"], s210 = IRS.spreads.find((s) => s.name === "2Y–10Y");
  $("#figs").innerHTML = [
    [f(two.y, 3) + "%", `2Y TWD IRS <em class="${ycls(two.d1)}">${sg(two.d1)}bp</em> on the day, ${sg(two.m1)}bp on the month`],
    [f(ten.y, 3) + "%", `10Y TWD IRS <em class="${ycls(ten.d1)}">${sg(ten.d1)}bp</em>; 2s10s ${sg(s210.now, 0)}bp`],
    [f(fx.spot, 3), `USDTWD (${esc(fx.spot_src)}, ${fmtD(fx.asof)}); 1Y forward ${sg(fx.term.find((r) => r.t === "1Y")?.pips, 0)} pips`],
    [`NT$${sg(fl.fl5, 0)}bn`, `Foreign net buying of Taiwan stocks, last 5 sessions (20 sessions: NT$${sg(fl.fl20, 0)}bn)`],
  ].map(([b, s]) => `<div><b>${b}</b><span>${s}</span></div>`).join("");
  $("#asof").innerHTML = `IRS and NDF curves <b>${fmtD(IRS.asof)}</b> (TAIFEX end of day)<span id="asof-live"></span> · flows <b>${fmtD(fl.asof)}</b> (TWSE) · 2330 futures <b>${fmtD(TS?.asof)}</b>`;
  // the desk view, written from the numbers
  const fix = t["3M"], one = t["1Y"], five = t["5Y"], imp3 = fx.term.find((r) => r.t === "3M"), wf = fl.results[0], ff = fl.results[1], lng = fl.results[2];
  const pos = fl.pos, pk = fl.pick, sigName = { flow1: "1-day foreign flow", flow3: "3-day foreign flow", flow5: "5-day foreign flow", flow10: "10-day foreign flow", flow20: "20-day foreign flow", eqmom5: "5-day TAIEX momentum", eqmom20: "20-day TAIEX momentum", fxmom5: "5-day USDTWD momentum", fxmom20: "20-day USDTWD momentum", carry: "USD–TWD carry", futpos5: "foreign TAIEX-futures positioning" };
  const P = [];
  P.push(`<p><b>Rates.</b> The 3M point, which sits on the 3M TAIBOR fixing, is ${f(fix.y, 3)}%. The curve then rises to ${f(one.y, 3)}% at 1Y, ${f(two.y, 3)}% at 2Y, ${f(five.y, 3)}% at 5Y and ${f(ten.y, 3)}% at 10Y, so 2s10s is ${sg(s210.now, 0)}bp (${sg(s210.m1, 0)}bp over the month, ${sg(s210.y1, 0)}bp over the year). ` +
    `Over the past month the 2Y moved ${sg(two.m1)}bp and the 10Y ${sg(ten.m1)}bp, so the curve has ${Math.abs(ten.m1) > Math.abs(two.m1) ? (ten.m1 > 0 ? "bear-steepened" : "bull-flattened") : (two.m1 > 0 ? "bear-flattened" : "bull-steepened")}. ` +
    `The 2Y sits at the ${ord(two.pct)} percentile of its 1-year range and the 10Y at the ${ord(ten.pct)}. Level shifts explain ${f(IRS.pca.share[0], 0)}% of daily curve moves this year and slope ${f(IRS.pca.share[1], 0)}%, so the curve mostly moves in parallel.</p>`);
  P.push(`<p><b>The dollar.</b> USDTWD is ${f(fx.spot, 3)}. Forward points are ${imp3.pips < 0 ? "negative" : "positive"} along the whole curve (${sg(imp3.pips, 0)} pips at 3M), because TWD rates are below USD rates. Backing the NDF forwards out against US Treasury bills gives an implied TWD yield of ${f(imp3.implied, 2)}% at 3M, against ${f(imp3.irs, 2)}% for the onshore 3M rate. ` +
    `That ${sg(imp3.basis_bp, 0)}bp gap is the offshore–onshore basis: ${imp3.basis_bp < 0 ? "offshore TWD is cheaper to borrow than onshore, which usually means offshore demand for USD (hedging, outflows) is pushing forwards down" : "offshore TWD costs more than onshore, which usually means offshore demand for TWD"}. ` +
    `Holding USD against TWD earns about ${num(fl.carry_bp_yr, 0)}bp a year in carry.</p>`);
  P.push(`<p><b>Foreign money and the currency.</b> Foreign investors' daily net buying of listed stocks and the TWD move together: NT$10bn of net foreign buying has gone with USDTWD ${sg(fl.beta_bp_per_10bn, 1)}bp on the day (correlation ${f(fl.corr0, 2)}), and the TAIEX return has a ${f(fl.eqcorr, 2)} correlation with USDTWD. ` +
    `The link is contemporaneous: yesterday's flows say much less about tomorrow's TWD (correlation ${f(fl.lags["1"], 2)} one day ahead, ${f(fl.lags["5"], 2)} five days ahead). ${fl.regime ? `The TWD Flow Regime Signal reads ${sg(fl.regime.now.sig, 2)}: <b>${esc(fl.regime.now.label.toLowerCase())}</b>${fl.regime.now.reg === 0 ? "" : ` for ${fl.regime.now.streak} session${fl.regime.now.streak === 1 ? "" : "s"}`}.` : ""}</p>`);
  P.push(`<p><b>Backtest and recommendation.</b> Out of sample since ${fmtD(fl.oos_start)}, the walk-forward model earned ${sg(wf.ann_bp, 0)}bp a year (Sharpe ${f(wf.sharpe, 2)}, t-stat ${f(wf.t, 2)}, worst drawdown ${num(wf.maxdd_bp, 0)}bp), against ${sg(lng.ann_bp, 0)}bp for simply holding USD and ${sg(ff.ann_bp, 0)}bp for a fixed follow-the-foreign-flow rule. ` +
    (pk ? `It currently trades the ${sigName[pk.signal] || pk.signal} with a ${pk.h}-day hold, ${pk.sign < 0 ? "with" : "against"} the flow (chosen on the prior year), and is <b>${pos > 0.25 ? "long USDTWD" : pos < -0.25 ? "short USDTWD (long TWD)" : "flat"}</b>. ` : "") +
    `When 5-day foreign flows have looked like today's, USDTWD rose over the next 5 sessions ${f(fl.cond.up_pct, 0)}% of the time (average ${sg(fl.cond.mean_bp, 1)}bp, ${fl.cond.n} cases). ${Math.abs(wf.t || 0) < 2 ? "The edge is not statistically strong (|t| below 2), so treat it as a tilt that sizes positions, not a stand-alone trade." : "The edge is statistically meaningful (|t| above 2)."}</p>`);
  $("#view-body").innerHTML = P.join("");
}

// ---------------------------------------------------------------- daily recap (recap.json, written after the 18:00 SGT update)
let RC = null;
function recap() {
  const box = $("#tw-recap"); if (!box || !RC || !RC.headline) return;
  $("#recap-when").innerHTML = `<b>Daily recap · ${esc(RC.updatedLabel || RC.updated)}</b>`;
  $("#recap-head").textContent = RC.headline;
  $("#recap-body").innerHTML = (RC.paras || []).map((p) => `<p>${p}</p>`).join("") +
    (RC.buckets?.length ? `<h3 class="sub">Curve buckets: rich or cheap</h3><div class="buckets">${RC.buckets.map((b) => `<div><b>${esc(b.bucket)}</b> <span class="tag ${b.view === "Rich" ? "neg" : b.view === "Cheap" ? "pos" : ""}">${esc(b.view)}</span><p>${b.text}</p></div>`).join("")}</div>` : "") +
    (RC.data?.length ? `<h3 class="sub">Data releases and policy</h3><div class="scroll"><table class="mini"><thead><tr><th>Date</th><th>Release</th><th>Actual</th><th>Prior / consensus</th><th>Read-across for rates and TWD</th></tr></thead><tbody>${RC.data.map((r) => `<tr><td>${esc(r.date)}</td><td class="w">${esc(r.name)}</td><td class="w2">${esc(r.actual)}</td><td class="w2">${esc(r.prior)}</td><td class="n">${esc(r.impact)}</td></tr>`).join("")}</tbody></table></div>` : "") +
    (RC.trades?.length ? `<h3 class="sub">Trade ideas</h3><ul class="trades">${RC.trades.map((t) => `<li><b>${esc(t.name)}</b> ${t.text} <span class="mute">Entry ${esc(t.entry)} · target ${esc(t.target)} · stop ${esc(t.stop)}</span></li>`).join("")}</ul>` : "");
  box.hidden = false;
}

// ---------------------------------------------------------------- IRS: curve and table
function irsCurve() {
  const T = IRS.tenors, lab = { now: "Latest", w1: "1 week ago", m1: "1 month ago", m3: "3 months ago", y1: "1 year ago" }, colr = { now: C.red, w1: C.ink, m1: C.blue, m3: C.gold, y1: C.mute };
  const short = { w1: "1W", m1: "1M", m3: "3M", y1: "1Y" }, opts = ["w1", "m1", "m3", "y1", "all"].filter((k) => k === "all" || IRS.curves[k]);
  let cmp; try { cmp = localStorage.getItem("tw-curve-cmp"); } catch (e) {} if (!opts.includes(cmp)) cmp = "w1";
  const chg = (k) => IRS.curves.now.map((v, i) => (v == null || IRS.curves[k][i] == null ? null : Math.round((v - IRS.curves[k][i]) * 1e4) / 100));
  $("#cv-pick").innerHTML = opts.map((k) => `<button type="button" data-k="${k}" aria-pressed="${k === cmp}">${k === "all" ? "All" : "vs " + lab[k]}</button>`).join("");
  $("#cv-pick").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; cmp = b.dataset.k; try { localStorage.setItem("tw-curve-cmp", cmp); } catch (e) {}
    $("#cv-pick").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); drawCurve(); };
  const drawCurve = () => {
    const keys = cmp === "all" ? Object.keys(IRS.curves) : ["now", cmp], hist = keys.filter((k) => k !== "now");
    chart("c-curve", { type: "line", data: { labels: T, datasets: keys.map((k) => ({ label: lab[k], data: IRS.curves[k], borderColor: colr[k], borderDash: k === "y1" ? [4, 3] : undefined, borderWidth: k === "now" ? 2.6 : 1.6, pointRadius: k === "now" ? 3 : cmp === "all" ? 0 : 2 })) },
      options: { scales: { y: { ticks: { callback: (v) => v.toFixed(2) + "%" } } }, plugins: { tooltip: { callbacks: { label: (it) => `${it.dataset.label}: ${f(it.raw, 3)}%` } } } } });
    const one = hist.length === 1;
    chart("c-curve-chg", { type: "bar", data: { labels: T, datasets: hist.map((k) => ({ label: `vs ${short[k]}`, data: chg(k),
        backgroundColor: one ? chg(k).map((v) => alpha(v > 0 ? C.red : C.blue, 0.75)) : alpha(colr[k], 0.75), borderWidth: 0, barPercentage: one ? 0.7 : 0.9 })) },
      options: { interaction: { mode: "index", intersect: false }, plugins: { legend: { display: !one }, tooltip: { callbacks: { label: (it) => `${it.dataset.label}: ${sg(it.raw, 1)}bp` } } },
        scales: { x: { ticks: { maxTicksLimit: 15 } }, y: { ticks: { callback: (v) => v + "bp", maxTicksLimit: 5 } } } } });
    $("#cv-chg-h").innerHTML = one ? `<b>Change since ${lab[hist[0]].toLowerCase()}</b>, bp (latest minus then; red = rates up)` : `<b>Change in each tenor</b>, bp, latest minus each earlier curve`;
  };
  drawCurve();
  const r = IRS.refs;
  $("#t-irs thead").innerHTML = `<tr><th>Tenor</th><th class="r">Rate %</th><th class="r">1D bp</th><th class="r">1W</th><th class="r">1M</th><th class="r">3M</th><th class="r">YTD</th><th class="r">1Y</th><th class="r">52-wk range</th><th class="r">Pctile</th></tr>`;
  $("#t-irs tbody").innerHTML = IRS.table.map((x) => `<tr><td class="t">${x.t}${x.t === "3M" ? ' <small class="mute">≈ 3M TAIBOR fixing</small>' : ""}</td><td class="r num"><b>${f(x.y, 3)}</b></td>` +
    ["d1", "w1", "m1", "m3", "ytd", "y1"].map((k) => `<td class="r num ${ycls(x[k])}">${sg(x[k])}</td>`).join("") +
    `<td class="r num">${f(x.lo, 3)}–${f(x.hi, 3)}</td><td class="r num">${f(x.pct, 0)}</td></tr>`).join("");
  $("#irs-cap").textContent = `TAIFEX end-of-day evaluation curve for cleared TWD IRS (fixed vs 3M TAIBOR). Changes from ${fmtD(r.d1)}, ${fmtD(r.w1)}, ${fmtD(r.m1)}, ${fmtD(r.m3)}, ${fmtD(r.ytd)} and ${fmtD(r.y1)}. Percentile is today's rate within its 52-week range.`;
  $("#spreads").innerHTML = IRS.spreads.map((s) => `<div><b>${esc(s.name)}</b><span class="num">${sg(s.now, 1)}bp</span><small>${sg(s.m1, 1)}bp 1M · ${sg(s.y1, 1)}bp 1Y</small></div>`).join("") +
    `<div><b>2s5s10s fly</b><span class="num">${sg(IRS.fly.now, 1)}bp</span><small>2×5Y − 2Y − 10Y</small></div>`;
  // spread picker: toggle presets on/off, or build any tenor pair (long leg minus short leg)
  const ST = IRS.tenors, E = IRS.eod, PAL = [C.red, C.blue, C.ink, C.gold, C.green, C.violet, "#c05621", "#2b6cb0", "#97266d", "#285e61"];
  const PRE = [["3M", "2Y"], ["1Y", "5Y"], ["2Y", "10Y"], ["5Y", "15Y"], ["3M", "12Y"], ["2Y", "5Y"], ["5Y", "10Y"], ["10Y", "15Y"]];
  const KEY = "tw-spreads-v1";
  let st; try { st = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (!st || !Array.isArray(st.list)) st = { list: PRE.map(([a, b], i) => ({ a, b, on: i < 4 })) };
  st.list = st.list.filter((x) => ST.includes(x.a) && ST.includes(x.b));
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} };
  const nm = (x) => `${x.a}–${x.b}`, isPre = (x) => PRE.some(([a, b]) => a === x.a && b === x.b);
  const series = (x) => E[x.b].map((v, i) => (v == null || E[x.a][i] == null ? null : Math.round((v - E[x.a][i]) * 1e4) / 100));
  const sel = (id, def) => `<select id="${id}" aria-label="${id === "sp-a" ? "Short leg" : "Long leg"}">${ST.map((t) => `<option${t === def ? " selected" : ""}>${t}</option>`).join("")}</select>`;
  $("#sp-pick").innerHTML = `<span class="seg" id="sp-chips" role="group" aria-label="Spreads shown"></span>` +
    `<span class="sp-add">${sel("sp-a", "3M")}<span>to</span>${sel("sp-b", "12Y")}<button type="button" class="btn" id="sp-go">Add spread</button><button type="button" class="btn" id="sp-reset">Reset</button></span>`;
  const colorOf = (x) => PAL[st.list.indexOf(x) % PAL.length];
  const chips = () => { $("#sp-chips").innerHTML = st.list.map((x, i) => `<button type="button" data-i="${i}" aria-pressed="${x.on}" style="--sw:${colorOf(x)}"><i class="sw"></i>${nm(x)}${isPre(x) ? "" : ` <span class="x" data-x="${i}" aria-label="Remove ${nm(x)}">×</span>`}</button>`).join(""); };
  $("#sp-chips").onclick = (e) => { const r = e.target.closest("[data-x]"); if (r) { st.list.splice(+r.dataset.x, 1); } else { const b = e.target.closest("button"); if (!b) return; const x = st.list[+b.dataset.i]; x.on = !x.on; } save(); chips(); drawSp(); };
  $("#sp-go").onclick = () => { let a = $("#sp-a").value, b = $("#sp-b").value; if (a === b) return; if (ST.indexOf(a) > ST.indexOf(b)) [a, b] = [b, a];
    const ex = st.list.find((x) => x.a === a && x.b === b); if (ex) ex.on = true; else st.list.push({ a, b, on: true }); save(); chips(); drawSp(); };
  $("#sp-reset").onclick = () => { st = { list: PRE.map(([a, b], i) => ({ a, b, on: i < 4 })) }; save(); chips(); drawSp(); };
  let n = rangeBar($("#r-sp"), "1Y", (k) => { n = k; drawSp(); });
  const drawSp = () => { const s = Math.max(0, IRS.d.length - n), on = st.list.filter((x) => x.on);
    chart("c-sp", { type: "line", data: { labels: IRS.d.slice(s).map(fmtD), datasets: on.map((x) => ({ label: nm(x), data: series(x).slice(s), borderColor: colorOf(x), borderWidth: 1.6, spanGaps: true })) },
      options: { scales: { y: { ticks: { callback: (v) => v + "bp" } } }, plugins: { tooltip: { callbacks: { label: (it) => `${it.dataset.label}: ${sg(it.raw, 1)}bp` } } } } }); };
  chips(); drawSp();
  $("#pca").textContent = `Principal components of daily curve changes over the past year: level ${f(IRS.pca.share[0], 0)}%, slope ${f(IRS.pca.share[1], 0)}%, curvature ${f(IRS.pca.share[2], 0)}% of the variance.`;
}

// ---------------------------------------------------------------- candlestick component (IRS tenor and USDTWD)
const TA = window.MacroTA;
const LW_SRC = "https://cdn.jsdelivr.net/npm/lightweight-charts@4.1.3/dist/lightweight-charts.standalone.production.js";
const ensureLW = () => new Promise((res, rej) => { if (window.LightweightCharts) return res(window.LightweightCharts); const sc = document.createElement("script"); sc.src = LW_SRC; sc.onload = () => res(window.LightweightCharts); sc.onerror = rej; document.head.appendChild(sc); });
const alpha = (c, a) => { const r = /rgba?\(([^)]+)\)/.exec(c || ""); if (r) return `rgba(${r[1].split(",").slice(0, 3).join(",")},${a})`; const m = /^#([0-9a-f]{6})$/i.exec(c || ""); if (m) { const n = parseInt(m[1], 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; } return c; };
const KR = { "3M": 66, "6M": 130, "1Y": 260, "3Y": 9999 };
function candle(key, get, opts) {
  const st = { range: "6M", charts: [] };
  const P = (s) => $(`#${key}-${s}`);
  P("rng").innerHTML = Object.keys(KR).map((k) => `<button type="button" data-r="${k}" aria-pressed="${k === st.range}">${k}</button>`).join("");
  P("rng").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; st.range = b.dataset.r; P("rng").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); setR(); };
  const setR = () => { const c = st.charts[0]; if (!c) return; const n = st.n, k = Math.min(KR[st.range], n); c.timeScale().setVisibleLogicalRange({ from: n - k - 0.5, to: n + 2 }); };
  async function draw() {
    let LW; try { LW = await ensureLW(); } catch { P("main").textContent = "Chart library could not load."; return; }
    st.charts.forEach((c) => c.remove()); st.charts = [];
    const x = get(), n = (st.n = x.d.length), dp = opts.dp, u = opts.unit || "", fmt = (v) => (v == null ? "–" : v.toFixed(dp) + u);
    const base = { layout: { background: { color: "transparent" }, textColor: C.mute, fontFamily: "Literata, Georgia, serif", fontSize: 12 }, grid: { vertLines: { color: alpha(C.rule, 0.6) }, horzLines: { color: alpha(C.rule, 0.6) } }, rightPriceScale: { borderColor: C.rule, minimumWidth: 78 }, timeScale: { borderColor: C.rule, rightOffset: 3 }, crosshair: { mode: 0 }, localization: { priceFormatter: (p) => p.toFixed(dp) } };
    const main = LW.createChart(P("main"), { ...base, timeScale: { ...base.timeScale, visible: false }, autoSize: true });
    const up = opts.upRed ? C.red : C.blue, dn = opts.upRed ? C.blue : C.red;
    main.addCandlestickSeries({ upColor: up, downColor: dn, borderUpColor: up, borderDownColor: dn, wickUpColor: up, wickDownColor: dn }).setData(x.d.map((d, i) => ({ time: d, open: x.o[i], high: x.h[i], low: x.l[i], close: x.c[i] })));
    const line = (arr, color, extra = {}) => { const l = main.addLineSeries({ color, lineWidth: 1.2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, ...extra }); l.setData(x.d.map((d, i) => (arr[i] == null ? { time: d } : { time: d, value: arr[i] }))); return arr; };
    const m10 = line(TA.sma(x.c, 10), C.gold), m20 = line(TA.sma(x.c, 20), C.green), m50 = line(TA.sma(x.c, 50), C.ink), m200 = line(TA.sma(x.c, 200), C.mute, { lineStyle: 2 });
    const p = TA.psar(x.h, x.l, opts.sarStep || 0.02, 0.2);
    line(p.sar.map((v, i) => (i < 2 ? null : v)), C.violet, { lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 1.6 });
    st.charts.push(main);
    const m = TA.macd(x.c), mc = LW.createChart(P("macd"), { ...base, autoSize: true, localization: { priceFormatter: (v) => v.toFixed(dp + 1) } });
    mc.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false }).setData(x.d.map((d, i) => (m.hist[i] == null ? { time: d } : { time: d, value: m.hist[i], color: alpha(m.hist[i] >= 0 ? up : dn, 0.55) })));
    mc.addLineSeries({ color: C.ink, lineWidth: 1.4, priceLineVisible: false, lastValueVisible: false }).setData(x.d.map((d, i) => (m.macd[i] == null ? { time: d } : { time: d, value: m.macd[i] })));
    mc.addLineSeries({ color: C.red, lineWidth: 1.2, priceLineVisible: false, lastValueVisible: false }).setData(x.d.map((d, i) => (m.signal[i] == null ? { time: d } : { time: d, value: m.signal[i] })));
    st.charts.push(mc);
    let busy = false;
    st.charts.forEach((c) => c.timeScale().subscribeVisibleLogicalRangeChange((lr) => { if (busy || !lr) return; busy = true; st.charts.forEach((o) => o !== c && o.timeScale().setVisibleLogicalRange(lr)); busy = false; }));
    setR();
    const leg = (i) => { P("legend").innerHTML = `<span><b>${fmtD(x.d[i])}</b></span><span>O <b>${fmt(x.o[i])}</b> H <b>${fmt(x.h[i])}</b> L <b>${fmt(x.l[i])}</b> C <b>${fmt(x.c[i])}</b></span>` +
      `<span><i style="background:${C.gold}"></i>MA10 ${fmt(m10[i])}</span><span><i style="background:${C.green}"></i>MA20 ${fmt(m20[i])}</span><span><i style="background:${C.ink}"></i>MA50 ${fmt(m50[i])}</span><span><i style="background:${C.mute}"></i>MA200 ${fmt(m200[i])}</span>` +
      `<span><i style="background:${C.violet};height:4px;width:4px;border-radius:50%"></i>SAR ${fmt(i < 2 ? null : p.sar[i])}</span><span>MACD ${m.macd[i] == null ? "–" : m.macd[i].toFixed(dp + 1)} / ${m.signal[i] == null ? "–" : m.signal[i].toFixed(dp + 1)}</span>`; };
    leg(n - 1);
    const idx = new Map(x.d.map((d, i) => [d, i]));
    main.subscribeCrosshairMove((pm) => { const i = pm?.time != null ? idx.get(pm.time) : null; leg(i ?? n - 1); });
    const k = n - 1, last = x.c[k], bp = (a) => (a == null ? "" : opts.unit === "%" ? ` (${sg((last - a) * 100, 1)}bp)` : ` (${sg(last - a, 3)})`);
    const bits = [`Last <b>${fmt(last)}</b> on ${fmtD(x.d[k])}`];
    if (m20[k] != null) bits.push(`${last > m20[k] ? "above" : "below"} MA20${bp(m20[k])}`);
    if (m50[k] != null) bits.push(`${last > m50[k] ? "above" : "below"} MA50${bp(m50[k])}`);
    if (m200[k] != null) bits.push(`${last > m200[k] ? "above" : "below"} MA200${bp(m200[k])}`);
    if (p.sar[k] != null) bits.push(`Parabolic SAR ${p.up[k] ? "below the price (uptrend)" : "above the price (downtrend)"}, stop ${fmt(p.sar[k])}`);
    if (m.hist[k] != null) bits.push(`MACD ${m.hist[k] > 0 ? "above" : "below"} its signal, histogram ${Math.abs(m.hist[k]) > Math.abs(m.hist[k - 1] ?? 0) ? "widening" : "narrowing"}`);
    const trend = (p.up[k] ? 1 : -1) + (m.hist[k] > 0 ? 1 : -1) + (m50[k] != null ? (last > m50[k] ? 1 : -1) : 0);
    P("read").innerHTML = bits.join(" · ") + `. Technical score <b>${trend > 0 ? "+" : ""}${trend}</b> of ±3: ${trend >= 2 ? opts.upWord : trend <= -2 ? opts.dnWord : "mixed"}.` + (opts.note ? " " + opts.note(x) : "");
  }
  return draw;
}
let tenorDraw, tenor = "5Y";
function tenorInit() {
  $("#tk-pick").innerHTML = IRS.tenors.map((t) => `<button type="button" data-t="${t}" aria-pressed="${t === tenor}">${t}</button>`).join("");
  $("#tk-pick").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; tenor = b.dataset.t; $("#tk-pick").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); $("#tk-sub").textContent = `${tenor} TWD IRS · daily · %`; tenorDraw(); };
  $("#tk-sub").textContent = `${tenor} TWD IRS · daily · %`;
  tenorDraw = candle("tk", () => ({ d: IRS.d, ...IRS.candles[tenor] }), { dp: 3, unit: "%", upRed: true, sarStep: 0.02, upWord: "rates trending higher (paying bias)", dnWord: "rates trending lower (receiving bias)",
    note: () => "Each candle opens at TAIFEX's pre-open curve and closes at its end-of-day curve; highs and lows include the intraday snapshot, so ranges are narrower than full tick ranges." });
  tenorDraw();
}
let fxDraw;
function fxInit() {
  const o = FX.ohlc, NDF = FX.ndf || {}, picks = ["Spot", ...Object.keys(NDF)];
  let sel = "Spot";
  const head = () => { $("#fk-h").innerHTML = sel === "Spot" ? `USDTWD <small>spot · daily · TWD per USD (up = weaker TWD)</small>` : `USDTWD ${sel} NDF <small>outright forward · daily · TWD per USD (up = weaker TWD)</small>`; };
  $("#fk-pick").innerHTML = picks.map((t) => `<button type="button" data-t="${t}" aria-pressed="${t === sel}">${t === "Spot" ? "Spot" : t + " NDF"}</button>`).join("");
  $("#fk-pick").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; sel = b.dataset.t; $("#fk-pick").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); head(); fxDraw(); };
  fxDraw = candle("fk", () => (sel === "Spot" ? o : { d: o.d, ...NDF[sel] }), { dp: 3, unit: "", upRed: true, upWord: "dollar trending higher (TWD weakening)", dnWord: "dollar trending lower (TWD strengthening)",
    note: () => sel === "Spot" ? "Each candle opens at the prior day's close, because the source feed does not carry a separate open for USDTWD."
      : `${sel} NDF candles are the spot candle shifted by that day's ${sel} forward points (${sg(NDF[sel].pips.at(-1), 1)} pips on the latest day), closing on TAIFEX's end-of-day ${sel} NDF evaluation.` });
  head(); fxDraw();
  $("#t-ndf thead").innerHTML = `<tr><th>Tenor</th><th class="r">Outright</th><th class="r">Points (pips)</th><th class="r">Annualised %</th><th class="r">US yield %</th><th class="r">Implied TWD %</th><th class="r">Onshore IRS %</th><th class="r">Basis bp</th></tr>`;
  $("#t-ndf tbody").innerHTML = FX.term.map((r) => `<tr><td class="t">${r.t}</td><td class="r num">${f(r.fwd, 4)}</td><td class="r num ${r.pips < 0 ? "neg" : "pos"}">${sg(r.pips, 1)}</td><td class="r num">${sg(r.ann_pct, 2)}</td><td class="r num">${f(r.usd, 2)}</td><td class="r num"><b>${f(r.implied, 3)}</b></td><td class="r num">${f(r.irs, 3)}</td><td class="r num ${r.basis_bp < 0 ? "neg" : "pos"}">${sg(r.basis_bp, 0)}</td></tr>`).join("");
  $("#ndf-cap").textContent = `TAIFEX end-of-day NDF evaluation curve on ${fmtD(FX.asof)} against the ${esc(FX.spot_src)} of ${f(FX.spot, 3)}. Implied TWD yield = (forward ÷ spot) × (1 + US rate × days/360) − 1, annualised on 365 days; US rates are Treasury bill/note yields interpolated to each tenor. Basis is implied minus onshore IRS at the same tenor.`;
  chart("c-term", { type: "line", data: { labels: FX.term.map((r) => r.t), datasets: [
    { label: "NDF-implied TWD yield", data: FX.term.map((r) => r.implied), borderColor: C.red, pointRadius: 3, borderWidth: 2.2 },
    { label: "Onshore TWD IRS", data: FX.term.map((r) => r.irs), borderColor: C.blue, pointRadius: 3 },
    { label: "US Treasury yield", data: FX.term.map((r) => r.usd), borderColor: C.mute, borderDash: [4, 3], pointRadius: 2 }] },
    options: { scales: { y: { ticks: { callback: (v) => v.toFixed(2) + "%" } } }, plugins: { tooltip: { callbacks: { label: (it) => `${it.dataset.label}: ${f(it.raw, 3)}%` } } } } });
  let n = rangeBar($("#r-basis"), "1Y", (k) => { n = k; drawB(); });
  const drawB = () => { const H = FX.hist, s = Math.max(0, H.d.length - n);
    chart("c-basis", { type: "line", data: { labels: H.d.slice(s).map(fmtD), datasets: [
      { label: "3M implied (NDF)", data: H.imp3m.slice(s), borderColor: C.red, yAxisID: "y" }, { label: "3M onshore", data: H.irs3m.slice(s), borderColor: C.blue, yAxisID: "y" },
      { label: "1Y implied (NDF)", data: H.imp1y.slice(s), borderColor: C.gold, yAxisID: "y", borderDash: [4, 3] }, { label: "1Y onshore", data: H.irs1y.slice(s), borderColor: C.ink, yAxisID: "y", borderDash: [4, 3] }] },
      options: { scales: { y: { ticks: { callback: (v) => v.toFixed(2) + "%" } } }, plugins: { tooltip: { callbacks: { label: (it) => `${it.dataset.label}: ${f(it.raw, 3)}%` } } } } }); };
  drawB();
}

// ---------------------------------------------------------------- flows research
function flows() {
  const D = FL.d; let n = rangeBar($("#r-flow"), "3Y", (k) => { n = k; drawF(); });
  let inv = true; try { inv = localStorage.getItem("tw-flow-inv") !== "0"; } catch (e) {}
  const invBar = () => { $("#flow-inv").innerHTML = [["1", "Inverted (up = stronger TWD)"], ["0", "Actual (up = weaker TWD)"]].map(([k, t]) => `<button type="button" data-k="${k}" aria-pressed="${(k === "1") === inv}">${t}</button>`).join("");
    $("#flow-foot").textContent = inv ? "USDTWD is drawn inverted, so both lines rise when foreign money comes in and the TWD strengthens." : "USDTWD is drawn as quoted, so a rising red line is a weaker TWD; foreign buying usually shows up as the blue line rising while the red line falls."; };
  $("#flow-inv").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; inv = b.dataset.k === "1"; try { localStorage.setItem("tw-flow-inv", inv ? "1" : "0"); } catch (e) {} invBar(); drawF(); };
  invBar();
  const drawF = () => { const s = Math.max(0, D.length - n), cum0 = FL.cum[s] ?? 0;
    chart("c-flow", { data: { labels: D.slice(s).map(fmtD), datasets: [
      { type: "line", label: inv ? "USDTWD (right, inverted: up = stronger TWD)" : "USDTWD (right, actual: up = weaker TWD)", data: FL.usd.slice(s), borderColor: C.red, yAxisID: "y1", borderWidth: 2 },
      { type: "line", label: "Cumulative foreign net buying, NT$bn (left)", data: FL.cum.slice(s).map((v) => v - cum0), borderColor: C.blue, yAxisID: "y", borderWidth: 2 },
      { type: "bar", label: "Daily foreign net buying, NT$bn", data: FL.fini.slice(s), backgroundColor: FL.fini.slice(s).map((v) => alpha(v >= 0 ? C.blue : C.red, 0.35)), yAxisID: "y2", borderWidth: 0 }] },
      options: { scales: { y: { position: "left", ticks: { callback: (v) => v.toFixed(0) } }, y1: { position: "right", reverse: inv, grid: { display: false }, ticks: { color: C.mute, callback: (v) => v.toFixed(2) } }, y2: { display: false, position: "left" } },
        plugins: { tooltip: { callbacks: { label: (it) => `${it.dataset.label.split(" (")[0]}: ${it.datasetIndex === 0 ? f(it.raw, 3) : sg(it.raw, 1)}` } } } } });
    chart("c-roll", { type: "line", data: { labels: D.slice(s).map(fmtD), datasets: [{ label: "60-day correlation: daily foreign flow vs USDTWD change", data: FL.roll60.slice(s), borderColor: C.ink, fill: { target: { value: 0 }, above: alpha(C.blue, 0.12), below: alpha(C.red, 0.12) } }] },
      options: { scales: { y: { min: -1, max: 0.4 } }, plugins: { tooltip: { callbacks: { label: (it) => `corr ${f(it.raw, 2)}` } } } } }); };
  drawF();
  const L = Object.entries(FL.lags).map(([k, v]) => [+k, v]).sort((a, b) => a[0] - b[0]);
  chart("c-lag", { type: "bar", data: { labels: L.map(([k]) => (k === 0 ? "same day" : k > 0 ? `FX ${k}d later` : `FX ${-k}d earlier`)), datasets: [{ label: "correlation", data: L.map(([, v]) => v), backgroundColor: L.map(([k, v]) => alpha(k === 0 ? C.red : v < 0 ? C.blue : C.mute, 0.7)) }] },
    options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: (it) => `corr ${f(it.raw, 3)}` } } }, scales: { y: { ticks: { callback: (v) => v.toFixed(2) } } } } });
  const nm = { flow1: "Foreign flow, 1 day", flow3: "Foreign flow, 3 days", flow5: "Foreign flow, 5 days", flow10: "Foreign flow, 10 days", flow20: "Foreign flow, 20 days", eqmom5: "TAIEX momentum, 5 days", eqmom20: "TAIEX momentum, 20 days", fxmom5: "USDTWD momentum, 5 days", fxmom20: "USDTWD momentum, 20 days", carry: "USD–TWD carry", futpos5: "Foreign TAIEX-futures net OI, 5-day change" };
  $("#t-ic tbody").innerHTML = Object.entries(FL.ic).map(([k, v]) => `<tr><td>${esc(nm[k] || k)}</td>${["1", "5", "20"].map((h) => `<td class="r num ${Math.abs(v[h]) >= 0.1 ? "b" : ""}">${f(v[h], 3)}</td>`).join("")}<td class="r num">${sg(FL.current[k], 2)}</td></tr>`).join("");
  const R = FL.results, cs = [C.red, C.blue, C.mute, C.gold], dd = FL.d.slice(FL.d.indexOf(FL.oos_start));
  chart("c-bt", { type: "line", data: { labels: dd.map(fmtD), datasets: R.map((r, i) => ({ label: r.name, data: r.curve, borderColor: cs[i], borderWidth: i === 0 ? 2.6 : 1.4, borderDash: i >= 2 ? [4, 3] : undefined })) },
    options: { scales: { y: { ticks: { callback: (v) => v + "bp" } } }, plugins: { tooltip: { callbacks: { label: (it) => `${it.dataset.label}: ${sg(it.raw, 0)}bp` } } } } });
  $("#t-bt tbody").innerHTML = R.map((r) => `<tr><td>${esc(r.name)}</td><td class="r num">${sg(r.ann_bp, 0)}</td><td class="r num">${num(r.vol_bp, 0)}</td><td class="r num"><b>${f(r.sharpe, 2)}</b></td><td class="r num">${f(r.t, 2)}</td><td class="r num">${num(r.maxdd_bp, 0)}</td><td class="r num">${f(r.hit, 0)}%</td><td class="r num">${f(r.turnover, 0)}×</td></tr>`).join("");
  const pos = FL.pos, rec = pos > 0.25 ? "Long USDTWD" : pos < -0.25 ? "Short USDTWD (long TWD)" : "Flat";
  const wf = R[0];
  $("#rec").innerHTML = `<h3>${rec}</h3><p class="mute">Model position ${sg(pos, 2)} (−1 = fully long TWD, +1 = fully long USD), refreshed after each Taipei close.</p>` +
    `<ul class="trades"><li><b>Signal in use</b><span>${FL.pick ? `${esc(nm[FL.pick.signal] || FL.pick.signal)}, ${FL.pick.h}-day hold, ${FL.pick.sign < 0 ? "trading with foreign flows" : "fading foreign flows"}; picked on the 12 months to ${esc(FL.pick.month)} (in-sample Sharpe ${f(FL.pick.train_sharpe, 2)})` : "–"}</span></li>` +
    (FL.regime ? `<li><b>Flow regime</b><span>${esc(FL.regime.now.label)} (signal ${sg(FL.regime.now.sig, 2)}, ${FL.regime.now.streak} session${FL.regime.now.streak === 1 ? "" : "s"}); <a href="#regime">${FL.regime.now.reg === 0 ? "no regime trade on" : FL.regime.now.reg > 0 ? "regime rule is short USDTWD" : "regime rule is long USDTWD"}</a></span></li>` : "") +
    `<li><b>Carry</b><span>Long USD earns about ${num(FL.carry_bp_yr, 0)}bp a year; a long-TWD view has to beat that</span></li>` +
    `<li><b>Confidence</b><span>${Math.abs(wf.t || 0) >= 2 ? "Out-of-sample t-stat above 2: a real but modest edge." : `Out-of-sample t-stat ${f(wf.t, 2)}: not statistically significant. Use as a tilt on position size, with the USDTWD Parabolic SAR as the stop.`}</span></li></ul>`;
}

// ---------------------------------------------------------------- TWD flow regime signal
let rgN = 800, rgInv = true;
function regime() {
  const R = FL.regime; if (!R) return;
  const st = R.stats, nw = R.now, hr = st.hit;
  const lbl = (k) => (k > 0 ? "TWD rally" : k < 0 ? "TWD sell-off" : "Neutral");
  $("#rg-when").innerHTML = `<b>Last updated: ${fmtD(R.asof)}</b> · recalculated after each Taipei close · backtest from ${fmtD(st.from)} (${f(st.years, 1)} years)`;
  $("#rg-figs").innerHTML = [
    [sg(nw.sig, 2), `Signal · <em class="${nw.reg > 0 ? "pos" : nw.reg < 0 ? "neg" : ""}">${esc(nw.label)}</em> for ${nw.streak} session${nw.streak === 1 ? "" : "s"}`],
    [hr.rally.hit != null ? hr.rally.hit + "%" : "–", `Rally days right on the next ${st.H} sessions (n=${hr.rally.n}, avg ${sg(hr.rally.avg_bp, 0)}bp)`],
    [hr.selloff.hit != null ? hr.selloff.hit + "%" : "–", `Sell-off days right (n=${hr.selloff.n}, avg ${sg(hr.selloff.avg_bp, 0)}bp)`],
    [`${sg(st.ann_bp, 0)}bp`, `a year trading the regime (Sharpe ${f(st.sharpe, 2)}, t ${f(st.t, 2)}) vs ${sg(st.bh_bp, 0)}bp total always long TWD`],
  ].map(([b, t]) => `<div><b>${b}</b><span>${t}</span></div>`).join("");
  rgN = rangeBar($("#r-rg"), "3Y", (n) => { rgN = n; rgDraw(); });
  try { rgInv = localStorage.getItem("tw-rg-inv") !== "0"; } catch (e) {}
  const invBar = () => { $("#rg-inv").innerHTML = [["1", "USDTWD inverted (up = stronger TWD)"], ["0", "USDTWD actual (up = weaker TWD)"]].map(([k, t]) => `<button type="button" data-k="${k}" aria-pressed="${(k === "1") === rgInv}">${t}</button>`).join(""); };
  $("#rg-inv").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; rgInv = b.dataset.k === "1"; try { localStorage.setItem("tw-rg-inv", rgInv ? "1" : "0"); } catch (e) {} invBar(); rgDraw(); };
  invBar();
  $("#rg-zoom").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; const z = b.dataset.z;
    ["c-rg", "c-rg-bt"].forEach((id) => { const c = charts[id]; if (!c || !c.zoom) return; z === "reset" ? c.resetZoom() : c.zoom(z === "in" ? 1.4 : 1 / 1.4); });
    rgSync(charts["c-rg"]); };
  ["c-rg", "c-rg-bt"].forEach((id) => document.getElementById(id).addEventListener("dblclick", () => ["c-rg", "c-rg-bt"].forEach((k) => charts[k]?.resetZoom && charts[k].resetZoom())));
  rgDraw();
  $("#t-rg tbody").innerHTML = R.episodes.map((e) => `<tr><td><b class="${e.reg > 0 ? "pos" : "neg"}">${lbl(e.reg)}</b></td><td>${fmtD(e.start)}</td><td>${e.open ? "<i>open</i>" : fmtD(e.end)}</td><td class="r num">${e.days}</td>` +
    `<td class="r num">${f(e.usd0, 3)} → ${f(e.usd1, 3)}</td><td class="r num ${e.twd_bp > 0 ? "pos" : e.twd_bp < 0 ? "neg" : ""}">${sg(e.twd_bp, 0)}bp</td><td class="r num">${sg(e.flow_bn, 0)}</td>` +
    `<td class="r num"><b class="${e.pnl_bp > 0 ? "pos" : e.pnl_bp < 0 ? "neg" : ""}">${sg(e.pnl_bp, 0)}bp</b></td><td>${e.open ? "running" : e.right ? "✓ right" : "✗ wrong"}</td></tr>`).join("");
  const nm = { flow: "Foreign net buying, 20d", fut: "Foreign TAIEX-futures net OI, 20d change", eq: "TAIEX momentum, 20d", fx: "TWD trend, 20d" };
  $("#t-rgc tbody").innerHTML = Object.keys(R.comp).map((k) => { const a = R.alone[k]; return `<tr><td>${nm[k] || k}</td><td class="r num">${sg(nw.comp[k], 2)}</td><td class="r num ${a.ann_bp > 0 ? "pos" : "neg"}">${sg(a.ann_bp, 0)}</td><td class="r num">${f(a.sharpe, 2)}</td><td class="r num ${Math.abs(a.corr10) >= 0.1 ? "b" : ""}">${sg(a.corr10, 2)}</td></tr>`; }).join("");
  const last = R.episodes.find((e) => !e.open), best = Object.entries(R.alone).sort((a, b) => b[1].sharpe - a[1].sharpe), worst = best.at(-1);
  const P = [];
  P.push(`<p style="margin-top:14px"><b>Read.</b> ${nw.reg === 0 ? `No regime today: the signal is ${sg(nw.sig, 2)}, inside ±0.5, so the rule is flat.` : `The signal is ${sg(nw.sig, 2)}, a <b>${esc(nw.label.toLowerCase())}</b> regime, and the rule is ${nw.reg > 0 ? "short" : "long"} USDTWD.`} ` +
    (last ? `The last finished call was a ${lbl(last.reg).toLowerCase()} from ${fmtD(last.start)} to ${fmtD(last.end)}: the TWD moved ${sg(last.twd_bp, 0)}bp and the trade made ${sg(last.pnl_bp, 0)}bp. ` : "") +
    `Of ${st.eps} finished calls, ${st.eps_right} got the TWD direction right and ${st.eps_win} made money (average ${sg(st.eps_avg_bp, 0)}bp).</p>`);
  P.push(`<p><b>Where the edge comes from.</b> ${(hr.selloff.hit ?? 0) >= (hr.rally.hit ?? 0) ? `Sell-off calls have worked better than rally calls (${hr.selloff.hit}% vs ${hr.rally.hit}% right over ${st.H} sessions), and the sell-off side also earns the ${num(FL.carry_bp_yr, 0)}bp a year of USD carry.` : `Rally calls have worked better than sell-off calls (${hr.rally.hit}% vs ${hr.selloff.hit}% right over ${st.H} sessions), even though a long-TWD position gives up ${num(FL.carry_bp_yr, 0)}bp a year of carry.`} ` +
    `Alone, ${nm[best[0][0]]} has been the strongest ingredient (Sharpe ${f(best[0][1].sharpe, 2)}) and ${nm[worst[0]]} the weakest (${f(worst[1].sharpe, 2)}): strong cash-equity buying has tended to fade in the TWD rather than extend it. ` +
    `The total is concentrated: the two biggest days (${st.top.map((x) => `${fmtD(x.d)}, ${sg(x.bp, 0)}bp`).join("; ")}) carry much of the ${sg(st.total_bp, 0)}bp, and without the best five days the regime made ${sg(st.ex_top5_bp, 0)}bp. ` +
    `${Math.abs(st.t || 0) < 2 ? `With a t-stat of ${f(st.t, 2)} the result is not statistically significant, so use the regime as a tilt on size and direction, not a stand-alone trade.` : "The t-stat is above 2."}</p>`);
  $("#rg-read").innerHTML = P.join("");
}
// zoom/pan on the date axis, both regime charts kept on the same window
let rgSyncing = false;
function rgSync(src) {
  if (!src || rgSyncing) return; rgSyncing = true;
  const { min, max } = src.scales.x;
  ["c-rg", "c-rg-bt"].forEach((id) => { const c = charts[id]; if (c && c !== src && c.zoomScale) c.zoomScale("x", { min, max }, "none"); });
  rgSyncing = false;
}
const rgZoom = () => (window.ChartZoom || (window.Chart && Chart.registry.plugins.get("zoom")) ? { zoom: {
  limits: { x: { minRange: 10 } },
  zoom: { mode: "x", wheel: { enabled: true, modifierKey: "ctrl" }, pinch: { enabled: true }, drag: { enabled: true, backgroundColor: alpha(C.blue, 0.12), borderColor: C.blue, borderWidth: 1 }, onZoomComplete: ({ chart }) => rgSync(chart) },
  pan: { enabled: true, mode: "x", modifierKey: "shift", onPanComplete: ({ chart }) => rgSync(chart) } } } : {});
function rgDraw() {
  const R = FL.regime, n = R.d.length, i0 = Math.max(0, n - rgN), sl = (a) => a.slice(i0), L = sl(R.d).map(fmtD);
  const segC = (x) => (x.p1.parsed.y > 0.5 ? C.blue : x.p1.parsed.y < -0.5 ? C.red : C.mute);
  chart("c-rg", { type: "line", data: { labels: L, datasets: [
    { label: "TWD Flow Regime Signal", data: sl(R.sig), borderColor: C.red, borderWidth: 2, segment: { borderColor: segC } },
    { label: "+0.5 rally", data: L.map(() => 0.5), borderColor: C.blue, borderDash: [4, 4], borderWidth: 1 },
    { label: "−0.5 sell-off", data: L.map(() => -0.5), borderColor: C.red, borderDash: [4, 4], borderWidth: 1 },
    { label: rgInv ? "USDTWD (right, inverted: up = stronger TWD)" : "USDTWD (right, actual: up = weaker TWD)", data: sl(R.usd), borderColor: alpha(C.ink, 0.35), borderWidth: 1, yAxisID: "y2" }] },
    options: { scales: { y: { ticks: { callback: (v) => v.toFixed(1) } }, y2: { position: "right", reverse: rgInv, grid: { display: false }, ticks: { color: C.mute, callback: (v) => v.toFixed(1) } } },
      plugins: { ...rgZoom(), legend: { labels: { filter: (l) => !l.text.startsWith("+") && !l.text.startsWith("−") } }, tooltip: { filter: (it) => it.datasetIndex === 0 || it.datasetIndex === 3, callbacks: { label: (it) => it.datasetIndex === 0 ? `Signal ${sg(it.raw, 2)} · ${it.raw > 0.5 ? "TWD rally" : it.raw < -0.5 ? "TWD sell-off" : "neutral"}` : `USDTWD ${f(it.raw, 3)}` } } } } });
  const b0 = R.cum[i0] ?? 0, h0 = R.bh[i0] ?? 0;
  chart("c-rg-bt", { type: "line", data: { labels: L, datasets: [
    { label: "Trade the regime", data: sl(R.cum).map((v) => v - b0), borderColor: C.red, borderWidth: 2.4 },
    { label: "Always long TWD", data: sl(R.bh).map((v) => v - h0), borderColor: C.mute, borderDash: [4, 3], borderWidth: 1.4 }] },
    options: { scales: { y: { ticks: { callback: (v) => v + "bp" } } }, plugins: { ...rgZoom(), tooltip: { callbacks: { label: (it) => `${it.dataset.label}: ${sg(it.raw, 0)}bp` } } } } });
}

// ---------------------------------------------------------------- 2330 futures
function tsmc() {
  if (!TS) return;
  $("#ts-spot").innerHTML = `2330 TSMC spot <b>NT$${num(TS.spot, 1)}</b> (TWSE close ${fmtD(TS.spot_date)}) · 3M TWD rate ${f(TS.r3m, 3)}% · expected dividends: ${TS.divs.length ? TS.divs.slice(0, 4).map(([d, a]) => `NT$${f(a, 2)} around ${fmtD(d)}`).join(", ") : "none on file"}`;
  const rows = TS.rows;
  $("#t-ts tbody").innerHTML = rows.map((r) => `<tr class="${r.session === "Regular" ? "" : "ah"}"><td class="t">${r.contract} <small class="mute">${r.contract === "CDF" ? "2,000 sh" : "mini, 100 sh"}</small></td><td>${r.month.slice(0, 4)}-${r.month.slice(4)}</td><td>${r.session === "Regular" ? "Day" : "Night <small class=\"mute\">after spot close</small>"}</td><td class="r num">${fmtD(r.expiry)} <small class="mute">${r.days}d</small></td>` +
    `<td class="r num"><b>${num(r.settle ?? r.last, 1)}</b>${r.settle == null ? ' <small class="mute">last</small>' : ""}</td><td class="r num ${r.chg > 0 ? "pos" : r.chg < 0 ? "neg" : ""}">${sg(r.chg, 0)}</td><td class="r num">${sg(r.basis, 1)}</td><td class="r num">${sg(r.basis_pct, 2)}%</td><td class="r num">${r.carry_ann == null ? "–" : sg(r.carry_ann, 2) + "%"}</td>` +
    `<td class="r num">${num(r.fair, 1)}</td><td class="r num ${r.rich > 0 ? "neg" : "pos"}">${sg(r.rich, 1)}</td><td class="r num">${num(r.volume)}</td><td class="r num">${num(r.oi)}</td></tr>`).join("");
  $("#t-tsp tbody").innerHTML = (TS.spreads || []).filter((r) => r.last != null).map((r) => `<tr><td class="t">${r.contract}</td><td>${r.near.slice(0, 4)}-${r.near.slice(4)} → ${r.far.slice(0, 4)}-${r.far.slice(4)}</td><td>${r.session === "Regular" ? "Day" : "Night"}</td><td class="r num"><b>${f(r.last, 1)}</b></td><td class="r num">${f(r.theo, 1)}</td><td class="r num ${r.last - r.theo > 0 ? "neg" : "pos"}">${sg(r.last - r.theo, 1)}</td><td class="r num">${num(r.volume)}</td></tr>`).join("");
  const reg = rows.filter((r) => r.contract === "CDF" && r.session === "Regular");
  chart("c-ts", { type: "line", data: { labels: reg.map((r) => `${r.month.slice(0, 4)}-${r.month.slice(4)}`), datasets: [
    { label: "CDF settlement", data: reg.map((r) => r.settle ?? r.last), borderColor: C.red, pointRadius: 4, borderWidth: 2 },
    { label: "Fair value (spot − dividends, carried at the 3M rate)", data: reg.map((r) => r.fair), borderColor: C.blue, borderDash: [4, 3], pointRadius: 3 },
    { label: "Spot", data: reg.map(() => TS.spot), borderColor: C.mute, borderWidth: 1 }] },
    options: { scales: { y: { ticks: { callback: (v) => num(v, 0) } } }, plugins: { tooltip: { callbacks: { label: (it) => `${it.dataset.label}: ${num(it.raw, 1)}` } } } } });
  const fr = reg[0], far = reg.at(-1);
  $("#ts-read").textContent = fr ? `The front CDF contract trades ${sg(fr.basis, 1)} points (${sg(fr.basis_pct, 2)}%) against spot, ${fr.rich > 0 ? "rich" : "cheap"} to fair value by ${sg(fr.rich, 1)}. Further out, ${far.month.slice(0, 4)}-${far.month.slice(4)} prices ${sg(far.carry_ann, 2)}% a year of carry against a ${f(TS.r3m, 2)}% TWD rate${far.rich > 0 ? ", a premium that reflects leveraged long demand for TSMC exposure" : ", a discount that suggests hedging or short demand"}.` : "";
}

// ---------------------------------------------------------------- boot
async function boot() {
  const fresh = (x) => fetch("data/" + x + "?t=" + Date.now(), { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  fresh("news.json").then(newsBox);
  [IRS, FX, FL, TS, SM, LV, RC] = await Promise.all([...["irs.json", "fx.json", "flows.json", "tsmc.json", "summary.json"].map(get), fresh("live.json"), fresh("recap.json")]);
  palette();
  if (window.Chart) { Chart.defaults.font.family = "Literata, Georgia, serif"; Chart.defaults.color = C.mute; }
  const run = (fn) => { try { fn(); } catch (e) { console.error(fn.name, e); } };
  if (IRS && FX && FL) run(view);
  run(recap);
  if (IRS) { run(irsCurve); run(irsLive); run(tenorInit); }
  run(liveBox); run(liveInit);
  if (FX) run(fxInit);
  if (FL) { run(flows); run(regime); }
  run(tsmc);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { palette(); if (IRS) { irsCurve(); irsLive(); tenorDraw && tenorDraw(); } if (FX) fxInit(); if (FL) { flows(); regime(); } tsmc(); });
}
document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", boot) : boot();
})();
