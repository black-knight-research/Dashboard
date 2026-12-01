// Temporary probe: which Korean bond-by-bond sources answer from a GitHub runner without keys.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36";
async function hit(label, url, opt = {}) {
  try {
    const r = await fetch(url, { ...opt, headers: { "User-Agent": UA, ...(opt.headers || {}) }, signal: AbortSignal.timeout(30000) });
    const t = await r.text();
    console.log(`\n=== ${label}: HTTP ${r.status} len ${t.length}\n${t.slice(0, 1200)}`);
    return t;
  } catch (e) { console.log(`\n=== ${label}: ERROR ${e.message}`); return ""; }
}
const K = "https://www.kofiabond.or.kr";
// 1) discover KOFIA screens and their backend service names
const menu = await hit("kofia subMain", `${K}/xml/subMain.xml`);
const paths = new Set([...menu.matchAll(/\/xml\/[A-Za-z0-9_\/]+\.xml/g)].map((m) => m[0]));
["/xml/bondint/lastrop/BISLastAskPrcDay.xml"].forEach((p) => paths.add(p));
console.log("\nscreens found:", [...paths].join(" "));
for (const p of paths) {
  try {
    const r = await fetch(K + p, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(20000) });
    const t = await r.text();
    const svc = [...new Set([...t.matchAll(/pfmSvcName[^A-Za-z]*([A-Za-z0-9]+)/g)].map((m) => m[1]))];
    const fn = [...new Set([...t.matchAll(/pfmFnName[^A-Za-z]*([A-Za-z0-9]+)/g)].map((m) => m[1]))];
    const dto = [...new Set([...t.matchAll(/<([A-Z][A-Za-z]+DTO)\b/g)].map((m) => m[1]))];
    const title = (/<title>([^<]*)/.exec(t) || [])[1];
    console.log(`SCREEN ${p} ${r.status} title=${title} svc=${svc} fn=${fn} dto=${dto}`);
  } catch (e) { console.log(`SCREEN ${p} ERR ${e.message}`); }
}
// 2) KOFIA backend call known to work (final quotes, by date)
const body = (svc, fn, dto, inner) => `<?xml version="1.0" encoding="utf-8"?><message><proframeHeader><pfmAppName>BIS-KOFIABOND</pfmAppName><pfmSvcName>${svc}</pfmSvcName><pfmFnName>${fn}</pfmFnName></proframeHeader><systemHeader></systemHeader><${dto}>${inner}</${dto}></message>`;
await hit("kofia BISBndSrtPrcSrchSO", `${K}/proframeWeb/XMLSERVICES/`, { method: "POST", headers: { "Content-Type": "application/xml; charset=UTF-8", Referer: K + "/websquare/websquare.html" }, body: body("BISBndSrtPrcSrchSO", "selectDay2", "BISBndSrtPrcDayDTO", "<standardDt>20261127</standardDt><reportCompCd>A20000</reportCompCd><applyGbCd>C02</applyGbCd><val1>A10002</val1>") });
// 3) KRX data marketplace without login
await hit("data.krx bonds no login", "https://data.krx.co.kr/comm/bldAttendant/getJsonData.cmd", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Referer: "https://data.krx.co.kr/contents/MDC/MDI/mdiLoader/index.cmd?menuId=MDC0201" }, body: "bld=dbms/MDC/STAT/standard/MDCSTAT09801&locale=ko_KR&mktId=KTS&trdDd=20261127" });
// 4) KRX Open API without key, and its public sample
await hit("krx openapi no key", "https://data-dbg.krx.co.kr/svc/apis/bon/kts_bydd_trd?basDd=20261127");
await hit("krx openapi sample", "https://data-dbg.krx.co.kr/svc/sample/apis/bon/kts_bydd_trd");
// 5) data.go.kr without key
await hit("data.go.kr no key", "https://apis.data.go.kr/1160100/service/GetBondSecuritiesInfoService/getBondPriceInfo?resultType=json&numOfRows=3&basDt=20261127");
