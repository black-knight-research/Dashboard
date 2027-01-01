// FX tab data build. Runs in GitHub Actions.
// Daily OHLC for the dollar index, G10, Asian and EM dollar pairs, and short-dated government yields (for carry),
// from CNBC's chart service; latest quotes from CNBC and TradingView, whichever traded more recently.
// Writes fx/data/fx.json (history, yields, quotes) and fx/data/quotes.json (quotes only).
// ONLY=quotes writes quotes.json alone from two requests: the 15-minute intraday job (fx-quotes.yml).
// History accumulates in the file; a source that fails keeps the last good data.
import { readFileSync, writeFileSync, appendFileSync, mkdirSync } from "node:fs";

const OUT = process.argv[2] || "fx/data";
mkdirSync(OUT, { recursive: true });
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);
const load = (f, d) => { try { return JSON.parse(readFileSync(`${OUT}/${f}`, "utf8")); } catch { return d; } };
const num = (x) => { const v = parseFloat(String(x ?? "").replace(/[^0-9.\-]/g, "")); return isFinite(v) ? v : null; };
// CNBC stamps look like 2026-12-06T20:24:00.000-0500; add the colon so every parser accepts the offset
const iso = (s) => { if (!s) return null; const t = Date.parse(String(s).replace(/([+-]\d{2})(\d{2})$/, "$1:$2")); return isFinite(t) ? new Date(t).toISOString() : null; };
// TradingView re-stamps some onshore Asian pairs (IDR, INR, CNY) over the weekend without a trade; such a stamp is not a trade time
const weekendStamp = (t) => { const d = new Date(t), wd = d.getUTCDay(); return wd === 6 || (wd === 0 && d.getUTCHours() < 20); };

// k, name, group, decimals, CNBC symbol, TradingView symbol, base ccy, quote ccy
const ITEMS = [
  ["dxy", "Dollar index (DXY)", "idx", 3, ".DXY", "TVC:DXY", "USD", "IDX"],
  ["eurusd", "EUR/USD", "g10", 5, "EUR=", "FX_IDC:EURUSD", "EUR", "USD"],
  ["usdjpy", "USD/JPY", "g10", 3, "JPY=", "FX_IDC:USDJPY", "USD", "JPY"],
  ["gbpusd", "GBP/USD", "g10", 5, "GBP=", "FX_IDC:GBPUSD", "GBP", "USD"],
  ["usdchf", "USD/CHF", "g10", 5, "CHF=", "FX_IDC:USDCHF", "USD", "CHF"],
  ["audusd", "AUD/USD", "g10", 5, "AUD=", "FX_IDC:AUDUSD", "AUD", "USD"],
  ["nzdusd", "NZD/USD", "g10", 5, "NZD=", "FX_IDC:NZDUSD", "NZD", "USD"],
  ["usdcad", "USD/CAD", "g10", 5, "CAD=", "FX_IDC:USDCAD", "USD", "CAD"],
  ["usdcnh", "USD/CNH", "asia", 5, "CNH=", "FX_IDC:USDCNH", "USD", "CNH"],
  ["usdcny", "USD/CNY", "asia", 4, "CNY=", "FX_IDC:USDCNY", "USD", "CNY"],
  ["usdhkd", "USD/HKD", "asia", 5, "HKD=", "FX_IDC:USDHKD", "USD", "HKD"],
  ["usdsgd", "USD/SGD", "asia", 5, "SGD=", "FX_IDC:USDSGD", "USD", "SGD"],
  ["usdkrw", "USD/KRW", "asia", 2, "KRW=", "FX_IDC:USDKRW", "USD", "KRW"],
  ["usdtwd", "USD/TWD", "asia", 3, "TWD=", "FX_IDC:USDTWD", "USD", "TWD"],
  ["usdinr", "USD/INR", "asia", 4, "INR=", "FX_IDC:USDINR", "USD", "INR"],
  ["usdidr", "USD/IDR", "asia", 0, "IDR=", "FX_IDC:USDIDR", "USD", "IDR"],
  ["usdmyr", "USD/MYR", "asia", 4, "MYR=", "FX_IDC:USDMYR", "USD", "MYR"],
  ["usdthb", "USD/THB", "asia", 3, "THB=", "FX_IDC:USDTHB", "USD", "THB"],
  ["usdmxn", "USD/MXN", "em", 5, "MXN=", "FX_IDC:USDMXN", "USD", "MXN"],
  ["eurjpy", "EUR/JPY", "cross", 3, "EURJPY=", "FX_IDC:EURJPY", "EUR", "JPY"],
  ["audjpy", "AUD/JPY", "cross", 3, "AUDJPY=", "FX_IDC:AUDJPY", "AUD", "JPY"],
  ["eurgbp", "EUR/GBP", "cross", 5, "EURGBP=", "FX_IDC:EURGBP", "EUR", "GBP"],
  ["eurchf", "EUR/CHF", "cross", 5, "EURCHF=", "FX_IDC:EURCHF", "EUR", "CHF"],
  ["gbpjpy", "GBP/JPY", "cross", 3, "GBPJPY=", "FX_IDC:GBPJPY", "GBP", "JPY"],
  ["cadjpy", "CAD/JPY", "cross", 3, "CADJPY=", "FX_IDC:CADJPY", "CAD", "JPY"],
  ["chfjpy", "CHF/JPY", "cross", 3, "CHFJPY=", "FX_IDC:CHFJPY", "CHF", "JPY"],
  ["nzdjpy", "NZD/JPY", "cross", 3, "NZDJPY=", "FX_IDC:NZDJPY", "NZD", "JPY"],
  ["sgdjpy", "SGD/JPY", "cross", 3, "SGDJPY=", "FX_IDC:SGDJPY", "SGD", "JPY"],
  ["euraud", "EUR/AUD", "cross", 5, "EURAUD=", "FX_IDC:EURAUD", "EUR", "AUD"],
  ["eurcad", "EUR/CAD", "cross", 5, "EURCAD=", "FX_IDC:EURCAD", "EUR", "CAD"],
  ["eurnzd", "EUR/NZD", "cross", 5, "EURNZD=", "FX_IDC:EURNZD", "EUR", "NZD"],
  ["eursgd", "EUR/SGD", "cross", 5, "EURSGD=", "FX_IDC:EURSGD", "EUR", "SGD"],
  ["gbpaud", "GBP/AUD", "cross", 5, "GBPAUD=", "FX_IDC:GBPAUD", "GBP", "AUD"],
  ["gbpcad", "GBP/CAD", "cross", 5, "GBPCAD=", "FX_IDC:GBPCAD", "GBP", "CAD"],
  ["gbpchf", "GBP/CHF", "cross", 5, "GBPCHF=", "FX_IDC:GBPCHF", "GBP", "CHF"],
  ["gbpnzd", "GBP/NZD", "cross", 5, "GBPNZD=", "FX_IDC:GBPNZD", "GBP", "NZD"],
  ["audcad", "AUD/CAD", "cross", 5, "AUDCAD=", "FX_IDC:AUDCAD", "AUD", "CAD"],
  ["audchf", "AUD/CHF", "cross", 5, "AUDCHF=", "FX_IDC:AUDCHF", "AUD", "CHF"],
  ["audnzd", "AUD/NZD", "cross", 5, "AUDNZD=", "FX_IDC:AUDNZD", "AUD", "NZD"],
  ["nzdcad", "NZD/CAD", "cross", 5, "NZDCAD=", "FX_IDC:NZDCAD", "NZD", "CAD"],
  ["nzdchf", "NZD/CHF", "cross", 5, "NZDCHF=", "FX_IDC:NZDCHF", "NZD", "CHF"],
  ["cadchf", "CAD/CHF", "cross", 5, "CADCHF=", "FX_IDC:CADCHF", "CAD", "CHF"],
];
// Short-dated government yields per currency, for carry: [ccy, CNBC symbol or null, TradingView symbols].
// Two TradingView symbols = the average of the 1-year and 3-year yields, used where no 2-year is quoted.
const YLD = [
  ["USD", "US2Y", ["TVC:US02Y"]], ["EUR", "DE2Y-DE", ["TVC:DE02Y"]], ["JPY", "JP2Y-JP", ["TVC:JP02Y"]], ["GBP", "UK2Y-GB", ["TVC:GB02Y"]],
  ["CHF", "CH2Y-CH", ["TVC:CH02Y"]], ["AUD", "AU2Y-AU", ["TVC:AU02Y"]], ["NZD", "NZ2Y-NZ", ["TVC:NZ02Y"]], ["CAD", "CA2Y-CA", ["TVC:CA02Y"]],
  ["CNH", "CN2Y-CN", ["TVC:CN02Y"]], ["CNY", "CN2Y-CN", ["TVC:CN02Y"]], ["HKD", null, ["TVC:HK02Y"]], ["SGD", "SG2Y-SG", ["TVC:SG02Y"]],
  ["KRW", "KR2Y-KR", ["TVC:KR02Y"]], ["TWD", null, ["TVC:TW02Y"]], ["INR", null, ["TVC:IN02Y"]], ["IDR", null, ["TVC:ID01Y", "TVC:ID03Y"]],
  ["MYR", null, ["TVC:MY01Y", "TVC:MY03Y"]], ["THB", null, ["TVC:TH02Y"]], ["MXN", null, ["TVC:MX01Y", "TVC:MX03Y"]],
];

async function get(url, opt = {}, tries = 2) {
  let err;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json,*/*", ...(opt.headers || {}) }, method: opt.method, body: opt.body, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } catch (e) { err = e; await sleep(700 * (i + 1)); }
  }
  throw err;
}
async function cnbcQuotes(syms) {
  const out = {};
  try {
    const j = await get(`https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent(syms.join("|"))}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&events=1`);
    for (const q of j?.FormattedQuoteResult?.FormattedQuote || []) { const px = num(q.last); if (px != null) out[q.symbol] = { px, chg: num(q.change), prev: num(q.previous_day_closing), time: iso(q.last_time), src: "CNBC" }; }
  } catch (e) { log("cnbc quotes:", e.message); }
  return out;
}
async function tvQuotes(syms) {
  const out = {};
  try {
    const j = await get("https://scanner.tradingview.com/global/scan", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://www.tradingview.com" }, body: JSON.stringify({ symbols: { tickers: syms }, columns: ["close", "change_abs", "update_time"] }) });
    for (const x of j.data || []) if (x.d?.[0] != null) {
      const t = x.d[2] ? x.d[2] * 1000 : null;
      out[x.s] = { px: x.d[0], chg: x.d[1], prev: x.d[1] != null ? +(x.d[0] - x.d[1]).toFixed(6) : null, time: t && !weekendStamp(t) ? new Date(t).toISOString() : null, src: "TradingView" };
    }
  } catch (e) { log("tradingview:", e.message); }
  return out;
}
// the quote that traded more recently; a quote without a trade time only fills a gap
const newer = (a, b) => (a && b ? (b.time && (!a.time || b.time > a.time) ? b : a) : a || b || null);

const prev = load("fx.json", {});
const byK = Object.fromEntries((prev.items || []).map((x) => [x.k, x]));
const byY = Object.fromEntries((prev.yields || []).map((x) => [x.ccy, x]));
const tvY = [...new Set(YLD.flatMap((x) => x[2]))];
const cq = await cnbcQuotes([...ITEMS.map((x) => x[4]), ...(process.env.ONLY === "quotes" ? [] : YLD.map((x) => x[1]).filter(Boolean))]);
const tq = await tvQuotes([...ITEMS.map((x) => x[5]), ...(process.env.ONLY === "quotes" ? [] : tvY)]);

// small quotes file for the live-prices panel (the page also polls the same feeds from the browser)
const oldQ = load("quotes.json", {}).q || {};
const Q = {};
for (const [k, name, grp, dp, cn, tvs, base, quote] of ITEMS) {
  const q = newer(cq[cn], tq[tvs]);
  if (q) Q[k] = { name, grp, dp, base, quote, cn, tv: tvs, px: q.px, chg: q.chg, prev: q.prev, time: q.time, src: q.src };
  else if (oldQ[k]) Q[k] = { ...oldQ[k], stale: true };
}
const nQ = Object.values(Q).filter((x) => !x.stale).length;
const now = Date.now(), fresh = Object.values(Q).filter((x) => !x.stale && x.time && now - Date.parse(x.time) < 20 * 6e4).length;
if (nQ) writeFileSync(`${OUT}/quotes.json`, JSON.stringify({ updated: new Date(now).toISOString(), source: "CNBC and TradingView real-time FX quotes, whichever traded more recently", q: Q }));
log(`quotes: ${nQ}/${ITEMS.length} fetched, ${fresh} traded in the last 20 minutes; cnbc ${Object.keys(cq).length}, tradingview ${Object.keys(tq).length}; missing: ${ITEMS.filter(([k]) => !Q[k] || Q[k].stale).map(([k]) => k).join(",") || "none"}`);
if (process.env.ONLY === "quotes") {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `fx quotes: ${nQ}/${ITEMS.length}, ${fresh} live\n`);
  process.exit(0);
}

// On onshore holidays CNBC repeats the last close with a placeholder open and low (0, -999401 or -9999401).
// Drop those days; on a traded day with a missing open or low, rebuild it from the close. Also repairs stored history.
function fixBars(m) {
  let pc = null, dropped = 0;
  for (const d of [...m.keys()].sort()) {
    const [o, h, l, c] = m.get(d);
    if (!(o > 0 && l > 0 && h > 0)) {
      if (!(c > 0) || c === pc) { m.delete(d); dropped++; continue; }
      const op = o > 0 ? o : pc ?? c, v = [op, h > 0 ? h : c, l > 0 ? l : c];
      m.set(d, [op, Math.max(...v, c), Math.min(...v, c), c]);
    }
    pc = c;
  }
  return dropped;
}

// daily bars from CNBC; 5Y first for a long history (kept only if the bars are daily), then 1Y.
// CNBC dates bars by New York calendar day, so Sunday evening (Monday morning in Asia) gets its own bar:
// fold it into Monday's bar, as the 17:00 New York FX day does, instead of dropping it.
async function bars(sym) {
  const res = new Map();
  for (const span of ["5Y", "1Y"]) {
    try {
      const j = await get(`https://ts-api.cnbc.com/harmony/app/charts/${span}.json?symbol=${encodeURIComponent(sym)}`);
      const pb = j?.barData?.priceBars || [];
      const ds = pb.map((b) => `${b.tradeTime.slice(0, 4)}-${b.tradeTime.slice(4, 6)}-${b.tradeTime.slice(6, 8)}`);
      const gaps = ds.slice(1).map((d, i) => (Date.parse(d) - Date.parse(ds[i])) / 864e5).sort((a, b) => a - b);
      const med = gaps[Math.floor(gaps.length / 2)] || 0;
      if (span === "5Y" && med > 3) { log(`${sym} 5Y bars are ${med}-day, skipped`); continue; }
      const sun = new Map();
      pb.forEach((b, i) => {
        const o = num(b.open), h = num(b.high), l = num(b.low), c = num(b.close);
        if (c == null || c === 0) return;
        const bar = [o ?? c, Math.max(h ?? c, o ?? c, c), Math.min(l ?? c, o ?? c, c), c];
        const wd = new Date(ds[i] + "T12:00:00Z").getUTCDay();
        if (wd === 0) sun.set(ds[i], bar); else if (wd !== 6) res.set(ds[i], bar);
      });
      let folded = 0;
      for (const [d, s] of sun) {
        const mon = new Date(Date.parse(d + "T12:00:00Z") + 864e5).toISOString().slice(0, 10), m = res.get(mon);
        if (m) { res.set(mon, [s[0], Math.max(s[1], m[1]), Math.min(s[2], m[2]), m[3]]); folded++; }
      }
      log(`${sym} ${span}: ${pb.length} bars, median gap ${med}d, ${folded} Sunday sessions folded into Monday`);
    } catch (e) { log(`cnbc ${sym} ${span}: ${e.message}`); }
    await sleep(200);
  }
  return res;
}

const items = []; let okH = 0;
for (const [k, name, grp, dp, cn, tvs, base, quote] of ITEMS) {
  const old = byK[k]?.hist || { d: [], o: [], h: [], l: [], c: [] };
  const m = new Map(old.d.map((d, i) => [d, [old.o[i], old.h[i], old.l[i], old.c[i]]]));
  const b = await bars(cn); if (b.size) okH++;
  for (const [d, v] of b) m.set(d, v);
  const nFix = fixBars(m); if (nFix) log(`${k}: ${nFix} holiday placeholder days dropped`);
  // drop stray ticks: a wick more than 4% beyond the body (FX days rarely do this)
  const d = [...m.keys()].sort().slice(-1300);
  for (const x of d) { const [o, h, l, c] = m.get(x), top = Math.max(o, c), bot = Math.min(o, c); m.set(x, [o, h > top * 1.04 ? top : h, l < bot * 0.96 ? bot : l, c]); }
  const hist = { d, o: d.map((x) => m.get(x)[0]), h: d.map((x) => m.get(x)[1]), l: d.map((x) => m.get(x)[2]), c: d.map((x) => m.get(x)[3]) };
  const live = newer(cq[cn], tq[tvs]) || byK[k]?.live || null;
  items.push({ k, name, grp, dp, base, quote, cn, tv: tvs, live, hist });
}
const yields = [];
for (const [ccy, cn, tvs] of YLD) {
  let live = null;
  if (tvs.length === 2) {   // 1Y/3Y average stands in for the 2-year
    const [a, b] = tvs.map((s) => tq[s]);
    if (a?.px != null && b?.px != null) live = { px: +((a.px + b.px) / 2).toFixed(4), chg: a.chg != null && b.chg != null ? +((a.chg + b.chg) / 2).toFixed(4) : null, time: [a.time, b.time].filter(Boolean).sort().at(-1) || null, src: "TradingView, 1Y/3Y average" };
  } else live = newer(cn ? cq[cn] : null, tq[tvs[0]]);
  live = live || byY[ccy]?.live || null;
  const old = byY[ccy]?.hist || { d: [], c: [] };
  const m = new Map(old.d.map((d, i) => [d, old.c[i]]));
  if (cn) {
    try {
      const j = await get(`https://ts-api.cnbc.com/harmony/app/charts/1Y.json?symbol=${encodeURIComponent(cn)}`);
      for (const b of j?.barData?.priceBars || []) { const c = num(b.close); if (c == null) continue; m.set(`${b.tradeTime.slice(0, 4)}-${b.tradeTime.slice(4, 6)}-${b.tradeTime.slice(6, 8)}`, c); }
    } catch (e) { log(`cnbc ${cn}: ${e.message}`); }
    await sleep(150);
  }
  // where CNBC has no chart, build a daily series from the quotes
  if (live?.time && live.px != null) { const dd = live.time.slice(0, 10), wd = new Date(dd + "T12:00:00Z").getUTCDay(); if (wd !== 0 && wd !== 6 && (!cn || !m.has(dd))) m.set(dd, live.px); }
  const d = [...m.keys()].sort().slice(-520);
  yields.push({ ccy, sym: cn || tvs.join("+"), live, hist: { d, c: d.map((x) => m.get(x)) } });
}
if (!okH && prev.items) { log("no history fetched, keeping previous file"); process.exit(0); }
writeFileSync(`${OUT}/fx.json`, JSON.stringify({ updated: new Date().toISOString(), source: "CNBC chart and quote services (daily OHLC, real-time quotes); TradingView for quotes and Asian yields", items, yields }));
const msg = `fx: history ${okH}/${ITEMS.length}, bars ${items.map((x) => x.k + ":" + x.hist.d.length).join(" ")}; yields ${yields.filter((y) => y.live).map((y) => y.ccy + "=" + y.live.px).join(" ")}; no yield: ${yields.filter((y) => !y.live).map((y) => y.ccy).join(",") || "none"}`;
log(msg);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, msg + "\n");
