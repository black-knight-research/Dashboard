// US Rates tab data build. Runs in GitHub Actions.
// Pulls every listed CME SOFR future (1-month SR1 and 3-month SR3 quarterlies),
// the NY Fed SOFR and EFFR fixings, and the Treasury par curve, then writes
// us-rates/data/sofr.json. Each source is independent: if one fails, the last good
// values in the previous file are kept and the rest still update.
// Price history accumulates in the file, so DTD / WTD / MTD always have a base.
import { readFileSync, writeFileSync, appendFileSync, mkdirSync } from "node:fs";

const OUT = process.argv[2] || "us-rates/data";
mkdirSync(OUT, { recursive: true });
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const log = (...a) => console.log(...a);
const summary = (s) => { if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + "\n"); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const load = (f, d) => { try { return JSON.parse(readFileSync(`${OUT}/${f}`, "utf8")); } catch { return d; } };
const r5 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 1e5) / 1e5);
const iso = (d) => d.toISOString().slice(0, 10);
const nyDate = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "America/New_York" });

async function get(url, hdr = {}, { timeout = 20000, tries = 2, text = false } = {}) {
  let err;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9", Accept: "*/*", ...hdr }, signal: AbortSignal.timeout(timeout) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const t = await r.text();
      return text ? t : JSON.parse(t);
    } catch (e) { err = e; await sleep(800 * (i + 1)); }
  }
  throw new Error(`${url.split("?")[0]}: ${err.message}`);
}

// ---------------------------------------------------------------- contract calendar
const MC = "FGHJKMNQUVXZ";
const thirdWed = (y, m) => { const d = new Date(Date.UTC(y, m, 1)); const off = (3 - d.getUTCDay() + 7) % 7; return iso(new Date(Date.UTC(y, m, 1 + off + 14))); };
const lastBiz = (y, m) => { let d = new Date(Date.UTC(y, m + 1, 0)); while ([0, 6].includes(d.getUTCDay())) d = new Date(d - 864e5); return iso(d); };
function contracts(today) {
  const [Y, M] = today.split("-").map(Number);
  const out = [];
  // SR1: 13 consecutive months, starting with the current month (it trades to the last business day)
  for (let k = 0; k < 13; k++) {
    const y = Y + Math.floor((M - 1 + k) / 12), m = (M - 1 + k) % 12;
    const end = lastBiz(y, m);
    if (end < today) continue;
    out.push({ s: `SR1${MC[m]}${String(y).slice(2)}`, type: "SR1", y, m: m + 1, start: iso(new Date(Date.UTC(y, m, 1))), end: iso(new Date(Date.UTC(y, m + 1, 1))) });
  }
  // SR3: quarterlies whose reference quarter has not ended, 40 contracts (CME lists 39-40)
  let y = Y, m = Math.floor((M - 1) / 3) * 3 + 2; // nearest quarterly month at or before now
  for (let k = -1; out.filter((c) => c.type === "SR3").length < 40; k++) {
    const yy = y + Math.floor((m + 3 * k) / 12), mm = ((m + 3 * k) % 12 + 12) % 12;
    const start = thirdWed(yy, mm), end = thirdWed(yy + Math.floor((mm + 3) / 12), (mm + 3) % 12);
    if (end <= today) continue;
    out.push({ s: `SR3${MC[mm]}${String(yy).slice(2)}`, type: "SR3", y: yy, m: mm + 1, start, end });
  }
  // 30-day Fed funds (ZQ), current month + 12, for the meeting-path cross-check
  for (let k = 0; k < 13; k++) {
    const y = Y + Math.floor((M - 1 + k) / 12), m = (M - 1 + k) % 12;
    if (lastBiz(y, m) < today) continue;
    out.push({ s: `ZQ${MC[m]}${String(y).slice(2)}`, type: "ZQ", y, m: m + 1, start: iso(new Date(Date.UTC(y, m, 1))), end: iso(new Date(Date.UTC(y, m + 1, 1))) });
  }
  return out;
}

// ---------------------------------------------------------------- Yahoo (per contract, daily history)
let YC = null;
async function yahooAuth() {
  if (YC) return YC;
  YC = { cookie: "", crumb: "" };
  try {
    const r = await fetch("https://fc.yahoo.com", { headers: { "User-Agent": UA }, redirect: "manual", signal: AbortSignal.timeout(10000) });
    YC.cookie = (r.headers.getSetCookie?.() || []).map((c) => c.split(";")[0]).join("; ");
    if (YC.cookie) YC.crumb = await get("https://query2.finance.yahoo.com/v1/test/getcrumb", { Cookie: YC.cookie }, { text: true });
  } catch (e) { log("yahoo crumb:", e.message); }
  return YC;
}
// Yahoo keeps only one daily bar for SOFR futures, but up to two years of hourly bars.
// Daily close = last hourly bar of each CME trade date (the session opens 18:00 ET the day before).
const tradeDate = (ms) => nyDate(ms + 6 * 3600e3);
async function yahoo(sym, range = "2y") {
  const { cookie, crumb } = await yahooAuth();
  const q = crumb ? `&crumb=${encodeURIComponent(crumb)}` : "";
  for (const host of ["query2.finance.yahoo.com", "query1.finance.yahoo.com"]) {
    try {
      const j = await get(`https://${host}/v8/finance/chart/${sym}?range=${range}&interval=60m&includePrePost=false${q}`, { Accept: "application/json", ...(cookie ? { Cookie: cookie } : {}) }, { tries: 1, timeout: 25000 });
      const res = j?.chart?.result?.[0];
      if (!res?.timestamp?.length) throw new Error("empty");
      const cl = res.indicators?.quote?.[0]?.close || [], vo = res.indicators?.quote?.[0]?.volume || [];
      const rows = new Map();
      res.timestamp.forEach((t, i) => {
        if (cl[i] == null || !(cl[i] > 50)) return;
        const d = tradeDate(t * 1000), wd = new Date(d + "T12:00:00Z").getUTCDay(); if (wd === 0 || wd === 6) return;
        const r = rows.get(d) || [null, 0]; rows.set(d, [r5(cl[i]), r[1] + (vo[i] || 0)]);
      });
      const m = res.meta || {};
      return { rows, last: m.regularMarketPrice ?? null, time: m.regularMarketTime ?? null };
    } catch (e) { /* next host */ }
  }
  return null;
}

// ---------------------------------------------------------------- TradingView scanner (whole strip, last + daily/weekly/monthly change)
const code = (c) => c.s.slice(c.type.length); // e.g. Z26
const tvSym = (c) => `${c.type === "ZQ" ? "CBOT" : "CME"}:${c.type}${code(c)[0]}20${code(c).slice(1)}`;
const yhSym = (c) => `${c.type}${code(c)}.${c.type === "ZQ" ? "CBT" : "CME"}`;
async function tradingview(list) {
  const r = await fetch("https://scanner.tradingview.com/futures/scan", {
    method: "POST", headers: { "User-Agent": UA, "Content-Type": "application/json", Origin: "https://www.tradingview.com", Referer: "https://www.tradingview.com/" },
    body: JSON.stringify({ symbols: { tickers: list.map(tvSym) }, columns: ["close", "change_abs", "volume", "Perf.W", "Perf.1M", "high", "low"] }), signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const j = await r.json(), out = {};
  for (const x of j.data || []) { const c = list.find((k) => tvSym(k) === x.s); if (c && x.d?.[0] > 50) out[c.s] = { px: x.d[0], chg: x.d[1], vol: x.d[2], pw: x.d[3], pm: x.d[4], hi: x.d[5], lo: x.d[6] }; }
  return out;
}

// ---------------------------------------------------------------- CME settlements (whole strip per trade date)
const CME_ID = { SR3: 8462, SR1: 8463 };
const MON = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11 };
const num = (s) => { const v = parseFloat(String(s ?? "").replace(/[^0-9.\-]/g, "")); return isFinite(v) ? v : null; };
async function cmeSettle(type, date) { // date YYYY-MM-DD -> {sym: {settle, vol, oi}}
  const [y, m, d] = date.split("-");
  const j = await get(`https://www.cmegroup.com/CmeWS/mvc/Settlements/Futures/Settlements/${CME_ID[type]}/FUT?strategy=DEFAULT&tradeDate=${m}/${d}/${y}`,
    { Referer: "https://www.cmegroup.com/markets/interest-rates/stirs/three-month-sofr.settlements.html", Accept: "application/json, text/plain, */*" }, { tries: 1, timeout: 15000 });
  const out = {};
  for (const r of j?.settlements || []) {
    const mm = /([A-Z]{3}) (\d{2})/.exec(r.month || ""); if (!mm) continue;
    const px = num(r.settle); if (!px || px < 50) continue;
    out[`${type}${MC[MON[mm[1]]]}${mm[2]}`] = { settle: px, vol: num(r.volume), oi: num(r.openInterest) };
  }
  return out;
}

// ---------------------------------------------------------------- NY Fed fixings, Treasury curve
async function nyfed() {
  const s = await get("https://markets.newyorkfed.org/api/rates/secured/sofr/last/300.json");
  const e = await get("https://markets.newyorkfed.org/api/rates/unsecured/effr/last/300.json");
  const pick = (j) => (j?.refRates || []).map((r) => [r.effectiveDate, r.percentRate, r.targetRateFrom ?? null, r.targetRateTo ?? null, r.percentPercentile1 ?? null, r.percentPercentile99 ?? null]).sort((a, b) => a[0].localeCompare(b[0]));
  return { sofr: pick(s), effr: pick(e) };
}
async function treasury() {
  const y = new Date().getUTCFullYear(), rows = [];
  for (const yr of [y - 1, y]) {
    try {
      const t = await get(`https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${yr}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${yr}&page&_format=csv`, {}, { text: true });
      const [h, ...ls] = t.trim().split(/\r?\n/), H = h.split(",").map((x) => x.replace(/"/g, ""));
      for (const l of ls) { const f = l.split(","), o = {}; H.forEach((k, i) => (o[k] = f[i])); const [mm, dd, yy] = o.Date.split("/"); rows.push([`${yy}-${mm}-${dd}`, ...["3 Mo", "6 Mo", "1 Yr", "2 Yr", "5 Yr", "10 Yr", "30 Yr"].map((k) => num(o[k]))]); }
    } catch (e) { log("treasury", yr, e.message); }
  }
  return { cols: ["3M", "6M", "1Y", "2Y", "5Y", "10Y", "30Y"], rows: rows.sort((a, b) => a[0].localeCompare(b[0])).slice(-300) };
}

// ---------------------------------------------------------------- build
const prev = load("sofr.json", {});
const today = nyDate(Date.now());
const list = contracts(today);
const hist = prev.hist || {}; // sym -> {d:[], p:[], v:[]}
const putRow = (sym, d, p, v) => {
  const h = (hist[sym] ||= { d: [], p: [], v: [] });
  const i = h.d.indexOf(d);
  if (i >= 0) { h.p[i] = p; if (v != null) h.v[i] = v; return; }
  let k = h.d.length; while (k > 0 && h.d[k - 1] > d) k--;
  h.d.splice(k, 0, d); h.p.splice(k, 0, p); h.v.splice(k, 0, v ?? null);
};
const live = {}; // sym -> {px, time, src}
let yOk = 0, cOk = 0;

// 1) Yahoo hourly bars per contract (history)
for (const c of list) {
  const r = await yahoo(yhSym(c), hist[c.s]?.d?.length > 60 ? "1mo" : "2y");
  if (r) { yOk++; for (const [d, [p, v]] of r.rows) putRow(c.s, d, p, v); if (r.last > 50) live[c.s] = { px: r5(r.last), time: r.time ? new Date(r.time * 1000).toISOString() : null, src: "Yahoo" }; }
  await sleep(150);
}
log(`yahoo: ${yOk}/${list.length} contracts`);

// 1b) TradingView: last price and official daily change for the whole strip (incl. thin back months)
let tv = {};
try { tv = await tradingview(list); log(`tradingview: ${Object.keys(tv).length}/${list.length}`); } catch (e) { log("tradingview:", e.message); }
const lastTD = (() => { let t = Date.now(); for (;;) { const d = tradeDate(t), wd = new Date(d + "T12:00:00Z").getUTCDay(); if (wd && wd < 6) return d; t -= 864e5; } })();
for (const [sym, x] of Object.entries(tv)) {
  live[sym] = { px: r5(x.px), chg: r5(x.chg), pw: x.pw, pm: x.pm, hi: x.hi, lo: x.lo, vol: x.vol, time: new Date().toISOString(), src: "TradingView" };
  const h = hist[sym], d = h?.d?.length ? h.d.at(-1) : lastTD;
  putRow(sym, d > lastTD ? d : lastTD, r5(x.px), x.vol);
  // keep the prior day consistent with the exchange's daily change
  const hh = hist[sym]; if (hh.d.length >= 2 && x.chg != null) hh.p[hh.d.length - 2] = r5(x.px - x.chg);
  else if (hh.d.length === 1 && x.chg != null) { const pd = new Date(Date.parse(hh.d[0] + "T12:00:00Z") - 864e5 * (new Date(hh.d[0] + "T12:00:00Z").getUTCDay() === 1 ? 3 : 1)); putRow(sym, iso(pd), r5(x.px - x.chg), null); }
}

// 2) CME settlements: fill or confirm the last ~30 trade days for the whole strip
const days = [];
for (let t = Date.now(), n = 0; n < 32; t -= 864e5) { const d = nyDate(t); const wd = new Date(d + "T12:00:00Z").getUTCDay(); if (wd === 0 || wd === 6) continue; if (!days.includes(d)) { days.push(d); n++; } }
const needCME = yOk < list.length * 0.6;
for (const type of ["SR3", "SR1"]) {
  for (const [i, d] of days.entries()) {
    if (!needCME && i > 2) break; // Yahoo fine: only confirm the latest settles
    try {
      const s = await cmeSettle(type, d); const n = Object.keys(s).length;
      if (!n) continue; cOk++;
      for (const [sym, x] of Object.entries(s)) { putRow(sym, d, x.settle, x.vol); if (i === 0 && !live[sym]) live[sym] = { px: x.settle, time: null, src: "CME settle" }; }
    } catch (e) { if (i === 0) log(`cme ${type} ${d}: ${e.message}`); if (i > 3 && !cOk) break; }
    await sleep(250);
  }
}
log(`cme: ${cOk} strip-days`);

let fix = prev.fix || null, ust = prev.ust || null;
try { fix = await nyfed(); log(`nyfed: SOFR ${fix.sofr.at(-1)}, EFFR ${fix.effr.at(-1)}`); } catch (e) { log("nyfed:", e.message); }
try { const t = await treasury(); if (t.rows.length) ust = t; log(`treasury: ${t.rows.at(-1)}`); } catch (e) { log("treasury:", e.message); }

// trim history to 400 trading days and drop expired contracts
const keep = new Set(list.map((c) => c.s));
for (const k of Object.keys(hist)) {
  if (!keep.has(k)) { delete hist[k]; continue; }
  const h = hist[k], n = h.d.length - 400; if (n > 0) { h.d.splice(0, n); h.p.splice(0, n); h.v.splice(0, n); }
}
const got = list.filter((c) => hist[c.s]?.d?.length);
const out = {
  updated: new Date().toISOString(),
  asOf: got.length ? got.map((c) => hist[c.s].d.at(-1)).sort().at(-1) : prev.asOf || null,
  source: { futures: [Object.keys(tv).length && "TradingView (delayed CME quotes)", yOk && "Yahoo Finance hourly bars", cOk && "CME Group settlements"].filter(Boolean).join(", ") || prev.source?.futures || "previous file", fix: "Federal Reserve Bank of New York", ust: "US Treasury par yield curve" },
  contracts: list.map((c) => ({ ...c, live: live[c.s] || prev.contracts?.find((x) => x.s === c.s)?.live || null })),
  hist, fix, ust,
};
if (!got.length && prev.hist) { log("no futures data at all, keeping previous file"); process.exit(0); }
writeFileSync(`${OUT}/sofr.json`, JSON.stringify(out));
summary(`### SOFR futures ${out.asOf}: ${got.length}/${list.length} contracts, Yahoo ${yOk}, CME strip-days ${cOk}`);
log(`wrote ${got.length}/${list.length} contracts, as of ${out.asOf}`);
