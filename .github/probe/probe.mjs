const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36";
async function get(url, opt = {}) { try { const r = await fetch(url, { ...opt, headers: { "User-Agent": UA, Accept: "*/*", ...(opt.headers || {}) }, signal: AbortSignal.timeout(30000) }); return [r.status, await r.text()]; } catch (e) { return [0, String(e.cause?.code || e.message)]; } }
const clean = (s) => s.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
function tables(h, label) {
  for (const m of h.matchAll(/<table[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/table>/g)) {
    const rows = [...m[2].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => clean(c[1])).join(" | "));
    console.log(`\nTABLE ${label} ${m[1]} rows=${rows.length}`); rows.slice(0, 14).forEach((r) => console.log("  " + r.slice(0, 300)));
  }
  const cap = [...h.matchAll(/(Tanggal|Date|As of|Per)[^<]{0,60}\d{1,2}[^<]{0,30}20\d\d/g)].slice(0, 5).map((m) => m[0]); console.log("dates:", cap.join(" || "));
}
for (const p of ["Data/HPW-dan-Imbal-Hasil", "Data/Lainnya/IGBF", "Data/Informasi-Efek", "Data/Credit-Spread-Matrix"]) { const [s, h] = await get("https://www.phei.co.id/" + p); console.log(`\n##### PHEI ${p} ${s} ${h.length}`); tables(h, p);
  console.log("downloads:", [...new Set([...h.matchAll(/__doPostBack\(&#39;([^&]+)&#39;/g)].map((m) => m[1]))].slice(0, 15).join(" ")); console.log("links:", [...new Set([...h.matchAll(/href="([^"]+\.(?:xlsx?|csv|pdf|zip)[^"]*)"/gi)].map((m) => m[1]))].slice(0, 10).join(" ")); }
// Naver depth and other tenors
for (const c of ["ID2YT=RR", "ID3YT=RR", "ID7YT=RR", "ID15YT=RR", "ID20YT=RR"]) { const [s, t] = await get(`https://m.stock.naver.com/front-api/marketIndex/prices?category=bond&reutersCode=${encodeURIComponent(c)}&page=1&pageSize=10`); console.log("NAVER", c, s, t.slice(0, 160)); }
for (const [pg, sz] of [[2, 60], [5, 60], [10, 60], [4, 100], [1, 300]]) { const [s, t] = await get(`https://m.stock.naver.com/front-api/marketIndex/prices?category=bond&reutersCode=ID10YT%3DRR&page=${pg}&pageSize=${sz}`); let n = 0, last = ""; try { const r = JSON.parse(t).result; n = r.length; last = r.at(-1)?.localTradedAt; } catch {} console.log("NAVER depth", pg, sz, s, n, last); }
// CNBC daily chart
for (const rg of ["1Y", "3Y", "ALL"]) { const [s, t] = await get(`https://ts-api.cnbc.com/harmony/app/charts/${rg}.json?symbol=ID10Y-ID`); let n = 0, a = "", b = ""; try { const p = JSON.parse(t).barData.priceBars; n = p.length; a = p[0].tradeTime; b = p.at(-1).tradeTime; } catch {} console.log("CNBC chart", rg, s, n, a, b); }
// TradingView: IDX bond futures, and Indonesian gov bonds on bond screener by issuer
const [s1, t1] = await get("https://scanner.tradingview.com/futures/scan", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://www.tradingview.com" }, body: JSON.stringify({ filter: [{ left: "exchange", operation: "equal", right: "IDX" }], columns: ["name", "description", "close"], range: [0, 30] }) }); console.log("TV IDX futures", s1, t1.slice(0, 800));
const [s2, t2] = await get("https://scanner.tradingview.com/bond/scan", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://www.tradingview.com" }, body: JSON.stringify({ filter: [{ left: "name", operation: "match", right: "IDG|FR0|ID000" }], columns: ["name", "description", "close", "isin"], range: [0, 15] }) }); console.log("TV bonds match", s2, t2.slice(0, 1200));
