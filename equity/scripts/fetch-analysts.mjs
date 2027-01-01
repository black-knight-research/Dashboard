// Analyst ratings and price targets for every stock page, from Yahoo Finance
// (upgradeDowngradeHistory, recommendationTrend, financialData).
//
//   node scripts/fetch-analysts.mjs [dir ...]
//
// Writes <dir>/analysts.json with
//   actions    every rating or target action in the last 12 months, newest first:
//              [date, firm, rating now, rating before, action, target now, target before, target action, "h" if hand-added]
//              action: up / down / init / main (maintains rating) / reit (reiterates)
//   consensus  mean / median / high / low target, number of analysts, mean rating (1 = strong buy, 5 = sell)
//   trend      rating counts now and 1, 2, 3 months ago
// Run by .github/workflows/analysts.yml, which commits the files. A failed stock keeps its old file.
import { writeFileSync, appendFileSync, existsSync, readFileSync } from "node:fs";

const STOCKS = [
  ["arm", "ARM"], ["tesla", "TSLA"], ["sndk", "SNDK"], ["spcx", "SPCX"], ["mu", "MU"], ["lite", "LITE"], ["cohr", "COHR"], ["googl", "GOOGL"], ["meta", "META"], ["skhy", "SKHY"], ["tsm", "TSM"], ["avgo", "AVGO"], ["pltr", "PLTR"], ["mrvl", "MRVL"], ["rok", "ROK"], ["be", "BE"], ["crwd", "CRWD"], ["ant", "ANT"], ["zs", "ZS"], ["brk", "BRK-B"],
];
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const DAYS = 366;
const summary = (s) => { if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + "\n"); };
const raw = (x) => (x && typeof x === "object" ? x.raw : x) ?? null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function session() {
  const r = await fetch("https://fc.yahoo.com", { headers: { "User-Agent": UA }, redirect: "manual", signal: AbortSignal.timeout(15000) });
  const cookie = (r.headers.getSetCookie?.() || []).map((c) => c.split(";")[0]).join("; ");
  const crumb = await (await fetch("https://query2.finance.yahoo.com/v1/test/getcrumb", { headers: { "User-Agent": UA, Cookie: cookie }, signal: AbortSignal.timeout(15000) })).text();
  if (!cookie || !crumb || crumb.includes("<")) throw new Error("no Yahoo session");
  return { cookie, crumb };
}

async function fetchOne(S, tick) {
  const u = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(tick)}?modules=upgradeDowngradeHistory,recommendationTrend,financialData,insiderTransactions,netSharePurchaseActivity&crumb=${encodeURIComponent(S.crumb)}`;
  let err;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(u, { headers: { "User-Agent": UA, Cookie: S.cookie }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      const res = j.quoteSummary?.result?.[0];
      if (!res) throw new Error(j.quoteSummary?.error?.description || "no result");
      return res;
    } catch (e) { err = e; await sleep(1500 * (i + 1)); }
  }
  throw err;
}

const tidyFirm = (f) => String(f || "").replace(/\s+/g, " ").trim();
const tidyGrade = (g) => String(g || "").replace(/\s+/g, " ").trim();

function build(tick, res) {
  const cut = Date.now() / 1000 - DAYS * 86400;
  const all = res.upgradeDowngradeHistory?.history || [];
  const newest = all.reduce((m, h) => Math.max(m, h.epochGradeDate || 0), 0);
  const hist = all.filter((h) => h.epochGradeDate >= cut);
  const seen = new Set();
  const actions = [];
  for (const h of hist.sort((a, b) => b.epochGradeDate - a.epochGradeDate)) {
    const date = new Date(h.epochGradeDate * 1000).toISOString().slice(0, 10);
    const firm = tidyFirm(h.firm);
    const key = date + firm + h.toGrade + h.currentPriceTarget;
    if (seen.has(key)) continue; // Yahoo sometimes lists the same note twice
    seen.add(key);
    actions.push([date, firm, tidyGrade(h.toGrade), tidyGrade(h.fromGrade), h.action || "", h.currentPriceTarget || null, h.priorPriceTarget || null, h.priceTargetAction || ""]);
  }
  const f = res.financialData || {};
  const trend = (res.recommendationTrend?.trend || []).map((t) => [t.period, t.strongBuy, t.buy, t.hold, t.sell, t.strongSell]);
  return {
    symbol: tick, updated: new Date().toISOString(), source: "Yahoo Finance",
    consensus: {
      mean: raw(f.targetMeanPrice), median: raw(f.targetMedianPrice), high: raw(f.targetHighPrice), low: raw(f.targetLowPrice),
      n: raw(f.numberOfAnalystOpinions), rating: raw(f.recommendationMean), key: f.recommendationKey || null, price: raw(f.currentPrice),
    },
    trend, // [period, strong buy, buy, hold, sell, strong sell]
    // date of the newest firm-level action Yahoo has; set when that feed has gone quiet for 4 months
    feed_last: newest && newest < Date.now() / 1000 - 120 * 86400 ? new Date(newest * 1000).toISOString().slice(0, 10) : null,
    actions,
  };
}

// Insider trades (Form 4 filings as summarised by Yahoo): every transaction in the last 2 years,
// classified as buy / sell / other (awards, gifts, option exercises), plus the 6-month net summary.
function insiders(tick, res) {
  const cutoff = Date.now() / 1000 - 730 * 86400;
  const tx = (res.insiderTransactions?.transactions || []).map((x) => {
    const text = x.transactionText || "", d = raw(x.startDate);
    const kind = /\bsale\b|sold|sell/i.test(text) ? "sell" : /purchase|bought|\bbuy\b/i.test(text) ? "buy" : "other";
    return {
      date: d ? new Date(d * 1000).toISOString().slice(0, 10) : null, name: x.filerName || "", role: x.filerRelation || "",
      text, kind, shares: raw(x.shares), value: raw(x.value), own: x.ownership || "",
    };
  }).filter((x) => x.date && Date.parse(x.date) / 1000 >= cutoff).sort((a, b) => b.date.localeCompare(a.date));
  const n = res.netSharePurchaseActivity || {};
  return {
    symbol: tick, updated: new Date().toISOString(), source: "Yahoo Finance (SEC Form 4)",
    net6m: { period: n.period || "6m", buyN: raw(n.buyInfoCount), buySh: raw(n.buyInfoShares), sellN: raw(n.sellInfoCount), sellSh: raw(n.sellInfoShares),
      netSh: raw(n.netInfoShares), heldSh: raw(n.totalInsiderShares), netPct: raw(n.netPercentInsiderShares) },
    tx,
  };
}

// Yahoo's servers alternate between an older and a newer copy of the rating history, so a run can return
// fewer actions than the last one. Keep every Yahoo action already on file that this response leaves out.
// Hand-added rows carry "h" in column 9 and are rebuilt from analysts-extra.json instead.
function keepSeen(dir, out) {
  let prev; try { prev = JSON.parse(readFileSync(`${dir}/analysts.json`, "utf8")).actions || []; } catch { return 0; }
  const cut = Date.now() - DAYS * 864e5, key = (x) => x[0] + x[1].toLowerCase(), have = new Set(out.actions.map(key));
  const add = prev.filter((x) => x[8] !== "h" && Date.parse(x[0]) >= cut && !have.has(key(x)));
  if (!add.length) return 0;
  out.actions = out.actions.concat(add).sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0));
  return add.length;
}

// Hand-added actions (<dir>/analysts-extra.json) for notes Yahoo's feed has not picked up.
// An extra row is dropped once Yahoo carries the same firm within 3 days of it, so the file can be left in place.
function mergeExtra(dir, out) {
  const f = `${dir}/analysts-extra.json`;
  if (!existsSync(f)) return 0;
  let extra; try { extra = JSON.parse(readFileSync(f, "utf8")).actions || []; } catch { return 0; }
  const cut = Date.now() - DAYS * 864e5, near = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) <= 3 * 864e5;
  const add = extra.filter((x) => Date.parse(x[0]) >= cut && !out.actions.some((y) => y[1].toLowerCase() === x[1].toLowerCase() && near(y[0], x[0])));
  if (!add.length) return 0;
  out.actions = out.actions.concat(add.map((x) => [...x.slice(0, 8), "h"])).sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0));
  out.feed_last = null;
  out.source = "Yahoo Finance, plus hand-added notes";
  return add.length;
}

const pick = process.argv.slice(2);
const list = STOCKS.filter(([d, t]) => !pick.length || pick.includes(d) || pick.includes(t));
let S;
try { S = await session(); } catch (e) { console.log("Yahoo session failed:", e.message); process.exit(0); }
summary("### Analysts");
const brief = [];
let feedNewest = ""; // newest rating action Yahoo itself has, across all stocks (hand-added rows excluded)
for (const [dir, tick] of list) {
  try {
    const res = await fetchOne(S, tick);
    const out = build(tick, res);
    if (out.actions[0]?.[0] > feedNewest) feedNewest = out.actions[0][0];
    const kept = keepSeen(dir, out), added = mergeExtra(dir, out);
    writeFileSync(`${dir}/analysts.json`, JSON.stringify(out) + "\n");
    try { writeFileSync(`${dir}/insiders.json`, JSON.stringify(insiders(tick, res)) + "\n"); } catch (e) { console.log(`${tick}: insiders skipped (${e.message})`); }
    const msg = `${out.actions.length} actions${added ? ` (${added} hand-added)` : ""}${kept ? ` (${kept} kept from earlier runs)` : ""}, ${out.consensus.n ?? 0} analysts`;
    console.log(`${tick}: ${msg}`); summary(`- ${tick}: ${msg}`); brief.push(`${tick} ${out.actions.length}/${out.consensus.n ?? 0}`);
  } catch (e) {
    console.log(`${tick}: skipped (${e.message})`); summary(`- ${tick}: skipped (${e.message})`); brief.push(`${tick} skipped`);
  }
  await sleep(400);
}
if (process.env.GITHUB_ACTIONS) console.log(`::notice title=Analysts::${brief.join(" · ")}`);
// The job can succeed while Yahoo's firm-level feed stands still (it did from 10 Dec 2026), so say so out loud.
const feedAge = feedNewest ? Math.floor((Date.now() - Date.parse(feedNewest)) / 864e5) : null;
const feedMsg = feedNewest ? `Yahoo's newest rating action is ${feedNewest} (${feedAge} days old)` : "Yahoo returned no rating actions";
console.log(feedMsg); summary(`\n${feedMsg}`);
if (process.env.GITHUB_ACTIONS && !pick.length && (feedAge == null || feedAge > 4)) console.log(`::warning title=Analyst feed is stale::${feedMsg}. Add missing actions to <dir>/analysts-extra.json.`);
