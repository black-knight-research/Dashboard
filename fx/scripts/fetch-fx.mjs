// FX tab data build. Runs in GitHub Actions.
// Daily OHLC for the dollar index, G10 and Asian dollar pairs, and 2-year government yields (for carry),
// from CNBC's chart service; latest quotes from CNBC with TradingView as a fallback. Writes fx/data/fx.json.
// History accumulates in the file; a source that fails keeps the last good data.
import { readFileSync, writeFileSync, appendFileSync, mkdirSync } from "node:fs";

const OUT = process.argv[2] || "fx/data";
mkdirSync(OUT, { recursive: true });
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);
const load = (f, d) => { try { return JSON.parse(readFileSync(`${OUT}/${f}`, "utf8")); } catch { return d; } };
const num = (x) => { const v = parseFloat(String(x ?? "").replace(/[^0-9.\-]/g, "")); return isFinite(v) ? v : null; };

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
  ["usdsgd", "USD/SGD", "asia", 5, "SGD=", "FX_IDC:USDSGD", "USD", "SGD"],
  ["usdkrw", "USD/KRW", "asia", 2, "KRW=", "FX_IDC:USDKRW", "USD", "KRW"],
  ["usdmxn", "USD/MXN", "em", 5, "MXN=", "FX_IDC:USDMXN", "USD", "MXN"],
  ["eurjpy", "EUR/JPY", "cross", 3, "EURJPY=", "FX_IDC:EURJPY", "EUR", "JPY"],
  ["audjpy", "AUD/JPY", "cross", 3, "AUDJPY=", "FX_IDC:AUDJPY", "AUD", "JPY"],
  ["eurgbp", "EUR/GBP", "cross", 5, "EURGBP=", "FX_IDC:EURGBP", "EUR", "GBP"],
  ["eurchf", "EUR/CHF", "cross", 5, "EURCHF=", "FX_IDC:EURCHF", "EUR", "CHF"],
];
// 2-year government yields per currency, for carry (CNBC, TradingView)
const YLD = [
  ["USD", "US2Y", "TVC:US02Y"], ["EUR", "DE2Y-DE", "TVC:DE02Y"], ["JPY", "JP2Y-JP", "TVC:JP02Y"], ["GBP", "UK2Y-GB", "TVC:GB02Y"],
  ["CHF", "CH2Y-CH", "TVC:CH02Y"], ["AUD", "AU2Y-AU", "TVC:AU02Y"], ["NZD", "NZ2Y-NZ", "TVC:NZ02Y"], ["CAD", "CA2Y-CA", "TVC:CA02Y"],
  ["CNH", "CN2Y-CN", "TVC:CN02Y"], ["SGD", "SG2Y-SG", "TVC:SG02Y"], ["KRW", "KR2Y-KR", "TVC:KR02Y"], ["MXN", "MX2Y-MX", "TVC:MX02Y"],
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
    for (const q of j?.FormattedQuoteResult?.FormattedQuote || []) { const px = num(q.last); if (px != null) out[q.symbol] = { px, chg: num(q.change), prev: num(q.previous_day_closing), time: q.last_time ? new Date(q.last_time).toISOString() : null, src: "CNBC" }; }
  } catch (e) { log("cnbc quotes:", e.message); }
  return out;
}
async function tvQuotes(syms) {
  const out = {};
  try {
    const j = await get("https://scanner.tradingview.com/global/scan", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://www.tradingview.com" }, body: JSON.stringify({ symbols: { tickers: syms }, columns: ["close", "change_abs", "update_time"] }) });
    for (const x of j.data || []) if (x.d?.[0] != null) out[x.s] = { px: x.d[0], chg: x.d[1], prev: x.d[1] != null ? +(x.d[0] - x.d[1]).toFixed(6) : null, time: x.d[2] ? new Date(x.d[2] * 1000).toISOString() : null, src: "TradingView" };
  } catch (e) { log("tradingview:", e.message); }
  return out;
}
// daily bars from CNBC; 5Y first for a long history (kept only if the bars are daily), then 1Y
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
      pb.forEach((b, i) => {
        const o = num(b.open), h = num(b.high), l = num(b.low), c = num(b.close);
        if (c == null || c === 0) return;
        const wd = new Date(ds[i] + "T12:00:00Z").getUTCDay(); if (wd === 0 || wd === 6) return;
        res.set(ds[i], [o ?? c, Math.max(h ?? c, o ?? c, c), Math.min(l ?? c, o ?? c, c), c]);
      });
      log(`${sym} ${span}: ${pb.length} bars, median gap ${med}d`);
    } catch (e) { log(`cnbc ${sym} ${span}: ${e.message}`); }
    await sleep(200);
  }
  return res;
}

const prev = load("fx.json", {});
const byK = Object.fromEntries((prev.items || []).map((x) => [x.k, x]));
const byY = Object.fromEntries((prev.yields || []).map((x) => [x.ccy, x]));
const cq = await cnbcQuotes([...ITEMS.map((x) => x[4]), ...YLD.map((x) => x[1])]);
const tq = await tvQuotes([...ITEMS.map((x) => x[5]), ...YLD.map((x) => x[2])]);
const newer = (a, b) => (a && b ? (b.time && (!a.time || b.time > a.time) ? b : a) : a || b || null);

const items = []; let okH = 0;
for (const [k, name, grp, dp, cn, tvs, base, quote] of ITEMS) {
  const old = byK[k]?.hist || { d: [], o: [], h: [], l: [], c: [] };
  const m = new Map(old.d.map((d, i) => [d, [old.o[i], old.h[i], old.l[i], old.c[i]]]));
  const b = await bars(cn); if (b.size) okH++;
  for (const [d, v] of b) m.set(d, v);
  // drop stray ticks: a wick more than 4% beyond the body (FX days rarely do this)
  const d = [...m.keys()].sort().slice(-1300);
  for (const x of d) { const [o, h, l, c] = m.get(x), top = Math.max(o, c), bot = Math.min(o, c); m.set(x, [o, h > top * 1.04 ? top : h, l < bot * 0.96 ? bot : l, c]); }
  const hist = { d, o: d.map((x) => m.get(x)[0]), h: d.map((x) => m.get(x)[1]), l: d.map((x) => m.get(x)[2]), c: d.map((x) => m.get(x)[3]) };
  const live = newer(cq[cn], tq[tvs]) || byK[k]?.live || null;
  items.push({ k, name, grp, dp, base, quote, live, hist });
}
const yields = [];
for (const [ccy, cn, tvs] of YLD) {
  const live = newer(cq[cn], tq[tvs]);
  const old = byY[ccy]?.hist || { d: [], c: [] };
  const m = new Map(old.d.map((d, i) => [d, old.c[i]]));
  try {
    const j = await get(`https://ts-api.cnbc.com/harmony/app/charts/1Y.json?symbol=${encodeURIComponent(cn)}`);
    for (const b of j?.barData?.priceBars || []) { const c = num(b.close); if (c == null) continue; m.set(`${b.tradeTime.slice(0, 4)}-${b.tradeTime.slice(4, 6)}-${b.tradeTime.slice(6, 8)}`, c); }
  } catch (e) { log(`cnbc ${cn}: ${e.message}`); }
  await sleep(150);
  const d = [...m.keys()].sort().slice(-520);
  yields.push({ ccy, sym: cn, live: live || byY[ccy]?.live || null, hist: { d, c: d.map((x) => m.get(x)) } });
}
if (!okH && prev.items) { log("no history fetched, keeping previous file"); process.exit(0); }
writeFileSync(`${OUT}/fx.json`, JSON.stringify({ updated: new Date().toISOString(), source: "CNBC chart and quote services (daily OHLC, delayed quotes); TradingView fallback", items, yields }));
const msg = `fx: history ${okH}/${ITEMS.length}, bars ${items.map((x) => x.k + ":" + x.hist.d.length).join(" ")}; yields ${yields.filter((y) => y.live).map((y) => y.ccy + "=" + y.live.px).join(" ")}`;
log(msg);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, msg + "\n");
