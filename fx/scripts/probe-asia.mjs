// Temporary probe #3 (probe branch only): TAIFEX intraday / ad-hoc IRS curves today and how often they appear,
// any live TWD IRS symbols on TradingView or CNBC, and how fresh Google News is for Taiwan rates/FX queries.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const out = (tag, o) => console.log(tag + " " + JSON.stringify(o));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function txt(url, opt = {}) {
  try { const r = await fetch(url, { headers: { "User-Agent": UA, ...(opt.headers || {}) }, method: opt.method || "GET", body: opt.body, signal: AbortSignal.timeout(30000) }); return { s: r.status, t: await r.text() }; }
  catch (e) { return { s: 0, t: "", e: e.message }; }
}
const ymd = (d) => d.toISOString().slice(0, 10).replace(/-/g, "/");
const today = new Date(Date.now() + 8 * 36e5);   // Taipei date
out("NOW", { utc: new Date().toISOString(), taipei: ymd(today) });

// ---- TAIFEX evaluation curves: today, and ad-hoc frequency over ~80 days
async function curve(type, a, b) {
  const body = new URLSearchParams({ contract: "1101", mkt_type: type, queryStartDate: a, queryEndDate: b }).toString();
  const r = await txt("https://www.taifex.com.tw/enl/eng5/ccpEvalYieldCurve", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  const h = r.t, i = h.indexOf('id="uForm"'), j = h.indexOf("<table", i);
  const rows = [...h.slice(j).matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((m) => [...m[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => c[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()));
  const head = rows.find((c) => c[0] === "Tenor");
  const data = rows.filter((c) => /^\d{8}$/.test(c[0] || ""));
  return { status: r.s, head, data, bytes: h.length, err: r.e };
}
const T = ymd(today), back = ymd(new Date(today - 85 * 864e5)), b4 = ymd(new Date(today - 6 * 864e5));
for (const ty of ["B", "I", "A", "4", "5", "E"]) {
  const c = await curve(ty, T, T);
  out("TAIFEX_TODAY", { type: ty, status: c.status, bytes: c.bytes, head: c.head?.slice(0, 16), rows: c.data.map((r) => r.slice(0, 16)) });
  await sleep(1200);
}
for (const ty of ["A", "4", "5"]) {
  const c = await curve(ty, back, T);
  out("TAIFEX_ADHOC_85D", { type: ty, n: c.data.length, dates: c.data.map((r) => r[0]) });
  await sleep(1200);
}
{ const c = await curve("I", b4, T); out("TAIFEX_I_RECENT", { rows: c.data.map((r) => [r[0], r[8], r[11], r[13]]) }); }

// ---- other pages on the TAIFEX site that might carry intraday IRS info
for (const u of ["https://www.taifex.com.tw/enl/eng5/ccpTwdIRSVol", "https://www.taifex.com.tw/cht/5/ccpEvalYieldCurve"]) {
  const r = await txt(u); out("PAGE", { u, s: r.s, bytes: r.t.length, mentions: (r.t.match(/(?:\d{1,2}:\d{2}|時|點)[^<]{0,40}(?:公布|更新|published|updated)/gi) || []).slice(0, 6) });
}

// ---- TradingView symbol search and CNBC guesses for TWD IRS
for (const q of ["TWD IRS", "TWDIRS", "TAIBOR", "TWD swap", "TWD NDF"]) {
  const r = await txt(`https://symbol-search.tradingview.com/symbol_search/v3/?text=${encodeURIComponent(q)}&hl=0&exchange=&lang=en&search_type=undefined&domain=production&sort_by_country=US`, { headers: { Origin: "https://www.tradingview.com", Referer: "https://www.tradingview.com/" } });
  let j = null; try { j = JSON.parse(r.t); } catch {}
  out("TV_SEARCH", { q, s: r.s, n: j?.symbols?.length ?? null, hits: (j?.symbols || []).slice(0, 12).map((x) => `${x.exchange}:${x.symbol} ${x.type} ${x.description}`), raw: j ? undefined : r.t.slice(0, 160) });
  await sleep(500);
}
{
  const syms = ["TWD=", "TWDIRS5Y=", "TWD5YIRS=", "TWDIRS2Y=", "TWD1MNDF=", "TWD1MNDFOR=", "TWD3MNDF=", "TWDSB5Y=", "TW2Y-TW", "TW5Y-TW", "TW10Y-TW"];
  const r = await txt(`https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent(syms.join("|"))}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&events=1`);
  let j = null; try { j = JSON.parse(r.t); } catch {}
  for (const q of j?.FormattedQuoteResult?.FormattedQuote || []) out("CNBC", { s: q.symbol, name: q.name, last: q.last, t: q.last_time, code: q.code });
}
{
  const tk = ["TVC:TW02Y", "TVC:TW05Y", "TVC:TW10Y", "TVC:TW30Y", "FX_IDC:USDTWD", "TAIFEX:GBF1!"];
  const r = await txt("https://scanner.tradingview.com/global/scan", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://www.tradingview.com" }, body: JSON.stringify({ symbols: { tickers: tk }, columns: ["close", "change_abs", "update_time", "update_mode"] }) });
  let j = null; try { j = JSON.parse(r.t); } catch {}
  for (const x of j?.data || []) out("TV", { s: x.s, close: x.d[0], chg: x.d[1], t: x.d[2] ? new Date(x.d[2] * 1000).toISOString() : null, mode: x.d[3] });
}

// ---- Google News freshness for live rates/FX queries
const Q = [["台灣利率市場", "zh"], ["新台幣 收盤", "zh"], ["新台幣 開盤", "zh"], ["新台幣 午盤 OR 盤中", "zh"], ["台幣 IRS 利率", "zh"], ["公債 殖利率 台灣", "zh"], ["央行 新台幣 匯率", "zh"],
  ['"Taiwan dollar"', "en"], ["Taiwan central bank rates", "en"], ["Taiwan bond yields OR swap rates", "en"], ["Taiwan forex intervention", "en"]];
for (const [q, lang] of Q) {
  const loc = lang === "en" ? "hl=en-SG&gl=SG&ceid=SG:en" : "hl=zh-TW&gl=TW&ceid=TW:zh-Hant";
  for (const w of ["1d", "2d"]) {
    const r = await txt(`https://news.google.com/rss/search?q=${encodeURIComponent(q + " when:" + w)}&${loc}`);
    const items = [...r.t.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => ({ t: (m[1].match(/<title>([\s\S]*?)<\/title>/) || [])[1], d: (m[1].match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1], src: (m[1].match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] }));
    items.sort((a, b) => Date.parse(b.d) - Date.parse(a.d));
    out("NEWS", { q, w, s: r.s, n: items.length, newest: items.slice(0, 5).map((x) => `${new Date(x.d).toISOString().slice(5, 16)} | ${x.src} | ${(x.t || "").slice(0, 70)}`) });
    await sleep(700);
  }
}
out("DONE", {});
