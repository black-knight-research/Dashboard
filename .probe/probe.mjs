const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const CM = { Referer: "https://www.chinamoney.com.cn/chinese/bkcurvfsw/", "X-Requested-With": "XMLHttpRequest" };
async function g(url, post) { const r = await fetch(url, { method: post ? "POST" : "GET", body: post, headers: { "User-Agent": UA, ...CM, ...(post ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) }, signal: AbortSignal.timeout(25000) }); return [r.status, await r.text()]; }
const B = "https://www.chinamoney.com.cn";
for (const [u, p] of [["/r/cms/www/chinamoney/data/fx/fx-sw-curv-USD.CNY.json"], ["/r/cms/chinese/chinamoney/data/fx/fx-sw-curv-USD.CNY.json"], ["/ags/ms/cm-u-bk-fx/FxSwapCp", "curr=USD.CNY"], ["/ags/ms/cm-u-bk-fx/FxSwapCpEn", "curr=USD.CNY"], ["/ags/ms/cm-u-bk-fx/FxSwapCpHis", "curr=USD.CNY&startDate=2026-10-01&endDate=2026-11-27"], ["/r/cms/www/chinamoney/data/fx/ccpr.json"], ["/r/cms/www/chinamoney/data/fx/rfx-sw-quot.json"]]) {
  const [s, t] = await g(B + u, p); console.log(`\n=== ${u} ${s} ${t.length}\n${t.slice(0, 1800)}`);
}
const t = (await g(B + "/chinese/mainhead/"))[1];
console.log("\nMENU-借: " + [...t.matchAll(/href="([^"]+)"[^>]*>\s*([^<]*借[^<]*)/g)].map((m) => m[1] + " " + m[2].trim()).join(" | "));
for (const f of ["/r/cms/chinese/chinamoney/html/fx/fx-s-sw-curv.html"]) { const ft = (await g(B + f))[1].replace(/\s+/g, " "); const i = ft.indexOf("FxSwapCp"); console.log("\nCTX " + ft.slice(i - 600, i + 900)); }
