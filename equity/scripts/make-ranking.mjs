// Rebuilds the quant ranking on equity/index.html from the latest prices.
// Reads data/rank-base.json (fundamentals + notes, edited by hand or by the daily research run),
// <dir>/data/history.json + quote.json (written by fetch-quote.mjs in the same deploy),
// <dir>/analysts.json (consensus target and rating) and data/vix/quote.json, and writes data/ranking.json.
//
// Factors, each scored 0–100 by rank within the group (ties share a score), weights as on the page:
//   trend    30%  price vs 50- and 200-day averages, MACD histogram (vs price), distance from the 52-week high
//   quality  25%  from rank-base.json (operating margin, ROE, FCF yield; changes after earnings)
//   value    20%  forward P/E (forward EPS held, P/E moved with price) and P/E relative to revenue growth
//   growth   15%  from rank-base.json (revenue and earnings growth; changes after earnings)
//   analyst  10%  upside to the mean analyst target and the consensus rating
// If a stock has no price file, its last base values are kept so the page never loses a row.
// Usage: node scripts/make-ranking.mjs
import { readFileSync, writeFileSync, existsSync, appendFileSync } from "node:fs";

const W = { trend: 0.3, quality: 0.25, value: 0.2, growth: 0.15, analyst: 0.1 };
const read = (p) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; } };
const summary = (s) => { if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + "\n"); };
const ok = (x) => x != null && isFinite(x);
const mean = (a) => { const v = a.filter(ok); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const sma = (c, n) => (c.length >= n ? mean(c.slice(-n)) : null);

function ema(arr, n) {
  if (arr.length < n) return [];
  const a = 2 / (n + 1), out = new Array(n - 1).fill(null);
  let e = mean(arr.slice(0, n)); out.push(e);
  for (let i = n; i < arr.length; i++) { e = a * arr[i] + (1 - a) * e; out.push(e); }
  return out;
}
function macdHist(c) {
  if (c.length < 35) return null;
  const e12 = ema(c, 12), e26 = ema(c, 26);
  const m = c.map((_, i) => (e12[i] != null && e26[i] != null ? e12[i] - e26[i] : null)).filter((x) => x != null);
  const s = ema(m, 9);
  return m.at(-1) - s.at(-1);
}
function rsi(c, n = 14) {
  if (c.length <= n) return null;
  let g = 0, l = 0;
  for (let i = 1; i <= n; i++) { const d = c[i] - c[i - 1]; if (d > 0) g += d; else l -= d; }
  g /= n; l /= n;
  for (let i = n + 1; i < c.length; i++) { const d = c[i] - c[i - 1]; g = (g * (n - 1) + Math.max(d, 0)) / n; l = (l * (n - 1) + Math.max(-d, 0)) / n; }
  return l === 0 ? 100 : 100 - 100 / (1 + g / l);
}
// percentile score among the stocks that have a value; higher input = higher score
function pscore(rows, get) {
  const v = rows.map(get), have = v.filter(ok).sort((a, b) => a - b), n = have.length, out = new Map();
  rows.forEach((r, i) => {
    if (!ok(v[i])) return;
    if (n === 1) { out.set(r.sym, 50); return; }
    const lo = have.indexOf(v[i]), hi = have.lastIndexOf(v[i]);
    out.set(r.sym, (100 * (lo + hi) / 2) / (n - 1));
  });
  return out;
}

const base = read("data/rank-base.json");
if (!base?.stocks?.length) { console.log("no rank-base.json"); process.exit(0); }

let asof = null, live = 0;
// k = trading days back: 0 = latest quote, 1 = previous close, 5 = a week ago (fundamentals held, price-based factors recomputed)
function build(k) {
const rows = base.stocks.map((b) => {
  const h = read(`${b.dir}/data/history.json`), q = k ? null : read(`${b.dir}/data/quote.json`), an = read(`${b.dir}/analysts.json`);
  const r = { sym: b.sym, name: b.name, dir: b.dir, revg: b.revg, om: b.om, earn: b.earn, note: b.note, quality: b.quality, growth: b.growth,
    price: b.px0, chg: b.chg0 ?? null, dd: b.dd0 ?? null, vs50: null, vs200: null, rsi: b.rsi0 ?? null, _trend0: b.trend0, s50: null, s200: null, macd: null, stale: true };
  const n = Array.isArray(h?.c) ? h.c.length - k : 0;
  const c = n > 0 ? h.c.slice(0, n).filter(ok) : [];
  if (c.length >= 2) {
    if (!k) live++; r.stale = false;
    const hi = (Array.isArray(h.h) && h.h.length === h.c.length ? h.h : h.c).slice(0, n);
    r.price = ok(q?.price) ? q.price : c.at(-1);
    const prev = ok(q?.prevClose) ? q.prevClose : c.at(-2);
    r.chg = prev ? (r.price / prev - 1) * 100 : null;
    const hi52 = Math.max(...hi.slice(-252).filter(ok), r.price);
    r.dd = r.price / hi52 - 1;
    r.s50 = sma(c, 50); r.s200 = sma(c, 200);
    r.vs50 = r.s50 ? r.price / r.s50 - 1 : null;
    r.vs200 = r.s200 ? r.price / r.s200 - 1 : null;
    r.rsi = c.length > 30 ? rsi(c) : b.rsi0 ?? null; // a new listing keeps the research value until it has enough sessions
    const mh = macdHist(c); r.macd = ok(mh) ? mh / r.price : null;
    const d = q?.date || h.d?.[n - 1]; r._date = d; if (!k && d && (!asof || d > asof)) asof = d;
  } else if (k) r.stale = true;
  r.fpe = ok(b.fpe0) && ok(b.px0) && b.px0 ? b.fpe0 * r.price / b.px0 : b.fpe0;
  r.mcap = ok(b.mcap0) && b.px0 ? b.mcap0 * r.price / b.px0 : b.mcap0;
  const tgt = an?.consensus?.mean;
  r.up = ok(tgt) && r.price ? tgt / r.price - 1 : b.up0;
  r.rating = ok(an?.consensus?.rating) ? an.consensus.rating : null; // 1 = strong buy … 5 = sell
  r._value0 = b.value0;
  return r;
});

// trend: mean of available component scores
const tc = [pscore(rows, (r) => r.vs50), pscore(rows, (r) => r.vs200), pscore(rows, (r) => r.macd), pscore(rows, (r) => (r.stale ? null : r.dd))];
// value: cheaper forward P/E, and P/E per point of revenue growth (no growth = worst)
const pe = pscore(rows, (r) => (ok(r.fpe) && r.fpe > 0 ? -r.fpe : null));
const peg = pscore(rows, (r) => (ok(r.fpe) && r.fpe > 0 ? (r.revg > 0 ? -r.fpe / (r.revg * 100) : -1e9) : null));
const au = pscore(rows, (r) => r.up), ar = pscore(rows, (r) => (ok(r.rating) ? -r.rating : null));

rows.forEach((r) => {
  const t = r.stale && r._trend0 != null ? r._trend0 : mean(tc.map((m) => m.get(r.sym)));
  const v = mean([pe.get(r.sym), peg.get(r.sym)]);
  const a = mean([au.get(r.sym), ar.get(r.sym)]);
  r.f = { trend: Math.round(t ?? 50), quality: r.quality, value: Math.round(v ?? r._value0 ?? 50), growth: r.growth, analyst: Math.round(a ?? 50) };
  r.fund = Math.round((r.f.quality + r.f.value + r.f.growth) / 3);
  r.score = Math.round(Object.entries(W).reduce((s, [k, w]) => s + w * r.f[k], 0));
});
rows.sort((a, b) => b.score - a.score || b.fund - a.fund);
rows.forEach((r, i) => { r.rank = i + 1; delete r.quality; delete r.growth; delete r._value0; delete r._trend0; delete r.rating; delete r.macd; });
return rows;
}
const rows = build(0);
// earlier positions for the scatter's hover and animation
const back = { d1: build(1), w1: build(5) };
rows.forEach((r) => {
  r.prev = {};
  for (const [key, rs] of Object.entries(back)) {
    const p = rs.find((x) => x.sym === r.sym);
    if (p && !p.stale && p._date) r.prev[key] = { date: p._date, rank: p.rank, score: p.score, fund: p.fund, trend: p.f.trend };
  }
});
rows.forEach((r) => delete r._date);

const vix = read("data/vix/quote.json");
const r4 = (x) => (ok(x) ? Math.round(x * 1e4) / 1e4 : x);
const out = {
  updated: new Date().toISOString(), asof, live, notesAsof: base.asof,
  vix: ok(vix?.price) ? { v: vix.price, chg: ok(vix.prevClose) ? +(vix.price - vix.prevClose).toFixed(2) : null, date: vix.date } : null,
  rows: rows.map((r) => ({ ...r, chg: ok(r.chg) ? +r.chg.toFixed(2) : null, dd: r4(r.dd), vs50: r4(r.vs50), vs200: r4(r.vs200), up: r4(r.up),
    rsi: ok(r.rsi) ? +r.rsi.toFixed(2) : null, s50: ok(r.s50) ? +r.s50.toFixed(2) : null, s200: ok(r.s200) ? +r.s200.toFixed(2) : null,
    fpe: ok(r.fpe) ? +r.fpe.toFixed(2) : null, mcap: ok(r.mcap) ? Math.round(r.mcap) : null })),
};
if (!live) { console.log("No price files found; ranking not rewritten."); process.exit(0); }
writeFileSync("data/ranking.json", JSON.stringify(out));
const line = `Ranking: ${live}/${rows.length} stocks priced, as of ${asof}. Top 5: ${rows.slice(0, 5).map((r) => `${r.sym} ${r.score}`).join(", ")}`;
console.log(line); summary(line);
