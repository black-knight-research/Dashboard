// One-off probe: can CFETS (chinamoney) or CCDC (chinabond) identify panda bonds? Prints what each endpoint returns.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const CM = { Referer: "https://www.chinamoney.com.cn/chinese/zqjc/", Origin: "https://www.chinamoney.com.cn", "X-Requested-With": "XMLHttpRequest" };
const CB = { Referer: "https://yield.chinabond.com.cn/cbweb-mn/indices/single_index_query?locale=zh_CN" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const show = (o, n = 1500) => { const s = typeof o === "string" ? o : (JSON.stringify(o) ?? String(o)); return s.length > n ? s.slice(0, n) + ` …(+${s.length - n})` : s; };
async function call(url, { form, method = "POST", hdr = CM } = {}) {
  try {
    const r = await fetch(url, { method, headers: { "User-Agent": UA, Accept: "application/json, text/javascript, */*; q=0.01", ...(method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" } : {}), ...hdr },
      body: method === "POST" ? new URLSearchParams(form || {}).toString() : undefined, signal: AbortSignal.timeout(40000) });
    const t = await r.text();
    try { return { status: r.status, json: JSON.parse(t) }; } catch { return { status: r.status, text: t.slice(0, 400) }; }
  } catch (e) { return { error: e.message }; }
}
const H = (s) => console.log(`\n==================== ${s}`);
const LIST2 = "https://www.chinamoney.com.cn/ags/ms/cm-u-bond-md/BondMarketInfoList2";
const blank = { bondName: "", bondCode: "", issueEnty: "", bondType: "", bondSpclPrjctVrty: "", couponType: "", issueYear: "", entyDefinedCode: "", rtngShrt: "" };
async function list2(extra, pages = 1) {
  const rows = []; let meta = null;
  for (let p = 1; p <= pages; p++) {
    const r = await call(LIST2, { form: { pageNo: p, pageSize: 15, ...blank, ...extra } });
    if (!r.json) { console.log("  list2 fail", show(r, 300)); break; }
    meta ||= { status: r.status, keys: Object.keys(r.json.data || {}), total: r.json.data?.total, pageTotal: r.json.data?.pageTotal, head: r.json.head };
    const l = r.json.data?.resultList || []; rows.push(...l); if (!l.length) break; await sleep(250);
  }
  return { meta, rows };
}

// ---------------- CFETS
H("CFETS BondBaseInfoSearchCondition");
const cond = await call("https://www.chinamoney.com.cn/ags/ms/cm-u-bond-md/BondBaseInfoSearchCondition");
console.log("status", cond.status, cond.error || "", "data keys:", Object.keys(cond.json?.data || {}));
for (const [k, v] of Object.entries(cond.json?.data || {})) console.log(` ${k}:`, show(v, 4000));



H("CFETS EN list fields for pandas");
for (const t of ["100008", "100061"]) {
  const r = await call("https://www.chinamoney.com.cn/ags/ms/cm-u-bond-md/BondMarketInfoListEN", { form: { pageNo: 1, pageSize: 15, bondType: t } });
  const l = r.json?.data?.resultList || []; console.log(t, "status", r.status, "total", r.json?.data?.total, "keys", l[0] && Object.keys(l[0]).join(","));
  for (const x of l.slice(0, 5)) console.log("  ", show(x, 600));
}
H("CFETS foreign-bank pandas: 29-prefixed codes inside 普通金融债 / 二级资本工具");
for (const t of ["100007", "100054"]) {
  let n = 0, hits = [];
  for (let p = 1; p <= 60; p++) {
    const r = await call(LIST2, { form: { pageNo: p, pageSize: 15, ...blank, bondType: t } });
    const l = r.json?.data?.resultList || []; if (!l.length) break; n += l.length;
    hits.push(...l.filter((x) => /^29\d{7}$/.test(x.bondCode)));
    if (p === 1) console.log(t, "total", r.json?.data?.total, "pages", r.json?.data?.pageTotal);
    if ((l.at(-1).issueStartDate || "") < "2023-01-01") break; await sleep(200);
  }
  console.log(`${t}: scanned ${n}, 29-codes ${hits.length}`);
  for (const x of hits) console.log("  ", [x.bondCode, x.bondName, x.entyFullName, x.issueStartDate, x.bondDefinedCode].join(" | "));
  if (hits[0]) { const d = await call("https://www.chinamoney.com.cn/ags/ms/cm-u-bond-md/BondDetailInfo", { form: { bondDefinedCode: hits[0].bondDefinedCode } }); const b = d.json?.data?.bondBaseInfo || {}; console.log("   detail:", b.bondFullName, "|", b.bondType, "|", b.mrtyDate, "|", b.parCouponRate, "|", b.issueAmnt, "|", b.isinCode, "|", JSON.stringify(b.creditRateEntyList)); }
}
H("CFETS CbtPri record fields");
{ const r = await call("https://www.chinamoney.com.cn/ags/ms/cm-u-md-bond/CbtPri?flag=1&lang=cn&bondName=", { hdr: { Referer: "https://www.chinamoney.com.cn/", "X-Requested-With": "XMLHttpRequest" } });
  const recs = r.json?.records || []; console.log("records", recs.length, "keys", recs[0] && Object.keys(recs[0]).join(","));
  for (const x of recs.filter((x) => /^29\d{7}$/.test(x.bondcode)).slice(0, 4)) console.log("  ", show(x, 900)); }
H("CCDC index page discovery");
for (const page of ["https://yield.chinabond.com.cn/cbweb-mn/indices/single_index_query?locale=zh_CN", "https://yield.chinabond.com.cn/cbweb-mn/indices/index_main?locale=zh_CN"]) {
  const html = await fetch(page, { headers: { "User-Agent": UA, Referer: "https://yield.chinabond.com.cn/" } }).then(async (x) => `HTTP ${x.status} ` + await x.text()).catch((e) => "ERR " + e.message);
  console.log(`-- ${page}: ${html.slice(0, 12)} len ${html.length}`);
  const paths = [...new Set([...html.matchAll(/(?:indices|cbweb-mn)\/[A-Za-z0-9_\/]+/g)].map((m) => m[0]))]; console.log("   paths:", paths.join(" "));
  const srcs = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => new URL(m[1], page).href).filter((u) => !/jquery|echarts|highcharts|bootstrap/i.test(u));
  for (const u of srcs.slice(0, 10)) { const js = await fetch(u, { headers: { "User-Agent": UA, Referer: page } }).then((x) => x.text()).catch(() => ""); const p2 = [...new Set([...js.matchAll(/indices\/[A-Za-z0-9_]+/g)].map((m) => m[0]))]; if (p2.length) console.log("   ", u, p2.join(" ")); }
}
for (const ep of ["indices/queryTree", "indices/queryIndexTree", "indices/queryAllIndices", "indices/getIndexTree", "indices/queryZsTree"]) {
  for (const method of ["POST", "GET"]) {
    const r = await call(`https://yield.chinabond.com.cn/cbweb-mn/${ep}?locale=zh_CN`, { method, hdr: CB });
    const txt = r.json ? JSON.stringify(r.json) : (r.text || r.error || "");
    const m = [...txt.matchAll(/.{0,120}熊猫.{0,120}/g)].map((x) => x[0]).slice(0, 6);
    console.log(`${ep} ${method}: status ${r.status} len ${txt.length}`, m.length ? "PANDA: " + show(m, 1500) : show(txt.slice(0, 160), 200));
    if (r.json) break;
  }
}
console.log("\nprobe done");
