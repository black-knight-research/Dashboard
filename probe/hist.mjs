// One-off probe: where can per-bond yield history come from on CFETS?
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const CM = { Referer: "https://www.chinamoney.com.cn/", "X-Requested-With": "XMLHttpRequest" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const show = (o, n = 1500) => { const s = typeof o === "string" ? o : (JSON.stringify(o) ?? String(o)); return s.length > n ? s.slice(0, n) + ` …(+${s.length - n})` : s; };
const H = (s) => console.log(`\n==================== ${s}`);
async function get(u, opt = {}) { try { const r = await fetch(u, { headers: { "User-Agent": UA, ...(opt.hdr || {}) }, method: opt.method || "GET", body: opt.body, signal: AbortSignal.timeout(30000) }); return { status: r.status, text: await r.text() }; } catch (e) { return { error: e.message }; } }
const post = (u, form, hdr = CM) => get(u, { method: "POST", body: new URLSearchParams(form || {}).toString(), hdr: { ...hdr, "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", Accept: "application/json, text/javascript, */*; q=0.01" } });

H("page dumps and the scripts they load");
const pages = ["https://www.chinamoney.com.cn/chinese/zqjc/?bondDefinedCode=ceehbkf65w", "https://www.chinamoney.com.cn/chinese/mkdatabond/", "https://www.chinamoney.com.cn/chinese/bkcurvclosedyhis/", "https://www.chinamoney.com.cn/english/bdInfo/"];
const jsSeen = new Set(), apis = new Map();
for (const p of pages) {
  const r = await get(p); const html = r.text || "";
  console.log(`\n-- ${p}: status ${r.status} len ${html.length}`);
  console.log(show(html.replace(/\s+/g, " "), 2500));
  const srcs = [...html.matchAll(/<script[^>]*src=["']([^"']+)["']/g)].map((m) => new URL(m[1], p).href);
  const inline = [...html.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
  for (const m of inline.matchAll(/["'`]([^"'`]*ags\/ms\/[^"'`]+)["'`]/g)) apis.set(m[1], p + " (inline)");
  for (const u of srcs) {
    if (jsSeen.has(u) || /jquery|echarts|flexslider|mousewheel|mCustom|grayscale/i.test(u)) continue; jsSeen.add(u);
    const js = (await get(u, { hdr: { Referer: p } })).text || "";
    const found = [...js.matchAll(/["'`]([^"'`]{0,80}(?:ags\/ms|\/dqs\/|\/ags\/)[^"'`]{0,120})["'`]/g)].map((m) => m[1]);
    console.log(`   script ${u} len ${js.length} endpoints ${found.length}`);
    for (const f of found) apis.set(f, u);
  }
}
H("all endpoint strings found");
for (const [k, v] of apis) console.log(" ", k, "<-", v.split("/").slice(-2).join("/"));

H("CbtPri with date params");
for (const q of ["", "&searchDate=2026-11-20", "&tradeDate=2026-11-20", "&date=2026-11-20", "&startDate=2026-11-20&endDate=2026-11-20", "&queryDate=2026-11-20"]) {
  const r = await post("https://www.chinamoney.com.cn/ags/ms/cm-u-md-bond/CbtPri?flag=1&lang=cn&bondName=" + q, {});
  let j; try { j = JSON.parse(r.text); } catch {}
  const recs = j?.records || [];
  console.log(`  ${q || "(none)"}: status ${r.status} records ${recs.length} showDate ${[...new Set(recs.map((x) => (x.showDate || "").slice(0, 10)))].slice(0, 3)} data ${show(j?.data, 200)}`);
  await sleep(500);
}
console.log("\nprobe done");
