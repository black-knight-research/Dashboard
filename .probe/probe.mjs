const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const CM = { Referer: "https://www.chinamoney.com.cn/english/", "X-Requested-With": "XMLHttpRequest" };
async function g(url, post) { const r = await fetch(url, { method: post ? "POST" : "GET", headers: { "User-Agent": UA, ...CM, ...(post ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) }, body: post || undefined, signal: AbortSignal.timeout(25000) }); return [r.status, await r.text()]; }
const home = (await g("https://www.chinamoney.com.cn/english/"))[1] + (await g("https://www.chinamoney.com.cn/chinese/"))[1];
const urls = [...new Set([...home.matchAll(/data-url="([^"]+)"[^>]*>([^<]*)/g)].map((m) => m[1] + "  " + m[2].trim()))];
console.log("DATA-URLS\n" + urls.join("\n"));
const hrefs = [...new Set([...home.matchAll(/href="(\/(?:english|chinese)\/[^"]+)"[^>]*>([^<]{1,40})/g)].map((m) => m[1] + "  " + m[2].trim()))];
console.log("HREFS\n" + hrefs.join("\n"));
for (const p of ["/r/cms/www/chinamoney/html/fx/rfx-sw-quot-h.html", "/english/bmkycvfxswp/", "/english/fxswpcrv/", "/english/bdmktbdlend/", "/chinese/bkfxswp/"]) {
  const [s, t] = await g("https://www.chinamoney.com.cn" + p);
  console.log(`\n=== ${p} ${s} ${t.length}`);
  console.log([...new Set([...t.matchAll(/(ags\/ms\/[A-Za-z0-9\-\/]+|\/r\/cms\/[^"' ]+\.(?:js|json))/g)].map((m) => m[1]))].join("\n"));
}
