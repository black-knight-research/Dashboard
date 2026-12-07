// Temporary probe (not part of the site): which sources quote the new Asian dollar pairs,
// whether each feed is real-time or delayed, how fresh the quotes are, and which short-dated
// government yields exist for carry. Prints JSON lines to the job log.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = (tag, o) => console.log(tag + " " + JSON.stringify(o));
async function req(url, opt = {}) {
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json,*/*", ...(opt.headers || {}) }, method: opt.method, body: opt.body, signal: AbortSignal.timeout(20000) });
    const t = await r.text();
    let j = null; try { j = JSON.parse(t); } catch {}
    return { status: r.status, j, t: t.slice(0, 400) };
  } catch (e) { return { status: 0, err: e.message }; }
}
const NOW = Date.now();
out("NOW", { utc: new Date(NOW).toISOString() });
const age = (iso) => (iso ? Math.round((NOW - Date.parse(iso)) / 60000) : null);

const NEW = ["HKD", "IDR", "INR", "CNY", "TWD", "MYR", "THB"];
const OLD_CN = [".DXY", "EUR=", "JPY=", "GBP=", "CHF=", "AUD=", "NZD=", "CAD=", "CNH=", "SGD=", "KRW=", "MXN=", "EURJPY=", "AUDJPY=", "EURGBP=", "EURCHF="];

// ---------------- CNBC quotes
async function cnbc(syms) {
  const r = await req(`https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent(syms.join("|"))}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&events=1`);
  return { r, q: r.j?.FormattedQuoteResult?.FormattedQuote || [] };
}
{
  const { r, q } = await cnbc([...NEW.map((c) => c + "="), ...OLD_CN]);
  out("CNBC_STATUS", { status: r.status, n: q.length, err: r.err });
  const hk = q.find((x) => x.symbol === "HKD=");
  if (hk) out("CNBC_FULL_HKD", hk);
  const tw = q.find((x) => x.symbol === "TWD=");
  if (tw) out("CNBC_FULL_TWD", tw);
  for (const x of q) {
    const lt = x.last_time ? new Date(x.last_time).toISOString() : null;
    out("CNBC", { s: x.symbol, name: x.name, last: x.last, last_time: x.last_time, ageMin: age(lt), chg: x.change, prev: x.previous_day_closing, realTime: x.realTime, status: x.curmktstatus, src: x.source, prov: x.provider, exch: x.exchange, tz: x.timeZone, type: x.type, sub: x.subType, code: x.code });
  }
}

// ---------------- TradingView scanner
const TVQ = [];
for (const c of NEW) for (const p of ["FX_IDC", "FX", "OANDA", "SAXO", "FOREXCOM", "PEPPERSTONE", "ICE"]) TVQ.push(`${p}:USD${c}`);
const TVOLD = ["TVC:DXY", "FX_IDC:EURUSD", "FX_IDC:USDJPY", "FX_IDC:USDCNH", "FX_IDC:USDSGD", "FX_IDC:USDKRW", "FX_IDC:USDMXN"];
for (const ep of ["global", "forex"]) {
  for (const cols of [["close", "change_abs", "update_time", "update_mode", "description", "exchange", "type", "pricescale"], ["close", "change_abs", "update_time", "update_mode"], ["close", "change_abs", "update_time"]]) {
    const r = await req(`https://scanner.tradingview.com/${ep}/scan`, { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://www.tradingview.com", Referer: "https://www.tradingview.com/" }, body: JSON.stringify({ symbols: { tickers: [...TVQ, ...TVOLD] }, columns: cols }) });
    out("TV_STATUS", { ep, cols: cols.length, status: r.status, n: r.j?.data?.length ?? null, err: r.err, body: r.j ? undefined : r.t });
    if (r.j?.data?.length) {
      for (const x of r.j.data) { const o = { s: x.s }; cols.forEach((c, i) => (o[c] = x.d[i])); if (o.update_time) { o.t = new Date(o.update_time * 1000).toISOString(); o.ageMin = age(o.t); } out("TV_" + ep, o); }
      break;
    }
    await sleep(400);
  }
}

// ---------------- Yahoo (third source; meta says whether data are delayed)
for (const c of [...NEW, "KRW", "CNH", "SGD"]) {
  const r = await req(`https://query1.finance.yahoo.com/v8/finance/chart/${c}%3DX?range=1d&interval=5m`);
  const m = r.j?.chart?.result?.[0]?.meta;
  out("YAHOO", { c, status: r.status, px: m?.regularMarketPrice, t: m?.regularMarketTime ? new Date(m.regularMarketTime * 1000).toISOString() : null, ageMin: m?.regularMarketTime ? age(new Date(m.regularMarketTime * 1000).toISOString()) : null, prevClose: m?.chartPreviousClose ?? m?.previousClose, delayedBy: m?.exchangeDataDelayedBy, exch: m?.exchangeName, tz: m?.exchangeTimezoneName, inst: m?.instrumentType, err: r.err });
  await sleep(250);
}

// ---------------- CNBC daily bars for the new pairs
for (const c of NEW) {
  for (const span of ["5Y", "1Y"]) {
    const r = await req(`https://ts-api.cnbc.com/harmony/app/charts/${span}.json?symbol=${encodeURIComponent(c + "=")}`);
    const pb = r.j?.barData?.priceBars || [];
    const ds = pb.map((b) => `${b.tradeTime.slice(0, 4)}-${b.tradeTime.slice(4, 6)}-${b.tradeTime.slice(6, 8)}`);
    const gaps = ds.slice(1).map((d, i) => (Date.parse(d) - Date.parse(ds[i])) / 864e5).sort((a, b) => a - b);
    const flat = pb.filter((b) => b.open === b.high && b.high === b.low && b.low === b.close).length;
    out("BARS", { s: c + "=", span, status: r.status, n: pb.length, medGap: gaps[Math.floor(gaps.length / 2)] ?? null, first: ds[0], last3: pb.slice(-3).map((b, i) => [ds[ds.length - 3 + i], b.open, b.high, b.low, b.close]), flatBars: flat });
    await sleep(250);
  }
}

// ---------------- short-dated government yields for carry
const CC = ["HK", "ID", "IN", "TW", "MY", "TH", "CN", "PH"];
{
  const syms = []; for (const c of CC) for (const t of ["1Y", "2Y", "3Y", "5Y"]) syms.push(`${c}${t}-${c}`);
  const { r, q } = await cnbc(syms);
  out("CNBC_Y_STATUS", { status: r.status, n: q.length });
  for (const x of q) if (x.last != null && x.last !== "") out("CNBC_Y", { s: x.symbol, last: x.last, last_time: x.last_time, ageMin: x.last_time ? age(new Date(x.last_time).toISOString()) : null, chg: x.change, realTime: x.realTime, status: x.curmktstatus });
  for (const x of q) if (x.last == null || x.last === "") out("CNBC_Y_EMPTY", { s: x.symbol, code: x.code });
}
{
  const tk = []; for (const c of CC) for (const t of ["01Y", "02Y", "03Y", "05Y"]) tk.push(`TVC:${c}${t}`);
  const r = await req("https://scanner.tradingview.com/global/scan", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://www.tradingview.com", Referer: "https://www.tradingview.com/" }, body: JSON.stringify({ symbols: { tickers: tk }, columns: ["close", "change_abs", "update_time", "update_mode"] }) });
  out("TV_Y_STATUS", { status: r.status, n: r.j?.data?.length ?? null, body: r.j ? undefined : r.t });
  for (const x of r.j?.data || []) out("TV_Y", { s: x.s, close: x.d[0], chg: x.d[1], t: x.d[2] ? new Date(x.d[2] * 1000).toISOString() : null, ageMin: x.d[2] ? age(new Date(x.d[2] * 1000).toISOString()) : null, mode: x.d[3] });
}
// yield history from CNBC chart for the symbols that quote
for (const s of ["HK2Y-HK", "ID2Y-ID", "IN2Y-IN", "TW2Y-TW", "MY3Y-MY", "TH2Y-TH", "ID1Y-ID", "MY2Y-MY", "TW5Y-TW", "HK1Y-HK"]) {
  const r = await req(`https://ts-api.cnbc.com/harmony/app/charts/1Y.json?symbol=${encodeURIComponent(s)}`);
  const pb = r.j?.barData?.priceBars || [];
  out("Y_BARS", { s, status: r.status, n: pb.length, first: pb[0]?.tradeTime?.slice(0, 8), last: pb.at(-1)?.tradeTime?.slice(0, 8), lastClose: pb.at(-1)?.close });
  await sleep(200);
}
out("DONE", { secs: Math.round((Date.now() - NOW) / 1000) });
