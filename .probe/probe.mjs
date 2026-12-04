const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const T = async (name, fn) => { try { const r = await fn(); console.log(`== ${name}\n${String(r).slice(0, 1500)}`); } catch (e) { console.log(`== ${name} ERR ${e.message}`); } };
const get = async (u, o = {}) => { const r = await fetch(u, { ...o, headers: { "User-Agent": UA, Accept: "application/json,*/*", ...(o.headers || {}) }, signal: AbortSignal.timeout(15000) }); const t = await r.text(); return `HTTP ${r.status} ${t}`; };
const ov = (s) => { const m = s.match(/[^{},]*(overnight|night|24_5|extended|blue)[^{},]*/gi); return m ? m.slice(0, 30).join("\n") : "(no overnight-ish keys)"; };
console.log("now", new Date().toISOString());
await T("robinhood quotes bounds=24_5", () => get("https://api.robinhood.com/marketdata/quotes/?symbols=MU,TSLA&bounds=24_5&include_inactive=true"));
await T("robinhood quotes plain", () => get("https://api.robinhood.com/quotes/?symbols=MU"));
await T("tradingview all MU listings", () => get("https://scanner.tradingview.com/america/scan", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://www.tradingview.com" }, body: JSON.stringify({ filter: [{ left: "name", operation: "equal", right: "MU" }], columns: ["name", "exchange", "close", "update_time", "type"], range: [0, 30] }) }));
for (const col of ["overnight_close", "overnight_change", "overnight_change_abs", "overnight_volume", "ext_hours_close", "extended_hours_close", "postmarket_close", "premarket_close"])
  await T("tv column " + col, () => get("https://scanner.tradingview.com/america/scan", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://www.tradingview.com" }, body: JSON.stringify({ symbols: { tickers: ["NASDAQ:MU"] }, columns: [col] }) }));
for (const s of ["BOATS:MU", "BLUEOCEAN:MU", "OTC:MU", "CBOE:MU", "OVERNIGHT:MU"])
  await T("tv symbol " + s, () => get("https://scanner.tradingview.com/global/scan", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://www.tradingview.com" }, body: JSON.stringify({ symbols: { tickers: [s] }, columns: ["close", "update_time", "description"] }) }));
// yahoo v7 quote with crumb, list overnight-ish fields
await T("yahoo v7 quote", async () => {
  const r = await fetch("https://fc.yahoo.com", { headers: { "User-Agent": UA }, redirect: "manual" });
  const cookie = (r.headers.getSetCookie?.() || []).map((c) => c.split(";")[0]).join("; ");
  const crumb = await (await fetch("https://query2.finance.yahoo.com/v1/test/getcrumb", { headers: { "User-Agent": UA, Cookie: cookie } })).text();
  const t = await (await fetch(`https://query2.finance.yahoo.com/v7/finance/quote?symbols=MU&crumb=${encodeURIComponent(crumb)}`, { headers: { "User-Agent": UA, Cookie: cookie } })).text();
  return ov(t) + "\n--- keys: " + Object.keys(JSON.parse(t)?.quoteResponse?.result?.[0] || {}).join(",") + "\n--- prices: " + JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(t)?.quoteResponse?.result?.[0] || {}).filter(([k]) => /Price|Time|marketState/i.test(k))));
});
await T("yahoo chart prepost 1m", async () => { const t = await (await fetch("https://query1.finance.yahoo.com/v8/finance/chart/MU?range=1d&interval=5m&includePrePost=true", { headers: { "User-Agent": UA } })).text(); const j = JSON.parse(t).chart.result[0]; const ts = j.timestamp || []; return `bars ${ts.length} last ${new Date(ts.at(-1) * 1000).toISOString()} close ${j.indicators.quote[0].close.at(-1)} meta ${JSON.stringify(j.meta).slice(0, 600)}`; });
await T("cnbc keys", async () => { const t = await get("https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=MU&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&events=1"); return ov(t) + "\n" + t.slice(0, 900); });
await T("webull search", () => get("https://quotes-gw.webullfintech.com/api/search/pc/tickers?keyword=MU&pageIndex=1&pageSize=3&regionId=6"));
await T("webull quote 913254235", () => get("https://quotes-gw.webullfintech.com/api/stock/tickerRealTime/getQuote?tickerId=913254235&includeSecu=1&includeQuote=1&more=1"));
await T("nasdaq info", async () => ov(await get("https://api.nasdaq.com/api/quote/MU/info?assetclass=stocks")) );
await T("nasdaq raw", () => get("https://api.nasdaq.com/api/quote/MU/info?assetclass=stocks"));
await T("stooq", () => get("https://stooq.com/q/l/?s=mu.us&f=sd2t2ohlcv&h&e=json"));
