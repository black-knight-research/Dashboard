import { writeFileSync } from "node:fs";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
for (const yr of [2025, 2026]) {
  const t0 = Date.now();
  const r = await fetch(`https://yield.chinabond.com.cn/cbweb-mn/yc/downYearBzqx?year=${yr}&&wrjxCBFlag=0&&zblx=txy&&ycDefId=2c9081e50a2f9606010a3068cae70001&&locale=zh_CN`, { headers: { "User-Agent": UA, Referer: "https://yield.chinabond.com.cn/" }, signal: AbortSignal.timeout(60000) });
  const b = Buffer.from(await r.arrayBuffer());
  console.log(yr, r.status, r.headers.get("content-type"), r.headers.get("content-disposition"), b.length, Date.now() - t0, "ms", b.slice(0, 8).toString("hex"));
  writeFileSync(`.probe/cgb-${yr}.bin`, b);
}
