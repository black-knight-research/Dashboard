const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const id = "2c9081e50a2f9606010a3068cae70001";
const days = ["2026-11-27","2026-11-26","2026-11-25","2026-11-24","2026-11-23","2026-11-20","2026-11-19","2026-11-18","2026-11-17","2026-11-16","2026-11-13","2026-11-12","2026-11-11","2026-11-10","2026-11-09","2026-11-06","2026-11-05","2026-11-04","2026-11-03","2026-11-02","2026-10-30","2026-10-29","2026-10-28","2026-10-27","2026-10-26"];
for (const n of [2, 5, 10, 25]) {
  const ds = days.slice(0, n);
  for (const style of ["rep", "single"]) {
    const ids = style === "rep" ? ds.map(() => id).join(",") + "," : id + ",";
    const url = `https://yield.chinabond.com.cn/cbweb-mn/yc/searchYc?xyzSelect=txy&&workTimes=${ds.join(",")}&&dxbj=0&&qxll=0,&&yqqxN=N&&yqqxK=K&&ycDefIds=${ids}&&wrjxCBFlag=0&&locale=zh_CN`;
    const r = await fetch(url, { method: "POST", headers: { "User-Agent": UA, Referer: "https://yield.chinabond.com.cn/" } });
    const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {}
    console.log(n, style, r.status, t.length, j ? j.map((c) => c.worktime + ":" + (c.seriesData?.length || 0)).join(" ") : t.slice(0, 200));
  }
}
