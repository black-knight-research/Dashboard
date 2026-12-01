const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36";
async function hit(label, url, opt = {}, n = 700) {
  try {
    const r = await fetch(url, { ...opt, headers: { "User-Agent": UA, Accept: "*/*", ...(opt.headers || {}) }, signal: AbortSignal.timeout(25000) });
    const t = await r.text();
    console.log(`\n=== ${label}: HTTP ${r.status} len ${t.length}\n${t.slice(0, n).replace(/\s+/g, " ")}`);
    return t;
  } catch (e) { console.log(`\n=== ${label}: ERROR ${e.cause?.code || e.message}`); return ""; }
}
// 1) Naver world bond history (Reuters codes)
for (const c of ["ID1YT=RR", "ID5YT=RR", "ID10YT=RR", "ID30YT=RR", "ID20YT=RR", "ID15YT=RR", "ID3YT=RR"])
  await hit("naver " + c, `https://m.stock.naver.com/front-api/marketIndex/prices?category=bond&reutersCode=${encodeURIComponent(c)}&page=1&pageSize=5`, {}, 400);
// 2) TradingView scanner: TVC yields and bond screener
await hit("tv TVC ID yields", "https://scanner.tradingview.com/global/scan", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://www.tradingview.com" }, body: JSON.stringify({ symbols: { tickers: ["TVC:ID01Y", "TVC:ID02Y", "TVC:ID03Y", "TVC:ID05Y", "TVC:ID07Y", "TVC:ID10Y", "TVC:ID15Y", "TVC:ID20Y", "TVC:ID30Y"] }, columns: ["close", "change_abs", "description"] }) }, 1500);
await hit("tv bond screener ID", "https://scanner.tradingview.com/bond/scan", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://www.tradingview.com" }, body: JSON.stringify({ filter: [{ left: "country", operation: "equal", right: "Indonesia" }], columns: ["name", "description", "close", "yield_to_maturity", "coupon", "maturity_date", "isin", "issuer"], range: [0, 20] }) }, 2500);
// 3) CNBC quotes: yields and IDR forwards
const cn = ["ID10Y-ID", "ID5Y-ID", "ID1Y-ID", "ID30Y-ID", "IDR=", "IDR1M=", "IDR3M=", "IDR6M=", "IDR1Y=", "IDRNDF1M=", "IDR1MNDFOR="];
await hit("cnbc", `https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent(cn.join("|"))}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&events=1`, {}, 3000);
// 4) PHEI
const ph = await hit("phei home", "https://www.phei.co.id/", {}, 300);
console.log("phei links:", [...new Set([...ph.matchAll(/href="([^"]*(?:Data|data|yield|Yield|IGSYC|HPW)[^"]*)"/g)].map((m) => m[1]))].slice(0, 40).join(" "));
await hit("phei yield curve page", "https://www.phei.co.id/en-us/Data/Yield-Curve", {}, 300);
// 5) IDX bond summary
await hit("idx bond summary", "https://www.idx.co.id/primary/TradingSummary/GetBondSummary?length=5&start=0", { headers: { Referer: "https://www.idx.co.id/" } }, 500);
// 6) worldgovernmentbonds
await hit("wgb", "https://www.worldgovernmentbonds.com/country/indonesia/", {}, 300);
// 7) Yahoo JCI, IDR
await hit("yahoo JKSE", "https://query2.finance.yahoo.com/v8/finance/chart/%5EJKSE?range=5d&interval=1d", {}, 300);
await hit("yahoo IDR", "https://query2.finance.yahoo.com/v8/finance/chart/IDR%3DX?range=5d&interval=1d", {}, 300);
// 8) Bank Indonesia, DJPPR
await hit("bi jisdor", "https://www.bi.go.id/id/statistik/informasi-kurs/jisdor/default.aspx", {}, 200);
await hit("djppr", "https://www.djppr.kemenkeu.go.id/", {}, 200);
// 9) investing
await hit("investing id10y", "https://www.investing.com/rates-bonds/indonesia-10-year-bond-yield-historical-data", {}, 200);
// 10) pasardana
await hit("pasardana bonds", "https://pasardana.id/api/Bond/GetAll", {}, 500);
