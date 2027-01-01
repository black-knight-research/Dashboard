// Fear & greed index for the S&P 500, the Nasdaq 100 and chip stocks, written to data/feargreed.json.
//
// Five components, each scored 0 (extreme fear) to 100 (extreme greed) by where today's reading
// ranks against the trailing two years (percentile rank, so 50 = a typical day):
//   momentum  25%  price vs its 125-day average                         (SPY / QQQ / SMH)
//   strength  15%  RSI(14) and the 20-day return, averaged
//   volatility 20% volatility relative to its own recent average, so a spike scores as fear and a
//                  calming market recovers: S&P VIX vs 50-day; Nasdaq VXN vs 50-day; chips (no long
//                  implied-vol index) SMH 20-day realised vol vs its 60-day average
//   haven     20%  market-wide: 20-day S&P 500 return minus long Treasuries (TLT), the same for all three
//                  gauges so a chip sell-off is not counted twice; 10-year yield change reported alongside
//   options   20%  from the options market (each reading a 5-day mean; ranked from 20 readings, shrunk toward 50 until a year exists): put/call volume ratio, 30-day put IV minus call IV
//                  (a skew read that put-call parity ties to the cost of downside protection), and the
//                  parity residual C − P − (S − K·e^(−rT)) at the money (puts rich vs calls = fear)
// Days without an options reading reweight the other four components.
//
// Prices: Yahoo daily closes (2 years). Volatility indexes fall back to Cboe's CSV history.
// Options: Nasdaq delayed chain for SPY / QQQ / SMH today, plus alphaquery's ~3 months of 30-day put/call IV
// and put/call volume history where available; each day's reading is kept in data/fg-opts.json
// (committed) so the options history keeps growing.
// Usage: node scripts/fear-greed.mjs            (FG_MOCK=1 uses synthetic data for local testing)
import { readFileSync, writeFileSync, existsSync, appendFileSync } from "node:fs";
import { optionChain, rate as overnight } from "./options-source.mjs";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const OUT = "data/feargreed.json", OPTS = "data/fg-opts.json", EVENTS = "data/fg-events.json";
const summary = (s) => { if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + "\n"); };
const log = (...a) => console.log(...a);
const r1 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 10) / 10);
const r2 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 100) / 100);
const nyDate = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "America/New_York" });

// ------------------------------------------------------------------ fetching
async function get(url, headers = {}, ms = 20000) {
  const r = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9", ...headers }, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url.split("?")[0]}`);
  return r;
}
let Y = null;
async function yahooSession() {
  if (Y) return Y;
  Y = { cookie: "", crumb: "" };
  try {
    const r = await fetch("https://fc.yahoo.com", { headers: { "User-Agent": UA }, redirect: "manual", signal: AbortSignal.timeout(10000) });
    Y.cookie = (r.headers.getSetCookie?.() || []).map((c) => c.split(";")[0]).join("; ");
    if (Y.cookie) Y.crumb = await (await get("https://query2.finance.yahoo.com/v1/test/getcrumb", { Cookie: Y.cookie })).text();
  } catch (e) { log("yahoo crumb:", e.message); }
  return Y;
}
async function yahoo(sym, range = "5y") {
  const S = await yahooSession(), q = S.crumb ? `&crumb=${encodeURIComponent(S.crumb)}` : "";
  let err;
  for (const host of ["query2.finance.yahoo.com", "query1.finance.yahoo.com"]) {
    try {
      const j = await (await get(`https://${host}/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=1d${q}`,
        { Accept: "application/json", ...(S.cookie ? { Cookie: S.cookie } : {}) })).json();
      const res = j?.chart?.result?.[0]; if (!res) throw new Error("empty");
      const cl = res.indicators?.quote?.[0]?.close || [], m = new Map();
      (res.timestamp || []).forEach((t, i) => { if (cl[i] != null) m.set(nyDate(t * 1000), cl[i]); });
      // for some hours after the close Yahoo's daily history can lack the latest session; its quote has that close
      const { regularMarketPrice: lp, regularMarketTime: lt } = res.meta || {};
      if (lp > 0 && lt && !m.has(nyDate(lt * 1000))) { m.set(nyDate(lt * 1000), lp); log(`${sym}: ${nyDate(lt * 1000)} close taken from the quote (${lp})`); }
      if (m.size < 50) throw new Error("short history");
      return m;
    } catch (e) { err = e; }
  }
  throw new Error(`${sym}: ${err?.message}`);
}
async function cboeIndexCsv(name) {
  const t = await (await get(`https://cdn.cboe.com/api/global/us_indices/daily_prices/${name}_History.csv`)).text();
  const m = new Map();
  t.trim().split(/\r?\n/).slice(1).forEach((ln) => {
    const p = ln.split(","); const [mm, dd, yy] = (p[0] || "").split("/");
    const v = parseFloat(p[p.length - 1]); if (yy && isFinite(v)) m.set(`${yy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`, v);
  });
  if (m.size < 50) throw new Error(`${name} csv short`);
  return m;
}
async function series(sym, csv) {
  try { return await yahoo(sym); } catch (e) { log(e.message); if (!csv) throw e; return cboeIndexCsv(csv); }
}

// options: today's chain from Nasdaq (IV worked out in options-source.mjs), history from alphaquery where it answers
const todayChain = (t, px, date) => optionChain(t, px && date ? { px, date } : null);
const pctIV = (x) => (x == null || !isFinite(x) || x <= 0 ? null : x < 5 ? x * 100 : x);
function optionRead(d, rate) {
  const spot = d.current_price || d.close || d.prev_day_close;
  const today = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" })); today.setHours(0, 0, 0, 0);
  const rows = [];
  for (const o of d.options || []) {
    const m = /^([A-Z.]+?)(\d{6})([CP])(\d{8})$/.exec(o.option || ""); if (!m) continue;
    const exp = `20${m[2].slice(0, 2)}-${m[2].slice(2, 4)}-${m[2].slice(4, 6)}`;
    const days = (new Date(exp + "T00:00:00") - today) / 864e5; if (days < 0) continue;
    rows.push({ exp, days, cp: m[3], k: +m[4] / 1000, bid: o.bid, ask: o.ask, vol: o.volume || 0, oi: o.open_interest || 0, iv: pctIV(o.iv) });
  }
  const sum = (cp, f) => rows.filter((r) => r.cp === cp).reduce((s, r) => s + (r[f] || 0), 0);
  const pcVol = sum("C", "vol") ? sum("P", "vol") / sum("C", "vol") : null;
  const pcOI = sum("C", "oi") ? sum("P", "oi") / sum("C", "oi") : null;
  // expiry nearest 30 days with both sides quoted
  const exps = [...new Set(rows.map((r) => r.exp))].map((e) => ({ e, d: rows.find((r) => r.exp === e).days })).filter((x) => x.d >= 14).sort((a, b) => Math.abs(a.d - 30) - Math.abs(b.d - 30));
  let parity = null, skew = null, expUsed = null;
  // The options' last quotes can be up to 15 minutes later than the share price (16:15 vs the 16:00 close), which shifts every
  // expiry's parity by the same amount. The share price the nearest expiry implies is on the options' own clock, so use that.
  const midQ = (r) => (r && r.bid > 0 && r.ask > 0 ? (r.bid + r.ask) / 2 : null);
  const implied = (e, days) => { const R = rows.filter((r) => r.exp === e), v = [...new Set(R.map((r) => r.k))].sort((a, b) => Math.abs(a - spot) - Math.abs(b - spot)).slice(0, 5).map((k) => { const c = midQ(R.find((r) => r.k === k && r.cp === "C")), p = midQ(R.find((r) => r.k === k && r.cp === "P")); return c != null && p != null ? c - p + k * Math.exp(-rate * days / 365) : null; }).filter((x) => x != null).sort((a, b) => a - b); return v.length ? v[v.length >> 1] : null; };
  const front = [...new Map(rows.map((r) => [r.exp, r.days]))].filter((x) => x[1] >= 1).sort((a, b) => a[1] - b[1])[0];
  const s0 = front && implied(front[0], front[1]), sync = s0 && Math.abs(s0 / spot - 1) < 0.02 ? s0 : spot;
  if (process.env.FG_DEBUG) console.log("  synced price", spot, sync, [...new Map(rows.map((r) => [r.exp, r.days]))].sort((a, b) => a[1] - b[1]).slice(0, 14).map(([e, n]) => `${n}d ${(implied(e, n) - spot).toFixed(2)}`).join(", "));
  for (const { e, d: days } of exps) {
    const R = rows.filter((r) => r.exp === e), T = days / 365;
    const ks = [...new Set(R.map((r) => r.k))].sort((a, b) => Math.abs(a - spot) - Math.abs(b - spot));
    const mid = (r) => (r && r.bid > 0 && r.ask > 0 ? (r.bid + r.ask) / 2 : null);
    const res = [];
    for (const k of ks.slice(0, 4)) {
      const c = mid(R.find((r) => r.k === k && r.cp === "C")), p = mid(R.find((r) => r.k === k && r.cp === "P"));
      if (c != null && p != null) res.push((c - p - (sync - k * Math.exp(-rate * T))) / spot * 1e4); // bp of spot
    }
    const near = (cp, target) => R.filter((r) => r.cp === cp && r.iv).sort((a, b) => Math.abs(a.k - target) - Math.abs(b.k - target))[0];
    const pOTM = near("P", spot * 0.93), cOTM = near("C", spot * 1.07);
    if (res.length) parity = res.sort((a, b) => a - b)[Math.floor(res.length / 2)];
    if (pOTM && cOTM) skew = pOTM.iv - cOTM.iv;
    if (parity != null || skew != null) { expUsed = e; break; }
  }
  return { spot: r2(spot), pcVol: r2(pcVol), pcOI: r2(pcOI), parity: r1(parity), skew: r1(skew), iv30: r1(pctIV(d.iv30)), exp: expUsed, date: String(d.last_trade_time || "").slice(0, 10) || nyDate(Date.now()) };
}
async function alphaquery(tick, identifier) {
  const r = await get(`https://www.alphaquery.com/data/option-statistic-chart?ticker=${tick}&perType=30-Day&identifier=${identifier}`, { Accept: "application/json" }, 30000);
  const a = await r.json();
  return (Array.isArray(a) ? a : []).map((p) => [String(p.x).slice(0, 10), +p.value]).filter((p) => isFinite(p[1]));
}

// ------------------------------------------------------------------ maths
const sma = (a, n, i) => { if (i < n - 1) return null; let s = 0; for (let k = i - n + 1; k <= i; k++) s += a[k]; return s / n; };
function rsi(c, n = 14) {
  const o = Array(c.length).fill(null); let g = 0, l = 0;
  for (let i = 1; i < c.length; i++) {
    const ch = c[i] - c[i - 1], up = Math.max(ch, 0), dn = Math.max(-ch, 0);
    if (i <= n) { g += up; l += dn; if (i === n) { g /= n; l /= n; o[i] = 100 - 100 / (1 + g / (l || 1e-9)); } }
    else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; o[i] = 100 - 100 / (1 + g / (l || 1e-9)); }
  }
  return o;
}
function rvol(c, n, i) { if (i < n) return null; const r = []; for (let k = i - n + 1; k <= i; k++) r.push(Math.log(c[k] / c[k - 1])); const m = r.reduce((a, b) => a + b, 0) / n; return Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1) * 252) * 100; }
// percentile rank of x[i] within the trailing window (needs 60 readings); higher raw = higher score unless inverted
function prank(x, i, win = 504, invert = false) {
  if (x[i] == null) return null;
  const lo = Math.max(0, i - win + 1), w = []; for (let k = lo; k <= i; k++) if (x[k] != null) w.push(x[k]);
  if (w.length < 60) return null;
  let below = 0, eq = 0; for (const v of w) { if (v < x[i]) below++; else if (v === x[i]) eq++; }
  const p = (below + 0.5 * eq) / w.length * 100;
  return invert ? 100 - p : p;
}
// options history is short (it builds day by day), so rank from 20 readings and shrink toward 50
// in proportion to the history available (full weight at a year); no fixed bands, no jump at a threshold
function orank(x, i, invert = true) {
  if (x[i] == null) return null;
  const lo = Math.max(0, i - 251), w = []; for (let k = lo; k <= i; k++) if (x[k] != null) w.push(x[k]);
  if (w.length < 20) return null;
  let below = 0, eq = 0; for (const v of w) { if (v < x[i]) below++; else if (v === x[i]) eq++; }
  const p = (below + 0.5 * eq) / w.length * 100, q = invert ? 100 - p : p;
  return 50 + (q - 50) * Math.min(1, w.length / 252);
}
const avg = (...v) => { const f = v.filter((x) => x != null); return f.length ? f.reduce((a, b) => a + b, 0) / f.length : null; };
const label = (s) => s == null ? "" : s < 25 ? "Extreme fear" : s < 45 ? "Fear" : s <= 55 ? "Neutral" : s <= 75 ? "Greed" : "Extreme greed";
const W = { momentum: 0.25, strength: 0.15, volatility: 0.20, haven: 0.20, options: 0.20 };

function build(dates, px, volIdx, tlt, tnx, opt, useRealisedVol, mkt) {
  const n = dates.length, ma125 = [], gap = [], r20 = [], rs = rsi(px), vol = [], rv = [], havenRaw = [], tlt20 = [], tnx20 = [];
  for (let i = 0; i < n; i++) {
    const m = sma(px, 125, i); ma125.push(m); gap.push(m ? (px[i] / m - 1) * 100 : null);
    r20.push(i >= 20 ? (px[i] / px[i - 20] - 1) * 100 : null);
    tlt20.push(i >= 20 && tlt[i] && tlt[i - 20] ? (tlt[i] / tlt[i - 20] - 1) * 100 : null);
    tnx20.push(i >= 20 && tnx[i] != null && tnx[i - 20] != null ? (tnx[i] - tnx[i - 20]) * 100 : null); // bp (^TNX is yield %)
    const m20 = i >= 20 && mkt[i] && mkt[i - 20] ? (mkt[i] / mkt[i - 20] - 1) * 100 : null;
    havenRaw.push(m20 != null && tlt20[i] != null ? m20 - tlt20[i] : null);
    if (useRealisedVol) rv.push(rvol(px, 20, i));
    else { const v50 = sma(volIdx.map((x) => x ?? 0), 50, i); vol.push(volIdx[i] != null && v50 ? volIdx[i] / v50 - 1 : null); }
  }
  if (useRealisedVol) for (let i = 0; i < n; i++) {   // realised vol vs its own 60-day average
    const w = rv.slice(Math.max(0, i - 59), i + 1).filter((x) => x != null);
    vol.push(rv[i] != null && w.length >= 40 ? rv[i] / (w.reduce((a, b) => a + b, 0) / w.length) - 1 : null);
  }
  // single-day option readings are noisy, so each one is a trailing 5-day mean of the readings available
  const smooth = (a) => a.map((_, i) => { const w = a.slice(Math.max(0, i - 4), i + 1).filter((x) => x != null); return a[i] == null || !w.length ? null : w.reduce((x, y) => x + y, 0) / w.length; });
  const pcv = smooth(opt.map((o) => o?.pcVol ?? null)), sk = smooth(opt.map((o) => o?.skew ?? null)), par = smooth(opt.map((o) => o?.parity ?? null));
  const S = { momentum: [], strength: [], volatility: [], haven: [], options: [], score: [] };
  for (let i = 0; i < n; i++) {
    const c = {
      momentum: prank(gap, i),
      strength: avg(rs[i] == null ? null : Math.max(0, Math.min(100, (rs[i] - 30) * 2.5)), prank(r20, i)),
      volatility: prank(vol, i, 252, true),
      haven: prank(havenRaw, i),
      // options: percentile vs available history, shrunk toward 50 while the history is short (see orank)
      options: avg(
        orank(pcv, i),
        orank(sk, i),
        par[i] == null ? null : Math.max(0, Math.min(100, 50 + par[i] * 2.5))),
    };
    let tot = 0, wt = 0; for (const k in W) if (c[k] != null) { tot += c[k] * W[k]; wt += W[k]; }
    for (const k in W) S[k].push(c[k] == null ? null : Math.round(c[k]));
    S.score.push(wt >= 0.6 ? Math.round(tot / wt) : null);
  }
  return { S, raw: { gap, r20, rsi: rs, vol, rv, havenRaw, tlt20, tnx20, ma125 } };
}

function note(i, D, P, N, C, tnx, tlt, vxn, vix, events) {
  const p = (a, k = i) => (k > 0 && a[k] != null && a[k - 1] != null ? (a[k] / a[k - 1] - 1) * 100 : null);
  const sg = (x, d = 1) => x == null ? "n/a" : (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(d);
  const sp = p(P.px), q = p(N.px), s = p(C.px), t = p(tlt);
  const ybp = i > 0 && tnx[i] != null && tnx[i - 1] != null ? (tnx[i] - tnx[i - 1]) * 100 : null;
  const vx = vxn[i], vxc = i > 0 && vxn[i] != null && vxn[i - 1] != null ? vxn[i] - vxn[i - 1] : null;
  const parts = [];
  if (q != null) parts.push(`S&P 500 (SPY) ${sg(sp)}%, Nasdaq 100 (QQQ) ${sg(q)}%, chips (SMH) ${sg(s)}%.`);
  const vi = vix[i], vic = i > 0 && vix[i] != null && vix[i - 1] != null ? vix[i] - vix[i - 1] : null;
  if (vi != null || vx != null) parts.push([vi != null ? `VIX ${vi.toFixed(1)} (${sg(vic)})` : null, vx != null ? `VXN ${vx.toFixed(1)} (${sg(vxc)})` : null].filter(Boolean).join(", ") + ".");
  if (tnx[i] != null) {
    const why = ybp == null ? "" : q != null && q < -0.5 && ybp < -2 ? " Money moved into Treasuries." : q != null && q < -0.5 && ybp > 2 ? " Higher yields added to the selling." : q != null && q > 0.5 && ybp > 2 ? " Bonds sold as risk appetite returned." : "";
    parts.push(`10-yr yield ${tnx[i].toFixed(2)}% (${sg(ybp, 0)} bp), TLT ${sg(t)}%.${why}`);
  }
  const on = N.opt[i], oc = C.opt[i];
  if (on?.pcVol != null) parts.push(`QQQ put/call ${on.pcVol.toFixed(2)}${on.skew != null ? `, put skew ${on.skew.toFixed(1)} vol pts` : ""}${oc?.pcVol != null ? `; SMH put/call ${oc.pcVol.toFixed(2)}` : ""}.`);
  const dn = (X) => i > 0 && X.S.score[i] != null && X.S.score[i - 1] != null ? X.S.score[i] - X.S.score[i - 1] : null;
  if (N.S.score[i] != null) parts.push(`Index: S&P ${P.S.score[i] ?? "n/a"} (${sg(dn(P), 0)}), ${label(P.S.score[i])}; Nasdaq ${N.S.score[i]} (${sg(dn(N), 0)}), ${label(N.S.score[i])}; chips ${C.S.score[i] ?? "n/a"} (${sg(dn(C), 0)}), ${label(C.S.score[i])}.`);
  const big = (X) => { let best = null; for (const k in W) { const a = X.S[k][i], b = X.S[k][i - 1]; if (a != null && b != null && (!best || Math.abs(a - b) > Math.abs(best[1]))) best = [k, a - b]; } return best; };
  const bN = i > 0 ? big(P) : null;
  const NAME = { momentum: "momentum", strength: "price strength", volatility: "volatility", haven: "safe-haven demand", options: "options positioning" };
  if (bN && Math.abs(bN[1]) >= 5) parts.push(`Biggest swing: ${NAME[bN[0]]} (${sg(bN[1], 0)}).`);
  const ev = events[D[i]];
  return (ev ? ev + " " : "") + parts.join(" ");
}

// ------------------------------------------------------------------ main
async function load() {
  if (process.env.FG_MOCK) return mock();
  const [spy, qqq, smh, vix, vxn, tlt, tnx] = await Promise.all([series("SPY"), series("QQQ"), series("SMH"), series("^VIX", "VIX"), series("^VXN", "VXN"), series("TLT"), series("^TNX")]);
  return { spy, qqq, smh, vix, vxn, tlt, tnx };
}
function mock() {
  const m = () => new Map(); const o = { spy: m(), qqq: m(), smh: m(), vix: m(), vxn: m(), tlt: m(), tnx: m() };
  let d = new Date("2021-11-27T12:00:00Z"), a = 500, b = 240, v = 20, t = 90, y = 4.3, seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  while (d <= new Date("2026-11-27T12:00:00Z")) {
    if (d.getUTCDay() % 6) {
      const sh = rnd() * 0.03; a *= 1 + sh * 0.6 + 0.0004; b *= 1 + sh + 0.0007; v = Math.max(12, v * (1 - sh * 3) + rnd()); t *= 1 - sh * 0.15 + rnd() * 0.004; y = Math.max(3, y + rnd() * 0.06);
      const k = d.toISOString().slice(0, 10); o.spy.set(k, a * 0.8 + 100); o.vix.set(k, v * 0.85); o.qqq.set(k, a); o.smh.set(k, b); o.vxn.set(k, v); o.tlt.set(k, t); o.tnx.set(k, y);
    }
    d = new Date(d.getTime() + 864e5);
  }
  return o;
}

const raw = await load();
const D = [...raw.qqq.keys()].filter((k) => raw.smh.has(k) && raw.spy.has(k)).sort();
const pick = (m) => { let last = null; return D.map((k) => { if (m.has(k)) last = m.get(k); return last; }); };
const spy = pick(raw.spy), qqq = pick(raw.qqq), smh = pick(raw.smh), vix = pick(raw.vix), vxn = pick(raw.vxn), tlt = pick(raw.tlt), tnx = pick(raw.tnx);

// options history
let OH = { spy: {}, qqq: {}, smh: {} };
try { if (existsSync(OPTS)) OH = { ...OH, ...JSON.parse(readFileSync(OPTS, "utf8")) }; } catch (e) {}
const msgs = [];
if (!process.env.FG_MOCK) {
  const rate = overnight(); // SOFR
  for (const [key, tick] of [["spy", "SPY"], ["qqq", "QQQ"], ["smh", "SMH"]]) {
    try { const r = optionRead(await todayChain(tick, { SPY: spy, QQQ: qqq, SMH: smh }[tick].at(-1), D.at(-1)), rate); OH[key][r.date] = { ...(OH[key][r.date] || {}), pcVol: r.pcVol, pcOI: r.pcOI, skew: r.skew, parity: r.parity, iv30: r.iv30, exp: r.exp }; msgs.push(`${tick} chain: P/C ${r.pcVol}, skew ${r.skew}, parity ${r.parity} bp`); }
    catch (e) { msgs.push(`${tick} chain failed: ${e.message}`); }
    // history backfill: put IV minus call IV and put/call volume, where alphaquery serves them
    for (const [id, field, f] of [["iv-put", "_ivp", 100], ["iv-call", "_ivc", 100], ["put-call-volume-ratio", "pcVolAQ", 1]]) {
      try { const pts = await alphaquery(tick, id); for (const [dt, v] of pts) { OH[key][dt] = { ...(OH[key][dt] || {}) }; OH[key][dt][field] = r2(v * f); } msgs.push(`${tick} ${id}: ${pts.length}`); }
      catch (e) { msgs.push(`${tick} ${id}: ${e.message}`); }
    }
    for (const dt in OH[key]) {
      const o = OH[key][dt];
      if (o._ivp != null && o._ivc != null) o.skewAQ = r1(o._ivp - o._ivc);
    }
  }
  writeFileSync(OPTS, JSON.stringify(OH) + "\n");
}
// Skew in the score is always alphaquery's put IV minus call IV, the series with history. The chain's own skew (7% OTM put minus
// 7% OTM call, normally ~10 points) is a different measure: it is recorded as `skew` but never ranked against the other.
// a missing day (alphaquery publishes a day late, the option chain can fail) reuses the last reading from up to 3 sessions back
const optSeries = (key) => { let last = null, age = 9; return D.map((k) => {
  const o = OH[key]?.[k], r = o ? { pcVol: o.pcVol ?? o.pcVolAQ ?? null, skew: o.skewAQ ?? null, parity: o.parity ?? null } : null;
  if (r && (r.pcVol != null || r.skew != null || r.parity != null)) { last = r; age = 0; return r; }
  age++; return age <= 3 && last ? { ...last, stale: true } : null; }); };
const pOpt = optSeries("spy"), nOpt = optSeries("qqq"), cOpt = optSeries("smh");
const P = { px: spy, opt: pOpt, ...build(D, spy, vix, tlt, tnx, pOpt, false, spy) };
const N = { px: qqq, opt: nOpt, ...build(D, qqq, vxn, tlt, tnx, nOpt, false, spy) };
const C = { px: smh, opt: cOpt, ...build(D, smh, vxn, tlt, tnx, cOpt, true, spy) };

let events = {};
try { if (existsSync(EVENTS)) events = JSON.parse(readFileSync(EVENTS, "utf8")); } catch (e) {}

// keep the last year of scored days
const first = Math.max(0, N.S.score.findIndex((x) => x != null), P.S.score.findIndex((x) => x != null), D.length - 260);
const idx = []; for (let i = first; i < D.length; i++) idx.push(i);
const comp = (X) => Object.fromEntries(Object.keys(W).map((k) => [k, idx.map((i) => X.S[k][i])]));
const i = D.length - 1;
const latest = (X, kind) => ({
  score: X.S.score[i], label: label(X.S.score[i]),
  d1: X.S.score[i - 1] != null ? X.S.score[i] - X.S.score[i - 1] : null,
  w1: X.S.score[i - 5] != null ? X.S.score[i] - X.S.score[i - 5] : null,
  m1: X.S.score[i - 21] != null ? X.S.score[i] - X.S.score[i - 21] : null,
  components: [
    { k: "momentum", name: "Momentum", w: W.momentum, score: X.S.momentum[i], raw: `${r1(X.raw.gap[i])}% vs 125-day average`, what: "Price relative to its 125-day average, ranked against the past two years." },
    { k: "strength", name: "Price strength", w: W.strength, score: X.S.strength[i], raw: `RSI ${r1(X.raw.rsi[i])} · 20-day ${r1(X.raw.r20[i])}%`, what: "14-day RSI and the 20-day return." },
    { k: "volatility", name: "Volatility", w: W.volatility, score: X.S.volatility[i],
      raw: kind === "chips" ? `20-day realised vol ${r1(X.raw.rv[i])}% (${r1(X.raw.vol[i] * 100)}% vs 60-day avg)` : kind === "spx" ? `VIX ${r1(vix[i])} (${r1(X.raw.vol[i] * 100)}% vs 50-day)` : `VXN ${r1(vxn[i])} (${r1(X.raw.vol[i] * 100)}% vs 50-day)`,
      what: kind === "chips" ? "SMH's 20-day realised volatility against its own 60-day average: a fresh spike scores as fear, and the score recovers as swings calm." : kind === "spx" ? "The VIX against its 50-day average; a spike scores as fear." : "The Nasdaq 100 volatility index (VXN) against its 50-day average; a spike scores as fear." },
    { k: "haven", name: "Safe-haven demand", w: W.haven, score: X.S.haven[i], raw: `20-day: S&P 500 ${r1(P.raw.r20[i])}% vs TLT ${r1(X.raw.tlt20[i])}% · 10-yr ${r1(X.raw.tnx20[i])} bp`, what: "Market-wide: the S&P 500's 20-day return minus long Treasuries (TLT), the same for all three gauges. Bonds outperforming means money is hiding in safety." },
    { k: "options", name: "Options positioning", w: W.options, score: X.S.options[i], raw: (() => { const o = X.opt[i]; if (!o) return "no reading in the past 3 sessions"; return [o.stale ? "last reading" : null, o.pcVol != null ? `put/call ${o.pcVol}` : null, o.skew != null ? `put skew ${o.skew} vol pts` : null, o.parity != null ? `parity residual ${o.parity} bp` : null].filter(Boolean).join(" · ") || "no reading today"; })(), what: "Put/call volume, 30-day put IV minus call IV, and the put-call parity residual at the money. Puts rich versus calls means traders are paying up for protection." },
  ],
});
const out = {
  updated: new Date().toISOString(), asof: D[i], mock: !!process.env.FG_MOCK,
  weights: W, d: idx.map((k) => D[k]),
  spx: { score: idx.map((k) => P.S.score[k]), px: idx.map((k) => r2(spy[k])), comp: comp(P), latest: latest(P, "spx") },
  nasdaq: { score: idx.map((k) => N.S.score[k]), px: idx.map((k) => r2(qqq[k])), comp: comp(N), latest: latest(N, "nasdaq") },
  chips: { score: idx.map((k) => C.S.score[k]), px: idx.map((k) => r2(smh[k])), comp: comp(C), latest: latest(C, "chips") },
  macro: { vix: idx.map((k) => r1(vix[k])), vxn: idx.map((k) => r1(vxn[k])), tnx: idx.map((k) => r2(tnx[k])), tlt: idx.map((k) => r2(tlt[k])) },
  notes: idx.map((k) => note(k, D, P, N, C, tnx, tlt, vxn, vix, events)),
  sources: ["Yahoo Finance daily closes (SPY, QQQ, SMH, ^VIX, ^VXN, TLT, ^TNX)", "Nasdaq or Yahoo delayed option chains (SPY, QQQ, SMH)", "alphaquery 30-day put/call implied volatility history"],
};
// never replace a newer session with an older one, and leave the file alone when nothing but the timestamp changed
let prev = null;
try { if (!process.env.FG_MOCK && existsSync(OUT)) prev = JSON.parse(readFileSync(OUT, "utf8")); } catch (e) {}
if (prev?.mock) prev = null;
const older = prev && prev.asof > out.asof, same = prev && JSON.stringify({ ...prev, updated: 0 }) === JSON.stringify({ ...out, updated: 0 });
if (older) msgs.push(`kept the saved ${prev.asof} index: this run only had prices to ${out.asof}`);
else if (same) msgs.push("no change since the last run");
else writeFileSync(OUT, JSON.stringify(out) + "\n");
const line = `Fear & greed ${D[i]}: S&P ${out.spx.latest.score} (${out.spx.latest.label}), Nasdaq ${out.nasdaq.latest.score} (${out.nasdaq.latest.label}), chips ${out.chips.latest.score} (${out.chips.latest.label})`;
log(line); msgs.forEach((m) => log("  " + m));
summary(`### ${line}\n` + msgs.map((m) => `- ${m}`).join("\n"));
// fail the run (GitHub flags it) when the index is more than one weekday behind the last US close; one day's slack covers holidays
if (!process.env.FG_MOCK) {
  const shown = older ? prev.asof : out.asof, ny = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" }));
  if (ny.getHours() * 60 + ny.getMinutes() < 16 * 60 + 15) ny.setDate(ny.getDate() - 1);
  const wk = () => { while (ny.getDay() % 6 === 0) ny.setDate(ny.getDate() - 1); };
  wk(); ny.setDate(ny.getDate() - 1); wk();
  const min = `${ny.getFullYear()}-${String(ny.getMonth() + 1).padStart(2, "0")}-${String(ny.getDate()).padStart(2, "0")}`;
  if (shown < min) { log(`::error::Fear & greed index is stale: ${shown}, expected ${min} or later`); process.exitCode = 1; }
}
