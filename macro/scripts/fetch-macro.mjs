// Macro tab data build. Runs in GitHub Actions.
// Daily OHLC for crude oil, gold, silver and 2Y/5Y/10Y government yields (US, Germany, France, Japan)
// from CNBC's chart service, latest quotes from CNBC (TradingView as fallback), written to
// macro/data/macro.json. History accumulates in the file; one source failing keeps the last good data.
import { readFileSync, writeFileSync, appendFileSync, mkdirSync } from "node:fs";

const OUT = process.argv[2] || "macro/data";
mkdirSync(OUT, { recursive: true });
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);
const load = (f, d) => { try { return JSON.parse(readFileSync(`${OUT}/${f}`, "utf8")); } catch { return d; } };
const num = (x) => { const v = parseFloat(String(x ?? "").replace(/[^0-9.\-]/g, "")); return isFinite(v) ? v : null; };

// k, name, group, unit, decimals, CNBC symbol, TradingView symbol
const ITEMS = [
  ["wti", "WTI crude", "cmd", "$/bbl", 2, "@CL.1", "NYMEX:CL1!"],
  ["brent", "Brent crude", "cmd", "$/bbl", 2, "@LCO.1", "ICEEUR:BRN1!"],
  ["gold", "Gold", "cmd", "$/oz", 1, "@GC.1", "COMEX:GC1!"],
  ["silver", "Silver", "cmd", "$/oz", 3, "@SI.1", "COMEX:SI1!"],
  ["us2y", "US 2Y", "us", "%", 3, "US2Y", "TVC:US02Y"],
  ["us5y", "US 5Y", "us", "%", 3, "US5Y", "TVC:US05Y"],
  ["us10y", "US 10Y", "us", "%", 3, "US10Y", "TVC:US10Y"],
  ["us30y", "US 30Y", "us", "%", 3, "US30Y", "TVC:US30Y"],
  ["de2y", "Bund 2Y", "de", "%", 3, "DE2Y-DE", "TVC:DE02Y"],
  ["de5y", "Bund 5Y", "de", "%", 3, "DE5Y-DE", "TVC:DE05Y"],
  ["de10y", "Bund 10Y", "de", "%", 3, "DE10Y-DE", "TVC:DE10Y"],
  ["fr2y", "OAT 2Y", "fr", "%", 3, "FR2Y-FR", "TVC:FR02Y"],
  ["fr5y", "OAT 5Y", "fr", "%", 3, "FR5Y-FR", "TVC:FR05Y"],
  ["fr10y", "OAT 10Y", "fr", "%", 3, "FR10Y-FR", "TVC:FR10Y"],
  ["jp2y", "JGB 2Y", "jp", "%", 3, "JP2Y-JP", "TVC:JP02Y"],
  ["jp5y", "JGB 5Y", "jp", "%", 3, "JP5Y-JP", "TVC:JP05Y"],
  ["jp10y", "JGB 10Y", "jp", "%", 3, "JP10Y-JP", "TVC:JP10Y"],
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

const prev = load("macro.json", {});
const byK = Object.fromEntries((prev.items || []).map((x) => [x.k, x]));
const items = [];
let okHist = 0, okLive = 0;

// latest quotes, one call
let quotes = {};
try {
  const j = await get(`https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent(ITEMS.map((x) => x[5]).join("|"))}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&events=1`);
  for (const q of j?.FormattedQuoteResult?.FormattedQuote || []) quotes[q.symbol] = { px: num(q.last), chg: num(q.change), time: q.last_time || null, prev: num(q.previous_day_closing) };
} catch (e) { log("cnbc quotes:", e.message); }
let tv = {};
try {
  const j = await get("https://scanner.tradingview.com/global/scan", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://www.tradingview.com" }, body: JSON.stringify({ symbols: { tickers: ITEMS.map((x) => x[6]) }, columns: ["close", "change_abs", "update_time"] }) });
  for (const x of j.data || []) tv[x.s] = { px: x.d[0], chg: x.d[1], t: x.d[2] ? new Date(x.d[2] * 1000).toISOString() : null };
} catch (e) { log("tradingview:", e.message); }

// Home-page Plate 1 tape: delayed quotes for every row of the overnight table, written to tape.json.
// Each row has a cash/spot quote and, for equity indices and VIX, a futures quote that trades
// nearly 24h; the page shows the cash quote while it is updating and the futures quote otherwise.
// k, label, unit, decimals, cash [CNBC, TradingView], futures [CNBC, TradingView, short label]
const TAPE = [
  ["spx", "S&P 500", "idx", 2, [".SPX", "SP:SPX"], ["@SP.1", "CME_MINI:ES1!", "ES fut"]],
  ["ixic", "Nasdaq Composite", "idx", 2, [".IXIC", "NASDAQ:IXIC"], ["@ND.1", "CME_MINI:NQ1!", "NQ fut"]],
  ["dji", "Dow Jones", "idx", 2, [".DJI", "DJ:DJI"], ["@DJ.1", "CBOT_MINI:YM1!", "YM fut"]],
  ["vix", "VIX", "pts", 2, [".VIX", "TVC:VIX"], ["@VX.1", "CBOE:VX1!", "VX fut"]],
  ["us2y", "UST 2-year", "%", 3, ["US2Y", "TVC:US02Y"]],
  ["us10y", "UST 10-year", "%", 3, ["US10Y", "TVC:US10Y"]],
  ["us30y", "UST 30-year", "%", 3, ["US30Y", "TVC:US30Y"]],
  ["dxy", "Dollar index (DXY)", "idx", 2, [".DXY", "TVC:DXY"]],
  ["usdjpy", "USD/JPY", "fx", 2, ["JPY=", "FX_IDC:USDJPY"]],
  ["eurusd", "EUR/USD", "fx", 4, ["EUR=", "FX_IDC:EURUSD"]],
  ["gold", "Gold", "$", 1, ["@GC.1", "COMEX:GC1!"]],
  ["copper", "Copper", "$", 3, ["@HG.1", "COMEX:HG1!"]],
  // extra rows added to Plate 1 by the page: Asian FX, European and Japanese yields, energy and silver
  ["usdcnh", "USD/CNH", "fx", 4, ["CNH=", "FX_IDC:USDCNH"]],
  ["usdtwd", "USD/TWD", "fx", 3, ["TWD=", "FX_IDC:USDTWD"]],
  ["usdkrw", "USD/KRW", "fx", 2, ["KRW=", "FX_IDC:USDKRW"]],
  ["usdidr", "USD/IDR", "fx", 0, ["IDR=", "FX_IDC:USDIDR"]],
  ["usdinr", "USD/INR", "fx", 3, ["INR=", "FX_IDC:USDINR"]],
  ["usdsgd", "USD/SGD", "fx", 4, ["SGD=", "FX_IDC:USDSGD"]],
  ["usdmyr", "USD/MYR", "fx", 4, ["MYR=", "FX_IDC:USDMYR"]],
  ["usdhkd", "USD/HKD", "fx", 4, ["HKD=", "FX_IDC:USDHKD"]],
  ["usdthb", "USD/THB", "fx", 3, ["THB=", "FX_IDC:USDTHB"]],
  ["de2y", "Bund 2-year", "%", 3, ["DE2Y-DE", "TVC:DE02Y"]],
  ["de5y", "Bund 5-year", "%", 3, ["DE5Y-DE", "TVC:DE05Y"]],
  ["de10y", "Bund 10-year", "%", 3, ["DE10Y-DE", "TVC:DE10Y"]],
  ["fr2y", "OAT 2-year", "%", 3, ["FR2Y-FR", "TVC:FR02Y"]],
  ["fr5y", "OAT 5-year", "%", 3, ["FR5Y-FR", "TVC:FR05Y"]],
  ["fr10y", "OAT 10-year", "%", 3, ["FR10Y-FR", "TVC:FR10Y"]],
  ["jp2y", "JGB 2-year", "%", 3, ["JP2Y-JP", "TVC:JP02Y"]],
  ["jp5y", "JGB 5-year", "%", 3, ["JP5Y-JP", "TVC:JP05Y"]],
  ["jp10y", "JGB 10-year", "%", 3, ["JP10Y-JP", "TVC:JP10Y"]],
  ["wti", "WTI crude", "$", 2, ["@CL.1", "NYMEX:CL1!"]],
  ["brent", "Brent crude", "$", 2, ["@LCO.1", "ICEEUR:BRN1!"]],
  ["silver", "Silver", "$", 3, ["@SI.1", "COMEX:SI1!"]],
];
// key (equity page folder), CNBC symbol, TradingView name; alphabetical by ticker
const STOCKS = [
  ["amat", "AMAT", "AMAT"], ["ant", "ANT", "ANT"], ["arm", "ARM", "ARM"], ["avgo", "AVGO", "AVGO"],
  ["brk", "BRK.B", "BRK.B"], ["cohr", "COHR", "COHR"], ["crwd", "CRWD", "CRWD"], ["googl", "GOOGL", "GOOGL"], ["lite", "LITE", "LITE"],
  ["meta", "META", "META"], ["mrvl", "MRVL", "MRVL"], ["mu", "MU", "MU"], ["pltr", "PLTR", "PLTR"], ["rok", "ROK", "ROK"],
  ["skhy", "SKHY", "SKHY"], ["sndk", "SNDK", "SNDK"], ["spcx", "SPCX", "SPCX"], ["tesla", "TSLA", "TSLA"], ["tsm", "TSM", "TSM"], ["zs", "ZS", "ZS"],
];
async function tape() {
  const cnSyms = TAPE.flatMap((x) => [x[4][0], x[5]?.[0]]).filter(Boolean);
  const tvSyms = TAPE.flatMap((x) => [x[4][1], x[5]?.[1]]).filter(Boolean);
  const cn = {}, tvq = {};
  try {
    const j = await get(`https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent(cnSyms.join("|"))}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&events=1`);
    for (const q of j?.FormattedQuoteResult?.FormattedQuote || []) {
      const px = num(q.last); if (px == null) continue;
      cn[q.symbol] = { px, chg: num(q.change), prev: num(q.previous_day_closing), time: q.last_time ? new Date(q.last_time).toISOString() : null, src: "CNBC" };
    }
  } catch (e) { log("tape cnbc:", e.message); }
  try {
    const j = await get("https://scanner.tradingview.com/global/scan", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://www.tradingview.com" }, body: JSON.stringify({ symbols: { tickers: tvSyms }, columns: ["close", "change_abs", "update_time"] }) });
    for (const x of j.data || []) if (x.d?.[0] != null) tvq[x.s] = { px: x.d[0], chg: x.d[1], prev: x.d[1] != null ? +(x.d[0] - x.d[1]).toFixed(6) : null, time: x.d[2] ? new Date(x.d[2] * 1000).toISOString() : null, src: "TradingView" };
  } catch (e) { log("tape tradingview:", e.message); }
  // the newer of the two sources wins (CNBC on a tie or when a time is missing)
  const pick = ([c, t]) => { const a = cn[c], b = tvq[t]; if (a && b) return b.time && (!a.time || b.time > a.time) ? b : a; return a || b || null; };
  const old = load("tape.json", {}).q || {};
  const q = {}; let n = 0;
  for (const [k, name, unit, dp, cash, fut] of TAPE) {
    const c = pick(cash), f = fut ? pick(fut) : null;
    if (c || f) n++;
    q[k] = { name, unit, dp, cash: c || (old[k]?.cash ? { ...old[k].cash, stale: true } : null), fut: fut ? (f ? { ...f, label: fut[2] } : old[k]?.fut ? { ...old[k].fut, stale: true } : null) : undefined };
  }
  // the 20 equity-research stocks: regular close plus the latest extended-hours trade (pre, post, overnight)
  const s = {}, oldS = load("tape.json", {}).s || {};
  try {
    const j = await get(`https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent(STOCKS.map((x) => x[1]).join("|"))}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&events=1`);
    for (const q of j?.FormattedQuoteResult?.FormattedQuote || []) {
      const st = STOCKS.find((x) => x[1] === q.symbol); if (!st) continue;
      const px = num(q.last); if (px == null) continue;
      const e = q.ExtendedMktQuote || null;
      s[st[0]] = {
        // CNBC's previous_day_closing is that day's close once the session ends, so the prior close is px - chg;
        // last_time is a date only (New York trading day); "UNCH" reads as no change
        reg: { px, chg: num(q.change) ?? 0, prev: +(px - (num(q.change) ?? 0)).toFixed(4), day: q.last_time ? String(q.last_time).slice(0, 10) : null, state: q.curmktstatus || null },
        ext: e && num(e.last) != null ? { px: num(e.last), chg: num(e.change) ?? 0, day: e.last_time ? String(e.last_time).slice(0, 10) : null, type: e.type || null } : null,
        src: "CNBC",
      };
    }
  } catch (e) { log("stocks cnbc:", e.message); }
  // TradingView fallback for regular prices, plus its pre/post-market columns when CNBC has none
  try {
    const j = await get("https://scanner.tradingview.com/america/scan", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://www.tradingview.com" }, body: JSON.stringify({ filter: [{ left: "name", operation: "in_range", right: STOCKS.map((x) => x[2]) }, { left: "is_primary", operation: "equal", right: true }], columns: ["name", "close", "change_abs", "update_time", "premarket_close", "premarket_change_abs", "postmarket_close", "postmarket_change_abs"], range: [0, 60] }) });
    for (const x of j.data || []) {
      const st = STOCKS.find((y) => y[2] === x.d[0]); if (!st) continue;
      const [, px, chg, ut, pre, preC, post, postC] = x.d;
      if (!s[st[0]] && px != null) {
        // TradingView fallback: the regular close, plus the after-hours print, else the pre-market one
        const e = post != null ? { px: post, chg: postC ?? 0, type: "POST_MKT" } : pre != null ? { px: pre, chg: preC ?? 0, type: "PRE_MKT" } : null;
        const day = ut ? new Date(ut * 1000).toLocaleDateString("en-CA", { timeZone: "America/New_York" }) : null;
        s[st[0]] = { reg: { px, chg: chg ?? 0, prev: +(px - (chg ?? 0)).toFixed(4), day, state: null }, ext: e ? { ...e, day } : null, src: "TradingView" };
      }
    }
  } catch (e) { log("stocks tradingview:", e.message); }
  // 24-hour last trade, including the overnight session (Blue Ocean ATS, 20:00-04:00 New York) that CNBC
  // and TradingView do not carry: Robinhood's public quote with bounds=24_5, else Yahoo's chart fulldayPrice
  const rhSym = (c) => c; // CNBC symbols match Robinhood's (BRK.B)
  try {
    const j = await get(`https://api.robinhood.com/marketdata/quotes/?symbols=${encodeURIComponent(STOCKS.map((x) => rhSym(x[1])).join(","))}&bounds=24_5&include_inactive=true`);
    for (const x of j.results || []) {
      if (!x) continue;
      const st = STOCKS.find((y) => rhSym(y[1]) === x.symbol); if (!st || !s[st[0]]) continue;
      const px = num(x.last_non_reg_trade_price), t = x.venue_last_non_reg_trade_time;
      if (px == null || !t) continue;
      s[st[0]].h24 = { px, time: new Date(t).toISOString(), venue: x.last_non_reg_trade_price_source || null, prevClose: num(x.previous_close), bid: num(x.bid_price), ask: num(x.ask_price), src: "Robinhood" };
    }
  } catch (e) { log("stocks robinhood:", e.message); }
  for (const [k, cn] of STOCKS) {
    if (!s[k] || s[k].h24) continue;
    try {
      const j = await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(cn.replace(".", "-"))}?range=1d&interval=1d`);
      const m = j?.chart?.result?.[0]?.meta;
      if (m?.fulldayPrice != null) s[k].h24 = { px: m.fulldayPrice, time: null, venue: null, prevClose: m.regularMarketPrice ?? null, src: "Yahoo" };
    } catch (e) { log(`stocks yahoo ${cn}:`, e.message); }
    await sleep(150);
  }
  log(`stocks 24h: ${Object.values(s).filter((x) => x.h24?.src === "Robinhood").length} Robinhood, ${Object.values(s).filter((x) => x.h24?.src === "Yahoo").length} Yahoo, of ${STOCKS.length}`);
  for (const [k] of STOCKS) if (!s[k] && oldS[k]) s[k] = { ...oldS[k], stale: true };
  log(`stocks: ${Object.values(s).filter((x) => !x.stale).length}/${STOCKS.length} fresh, ${Object.values(s).filter((x) => x.ext).length} with extended-hours quotes`);
  log(`tape: ${n}/${TAPE.length} fresh; cnbc ${Object.keys(cn).length}/${cnSyms.length}, tradingview ${Object.keys(tvq).length}/${tvSyms.length}; missing cnbc: ${cnSyms.filter((s) => !cn[s]).join(",") || "none"}; missing tv: ${tvSyms.filter((s) => !tvq[s]).join(",") || "none"}`);
  if (n) writeFileSync(`${OUT}/tape.json`, JSON.stringify({ updated: new Date().toISOString(), source: "CNBC delayed quotes (TradingView fallback, newer wins); change is vs each instrument's previous close or settlement", q, s }));
}
try { await tape(); } catch (e) { log("tape:", e.message); }

// small file of delayed quotes for the left-hand panel; written every run, and alone when ONLY=quotes
{
  const oldQ = load("quotes.json", {}).q || {};
  const q = {};
  for (const [k, name, grp, unit, dp, cn, tvs] of ITEMS) {
    const a = quotes[cn], t = tv[tvs];
    // yields: TradingView (TVC) updates through Asian hours, CNBC often doesn't; take whichever quote is newer
    if (unit === "%" && t?.px != null && t.t && (!a?.time || new Date(t.t) > new Date(a.time))) q[k] = { name, grp, unit, dp, px: t.px, chg: t.chg, prev: t.chg != null ? +(t.px - t.chg).toFixed(6) : null, time: t.t, src: "TradingView" };
    else if (a?.px != null) q[k] = { name, grp, unit, dp, px: a.px, chg: a.chg, prev: a.prev ?? (a.chg != null ? +(a.px - a.chg).toFixed(6) : null), time: a.time ? new Date(a.time).toISOString() : null, src: "CNBC" };
    else if (t?.px != null) q[k] = { name, grp, unit, dp, px: t.px, chg: t.chg, prev: t.chg != null ? +(t.px - t.chg).toFixed(6) : null, time: t.t, src: "TradingView" };
    else if (oldQ[k]) q[k] = { ...oldQ[k], stale: true };
  }
  const n = Object.values(q).filter((x) => !x.stale).length;
  if (n) writeFileSync(`${OUT}/quotes.json`, JSON.stringify({ updated: new Date().toISOString(), source: "CNBC delayed quotes (TradingView fallback); change is vs the previous session close", q }));
  log(`quotes: ${n}/${ITEMS.length} fresh`);
  if (process.env.ONLY === "quotes") process.exit(0);
}

for (const [k, name, grp, unit, dp, cn, tvs] of ITEMS) {
  const old = byK[k]?.hist || { d: [], o: [], h: [], l: [], c: [] };
  const m = new Map(old.d.map((d, i) => [d, [old.o[i], old.h[i], old.l[i], old.c[i]]]));
  try {
    const j = await get(`https://ts-api.cnbc.com/harmony/app/charts/1Y.json?symbol=${encodeURIComponent(cn)}`);
    const bars = j?.barData?.priceBars || [];
    for (const b of bars) {
      const d = `${b.tradeTime.slice(0, 4)}-${b.tradeTime.slice(4, 6)}-${b.tradeTime.slice(6, 8)}`;
      const o = num(b.open), h = num(b.high), l = num(b.low), c = num(b.close);
      if (c == null || c === 0 && unit !== "%") continue;
      const wd = new Date(d + "T12:00:00Z").getUTCDay(); if (wd === 0 || wd === 6) continue;
      m.set(d, [o ?? c, Math.max(h ?? c, o ?? c, c), Math.min(l ?? c, o ?? c, c), c]);
    }
    if (bars.length) okHist++;
  } catch (e) { log(`cnbc ${cn}: ${e.message}`); }
  await sleep(200);
  const d = [...m.keys()].sort().slice(-520);
  // bad-tick filter for yields: CNBC bars occasionally carry a stray high/low far outside the body.
  // A wick more than 25bp beyond the open/close is capped at the body (real yield days rarely do this).
  if (unit === "%") for (const x of d) { const [o, h, l, c] = m.get(x), top = Math.max(o, c), bot = Math.min(o, c); m.set(x, [o, h - top > 0.25 ? top : h, bot - l > 0.25 ? bot : l, c]); }
  const hist = { d, o: d.map((x) => m.get(x)[0]), h: d.map((x) => m.get(x)[1]), l: d.map((x) => m.get(x)[2]), c: d.map((x) => m.get(x)[3]) };
  const q = quotes[cn], t = tv[tvs];
  const live = q?.px != null ? { px: q.px, chg: q.chg, time: q.time, src: "CNBC" } : t?.px != null ? { px: t.px, chg: t.chg, time: new Date().toISOString(), src: "TradingView" } : byK[k]?.live || null;
  if (live && live.src !== byK[k]?.live?.src || live) okLive += live ? 1 : 0;
  items.push({ k, name, grp, unit, dp, live, hist });
}

if (!okHist && prev.items) { log("no history fetched at all, keeping previous file"); process.exit(0); }
writeFileSync(`${OUT}/macro.json`, JSON.stringify({ updated: new Date().toISOString(), source: "CNBC chart and quote services (daily OHLC, delayed quotes); TradingView fallback", items }));
const msg = `macro: history ${okHist}/${ITEMS.length}, live ${okLive}/${ITEMS.length}, last bar ${items.map((x) => x.hist.d.at(-1)).sort().at(-1)}`;
log(msg);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, msg + "\n");
