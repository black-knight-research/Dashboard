const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const CM = { Referer: "https://www.chinamoney.com.cn/english/", "X-Requested-With": "XMLHttpRequest" };
async function g(url) { const r = await fetch(url, { headers: { "User-Agent": UA, ...CM }, signal: AbortSignal.timeout(25000) }); return [r.status, await r.text()]; }
for (const p of ["/english/bmkycvfsc/", "/english/bmkycvirc/", "/chinese/bkcurvfsw/", "/chinese/mkdatabond/", "/english/prdbmksld/"]) {
  const [s, t] = await g("https://www.chinamoney.com.cn" + p);
  console.log(`\n=== ${p} ${s} ${t.length}`);
  console.log([...new Set([...t.matchAll(/(ags\/ms\/[A-Za-z0-9\-\/]+[^"' ]*|data\/[a-z\-\/]+\.json|\/r\/cms\/[^"' ]+?\.js)/g)].map((m) => m[1]))].join("\n"));
  console.log([...new Set([...t.matchAll(/href="(\/(?:chinese|english)\/[^"]+)"[^>]*>\s*([^<]{1,40})/g)].map((m) => m[1] + " " + m[2].trim()))].filter((x) => /借贷|lend|掉期|swap/i.test(x)).join("\n"));
  const js = [...new Set([...t.matchAll(/src="(\/r\/cms\/[^"]+?\.js)[^"]*"/g)].map((m) => m[1]))].filter((x) => !/jquery|echarts|cm-basic|grayscale|cm-gray|flexslider|mousewheel|Scrollbar/.test(x));
  for (const j of js) { const jt = (await g("https://www.chinamoney.com.cn" + j))[1]; console.log(" JS", j, [...new Set([...jt.matchAll(/(ags\/ms\/[A-Za-z0-9\-\/]+)/g)].map((m) => m[1]))].join(" ")); }
  const inl = t.replace(/\s+/g, " ").match(/url\s*:\s*[^,]{5,120}/g); if (inl) console.log(" INLINE", [...new Set(inl)].join("\n "));
}
