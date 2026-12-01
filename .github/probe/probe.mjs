const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36";
async function get(url, opt = {}) { try { const r = await fetch(url, { ...opt, headers: { "User-Agent": UA, Accept: "*/*", ...(opt.headers || {}) }, signal: AbortSignal.timeout(40000) }); return [r.status, await r.text(), r.headers.get("content-type")]; } catch (e) { return [0, String(e.cause?.code || e.message), ""]; } }
for (const id of ["yield_curves_daily", "benchmark_yields_daily", "gov_securities_trading_daily", "indicative_yields_daily", "foreign_holdings_debt_daily", "auction_results"]) {
  const [s, h] = await get("https://data.bnm.gov.my/data-catalogue/" + id);
  const links = [...new Set([...h.matchAll(/https?:\/\/[^"'\s\\)]+?\.(?:parquet|csv|json|xlsx)(?:\?[^"'\s\\)]*)?/g)].map((m) => m[0]))];
  const api = [...new Set([...h.matchAll(/https?:\/\/[^"'\s\\]*api[^"'\s\\]*/g)].map((m) => m[0]))].slice(0, 8);
  console.log("CAT", id, s, h.length, "links:", links.slice(0, 6).join(" "), "| api:", api.join(" "));
  const i = h.indexOf("columns"); if (i > 0) console.log("  ctx", h.slice(i - 200, i + 800).replace(/\s+/g, " "));
}
for (const u of ["https://api.data.bnm.gov.my/data-catalogue?id=yield_curves_daily&limit=3", "https://api.data.gov.my/data-catalogue?id=yield_curves_daily&limit=3"]) { const [s, t] = await get(u); console.log("API", u, s, t.slice(0, 400)); }
const [s3, t3] = await get(`https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent(["MYR1MNDF=", "MYRNDF1M=", "MYR1MNDFOR=", "MYR3MNDFOR=", "MYR=X"].join("|"))}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&events=1`);
try { for (const q of JSON.parse(t3).FormattedQuoteResult.FormattedQuote) console.log("CNBC", q.symbol, q.code, q.last, q.last_time); } catch { console.log("cnbc", s3); }
const [s1, t1] = await get("https://scanner.tradingview.com/forex/scan", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://www.tradingview.com" }, body: JSON.stringify({ filter: [{ left: "name", operation: "match", right: "MYR" }], columns: ["name", "description", "close"], range: [0, 40] }) }); console.log("TV fx", s1, t1.slice(0, 2000));
