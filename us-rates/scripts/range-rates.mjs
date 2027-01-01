// Scans the US Rates tab for range trades: liquid SR3 and SR1 futures, plus the tab's calendar spreads, flies and packs.
// Same rules as the other tabs (equity/scripts/range-core.mjs; both directions and no percentage minimum, as in
// fx/scripts/make-range.mjs), run on daily closes because sofr.json has no highs or lows: a turn is a close beyond the
// previous two closes, and the average daily range is estimated as twice the average close-to-close move (the ratio
// measured on US and German yields, gold and oil in macro.json). Results are in basis points.
// Runs inside every deploy; writes us-rates/data/range.json (not committed). Completed sessions only.
// Usage, from the repo root: node us-rates/scripts/range-rates.mjs [--backtest]   (--backtest also rewrites range-backtest.json)
import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { atr14, scan } from "../../equity/scripts/range-core.mjs";
import { P as FXP, flip } from "../../fx/scripts/make-range.mjs";
const DIR = new URL("../data/", import.meta.url).pathname, read = (f) => { try { return JSON.parse(readFileSync(DIR + f, "utf8")); } catch { return null; } };
const P = FXP, COST = 1, MINVOL = 1000, MINW = { px: 10, pack: 10, bp: 5 }; // bp round trip; contracts a day; range width in bp
const J = read("sofr.json"), sig = (x) => (x == null ? null : +x.toFixed(4));
const ny = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" })), p2 = (x) => String(x).padStart(2, "0");
const today = `${ny.getFullYear()}-${p2(ny.getMonth() + 1)}-${p2(ny.getDate())}`, done = ny.getHours() * 60 + ny.getMinutes() >= 1025;
// CME is shut on 25 December and 1 January; the feed files the previous session's close under those dates, so move it back
const H = {};
for (const [s, h] of Object.entries(J.hist)) {
  const d = [], p = [], v = [];
  h.d.forEach((x, i) => { if (h.p[i] == null) return; if (/-(12-25|01-01)$/.test(x)) { if (p.length) p[p.length - 1] = h.p[i]; return; } if (x < today || (x === today && done)) { d.push(x); p.push(h.p[i]); v.push(h.v[i] || 0); } });
  H[s] = { d, p, v, m: new Map(d.map((x, i) => [x, p[i]])) };
}
// instruments: u = px (price), pack (average rate, %), bp (spread in bp); kind "packsp" is a rate spread, so up = steeper
const L = [], skipped = [], MON = "JanFebMarAprMayJunJulAugSepOctNovDec", mon = (c) => MON.slice((c.m - 1) * 3, c.m * 3) + " " + c.y;
for (const c of J.contracts.filter((c) => c.type !== "ZQ")) {
  const v = H[c.s]?.v.slice(-20) || [], av = v.reduce((a, b) => a + b, 0) / (v.length || 1);
  if (av >= MINVOL) L.push({ sym: c.s, name: `${c.s} ${mon(c)}`, grp: c.type, u: "px", legs: [[c.s, 1]] });
}
// keep in step with SPREADS in rates.js; a spread is skipped once one of its contracts has expired
const q = (c) => "SR3" + c, W = ["Z26", "H27", "M27", "U27"], R = ["Z27", "H28", "M28", "U28"], G = ["Z28", "H29", "M29", "U29"], B = ["Z29", "H30", "M30", "U30"];
const add = (sym, grp, u, legs) => (legs.every(([s]) => H[s]) ? L.push({ sym, name: sym, grp, u, legs }) : skipped.push({ sym, why: "a contract has expired" }));
for (const s of "Z26/H27 H27/M27 M27/U27 U27/Z27 Z26/Z27 H27/H28 M27/M28 U27/U28 Z27/Z28 Z28/Z29 Z29/Z30".split(" ")) { const [a, b] = s.split("/"); add(s, "cal", "bp", [[q(a), 1], [q(b), -1]]); }
for (const s of ["Z26/Z27/Z28", "M27/Z27/M28", "H27/H28/H29"]) { const [a, b, c] = s.split("/"); add(s, "fly", "bp", [[q(a), 1], [q(b), -2], [q(c), 1]]); }
for (const [n, l] of [["Whites", W], ["Reds", R], ["Greens", G], ["Blues", B]]) add(n, "pack", "pack", l.map((c) => [q(c), 0.25]));
add("Reds − Whites", "packsp", "bp", [...R.map((c) => [q(c), -0.25]), ...W.map((c) => [q(c), 0.25])]);
add("Greens − Reds", "packsp", "bp", [...G.map((c) => [q(c), -0.25]), ...R.map((c) => [q(c), 0.25])]);
function series(x) {
  const [a, ...r] = x.legs, d = [], c = [];
  for (const t of H[a[0]].d) { if (!r.every(([s]) => H[s].m.has(t))) continue; const v = x.legs.reduce((s, [k, w]) => s + w * H[k].m.get(t), 0); d.push(t); c.push(x.u === "px" ? v : x.u === "pack" ? 100 - v : v * 100); }
  let i = 0; for (let k = 1; k < d.length; k++) if (Date.parse(d[k]) - Date.parse(d[k - 1]) > 7 * 864e5) i = k; // drop anything before a gap in prices
  return { d: d.slice(i), c: c.slice(i) };
}
const ohlc = ({ d, c }) => ({ d, c, o: c.map((v, i) => c[i - 1] ?? v), h: c.map((v, i) => Math.max(v, c[i - 1] ?? v)), l: c.map((v, i) => Math.min(v, c[i - 1] ?? v)) });
const SC = { px: 100, pack: 100, bp: 1 };
const look = (m, atr, t, u) => { const r = scan(m, atr, t, P); if (r && (r.R - r.S) * SC[u] < MINW[u]) { r.setup = r.signal = false; } return r; };
// one trade at a time per direction: in at the close after the signal, out at the first close through the stop or target
function trades(m, atr, u) {
  const out = [], n = m.d.length; let t = P.W;
  while (t < n - 1) {
    const r = look(m, atr, t, u), i = t + 1, en = m.c[i];
    if (!r?.signal || en <= r.stop || en >= r.target) { t++; continue; }
    let xi = null, why; for (let j = i + 1; j < Math.min(n, i + P.hold); j++) { if (m.c[j] <= r.stop) { xi = j; why = "stop"; break; } if (m.c[j] >= r.target) { xi = j; why = "target"; break; } }
    if (xi == null) { xi = Math.min(n - 1, i + P.hold - 1); why = i + P.hold - 1 > n - 1 ? "open" : "time"; }
    out.push({ sig: m.d[t], ent: m.d[i], en, out: m.d[xi], x: m.c[xi], why, S: r.S, R: r.R, stop: r.stop, target: r.target, bp: (m.c[xi] - en) * SC[u] - COST }); t = xi + 1;
  }
  return out;
}
const act = (x, up) => (x.grp === "packsp" ? (up ? "Steepener" : "Flattener") : (x.u === "pack" ? !up : up) ? "Buy" : "Sell");
const setups = [], watch = [], log = [], last = {};
for (const x of L) {
  const s = series(x), n = s.d.length; if (n < P.W + 1) { skipped.push({ sym: x.sym, why: `only ${n} days of history` }); continue; }
  last[x.sym] = s.d.at(-1);
  const id = { sym: x.sym, name: x.name, grp: x.grp, u: x.u }, bars = (from, to) => { const i0 = Math.max(0, s.d.indexOf(from) - 122), i1 = Math.min(n, to + 1); return { d: s.d.slice(i0, i1), c: s.c.slice(i0, i1).map(sig) }; };
  for (const up of [true, false]) {
    const b = ohlc(s), m = up ? b : flip(b), K = m.K, back = (v) => (up ? v : K - v), atr = atr14(m).map((a) => (a == null ? null : a * 2)), cm = m.c.at(-1), edge = up ? "floor" : "ceiling", side = act(x, up);
    const lev = (r) => ({ S: sig(up ? r.S : K - r.R), R: sig(up ? r.R : K - r.S), stop: sig(back(r.stop)), target: sig(back(r.target)) });
    for (const t of trades(m, atr, x.u)) log.push({ ...id, edge, side, sig: t.sig, ent: t.ent, en: sig(back(t.en)), out: t.out, x: sig(back(t.x)), why: t.why, ret: +t.bp.toFixed(2), ...lev(t), mk: () => bars(t.sig, s.d.indexOf(t.out) + 8) });
    let hit = null; for (let age = 0; age < 3 && !hit; age++) { const r = look(m, atr, n - 1 - age, x.u); if (r?.signal) hit = { r, age }; }
    const pack = (r, age) => ({ ...id, edge, side, fired: s.d[n - 1 - age], age, close: sig(s.c.at(-1)), prev: sig(back(m.h.at(-1))), ...lev(r), rr: +((r.target - cm) / (cm - r.stop)).toFixed(2), pos: +(up ? (cm - r.S) / (r.R - r.S) : 1 - (cm - r.S) / (r.R - r.S)).toFixed(4), bars: bars(s.d[n - 1 - age], n) });
    if (hit) { const a = hit.age, dead = a > 0 && m.c.slice(n - a).some((v) => v <= hit.r.stop || v >= hit.r.target), y = pack(hit.r, a); if (!dead && cm > hit.r.stop && y.rr >= 1) { setups.push(y); continue; } }
    const now = look(m, atr, n - 1, x.u), lvl = m.h.at(-1);
    if (now?.setup && (now.target - lvl) / (lvl - now.stop) >= P.minRR) watch.push(pack(now, 0));
  }
}
if (process.argv.includes("--backtest")) {
  const st = (a) => { const n = a.length, av = (b) => (b.length ? +(b.reduce((s, t) => s + t.ret, 0) / b.length).toFixed(2) : 0); return { n, days: new Set(a.map((t) => t.sig)).size, win: +(a.filter((t) => t.ret > 0).length / n).toFixed(4), stop: +(a.filter((t) => t.why === "stop").length / n).toFixed(4), avg: av(a), avgWin: av(a.filter((t) => t.ret > 0)), avgLoss: av(a.filter((t) => t.ret <= 0)) }; };
  const g = (...k) => st(log.filter((t) => k.includes(t.grp)));
  writeFileSync(DIR + "range-backtest.json", JSON.stringify({ run: today, from: log.map((t) => t.sig).sort()[0], to: Object.values(last).sort().at(-1), instruments: Object.keys(last).length, all: st(log), futures: g("SR3", "SR1", "pack"), spreads: g("cal", "fly", "packsp"), cal: g("cal"), fly: g("fly"), packsp: g("packsp") }, null, 2) + "\n");
}
const asof = Object.values(last).sort().at(-1); for (const s of Object.keys(last)) if (Date.parse(asof) - Date.parse(last[s]) > 4 * 864e5) skipped.push({ sym: s, why: `prices stop at ${last[s]}` });
const far = (x) => (x.edge === "floor" ? x.pos : 1 - x.pos);
setups.sort((a, b) => a.age - b.age || b.rr - a.rr); watch.sort((a, b) => far(a) - far(b)); log.sort((a, b) => (a.sig < b.sig ? 1 : -1));
writeFileSync(DIR + "range.json", JSON.stringify({ asof, generated: new Date().toISOString(), total: Object.keys(last).length + skipped.length, scanned: Object.keys(last), skipped, setups, watch, log: log.slice(0, 12).map(({ mk, ...x }) => ({ ...x, bars: mk() })), bt: read("range-backtest.json") }) + "\n");
const msg = `US Rates range trades (${asof}): ${setups.map((s) => `${s.side} ${s.sym} fired ${s.fired}`).join(", ") || "no trade found"}; waiting: ${watch.map((s) => `${s.side} ${s.sym}`).join(", ") || "none"}; scanned ${Object.keys(last).length}`;
console.log(msg); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n${msg}\n`);
if (process.argv.includes("--backtest")) for (const t of log) console.log(t.side, t.sym, t.sig, t.en, t.x, t.why, t.ret);
