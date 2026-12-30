// Malaysia tab data build. Runs in GitHub Actions. Every section is independent: if a source fails,
// its previous file is kept and the rest still updates.
// Writes malaysia/data/{curves,bench,bonds,funding,rotation}.json, and quotes.json (every run; alone when ONLY=quotes)
//   curves   BNM (data.bnm.gov.my) MGS and GII yield curves 3M–20Y, the 30Y benchmark, and BNM indicative
//            yields for corporate ratings (AAA, AA+, AA, A+), Cagamas and Khazanah, ~3 years of daily history
//            (days BNM has not posted yet are estimated from the benchmark closes: see estimate-curves.mjs)
//   bench    BNM benchmark MGS and GII trading yields (low/high/close, volume) for daily candles
//   bonds    Every government security traded in the past year from BNM's daily trading data, by stock code
//   funding  OPR, interbank rates, KLIBOR, Treasury bill yields and foreign holdings of Malaysian debt (BNM)
//   rotation FBM KLCI, MGS 10Y, USD/MYR, US 10Y -> Bond Rotation Signal with a walk-forward back-test
//   quotes   delayed MGS benchmark yields and Bursa MGS futures from TradingView
import { readFileSync, writeFileSync, appendFileSync, mkdirSync } from "node:fs";
import { estimateCurves } from "./estimate-curves.mjs";

const OUT = process.argv[2] || "malaysia/data";
mkdirSync(OUT, { recursive: true });
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const log = (...a) => console.log(...a);
const summary = (s) => { if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + "\n"); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const load = (f, d) => { try { return JSON.parse(readFileSync(`${OUT}/${f}`, "utf8")); } catch { return d; } };
const save = (f, o) => writeFileSync(`${OUT}/${f}`, JSON.stringify(o));
const r4 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 1e4) / 1e4);
const mytNow = () => new Date(Date.now() + 8 * 3600e3);
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => iso(new Date(Date.parse(s + "T00:00:00Z") + n * 864e5));
const num = (x) => { if (x == null || x === "") return null; const v = parseFloat(String(x).replace(/[^0-9.\-eE]/g, "")); return isFinite(v) ? v : null; };

async function req(url, { post, hdr = {}, timeout = 60000, tries = 3, text = false } = {}) {
  let err;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { method: post ? "POST" : "GET", body: post ? JSON.stringify(post) : undefined,
        headers: { "User-Agent": UA, Accept: "*/*", ...(post ? { "Content-Type": "application/json" } : {}), ...hdr }, signal: AbortSignal.timeout(timeout) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const t = await r.text();
      return text ? t : JSON.parse(t);
    } catch (e) { err = e; await sleep(1500 * (i + 1)); }
  }
  throw new Error(`${url.split("?")[0]}: ${err.message}`);
}
function parseCSV(t) {
  const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ",") { row.push(f); f = ""; } else if (c === "\n") { row.push(f); rows.push(row); row = []; f = ""; } else if (c !== "\r") f += c;
  }
  if (f !== "" || row.length) { row.push(f); rows.push(row); }
  const H = rows.shift(); return rows.filter((r) => r.length === H.length).map((r) => Object.fromEntries(H.map((h, i) => [h, r[i]])));
}
const CACHE = {};
const bnm = async (id) => (CACHE[id] ||= parseCSV(await req(`https://data.bnm.gov.my/dataset/${id}.csv`, { text: true, timeout: 120000 })));
const since = () => addDays(iso(mytNow()), -1100); // ~3 years

// ---------------------------------------------------------------- curves
export const KEY = [0.25, 0.5, 1, 2, 3, 5, 7, 10, 15, 20, 30];
const TEN = { "3m": 0.25, "6m": 0.5, "1y": 1, "2y": 2, "3y": 3, "5y": 5, "7y": 7, "10y": 10, "15y": 15, "20y": 20, "30y": 30 };
const IND = { aaa: "AAA", aa1: "AA1 / AA+", aa: "AA2 / AA", a1: "A1 / A+", cag: "CAGAMAS SECURITIES (NEW)", khz: "KHAZANAH BOND" };
export const CURVES = {
  mgs: { name: "MGS", full: "BNM MGS yield curve (conventional), 30Y from the benchmark close" },
  gii: { name: "GII", full: "BNM GII yield curve (Islamic), 30Y from the benchmark close" },
  aaa: { name: "AAA", full: "BNM indicative yields, corporate AAA" },
  aa1: { name: "AA+", full: "BNM indicative yields, corporate AA1/AA+" },
  aa: { name: "AA", full: "BNM indicative yields, corporate AA2/AA" },
  a1: { name: "A+", full: "BNM indicative yields, corporate A1/A+" },
  cag: { name: "Cagamas", full: "BNM indicative yields, Cagamas securities" },
  khz: { name: "Khazanah", full: "BNM indicative yields, Khazanah bonds" },
};
async function curves() {
  const from = since(), maps = Object.fromEntries(Object.keys(CURVES).map((k) => [k, new Map()]));
  const put = (k, d, t, v) => { const i = KEY.indexOf(t); if (i < 0 || v == null) return; let r = maps[k].get(d); if (!r) maps[k].set(d, (r = KEY.map(() => null))); r[i] = r4(v); };
  for (const r of await bnm("yield_curves_daily")) if (r.date >= from && maps[r.curve] && TEN[r.tenure] != null) put(r.curve, r.date, TEN[r.tenure], num(r.yield));
  for (const r of await bnm("benchmark_yields_daily")) if (r.date >= from && r.tenure === "30y" && maps[r.instrument] && maps[r.instrument].has(r.date)) put(r.instrument, r.date, 30, num(r.close));
  const ind = Object.fromEntries(Object.entries(IND).map(([k, v]) => [v, k]));
  for (const r of await bnm("indicative_yields_daily")) {
    if (r.date < from) continue; const k = ind[r.description]; if (!k) continue;
    const m = /^(\d+)\s+YEARS?$/.exec(r.tenor); if (!m) continue; put(k, r.date, +m[1], num(r.yield));
  }
  const res = { updated: new Date().toISOString(), source: "Bank Negara Malaysia open data (data.bnm.gov.my): yield_curves_daily, benchmark_yields_daily (30Y), indicative_yields_daily", key: KEY, curves: {} };
  for (const [k, c] of Object.entries(CURVES)) { const ds = [...maps[k].keys()].sort(); res.curves[k] = { ...c, hist: { d: ds, v: ds.map((d) => maps[k].get(d)) } }; }
  res.bnmAsOf = res.curves.mgs.hist.d.at(-1); // last curve BNM posted
  if (!res.bnmAsOf) throw new Error("no MGS curve");
  const closes = {};
  for (const r of (await bnm("benchmark_yields_daily")).filter((r) => r.date >= from && num(r.close) != null).sort((a, b) => a.date.localeCompare(b.date))) { const s = (closes[`${r.instrument.toUpperCase()} ${r.tenure.toUpperCase()}`] ||= { d: [], c: [] }); s.d.push(r.date); s.c.push(num(r.close)); }
  estimateCurves(res.curves, KEY, closes);
  res.asOf = res.bnmAsOf; // stays the last date BNM posted: the recap task reads it to tell official curves from estimates
  res.shownAsOf = res.curves.mgs.hist.d.at(-1); // last curve row, estimated when curves.mgs.est is set
  save("curves.json", res);
  summary(`### Malaysia curves as of ${res.shownAsOf} (BNM posted to ${res.bnmAsOf}): ` + Object.entries(res.curves).map(([k, c]) => `${c.name} ${c.hist.d.length}d`).join(", "));
  log("curves", res.shownAsOf, "BNM to", res.bnmAsOf, Object.entries(res.curves).map(([k, c]) => `${k}:${c.hist.d.length}/${c.hist.d.at(-1)}`).join(" "));
  return res;
}

// ---------------------------------------------------------------- benchmark candles (open = previous close)
async function bench() {
  const from = since(), c = {};
  const rows = (await bnm("benchmark_yields_daily")).filter((r) => r.date >= from).sort((a, b) => a.date.localeCompare(b.date));
  for (const r of rows) {
    const k = `${r.instrument.toUpperCase()} ${r.tenure.toUpperCase()}`, cl = num(r.close); if (cl == null) continue;
    const s = (c[k] ||= { d: [], o: [], h: [], l: [], c: [], v: [], mat: [], cpn: [] });
    const prev = s.c.at(-1) ?? cl, lo = num(r.low) ?? cl, hi = num(r.high) ?? cl;
    s.d.push(r.date); s.o.push(prev); s.h.push(Math.max(hi, cl, prev)); s.l.push(Math.min(lo, cl, prev)); s.c.push(cl); s.v.push(num(r.volume) != null ? r4(num(r.volume) / 1e6) : null); s.mat.push(r.maturity || null); s.cpn.push(num(r.coupon));
  }
  for (const s of Object.values(c)) { s.mat = s.mat.at(-1); s.cpn = s.cpn.at(-1); }
  const order = ["MGS 3Y", "MGS 5Y", "MGS 7Y", "MGS 10Y", "MGS 15Y", "MGS 20Y", "MGS 30Y", "GII 3Y", "GII 5Y", "GII 7Y", "GII 10Y", "GII 15Y", "GII 20Y", "GII 30Y"];
  const out = { updated: new Date().toISOString(), source: "BNM benchmark yields (data.bnm.gov.my benchmark_yields_daily): trading low, high and close; open is the previous close", c: Object.fromEntries(order.filter((k) => c[k]).map((k) => [k, c[k]])) };
  save("bench.json", out);
  log("bench", Object.entries(out.c).map(([k, s]) => `${k}:${s.d.length}`).join(" "));
}

// ---------------------------------------------------------------- bonds by stock code (BNM daily government securities trading)
const kind = (code, name) => (/^G/.test(code) ? "GII" : /^M/.test(code) ? "MGS" : "Other");
const interp = (pts, t) => { if (!pts?.length) return null; if (t <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (pts[i][0] >= t) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + ((y1 - y0) * (t - x0)) / (x1 - x0); } return pts.at(-1)[1]; };
async function bonds(cv) {
  const all = await bnm("gov_securities_trading_daily"), today = iso(mytNow()), from = addDays(today, -400);
  const first = new Map(), by = new Map();
  for (const r of all) { const c = r.stock_code; if (!first.has(c) || r.date < first.get(c)) first.set(c, r.date); if (r.date >= from) (by.get(c) || by.set(c, []).get(c)).push(r); }
  const asOf = [...by.values()].flat().reduce((m, r) => (r.date > m ? r.date : m), "");
  const curvePts = (k) => { const c = cv?.curves?.[k]; if (!c) return null; const v = c.hist.v[c.hist.d.findLastIndex((d) => d <= asOf)] || c.hist.v.at(-1); return KEY.map((t, i) => [t, v[i]]).filter((x) => x[1] != null); };
  const P = { MGS: curvePts("mgs"), GII: curvePts("gii") };
  const reg = {};
  for (const [code, rs] of by) {
    rs.sort((a, b) => a.date.localeCompare(b.date)); const L = rs.at(-1), p = rs.length > 1 ? rs.at(-2) : null;
    if (!L.maturity_date || L.maturity_date <= today) continue;
    const y = num(L.close_yield), cat = kind(code, L.short_name), ttm = (Date.parse(L.maturity_date) - Date.parse(asOf)) / 864e5 / 365.25;
    const cy = P[cat] && y != null ? interp(P[cat], Math.min(30, Math.max(0.25, ttm))) : null;
    reg[code] = { code, name: L.short_name, cat, cpn: num(L.coupon) || null, mat: L.maturity_date, bmk: L.benchmark === "True", px: num(L.close_price), y, ylo: num(L.low_yield), yhi: num(L.high_yield),
      amt: num(L.volume) != null ? r4(num(L.volume) / 1e6) : null, date: L.date, prevY: p ? num(p.close_yield) : null, prevDate: p?.date || null,
      chg: p && y != null && num(p.close_yield) != null ? Math.round((y - num(p.close_yield)) * 1e4) / 100 : null, vs: cy != null ? Math.round((y - cy) * 1e4) / 100 : null,
      n30: rs.filter((r) => r.date >= addDays(asOf, -30)).length, first: first.get(code) };
  }
  const traded = Object.values(reg).filter((b) => b.date === asOf).length;
  const issues = Object.values(reg).filter((b) => b.first >= addDays(asOf, -365)).sort((a, b) => b.first.localeCompare(a.first)).slice(0, 25).map((b) => ({ code: b.code, name: b.name, cat: b.cat, cpn: b.cpn, mat: b.mat, first: b.first }));
  save("bonds.json", { updated: new Date().toISOString(), asOf, traded, source: "BNM daily government securities trading (data.bnm.gov.my gov_securities_trading_daily): closing price, yield and volume by stock code", reg, issues });
  summary(`### Malaysia bonds ${asOf}: ${Object.keys(reg).length} securities traded in the past year, ${traded} on the day`);
  log("bonds", asOf, Object.keys(reg).length, "in registry,", traded, "traded");
}

// ---------------------------------------------------------------- funding: OPR, interbank, KLIBOR, T-bills, foreign holdings
async function funding() {
  const from = since(), d = {};
  const add = (k, date, v) => { if (v == null || date < from) return; (d[k] ||= new Map()).set(date, r4(v)); };
  const opr = (await bnm("opr_decisions")).sort((a, b) => a.date.localeCompare(b.date));
  for (const r of await bnm("interbank_rates_daily")) if (r.market === "conventional" && r.product === "interbank") add("ib_" + r.tenure, r.date, num(r.rate));
  for (const r of await bnm("klibor_daily")) add("klibor_" + r.tenure, r.date, num(r.rate));
  for (const r of await bnm("short_term_bill_yields_daily")) if (/treasury/.test(r.bill) && !/islamic/i.test(r.bill)) add("mtb_" + r.tenure, r.date, num(r.yield));
  const series = {}; for (const [k, m] of Object.entries(d)) { const ds = [...m.keys()].sort(); series[k] = { d: ds, v: ds.map((x) => m.get(x)) }; }
  const fh = { d: [], gov: [], govFlow: [], total: [], totalFlow: [] }; const fm = new Map();
  for (const r of await bnm("foreign_holdings_debt_daily")) { if (r.date < from || !["government", "total"].includes(r.issuer)) continue; const o = fm.get(r.date) || {}; o[r.issuer] = [num(r.holdings), num(r.flows)]; fm.set(r.date, o); }
  for (const dd of [...fm.keys()].sort()) { const o = fm.get(dd); fh.d.push(dd); fh.gov.push(o.government?.[0] != null ? r4(o.government[0] / 1e9) : null); fh.govFlow.push(o.government?.[1] != null ? r4(o.government[1] / 1e9) : null); fh.total.push(o.total?.[0] != null ? r4(o.total[0] / 1e9) : null); fh.totalFlow.push(o.total?.[1] != null ? r4(o.total[1] / 1e9) : null); }
  const out = { updated: new Date().toISOString(), source: "BNM open data: opr_decisions, interbank_rates_daily (conventional interbank), klibor_daily, short_term_bill_yields_daily, foreign_holdings_debt_daily (RM bn)",
    opr: opr.slice(-12).map((r) => ({ d: r.date, opr: num(r.opr), floor: num(r.corridor_floor), ceil: num(r.corridor_ceiling) })), series, foreign: fh };
  save("funding.json", out);
  log("funding", Object.entries(series).map(([k, s]) => `${k}:${s.d.at(-1)}=${s.v.at(-1)}`).join(" "), "OPR", out.opr.at(-1)?.opr, "foreign", fh.d.at(-1));
}

// ---------------------------------------------------------------- bond <-> equity / FX rotation
async function yahoo(sym, range = "5y") {
  const j = await req(`https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=1d`, { tries: 2 });
  const r = j?.chart?.result?.[0]; if (!r) throw new Error(sym + " empty");
  const q = r.indicators.quote[0], m = new Map();
  r.timestamp.forEach((t, i) => { if (q.close[i] != null) m.set(new Date((t + 8 * 3600) * 1000).toISOString().slice(0, 10), q.close[i]); });
  return m;
}
async function usTreasury() {
  const y = new Date().getUTCFullYear(); let rows = [];
  for (const yr of [y - 3, y - 2, y - 1, y]) {
    try {
      const t = await req(`https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${yr}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${yr}&page&_format=csv`, { text: true });
      const [h, ...ls] = t.trim().split(/\r?\n/), H = h.split(",").map((x) => x.replace(/"/g, ""));
      rows = rows.concat(ls.map((l) => { const f = l.split(","), o = {}; H.forEach((k, i) => (o[k] = f[i])); const [m, d, yy] = o.Date.split("/"); o.d = `${yy}-${m}-${d}`; return o; }));
    } catch (e) { log("treasury", yr, e.message); }
  }
  return rows.sort((a, b) => a.d.localeCompare(b.d));
}
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))) || 1; };
function zs(arr, win = 250) { return arr.map((x, i) => { if (x == null || i < 60) return null; const w = arr.slice(Math.max(0, i - win), i + 1).filter((v) => v != null); return w.length < 60 ? null : (x - mean(w)) / sd(w); }); }
async function rotation(cv) {
  const [klci, fx] = [await yahoo("^KLSE"), await yahoo("MYR=X")];
  const u = new Map((await usTreasury()).map((o) => [o.d, num(o["10 Yr"])]).filter(([, v]) => v != null));
  const mg = cv.curves.mgs, i10 = cv.key.indexOf(10), y10m = new Map(mg.hist.d.map((d, i) => [d, mg.hist.v[i][i10]]).filter(([, v]) => v != null));
  const d = [...klci.keys()].filter((k) => y10m.has(k)).sort();
  const px = d.map((k) => klci.get(k)), yy = d.map((k) => y10m.get(k));
  let lf = null; const usdmyr = d.map((k) => (fx.has(k) ? (lf = fx.get(k)) : lf));
  const ud = [...u.keys()].sort(); const ustPrior = d.map((k) => { let j = ud.length - 1; while (j >= 0 && ud[j] >= k) j--; return j >= 0 ? u.get(ud[j]) : null; });
  const N = 20, ch = (a, i) => (i >= N && a[i] != null && a[i - N] != null ? a[i] - a[i - N] : null);
  const eqMom = zs(px.map((x, i) => (i >= N ? x / px[i - N] - 1 : null)));
  const fxMom = zs(usdmyr.map((x, i) => (i >= N && x && usdmyr[i - N] ? -(x / usdmyr[i - N] - 1) : null)));
  const yTr = zs(yy.map((_, i) => { const c = ch(yy, i); return c == null ? null : -c; }));
  const ustTr = zs(ustPrior.map((_, i) => { const c = ch(ustPrior, i); return c == null ? null : -c; }));
  const sig = d.map((_, i) => { const p = [eqMom[i], fxMom[i], yTr[i], ustTr[i]].filter((v) => v != null); return p.length >= 3 ? r4(mean(p)) : null; });
  const dk = yy.map((v, i) => (i ? (v - yy[i - 1]) * 100 : null)), du = ustPrior.map((v, i) => (i && v != null && ustPrior[i - 1] != null ? (v - ustPrior[i - 1]) * 100 : null));
  const reg = (a, b) => { const p = a.map((x, i) => [x, b[i]]).filter(([x, y]) => x != null && y != null); const mx = mean(p.map((z) => z[1])), my = mean(p.map((z) => z[0])); const cov = mean(p.map(([y, x]) => (x - mx) * (y - my))), vx = mean(p.map(([, x]) => (x - mx) ** 2)), vy = mean(p.map(([y]) => (y - my) ** 2)); return { beta: r4(cov / vx), r2: r4((cov * cov) / (vx * vy)), n: p.length }; };
  const T = d.length, w250 = (a) => a.slice(Math.max(0, T - 250));
  const beta = reg(w250(dk), w250(du));
  const H = 10, start = sig.findIndex((v) => v != null);
  let cum = 0, bh = 0; const cumLS = [], cumBH = []; let rc = 0, rh = 0, sc = 0, sh = 0;
  for (let i = 0; i < T; i++) {
    if (i <= start || sig[i - 1] == null) { cumLS.push(null); cumBH.push(null); continue; }
    const dy = (yy[i] - yy[i - 1]) * 100, pos = sig[i - 1] > 0.5 ? 1 : sig[i - 1] < -0.5 ? -1 : 0;
    cum += -pos * dy; bh += -dy; cumLS.push(Math.round(cum * 10) / 10); cumBH.push(Math.round(bh * 10) / 10);
    if (i - 1 + H < T) { const fwd = yy[i - 1 + H] - yy[i - 1]; if (pos === 1) { rc++; if (fwd < 0) rh++; } if (pos === -1) { sc++; if (fwd > 0) sh++; } }
  }
  const comp = { eqMom, fxMom, yTr, ustTr };
  const out = { updated: new Date().toISOString(), asOf: d.at(-1), source: "Yahoo Finance: FBM KLCI (^KLSE), USD/MYR; MGS 10Y: BNM yield curve, estimated from benchmark closes until BNM posts it; US 10Y: US Treasury",
    d, klci: px.map((x) => Math.round(x * 100) / 100), y10: yy, usdmyr: usdmyr.map((x) => (x == null ? null : r4(x))), ust10: ustPrior, sig, cumLS, cumBH,
    comp: Object.fromEntries(Object.entries(comp).map(([k, a]) => [k, a.map(r4)])), ust: beta,
    stats: { horizon: H, rallyCalls: rc, rallyHit: rc ? rh / rc : null, selloffCalls: sc, selloffHit: sc ? sh / sc : null, lsBp: Math.round(cum), bhBp: Math.round(bh), from: d[start + 1] } };
  save("rotation.json", out);
  log("rotation", out.asOf, "signal", sig.at(-1), JSON.stringify(out.stats), "ust beta", JSON.stringify(beta));
}

// ---------------------------------------------------------------- delayed MGS yields and Bursa MGS futures (TradingView)
const TVQ = { "1Y": "TVC:MY01Y", "3Y": "TVC:MY03Y", "5Y": "TVC:MY05Y", "7Y": "TVC:MY07Y", "10Y": "TVC:MY10Y", "15Y": "TVC:MY15Y", "20Y": "TVC:MY20Y", "30Y": "TVC:MY30Y" };
const TVH = { Origin: "https://www.tradingview.com", Referer: "https://www.tradingview.com/" };
async function quotes() {
  const j = await req("https://scanner.tradingview.com/global/scan", { post: { symbols: { tickers: Object.values(TVQ) }, columns: ["close", "change_abs", "high", "low", "update_time"] }, hdr: TVH });
  const by = Object.fromEntries((j?.data || []).map((x) => [x.s, x.d]));
  const q = {}; let tmax = 0;
  for (const [t, s] of Object.entries(TVQ)) { const v = by[s]; if (!v || v[0] == null) continue; q[t] = { y: r4(v[0]), chg: v[1] != null ? r4(v[1] * 100) : null, hi: r4(v[2]), lo: r4(v[3]), t: v[4] ? new Date(v[4] * 1000).toISOString() : null }; if (v[4] > tmax) tmax = v[4]; }
  if (!Object.keys(q).length) throw new Error("no quotes");
  // Bursa MGS futures (3Y FMG3, 5Y FMG5, 10Y FMGA): nearest listed contract of each
  let fut = {};
  try {
    const f = await req("https://scanner.tradingview.com/futures/scan", { post: { filter: [{ left: "exchange", operation: "equal", right: "MYX" }, { left: "name", operation: "match", right: "^FMG" }], columns: ["name", "description", "close", "change_abs", "volume", "expiration", "update_time"], range: [0, 40] }, hdr: TVH });
    for (const x of f?.data || []) {
      const [name, desc, close, ch, vol, exp, ut] = x.d; const root = /^(FMG[35A])/.exec(name)?.[1]; if (!root || /1!$/.test(name) || close == null) continue;
      const cur = fut[root]; if (!cur || (exp && exp < cur.exp)) fut[root] = { code: name, desc, px: close, chg: ch, vol, exp, t: ut ? new Date(ut * 1000).toISOString() : null };
    }
  } catch (e) { log("mgs futures", e.message); }
  save("quotes.json", { updated: new Date().toISOString(), asOf: tmax ? new Date(tmax * 1000).toISOString() : new Date().toISOString(), source: "TradingView (TVC MGS benchmark yields and Bursa Malaysia MGS futures, delayed)", q, fut });
  log("quotes", JSON.stringify(q), "fut", JSON.stringify(fut));
}

// ---------------------------------------------------------------- run
const only = process.env.ONLY ? process.env.ONLY.split(",") : null;
const CAP = { curves: 8, bench: 4, bonds: 6, funding: 4, rotation: 4, quotes: 2 };
const run = async (name, fn, ...a) => {
  if (only && !only.includes(name)) return;
  const t0 = Date.now(); log(`▶ ${name}`);
  try {
    const cap = new Promise((_, rej) => setTimeout(() => rej(new Error(`timed out after ${CAP[name]} min`)), CAP[name] * 60e3).unref());
    const r = await Promise.race([fn(...a), cap]);
    log(`✓ ${name} in ${Math.round((Date.now() - t0) / 1000)}s`);
    return r;
  } catch (e) { log(`⚠️ ${name} failed: ${e.message}`); summary(`### ⚠️ ${name} failed: ${e.message} (kept previous data)`); }
};
await run("quotes", quotes);
if (only?.length === 1 && only[0] === "quotes") process.exit(0);
const cv = (await run("curves", curves)) || load("curves.json", null);
await run("bench", bench);
await run("bonds", bonds, cv);
await run("funding", funding);
if (cv) await run("rotation", rotation, cv);
process.exit(0);
