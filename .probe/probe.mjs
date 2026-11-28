// Probe candidate China data endpoints from GitHub's runners; prints status + snippet.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const D = process.env.D || "2026-11-27";
const CM = { Referer: "https://www.chinamoney.com.cn/", Origin: "https://www.chinamoney.com.cn", "X-Requested-With": "XMLHttpRequest" };
const CB = { Referer: "https://yield.chinabond.com.cn/" };
const P = [
  ["cb-tree", "https://yield.chinabond.com.cn/cbweb-mn/yc/queryTree?locale=zh_CN", {}, CB, "POST"],
  ["cb-curve-cgb", `https://yield.chinabond.com.cn/cbweb-mn/yc/searchYc?xyzSelect=txy&&workTimes=${D}&&dxbj=0&&qxll=0,&&yqqxN=N&&yqqxK=K&&ycDefIds=2c9081e50a2f9606010a3068cae70001,&&wrjxCBFlag=0&&locale=zh_CN`, {}, CB, "POST"],
  ["cb-detail-cgb", `https://yield.chinabond.com.cn/cbweb-mn/yc/ycDetail?ycDefIds=2c9081e50a2f9606010a3068cae70001&&zblx=txy&&workTime=${D}&&dxbj=0&&qxlx=0&&yqqxN=N&&yqqxK=K&&wrjxCBFlag=0&&locale=zh_CN`, {}, CB, "POST"],
  ["em-treasury", "https://datacenter-web.eastmoney.com/api/data/v1/get?reportName=RPTA_WEB_TREASURYYIELD&columns=ALL&sortColumns=SOLAR_DATE&sortTypes=-1&pageNumber=1&pageSize=3", {}, {}],
  ["sina-T0", "https://stock2.finance.sina.com.cn/futures/api/jsonp.php/var%20x=/InnerFuturesNewService.getDailyKLine?symbol=T0", {}, { Referer: "https://finance.sina.com.cn/" }],
  ["sina-hq", "https://hq.sinajs.cn/list=nf_TS0,nf_TF0,nf_T0,nf_TL0", {}, { Referer: "https://finance.sina.com.cn/" }],
  ["cffex-xml", `http://www.cffex.com.cn/sj/hqsj/rtj/${D.slice(0,4)}${D.slice(5,7)}/${D.slice(8)}/index.xml`, {}, {}],
  ["cm-bondinfo-100001", "https://www.chinamoney.com.cn/ags/ms/cm-u-bond-md/BondMarketInfoList2", { pageNo: 1, pageSize: 3, bondName: "", bondCode: "", issueEnty: "", bondType: "100001", couponType: "", issueYear: "", rtngShrt: "", bondSpclPrjctVrty: "" }, CM, "POST"],
  ["cm-bondinfo-en", "https://www.chinamoney.com.cn/ags/ms/cm-u-bond-md/BondMarketInfoListEN", { pageNo: 1, pageSize: 3, bondType: "100001" }, CM, "POST"],
  ["cm-mmquot", "https://www.chinamoney.com.cn/ags/ms/cm-u-md-bond/CbMktMakQuot?flag=1&lang=cn&abdAssetEncdShrtDesc=&emaEntyEncdShrtDesc=", {}, CM, "POST"],
  ["cm-cbtpri", "https://www.chinamoney.com.cn/ags/ms/cm-u-md-bond/CbtPri?flag=1&lang=cn&bondName=", {}, CM, "POST"],
  ["cm-page-swp-en", "https://www.chinamoney.com.cn/english/bmkcurvfxswp/", {}, CM],
  ["cm-page-lending", "https://www.chinamoney.com.cn/chinese/mkdatabondlend/", {}, CM],
  ["cm-page-bondinfo", "https://www.chinamoney.com.cn/chinese/zqjc/", {}, CM],
  ["cm-page-fxswap-cn", "https://www.chinamoney.com.cn/chinese/bkcurvfxswp/", {}, CM],
];
async function hit([name, url, form, hdr, method]) {
  try {
    const isPost = method === "POST";
    const body = isPost ? new URLSearchParams(form).toString() : undefined;
    const r = await fetch(url, { method: isPost ? "POST" : "GET", body, headers: { "User-Agent": UA, Accept: "*/*", ...(isPost ? { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" } : {}), ...hdr }, signal: AbortSignal.timeout(20000) });
    const t = await r.text();
    console.log(`\n=== ${name} ${r.status} len=${t.length}\n${t.slice(0, 1500)}`);
    if (name.startsWith("cm-page")) {
      const m = [...new Set([...t.matchAll(/["'(]([^"'()\s]*(?:ags\/ms|\.js|\.json)[^"'()\s]*)/g)].map((x) => x[1]))];
      console.log("URLS:", m.slice(0, 60).join("\n"));
    }
  } catch (e) { console.log(`\n=== ${name} ERR ${e.message}`); }
}
for (const p of P) await hit(p);
