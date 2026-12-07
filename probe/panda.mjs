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


H("CFETS bond detail fields for pandas (by bondDefinedCode)");
const det = async (dc, label) => {
  const d = await call("https://www.chinamoney.com.cn/ags/ms/cm-u-bond-md/BondDetailInfo", { form: { bondDefinedCode: dc } });
  console.log(`\n-- ${label} ${dc}: status ${d.status} keys`, Object.keys(d.json?.data || {}));
  console.log("   bondBaseInfo:", show(d.json?.data?.bondBaseInfo, 6000));
  for (const [k, v] of Object.entries(d.json?.data || {})) if (k !== "bondBaseInfo") console.log(`   ${k}:`, show(v, 1500));
  await sleep(400);
};
await det("ceehbkf65w", "24新开发银行债02BC (IDB)");
await det("beaad80040", "26印度尼西亚债02C (sovereign)");
for (const nm of ["大众汽车", "奔驰财务", "大华银行", "北控水务", "宝马", "德意志银行", "华润置地"]) {
  const { meta, rows } = await list2({ bondName: nm }, 1);
  console.log(`\n-- name search ${nm}: total ${meta?.total}`);
  for (const x of rows.slice(0, 6)) console.log("  ", [x.bondCode, x.bondName, x.bondType, x.entyFullName, x.entyDefinedCode, x.bondDefinedCode, x.inptTp].join(" | "));
  if (rows[0]) await det(rows[0].bondDefinedCode, rows[0].bondName);
}
H("CFETS bondCode search check");
for (const f of [{ bondCode: "292480010" }, { bondName: "292480010" }]) { const { meta, rows } = await list2(f, 1); console.log(JSON.stringify(f), meta?.total, rows[0]?.bondName); }

H("CFETS page discovery: bond detail page scripts and their API paths");
for (const page of ["https://www.chinamoney.com.cn/chinese/zqjc/", "https://www.chinamoney.com.cn/chinese/zqjc/?bondDefinedCode=ceehbkf65w", "https://www.chinamoney.com.cn/english/bdInfo/"]) {
  const r = await fetch(page, { headers: { "User-Agent": UA } }).then((x) => x.text()).catch((e) => "ERR " + e.message);
  const srcs = [...r.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => new URL(m[1], page).href);
  console.log(`\n-- ${page}: ${r.length} chars, scripts:`, srcs.join(" "));
  for (const u of srcs.filter((u) => /chinamoney/.test(u) && !/jquery|bootstrap|echarts|lib\//i.test(u)).slice(0, 12)) {
    const js = await fetch(u, { headers: { "User-Agent": UA, Referer: page } }).then((x) => x.text()).catch(() => "");
    const apis = [...new Set([...js.matchAll(/ags\/ms\/[A-Za-z0-9_\-\/]+/g)].map((m) => m[0]))];
    const hits = [...new Set([...js.matchAll(/.{0,60}(熊猫|注册地|境外|Panda|regist|domicile|country).{0,60}/gi)].map((m) => m[0]))].slice(0, 12);
    console.log(`   ${u} (${js.length}): apis ${apis.join(" ")}`); if (hits.length) console.log("     hits:", show(hits, 1500));
  }
}
// ---------------- CCDC
H("CCDC queryAllIndices");
let all = await call("https://yield.chinabond.com.cn/cbweb-mn/indices/queryAllIndices?locale=zh_CN", { hdr: CB });
if (!all.json) all = await call("https://yield.chinabond.com.cn/cbweb-mn/indices/queryAllIndices?locale=zh_CN", { method: "GET", hdr: CB });
console.log("status", all.status, all.error || "", "type", Array.isArray(all.json) ? "array " + all.json.length : typeof all.json, show(all.text || "", 200));
const items = Array.isArray(all.json) ? all.json : Object.entries(all.json || {}).map(([id, name]) => ({ id, name }));
const pandas = items.filter((x) => /熊猫/.test(JSON.stringify(x)));
console.log("sample item:", show(items[0], 300));
console.log("panda indices:", show(pandas, 3000));
const idOf = (x) => x.id ?? x.indexid ?? x.indexId ?? x.zsid ?? Object.values(x).find((v) => typeof v === "string" && /^[0-9a-f]{32}$/i.test(v));
for (const p of pandas.slice(0, 4)) {
  const id = idOf(p);
  for (const z of ["PJSZFDQSYL", "CFZS", "PJSZFJQ", "PJDCQ", "ZSZSZ"]) {
    const u = `https://yield.chinabond.com.cn/cbweb-mn/indices/singleIndexQuery?indexid=${id}&&qxlxt=00&&ltcslx=&&zslxt=${z}&&zslxt1=${z}&&lx=1&&locale=zh_CN`;
    const r = await call(u, { hdr: CB });
    const s = r.json?.[`${z}_00`]; const ks = s && typeof s === "object" ? Object.keys(s) : [];
    console.log(`  ${id} ${z}: status ${r.status} keys ${show(Object.keys(r.json || {}), 200)} points ${ks.length}`, ks.length ? `first ${new Date(+ks[0]).toISOString().slice(0, 10)} last ${new Date(+ks.at(-1)).toISOString().slice(0, 10)} = ${s[ks.at(-1)]}` : show(r.text || r.error || "", 200));
    await sleep(300);
  }
  for (const q of ["01", "02", "03", "06"]) {
    const u = `https://yield.chinabond.com.cn/cbweb-mn/indices/singleIndexQuery?indexid=${id}&&qxlxt=${q}&&ltcslx=&&zslxt=PJSZFDQSYL&&zslxt1=PJSZFDQSYL&&lx=1&&locale=zh_CN`;
    const r = await call(u, { hdr: CB }); const s = r.json?.[`PJSZFDQSYL_${q}`]; const ks = s && typeof s === "object" ? Object.keys(s) : [];
    console.log(`  ${id} YTM bucket ${q}: points ${ks.length}`, ks.length ? `last ${new Date(+ks.at(-1)).toISOString().slice(0, 10)} = ${s[ks.at(-1)]}` : "");
    await sleep(300);
  }
}
console.log("\nprobe done");
