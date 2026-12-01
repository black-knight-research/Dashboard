const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36";
async function get(url, opt = {}) { try { const r = await fetch(url, { ...opt, headers: { "User-Agent": UA, Accept: "*/*", ...(opt.headers || {}) }, signal: AbortSignal.timeout(30000) }); return [r.status, await r.text()]; } catch (e) { return [0, String(e.cause?.code || e.message)]; } }
const show = async (l, u, n = 600, o) => { const [s, t] = await get(u, o); console.log(`\n=== ${l}: ${s} len ${t.length}\n${t.slice(0, n).replace(/\s+/g, " ")}`); return t; };
for (const c of ["MY3YT=RR", "MY5YT=RR", "MY7YT=RR", "MY10YT=RR", "MY15YT=RR", "MY20YT=RR", "MY30YT=RR", "MY1YT=RR"]) { const [s, t] = await get(`https://m.stock.naver.com/front-api/marketIndex/prices?category=bond&reutersCode=${encodeURIComponent(c)}&page=1&pageSize=10`); console.log("NAVER", c, s, t.slice(0, 180)); }
const [s1, t1] = await get("https://scanner.tradingview.com/global/scan", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://www.tradingview.com" }, body: JSON.stringify({ symbols: { tickers: ["TVC:MY01Y", "TVC:MY03Y", "TVC:MY05Y", "TVC:MY07Y", "TVC:MY10Y", "TVC:MY15Y", "TVC:MY20Y", "TVC:MY30Y"] }, columns: ["close", "change_abs", "update_time"] }) }); console.log("TV", s1, t1.slice(0, 900));
const [s2, t2] = await get("https://scanner.tradingview.com/futures/scan", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://www.tradingview.com" }, body: JSON.stringify({ filter: [{ left: "exchange", operation: "equal", right: "MYX" }], columns: ["name", "description", "close", "volume"], range: [0, 40] }) }); console.log("TV MYX fut", s2, t2.slice(0, 1500));
const cn = ["MY3Y-MY", "MY5Y-MY", "MY10Y-MY", "MY10Y", "MY30Y-MY", "MYR=", "MYR1M=", "MYR3M=", "MYR6M=", "MYR1Y="];
const [s3, t3] = await get(`https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent(cn.join("|"))}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&events=1`);
try { for (const q of JSON.parse(t3).FormattedQuoteResult.FormattedQuote) console.log("CNBC", q.symbol, q.code, q.last, q.last_time, q.feedSymbol || ""); } catch (e) { console.log("cnbc", s3, t3.slice(0, 200)); }
await show("yahoo KLSE", "https://query2.finance.yahoo.com/v8/finance/chart/%5EKLSE?range=5d&interval=1d", 200);
await show("yahoo MYR", "https://query2.finance.yahoo.com/v8/finance/chart/MYR%3DX?range=5d&interval=1d", 200);
for (const p of ["opr", "interest-rate", "interbank-swap", "kl-usd-reference-rate"]) await show("bnm api " + p, "https://api.bnm.gov.my/public/" + p, 500, { headers: { Accept: "application/vnd.BNM.API.v1+json" } });
const dash = await show("data.bnm dash", "https://data.bnm.gov.my/dashboards/bond-sukuk-yields", 200);
const nd = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(dash)?.[1]; console.log("NEXT_DATA", nd ? nd.length : 0, nd ? nd.slice(0, 2500) : "");
console.log("links", [...new Set([...dash.matchAll(/https?:\/\/[^"' ]+\.(?:parquet|csv|json)[^"' ]*/g)].map((m) => m[0]))].slice(0, 20).join(" "));
const cat = await show("catalogue", "https://data.bnm.gov.my/data-catalogue", 100);
console.log("cat ids", [...new Set([...cat.matchAll(/data-catalogue\/([a-z0-9_]+)/g)].map((m) => m[1]))].join(" "));
const fm = await show("fmip", "https://financialmarkets.bnm.gov.my/benchmark-yields", 300);
console.log("fmip scripts", [...new Set([...fm.matchAll(/(?:src|href)="([^"]+\.js[^"]*)"/g)].map((m) => m[1]))].slice(0, 10).join(" "), "api", [...new Set([...fm.matchAll(/["'](\/api\/[^"']+|https?:\/\/[^"']*api[^"']*)["']/g)].map((m) => m[1]))].slice(0, 20).join(" "));
const fs = await show("fast mgsindi", "https://fast.bnm.gov.my/fastweb/public/PublicInfoServlet.do?chkBox=27/11/2026&info=MGSINDI&mode=DISPLAY&screenId=PB030200", 300);
console.log("fast rows", (fs.match(/<tr/g) || []).length, fs.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 1500));
