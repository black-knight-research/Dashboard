// Option data for every stock page. Chains come from scripts/options-source.mjs (Nasdaq or Yahoo delayed quotes; IV and delta worked out there).
//
//   node scripts/fetch-options.mjs chain [dir ...]
//     Nearest 6 expiries plus the monthlies out to ~13 months (18 at most), strikes from 60% to 160% of the share price.
//     Writes <dir>/data/options.json. Run by the deploy workflow on every price refresh (no commit). Deploys run every few
//     minutes, so the copy already on the live site is reused for 30 minutes (until the next session when the market is shut)
//     and also when the source fails.
//
//   node scripts/fetch-options.mjs iv [dir ...]
//     Daily 30-day implied volatility, merged into <dir>/vol.json, which is committed so the history keeps growing:
//       aq   = 30-day IV (mean of calls and puts) from alphaquery, which serves the last ~3 months
//       calc = our own 30-day IV from the option chain, one reading per trading day from Jan 2027
//       cboe = Cboe's 30-day IV index, recorded until 18 Nov 2026
//     Run once a day after the close by .github/workflows/vol.yml.
//
// Failures for one stock never stop the others, and existing files are left alone on failure.
import { writeFileSync, readFileSync, existsSync, appendFileSync } from "node:fs";
import { optionChain, nyTime } from "./options-source.mjs";

const STOCKS = [
  ["arm", "ARM"], ["tesla", "TSLA"], ["sndk", "SNDK"], ["spcx", "SPCX"], ["mu", "MU"], ["lite", "LITE"], ["cohr", "COHR"], ["googl", "GOOGL"], ["meta", "META"], ["skhy", "SKHY"], ["tsm", "TSM"], ["avgo", "AVGO"], ["pltr", "PLTR"], ["mrvl", "MRVL"], ["rok", "ROK"], ["be", "BE"], ["crwd", "CRWD"], ["ant", "ANT"], ["zs", "ZS"], ["brk", "BRK-B"],
];
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const MAX_EXP = 18, MAX_DAYS = 400, LO = 0.6, HI = 1.6;
const summary = (s) => { if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + "\n"); };
const r4 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 1e4) / 1e4);
const r1 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 10) / 10);
const r2 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 100) / 100);

const LIVE = "https://black-knight-research.github.io/Dashboard/equity/";
const sleep = (ms) => new Promise((s) => setTimeout(s, ms));
// last daily close already fetched by this deploy, for replies that carry no share price
function lastClose(dir) { try { const h = JSON.parse(readFileSync(`${dir}/data/history.json`, "utf8")); return h.c?.length ? { px: h.c.at(-1), date: h.d.at(-1) } : null; } catch (e) { return null; } }
async function published(dir) { try { const r = await fetch(`${LIVE}${dir}/data/options.json?t=${Date.now()}`, { signal: AbortSignal.timeout(15000) }); const j = r.ok ? await r.json() : null; return j?.v === 2 && j.expiries?.length ? j : null; } catch (e) { return null; } }
function fresh(j) {
  const now = Date.now(), at = Date.parse(j.fetched), ny = (t) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(t);
  const day = ny(now), wd = new Date(day + "T12:00:00Z").getUTCDay(), open = wd > 0 && wd < 6 && now >= nyTime(day, "09:30") && now < nyTime(day, "16:30");
  if (open) return now - at < 30 * 6e4;
  let t = now, c; do { const d = ny(t); c = nyTime(d, "16:30"); const w = new Date(d + "T12:00:00Z").getUTCDay(); if (w > 0 && w < 6 && c <= now) break; t -= 864e5; } while (true);
  return at >= c; // fetched after the latest close
}

// move in our own 30-day IV since the previous trading day recorded in vol.json
function change(dir, d) { try { const p = (JSON.parse(readFileSync(`${dir}/vol.json`, "utf8")).calc || []).filter((x) => x[0] < d.last_trade_time.slice(0, 10)).at(-1); return p && d.iv30 && Date.parse(d.last_trade_time.slice(0, 10)) - Date.parse(p[0]) < 5 * 864e5 ? r1(d.iv30 - p[1]) : null; } catch (e) { return null; } }

async function chain(dir, tick) {
  const old = process.env.OPT_FORCE ? null : await published(dir);
  const keep = (why) => { writeFileSync(`${dir}/data/options.json`, JSON.stringify(old)); return `${why} (${old.asof})`; };
  if (old && fresh(old)) return keep("live copy still fresh");
  let d;
  try { d = await optionChain(tick, lastClose(dir)); } catch (e) { if (old && Date.now() - Date.parse(old.fetched) < 5 * 864e5) return keep(`${e.message}: kept the last copy`); throw e; } finally { await sleep(400); }
  const spot = d.current_price;
  const today = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" }));
  today.setHours(0, 0, 0, 0);
  const by = new Map();
  for (const o of d.options) {
    const m = /^([A-Z.]+?)(\d{6})([CP])(\d{8})$/.exec(o.option || "");
    if (!m) continue;
    const exp = `20${m[2].slice(0, 2)}-${m[2].slice(2, 4)}-${m[2].slice(4, 6)}`;
    const days = (new Date(exp + "T00:00:00") - today) / 864e5;
    if (days < 0 || days > MAX_DAYS) continue;
    const k = +m[4] / 1000;
    if (k < spot * LO || k > spot * HI) continue;
    if (!by.has(exp)) by.set(exp, new Map());
    const row = by.get(exp).get(k) || { k };
    row[m[3]] = [r2(o.bid), r2(o.ask), r2(o.last_trade_price), o.volume || 0, o.open_interest || 0, r1(o.iv), r4(o.delta)];
    by.get(exp).set(k, row);
  }
  // nearest 6 expiries (dailies and weeklies), then the monthly (3rd Friday) ones further out
  const isMonthly = (e) => { const x = new Date(e + "T12:00:00Z"); return x.getUTCDay() === 5 && x.getUTCDate() >= 15 && x.getUTCDate() <= 21; };
  const all = [...by.keys()].sort();
  const exps = [...new Set([...all.slice(0, 6), ...all.filter(isMonthly)])].sort().slice(0, MAX_EXP);
  const E = [null, null, null, 0, 0, null, null];
  const out = {
    v: 2, symbol: tick, spot: r2(spot), asof: d.last_trade_time, trade_date: d.last_trade_time.slice(0, 10), fetched: new Date().toISOString(),
    iv30: r1(d.iv30), iv30_change: change(dir, d), source: `${d.source} delayed quotes`,
    // rows: [strike, call: bid, ask, last, volume, OI, IV %, delta, put: same 7]
    expiries: exps.map((e) => ({ d: e, rows: [...by.get(e).values()].sort((a, b) => a.k - b.k).map((r) => [r.k, ...(r.C || E), ...(r.P || E)]) })),
  };
  if (!out.expiries.length) throw new Error("no listed expiries in range");
  writeFileSync(`${dir}/data/options.json`, JSON.stringify(out));
  return `${out.expiries.length} expiries, ${out.expiries.reduce((s, e) => s + e.rows.length, 0)} strikes, IV30 ${out.iv30}`;
}

async function iv(dir, tick) {
  const f = `${dir}/vol.json`;
  let V = { symbol: tick, aq: [], cboe: [], calc: [] };
  try { if (existsSync(f)) V = { ...V, ...JSON.parse(readFileSync(f, "utf8")) }; } catch (e) {}
  const merge = (arr, pts) => {
    const m = new Map(arr);
    for (const [k, v] of pts) if (v != null && isFinite(v) && v > 0) m.set(k, Math.round(v * 100) / 100);
    return [...m].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  };
  const notes = [];
  try {
    const r = await fetch(`https://www.alphaquery.com/data/option-statistic-chart?ticker=${encodeURIComponent(tick)}&perType=30-Day&identifier=iv-mean`,
      { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(30000) });
    const a = r.ok ? await r.json() : [];
    const pts = (Array.isArray(a) ? a : []).map((p) => [String(p.x).slice(0, 10), p.value * 100]);
    V.aq = merge(V.aq, pts);
    notes.push(`aq ${pts.length}`);
  } catch (e) { notes.push("aq failed: " + e.message); }
  try {
    const d = await optionChain(tick, lastClose(dir)); await sleep(400);
    if (d.iv30) V.calc = merge(V.calc, [[d.last_trade_time.slice(0, 10), d.iv30]]);
    notes.push(`calc ${d.iv30 ? d.iv30.toFixed(1) : "n/a"}`);
  } catch (e) { notes.push("calc failed: " + e.message); }
  V.updated = new Date().toISOString().slice(0, 10);
  if (V.aq.length || V.cboe.length || V.calc.length) writeFileSync(f, JSON.stringify(V) + "\n");
  return notes.join(", ");
}

const [mode, ...pick] = process.argv.slice(2);
if (!["chain", "iv"].includes(mode)) { console.error("usage: fetch-options.mjs chain|iv [dir ...]"); process.exit(2); }
const list = STOCKS.filter(([d, t]) => !pick.length || pick.includes(d) || pick.includes(t));
summary(`### Options: ${mode}`);
const brief = [];
for (const [dir, tick] of list) {
  try {
    const msg = await (mode === "chain" ? chain(dir, tick) : iv(dir, tick));
    console.log(`${tick}: ${msg}`); summary(`- ${tick}: ${msg}`); brief.push(`${tick} ${msg.split(",")[0]}`);
  } catch (e) {
    console.log(`${tick}: skipped (${e.message})`); summary(`- ${tick}: skipped (${e.message})`); brief.push(`${tick} skipped`);
  }
}
if (process.env.GITHUB_ACTIONS) console.log(`::notice title=Options ${mode}::${brief.join(" · ")}`);
