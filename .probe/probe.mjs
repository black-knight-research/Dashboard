const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const CM = { Referer: "https://www.chinamoney.com.cn/english/", "X-Requested-With": "XMLHttpRequest" };
async function g(url) { const r = await fetch(url, { headers: { "User-Agent": UA, ...CM }, signal: AbortSignal.timeout(25000) }); return [r.status, await r.text()]; }
for (const p of ["/english/bmkycvfsc/", "/chinese/mkdatabond/"]) {
  const t = (await g("https://www.chinamoney.com.cn" + p))[1].replace(/\s+/g, " ");
  console.log(`\n=== ${p}`);
  for (const m of t.matchAll(/.{0,160}(?:ajax|\burl\b|DURL|\.json|Url|URL).{0,220}/g)) console.log("> " + m[0]);
  for (const m of t.matchAll(/<(?:a|li|div)[^>]*(?:data-url|href)="([^"]+)"[^>]*>\s*([^<]{1,30})/g)) if (/借贷|Lend|lend/.test(m[2] + m[1])) console.log("LINK", m[1], m[2]);
}
