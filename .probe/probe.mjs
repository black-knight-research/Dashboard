const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const CM = { Referer: "https://www.chinamoney.com.cn/", "X-Requested-With": "XMLHttpRequest" };
const CB = { Referer: "https://yield.chinabond.com.cn/" };
async function f(name, url, { form, hdr = {}, post, n = 1500, grep } = {}) {
  try {
    const r = await fetch(url, { method: post || form ? "POST" : "GET", body: form ? new URLSearchParams(form).toString() : undefined,
      headers: { "User-Agent": UA, ...(form || post ? { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" } : {}), ...hdr }, signal: AbortSignal.timeout(25000) });
    const t = await r.text();
    console.log(`\n=== ${name} ${r.status} len=${t.length}`);
    if (grep) { const m = [...new Set([...t.matchAll(grep)].map((x) => x[0]))]; console.log(m.slice(0, 200).join("\n")); }
    else console.log(t.slice(0, n));
    return t;
  } catch (e) { console.log(`\n=== ${name} ERR ${e.message}`); }
}
for (const id of ["8a8b2ca048459f7b014845b49aa30001", "8a8b2ca048459f7b014845bb0d3a000e", "d56af8ba58ba4808b009c64d9d5d4d32", "8a8b2ca048459f7b014845bd65ba0014", "8a8b2ca048459f7b014845b8b5fe000a", "8a8b2ca048459f7b014845b556810003"])
  await f("tree " + id, `https://yield.chinabond.com.cn/cbweb-mn/yc/queryTree?locale=zh_CN`, { form: { id }, hdr: CB, grep: /"id":"[^"]+","pId":"[^"]+","name":"[^"]+"/g });
await f("multi-date", `https://yield.chinabond.com.cn/cbweb-mn/yc/searchYc?xyzSelect=txy&&workTimes=2026-11-26,2026-11-27&&dxbj=0&&qxll=0,&&yqqxN=N&&yqqxK=K&&ycDefIds=2c9081e50a2f9606010a3068cae70001,2c9081e50a2f9606010a3068cae70001,&&wrjxCBFlag=0&&locale=zh_CN`, { post: 1, hdr: CB, grep: /"ycDefName":"[^"]+","ycYWName":[^,]+,"worktime":"[^"]+"/g });
await f("yearlist", `https://yield.chinabond.com.cn/cbweb-mn/yc/downYearBzqxList?wrjxCBFlag=0&&zblx=txy&&ycDefId=2c9081e50a2f9606010a3068cae70001&&locale=zh_CN`, { hdr: CB, n: 2500 });
await f("cm-home", "https://www.chinamoney.com.cn/chinese/", { hdr: CM, grep: /href="[^"]*"[^>]*>[^<]{0,30}(掉期|借贷|曲线|存单|收益率)[^<]{0,20}/g });
await f("cm-home-en", "https://www.chinamoney.com.cn/english/", { hdr: CM, grep: /href="[^"]*"[^>]*>[^<]{0,40}(Swap|Lending|Curve|Yield)[^<]{0,30}/gi });
await f("cm-bondinfo-100003", "https://www.chinamoney.com.cn/ags/ms/cm-u-bond-md/BondMarketInfoListEN", { form: { pageNo: 1, pageSize: 2, bondType: "100003" }, hdr: CM, n: 900 });
await f("cm-cbtpri-tail", "https://www.chinamoney.com.cn/ags/ms/cm-u-md-bond/CbtPri?flag=1&lang=cn&bondName=", { post: 1, hdr: CM, grep: /"abdAssetEncdShrtDesc":"[^"]+"/g });
