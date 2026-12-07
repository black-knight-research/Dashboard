// Temporary probe #2 (not part of the site): can a browser on github.io read the quote services
// directly (CORS / JSONP), and which Mexican short-dated yields exist for carry.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const ORIGIN = "https://black-knight-research.github.io";
const out = (tag, o) => console.log(tag + " " + JSON.stringify(o));
const H = (r) => Object.fromEntries([...r.headers].filter(([k]) => /access-control|content-type|cache-control|vary|age|x-cache|cf-|expires|server|date/.test(k)));
async function raw(url, opt = {}) {
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, ...(opt.headers || {}) }, method: opt.method || "GET", body: opt.body, signal: AbortSignal.timeout(20000) });
    const t = await r.text();
    return { status: r.status, h: H(r), body: t.slice(0, 260) };
  } catch (e) { return { status: 0, err: e.message }; }
}
const CNQ = "https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=" + encodeURIComponent("HKD=|TWD=") + "&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&events=1";
out("CNBC_JSON_ORIGIN", await raw(CNQ + "&output=json", { headers: { Origin: ORIGIN, Referer: ORIGIN + "/Dashboard/fx/" } }));
out("CNBC_JSON_NOORIGIN", await raw(CNQ + "&output=json"));
out("CNBC_JSONP", await raw(CNQ + "&output=jsonp&callback=bkq", { headers: { Referer: ORIGIN + "/Dashboard/fx/" } }));
out("CNBC_PREFLIGHT", await raw(CNQ + "&output=json", { method: "OPTIONS", headers: { Origin: ORIGIN, "Access-Control-Request-Method": "GET" } }));
const TV = "https://scanner.tradingview.com/global/scan";
out("TV_PREFLIGHT", await raw(TV, { method: "OPTIONS", headers: { Origin: ORIGIN, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type" } }));
out("TV_SIMPLE_POST", await raw(TV, { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "text/plain;charset=UTF-8" }, body: JSON.stringify({ symbols: { tickers: ["FX_IDC:USDHKD"] }, columns: ["close", "update_time"] }) }));
out("YAHOO_ORIGIN", await raw("https://query1.finance.yahoo.com/v8/finance/chart/HKD%3DX?range=1d&interval=1d", { headers: { Origin: ORIGIN } }));
// Mexican short yields (the board shows no MXN carry today)
{
  const tk = ["TVC:MX01Y", "TVC:MX02Y", "TVC:MX03Y", "TVC:MX05Y", "TVC:NZ02Y", "TVC:SG02Y", "TVC:KR02Y"];
  const r = await fetch(TV, { method: "POST", headers: { "User-Agent": UA, "Content-Type": "application/json", Origin: "https://www.tradingview.com" }, body: JSON.stringify({ symbols: { tickers: tk }, columns: ["close", "update_time", "update_mode"] }) }).then((x) => x.json()).catch((e) => ({ err: e.message }));
  for (const x of r.data || []) out("TV_Y", { s: x.s, close: x.d[0], t: x.d[1] ? new Date(x.d[1] * 1000).toISOString() : null, mode: x.d[2] });
}
{
  const s = ["MX2Y-MX", "MX1Y-MX", "MX3Y-MX", "MX5Y-MX", "MX10Y-MX"].join("|");
  const j = await fetch(`https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent(s)}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&events=1`, { headers: { "User-Agent": UA } }).then((x) => x.json()).catch(() => null);
  for (const q of j?.FormattedQuoteResult?.FormattedQuote || []) out("CNBC_Y", { s: q.symbol, last: q.last, t: q.last_time });
}
out("DONE", {});
