// Scans the China, Korea, Indonesia and Taiwan tabs for range trades, with the same rules as the other tabs
// (equity/scripts/range-core.mjs; both directions, no percentage minimum, as in fx/scripts/make-range.mjs).
// Yields, swap rates and spreads only have reliable closes, so they are scanned the way us-rates/scripts/range-rates.mjs
// does it: a turn is a close beyond the previous two closes, the average daily range is taken as twice the average
// close-to-close move, and entries and exits are at closes. CGB futures have real highs and lows and use the full rules.
// Runs inside every deploy; writes <tab>/data/range.json (not committed). Theme/range.js draws them.
// Usage, from the repo root: node scripts/range-asia.mjs [--backtest]   (--backtest also rewrites <tab>/data/range-backtest.json)
import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { atr14, scan } from "../equity/scripts/range-core.mjs";
import { P, clean, flip, history } from "../fx/scripts/make-range.mjs";
const ROOT = new URL("../", import.meta.url).pathname, read = (f) => { try { return JSON.parse(readFileSync(ROOT + f, "utf8")); } catch { return null; } };
const MINW = 5, GAP = 15; // bp; calendar days (longer than Lunar New Year and Golden Week)
const BT = process.argv.includes("--backtest"), sig = (x) => (x == null ? null : +x.toFixed(4)), med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
// all four markets have closed and published by 18:30 Singapore time
const sg = new Date(Date.now() + 8 * 3600e3).toISOString(), today = sg.slice(0, 10), done = sg.slice(11, 16) >= "18:30";
const YLD = ["Sell", "Buy"], IRS = ["Pay", "Receive"], CRV = ["Steepener", "Flattener"], SPR = ["Widener", "Tightener"]; // [off the floor, off the ceiling]

const col = (h, i) => ({ d: h.d, c: h.v.map((r) => r[i]) });
const minus = (a, b) => { const m = new Map(b.d.map((d, i) => [d, b.c[i]])), d = [], c = []; a.d.forEach((x, i) => { const v = m.get(x); if (v != null && a.c[i] != null) { d.push(x); c.push((a.c[i] - v) * 100); } }); return { d, c }; };
const TABS = {
  china() {
    const C = read("china/data/curves.json"), F = read("china/data/futlive.json"), k = (c, t) => col(C.curves[c].hist, C.key.indexOf(t)), L = [];
    for (const t of [1, 2, 3, 5, 7, 10, 30, 50]) L.push({ sym: `CGB ${t}Y`, what: "Government bond yield", u: "y", v: YLD, s: k("cgb", t) });
    for (const t of [3, 5, 10]) L.push({ sym: `CDB ${t}Y`, what: "China Development Bank bond yield", u: "y", v: YLD, s: k("cdb", t) });
    L.push({ sym: "NCD AAA 1Y", what: "Bank certificate of deposit yield", u: "y", v: YLD, s: k("ncd", 1) });
    for (const [a, b] of [[2, 10], [5, 10], [10, 30]]) L.push({ sym: `CGB ${a}s${b}s`, what: `${b}Y minus ${a}Y government yield`, u: "bp", v: CRV, s: minus(k("cgb", b), k("cgb", a)) });
    for (const t of [5, 10]) L.push({ sym: `CDB − CGB ${t}Y`, what: "Policy bank yield minus government yield", u: "bp", v: SPR, s: minus(k("cdb", t), k("cgb", t)) });
    for (const q of Object.values(F?.c || {}).flat()) if (q.bars?.d.length) L.push({ sym: q.code, what: "CGB future, daily candles", u: "px", v: ["Buy", "Sell"], bars: q.bars });
    return { L, cost: 1, note: "CGB and policy bank yields are ChinaBond (CCDC) closing curves. CGB futures are checked contract by contract, with their real highs and lows, once a contract has traded for 121 days; they are not in the back-test because each contract's history is too short. A future and the yield it tracks are the same bet." };
  },
  korea() {
    const C = read("korea/data/curves.json"), k = (c, t) => col(C.curves[c].hist, C.key.indexOf(t)), L = [];
    for (const t of [1, 2, 3, 5, 10, 20, 30, 50]) L.push({ sym: `KTB ${t}Y`, what: "Government bond yield", u: "y", v: YLD, s: k("ktb", t) });
    for (const t of [1, 2]) L.push({ sym: `MSB ${t}Y`, what: "Monetary stabilization bond yield", u: "y", v: YLD, s: k("msb", t) });
    for (const [a, b] of [[3, 10], [10, 30]]) L.push({ sym: `KTB ${a}s${b}s`, what: `${b}Y minus ${a}Y government yield`, u: "bp", v: CRV, s: minus(k("ktb", b), k("ktb", a)) });
    L.push({ sym: "AA− minus KTB 3Y", what: "Corporate bond yield minus government yield", u: "bp", v: SPR, s: minus(k("aa", 3), k("ktb", 3)) });
    return { L, cost: 1, note: "Yields are KOFIA final closes from the Bank of Korea. KTB futures are not checked yet because the page holds only a few weeks of their prices; the KTB yields stand in for them." };
  },
  indonesia() {
    const C = read("indonesia/data/curves.json"), k = (t) => col(C.curves.bm.hist, C.key.indexOf(t)), L = [];
    for (const t of [5, 10, 15]) L.push({ sym: `INDOGB ${t}Y`, what: "Benchmark government bond yield", u: "y", v: YLD, s: k(t) });
    L.push({ sym: "INDOGB 5s10s", what: "10Y minus 5Y government yield", u: "bp", v: CRV, s: minus(k(10), k(5)) });
    return { L, cost: 3, skip: [["1Y and 3Y", "the feed has stray prices"], ["20Y and 30Y", "the feed often goes days without a new price"]], note: "Yields are benchmark closes from Refinitiv. Trading is thinner than in the other three markets, so cost is set at 3bp and some daily closes are stale." };
  },
  taiwan() {
    const C = read("taiwan/data/irs.json"), k = (t) => ({ d: C.d, c: C.eod[t + "Y"] }), L = [];
    for (const t of [1, 2, 3, 5, 7, 10, 15]) L.push({ sym: `TWD IRS ${t}Y`, what: "Interest rate swap rate", u: "y", v: IRS, s: k(t) });
    for (const [a, b] of [[1, 5], [2, 10], [5, 10]]) L.push({ sym: `IRS ${a}s${b}s`, what: `${b}Y minus ${a}Y swap rate`, u: "bp", v: CRV, s: minus(k(b), k(a)) });
    return { L, cost: 1, skip: [["swaps under 1Y", "they follow the fixing and rarely move"]], note: "Swap rates are TAIFEX end-of-day closes. Receive gains when rates fall; pay gains when they rise. USD/TWD is checked in the FX tab's scanner." };
  },
};
// one-day spikes that reverse the next day are bad prints; so is a last print far from the one before it
function tidy({ d, c }, x) {
  let k = d.map((_, i) => i).filter((i) => c[i] != null && !/-(12-25|01-01)$/.test(d[i]) && (d[i] < today || (d[i] === today && done)));
  const q = x.u === "y" ? 100 : 1, mv = med(k.slice(1).map((i, n) => Math.abs(c[i] - c[k[n]]) * q)), big = Math.max(10, 8 * mv);
  k = k.filter((i, n) => { const p = k[n - 1], r = k[n + 1]; if (p == null || r == null) return true; const a = (c[i] - c[p]) * q, b = (c[i] - c[r]) * q; return !(a * b > 0 && Math.min(Math.abs(a), Math.abs(b)) > big); });
  let bad = false; if (k.length > 1 && Math.abs(c[k.at(-1)] - c[k.at(-2)]) * q > Math.max(30, 2 * big)) { k.pop(); bad = true; }
  let s = 0; for (let n = 1; n < k.length; n++) if (Date.parse(d[k[n]]) - Date.parse(d[k[n - 1]]) > GAP * 864e5) s = n;
  k = k.slice(s); return { d: k.map((i) => d[i]), c: k.map((i) => c[i]), bad };
}
const ohlc = ({ d, c }) => ({ d, c, o: c.map((v, i) => c[i - 1] ?? v), h: c.map((v, i) => Math.max(v, c[i - 1] ?? v)), l: c.map((v, i) => Math.min(v, c[i - 1] ?? v)) });
function trades(m, atr, look, q, cost) {
  const out = [], n = m.d.length; let t = P.W;
  while (t < n - 1) {
    const r = look(m, atr, t), i = t + 1, en = m.c[i];
    if (!r?.signal || en <= r.stop || en >= r.target) { t++; continue; }
    let xi = null, why; for (let j = i + 1; j < Math.min(n, i + P.hold); j++) { if (m.c[j] <= r.stop) { xi = j; why = "stop"; break; } if (m.c[j] >= r.target) { xi = j; why = "target"; break; } }
    if (xi == null) { xi = Math.min(n - 1, i + P.hold - 1); why = i + P.hold - 1 > n - 1 ? "open" : "time"; }
    out.push({ sig: m.d[t], ent: m.d[i], en, out: m.d[xi], x: m.c[xi], why, S: r.S, R: r.R, stop: r.stop, target: r.target, ret: (m.c[xi] - en) * q - cost }); t = xi + 1;
  }
  return out;
}
const st = (a) => { const n = a.length, av = (b) => (b.length ? +(b.reduce((s, t) => s + t.ret, 0) / b.length).toFixed(2) : 0); return n ? { n, days: new Set(a.map((t) => t.sig)).size, win: +(a.filter((t) => t.ret > 0).length / n).toFixed(4), stop: +(a.filter((t) => t.why === "stop").length / n).toFixed(4), avg: av(a), avgWin: av(a.filter((t) => t.ret > 0)), avgLoss: av(a.filter((t) => t.ret <= 0)) } : { n: 0 }; };

function run(tab) {
  const { L, cost, note, skip = [] } = TABS[tab](), setups = [], watch = [], log = [], skipped = skip.map(([sym, why]) => ({ sym, why })), last = {}; let from = null;
  for (const x of L) {
    const fut = x.u === "px"; let b, bad = false;
    if (fut) { const k = x.bars.d.map((_, i) => i).filter((i) => x.bars.d[i] < today || (x.bars.d[i] === today && done)); b = clean(Object.fromEntries(["d", "o", "h", "l", "c"].map((f) => [f, k.map((i) => x.bars[f][i])]))); }
    else { const s = tidy(x.s, x); bad = s.bad; b = ohlc(s); }
    const n = b.d.length; if (n < P.W + 1) { skipped.push({ sym: x.sym, why: `only ${n} days of history` }); continue; }
    if (bad) skipped.push({ sym: `${x.sym} latest close`, why: "it looks like a bad price, so the day before is used" });
    last[x.sym] = b.d.at(-1); const q = x.u === "y" ? 100 : 1; if (!fut && (!from || b.d[P.W] < from)) from = b.d[P.W];
    const look = fut ? (m, a, t) => scan(m, a, t, P) : (m, a, t) => { const r = scan(m, a, t, P); if (r && (r.R - r.S) * q < MINW) r.setup = r.signal = false; return r; };
    const id = { sym: x.sym, what: x.what, u: x.u }, bars = (f, to) => { const i0 = Math.max(0, b.d.indexOf(f) - 122), i1 = Math.min(n, to + 1); return Object.fromEntries((fut ? ["d", "o", "h", "l", "c"] : ["d", "c"]).map((k) => [k, k === "d" ? b.d.slice(i0, i1) : b[k].slice(i0, i1).map(sig)])); };
    if (fut) for (const t of history(b, 1e-4)) { const up = t.side === "buy"; log.push({ ...id, edge: up ? "floor" : "ceiling", side: x.v[up ? 0 : 1], sig: t.sig, ent: t.ent, en: sig(t.en), out: t.out, x: sig(t.x), why: t.why, ret: +(t.ret * 100).toFixed(3), S: sig(t.S), R: sig(t.R), stop: sig(t.stop), target: sig(t.target), mk: () => bars(t.sig, b.d.indexOf(t.out) + 8) }); }
    for (const up of [true, false]) {
      const m = up ? b : flip(b), K = m.K, back = (v) => (up ? v : K - v), atr = atr14(m).map((a) => (a == null ? null : fut ? a : a * 2)), cm = m.c.at(-1), edge = up ? "floor" : "ceiling", side = x.v[up ? 0 : 1];
      const lev = (r) => ({ S: sig(up ? r.S : K - r.R), R: sig(up ? r.R : K - r.S), stop: sig(back(r.stop)), target: sig(back(r.target)) });
      if (!fut) for (const t of trades(m, atr, look, q, cost)) log.push({ ...id, edge, side, sig: t.sig, ent: t.ent, en: sig(back(t.en)), out: t.out, x: sig(back(t.x)), why: t.why, ret: +t.ret.toFixed(2), ...lev(t), mk: () => bars(t.sig, b.d.indexOf(t.out) + 8) });
      let hit = null; for (let age = 0; age < 3 && !hit; age++) { const r = look(m, atr, n - 1 - age); if (r?.signal) hit = { r, age }; }
      const pack = (r, age) => ({ ...id, edge, side, fired: b.d[n - 1 - age], age, close: sig(b.c.at(-1)), prev: sig(back(m.h.at(-1))), ...lev(r), rr: +((r.target - cm) / (cm - r.stop)).toFixed(2), pos: +(up ? (cm - r.S) / (r.R - r.S) : 1 - (cm - r.S) / (r.R - r.S)).toFixed(4), bars: bars(b.d[n - 1 - age], n) });
      if (hit) { // a day or two on, the trade still counts only while the price is inside the range
        const a = hit.age, lo = fut ? m.l : m.c, hi = fut ? m.h : m.c, dead = a > 0 && (Math.min(...lo.slice(n - a)) <= hit.r.stop || Math.max(...hi.slice(n - a)) >= hit.r.target), y = pack(hit.r, a); if (!dead && cm >= hit.r.S && y.rr >= 1) { setups.push(y); continue; } }
      const now = look(m, atr, n - 1), lvl = m.h.at(-1);
      if (now?.setup && (now.target - lvl) / (lvl - now.stop) >= P.minRR) watch.push(pack(now, 0));
    }
  }
  const dir = `${tab}/data/`, asof = Object.values(last).sort().at(-1);
  if (BT) { const A = log.filter((t) => t.u !== "px"); writeFileSync(ROOT + dir + "range-backtest.json", JSON.stringify({ run: today, from, to: asof, all: st(A), rates: st(A.filter((t) => t.u === "y")), spreads: st(A.filter((t) => t.u === "bp")), buy: st(A.filter((t) => t.u === "y" && t.edge === "ceiling")), sell: st(A.filter((t) => t.u === "y" && t.edge === "floor")) }, null, 2) + "\n"); }
  for (const s of Object.keys(last)) if (Date.parse(asof) - Date.parse(last[s]) > 5 * 864e5) skipped.push({ sym: s, why: `prices stop at ${last[s]}` });
  const far = (x) => (x.edge === "floor" ? x.pos : 1 - x.pos);
  setups.sort((a, b) => a.age - b.age || b.rr - a.rr); watch.sort((a, b) => far(a) - far(b)); log.sort((a, b) => (a.sig < b.sig ? 1 : -1));
  writeFileSync(ROOT + dir + "range.json", JSON.stringify({ tab, asof, generated: new Date().toISOString(), cost, note, scanned: Object.keys(last), skipped, setups, watch, log: log.slice(0, 12).map(({ mk, ...x }) => ({ ...x, bars: mk() })), bt: read(dir + "range-backtest.json") }) + "\n");
  const msg = `${tab[0].toUpperCase() + tab.slice(1)} range trades (${asof}): ${setups.map((s) => `${s.side} ${s.sym} fired ${s.fired}`).join(", ") || "no trade found"}; waiting: ${watch.map((s) => `${s.side} ${s.sym}`).join(", ") || "none"}; scanned ${Object.keys(last).length}`;
  console.log(msg); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n${msg}\n`);
  return log;
}
for (const t of Object.keys(TABS)) try { const l = run(t); if (BT) for (const x of l) console.log("  ", x.side, x.sym, x.sig, x.en, x.x, x.why, x.ret); } catch (e) { console.log(`${t} range trades failed: ${e.message}`); }
