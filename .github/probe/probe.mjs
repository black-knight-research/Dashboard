const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36";
async function hit(label, url, opt = {}, n = 700, show = true) {
  try {
    const r = await fetch(url, { ...opt, headers: { "User-Agent": UA, Accept: "*/*", ...(opt.headers || {}) }, signal: AbortSignal.timeout(30000) });
    const t = await r.text();
    if (show) console.log(`\n=== ${label}: HTTP ${r.status} len ${t.length}\n${t.slice(0, n).replace(/\s+/g, " ")}`);
    return t;
  } catch (e) { console.log(`\n=== ${label}: ERROR ${e.cause?.code || e.message}`); return ""; }
}
const grepU = (label, t, re) => console.log(`--- ${label}:`, [...new Set([...t.matchAll(re)].map((m) => m[1] || m[0]))].slice(0, 60).join("  "));
// Naver history depth
for (const c of ["ID10YT=RR", "ID5YT=RR", "ID1YT=RR", "ID30YT=RR"]) await hit("naver " + c, `https://m.stock.naver.com/front-api/marketIndex/prices?category=bond&reutersCode=${encodeURIComponent(c)}&page=1&pageSize=10`, {}, 500);
await hit("naver p30", `https://m.stock.naver.com/front-api/marketIndex/prices?category=bond&reutersCode=ID10YT%3DRR&page=30&pageSize=60`, {}, 400);
// CNBC: symbol variants and forwards
const cn = ["ID1Y-ID", "ID3Y-ID", "ID5Y-ID", "ID10Y-ID", "ID15Y-ID", "ID20Y-ID", "ID30Y-ID", "IDR=", "IDR1M=", "IDR2M=", "IDR3M=", "IDR6M=", "IDR9M=", "IDR1Y=", "IDRNDFOR1M="];
const t = await hit("cnbc", `https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent(cn.join("|"))}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&events=1`, {}, 0);
try { for (const q of JSON.parse(t).FormattedQuoteResult.FormattedQuote) console.log("CNBC", q.symbol, q.code, q.last, q.last_time, q.feedSymbol || "", q.maturity_date || "", q.coupon || ""); } catch (e) { console.log("cnbc parse", e.message); }
await hit("cnbc chart", "https://ts-api.cnbc.com/harmony/app/charts/5Y.json?symbol=ID10Y-ID", {}, 500);
// PHEI pages
for (const p of ["Data/HPW-dan-Imbal-Hasil", "Data/Lainnya/IGBF", "Data/Indeks"]) {
  const h = await hit("phei " + p, "https://www.phei.co.id/" + p, {}, 0);
  console.log("phei", p, h.length);
  grepU("api-ish", h, /["'](\/?(?:DesktopModules|API|api|Portals)[^"']*\.(?:ashx|aspx|json|js|xlsx?|csv)[^"']*|\/?DesktopModules\/[^"']*\/API\/[^"']*|[^"']*(?:ServicesFramework|GetData|getData|IGSYC|igsyc|Yield|Download)[^"']*)["']/g);
  grepU("tables", h, /<table[^>]*id="([^"]+)"/g);
  const i = h.search(/IGSYC|Imbal Hasil|Yield Curve/i); console.log("ctx", h.slice(Math.max(0, i - 300), i + 900).replace(/\s+/g, " "));
}
// Pasardana: find price API from page JS
const pd = await hit("pasardana bond page", "https://pasardana.id/bond/FR0100", {}, 0);
grepU("pasardana scripts", pd, /src="([^"]+\.js[^"]*)"/g);
grepU("pasardana api", pd, /(\/api\/[A-Za-z\/]+)/g);
for (const u of ["https://pasardana.id/api/Bond/GetBondPrice?code=FR0100", "https://pasardana.id/api/BondSearchResult/GetAll", "https://pasardana.id/api/Bond/GetLastPrice", "https://pasardana.id/api/BondPrice/GetAll"]) await hit("pd " + u, u, {}, 400);
// BI: BI rate page and JISDOR
const bi = await hit("bi rate", "https://www.bi.go.id/en/statistik/indikator/bi-rate.aspx", {}, 0);
const j = bi.search(/BI-Rate|BI Rate/); console.log("bi ctx", bi.slice(j, j + 600).replace(/<[^>]+>/g, " ").replace(/\s+/g, " "));
