const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const CM = { Referer: "https://www.chinamoney.com.cn/english/", "X-Requested-With": "XMLHttpRequest" };
async function g(url) { const r = await fetch(url, { headers: { "User-Agent": UA, ...CM }, signal: AbortSignal.timeout(25000) }); return [r.status, await r.text()]; }
for (const p of ["/english/mainhead/", "/chinese/mainhead/"]) {
  const t = (await g("https://www.chinamoney.com.cn" + p))[1];
  console.log(`\n=== ${p}`);
  console.log([...new Set([...t.matchAll(/href="([^"]+)"[^>]*>\s*([^<]{1,60})/g)].map((m) => m[1] + "  " + m[2].trim()))].filter((x) => /swap|lend|curve|掉期|借贷|曲线|bond|债/i.test(x)).join("\n"));
}
const t = (await g("https://www.chinamoney.com.cn/r/cms/www/chinamoney/html/fx/rfx-sw-quot-h.html"))[1];
console.log("\n=== swquot\n" + t.replace(/\s+/g, " ").slice(0, 4400));
