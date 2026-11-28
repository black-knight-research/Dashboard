const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const CM = { Referer: "https://www.chinamoney.com.cn/english/", "X-Requested-With": "XMLHttpRequest" };
async function g(url) { const r = await fetch(url, { headers: { "User-Agent": UA, ...CM }, signal: AbortSignal.timeout(25000) }); return [r.status, await r.text()]; }
const B = "https://www.chinamoney.com.cn";
for (const p of ["/english/bmkycvfsc/", "/chinese/mkdatabond/", "/chinese/bkcurvfsw/"]) {
  const t = (await g(B + p))[1];
  const frags = [...new Set([...t.matchAll(/data-url="(\/r\/cms\/[^"]+\.html)"[^>]*>(?:<span>)?([^<]*)/g)].map((m) => [m[1], m[2]]))];
  for (const [f, label] of frags) {
    const ft = (await g(B + f))[1].replace(/\s+/g, " ");
    const urls = [...new Set([...ft.matchAll(/(?:url\s*:\s*|DURL\s*\+\s*|ags\/ms)[^,;)]{0,140}/g)].map((m) => m[0]))];
    console.log(`\n=== ${p} ${f} [${label}]\n  ` + urls.join("\n  "));
  }
}
