// Scans the stocks in data/rank-base.json for range-trade setups (rules in range-core.mjs) and writes data/range.json.
// Runs inside every deploy after fetch-quote.mjs; the output is not committed. Uses completed sessions only.
// data/range-backtest.json holds the long back-test shown beside it.
// Usage: node scripts/make-range.mjs
import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { P, atr14, scan, trades } from "./range-core.mjs";
const read = (p) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; } };
const r2 = (x) => (x == null ? null : +x.toFixed(2)), r4 = (x) => +x.toFixed(4);
// Stocks whose price follows a deal rather than their own range.
const DEAL = { LITE: "price tracks Marvell's all-share takeover offer" };
const LIVE = 3; // a signal stays listed for 3 sessions while it is still valid

const ny = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" }));
const today = `${ny.getFullYear()}-${String(ny.getMonth() + 1).padStart(2, "0")}-${String(ny.getDate()).padStart(2, "0")}`;
const closed = ny.getHours() * 60 + ny.getMinutes() >= 965;
const base = read("data/rank-base.json")?.stocks || [];
const setups = [], watch = [], log = [], skipped = [], scanned = [], last = {};
for (const s of base) {
  if (DEAL[s.sym]) { skipped.push({ sym: s.sym, why: DEAL[s.sym] }); continue; }
  const b = read(`${s.dir}/data/history.json`), q = read(`${s.dir}/data/quote.json`);
  if (!b?.d?.length) { skipped.push({ sym: s.sym, why: "no price history" }); continue; }
  if (b.d.at(-1) === today && !closed) for (const k of ["d", "o", "h", "l", "c", "v"]) b[k]?.pop();
  const n = b.d.length;
  if (n < P.W + 1) { skipped.push({ sym: s.sym, why: `only ${n} sessions of history, needs ${P.W + 1}` }); continue; }
  scanned.push(s.sym); last[s.sym] = b.d.at(-1);
  const atr = atr14(b), id = { sym: s.sym, dir: s.dir, name: s.name };
  for (const t of trades(b, atr)) log.push({ ...id, sig: t.sig, ent: t.ent, en: r2(t.en), out: t.out, x: r2(t.x), why: t.why, ret: r4(t.ret), S: r2(t.S), R: r2(t.R), stop: r2(t.stop), target: r2(t.target) });
  const c = b.c.at(-1); let hit = null;
  for (let age = 0; age < LIVE && !hit; age++) { const r = scan(b, atr, n - 1 - age); if (r?.signal) hit = { r, age }; }
  const pack = (r, age) => {
    const rr = (r.target - c) / (c - r.stop), low = Math.min(...b.l.slice(n - age)), high = Math.max(...b.h.slice(n - age));
    return { ...id, fired: b.d[n - 1 - age], age, close: r2(c), price: r2(q?.price ?? c), S: r2(r.S), R: r2(r.R), stop: r2(r.stop), target: r2(r.target), rr: r2(rr), atr: r2(r.A),
      pos: r4((c - r.S) / (r.R - r.S)), lows: r.lows.map((j) => [b.d[j], r2(b.l[j])]), highs: r.highs.map((j) => [b.d[j], r2(b.h[j])]), earn: s.earn || null,
      dead: age > 0 && (low <= r.stop || high >= r.target) };
  };
  if (hit) { const k = pack(hit.r, hit.age); if (!k.dead && k.rr >= 1 && c > k.stop) { delete k.dead; setups.push(k); continue; } }
  const now = scan(b, atr, n - 1);
  if (now?.setup && (now.target - b.h.at(-1)) / (b.h.at(-1) - now.stop) >= P.minRR) { const k = pack(now, 0); delete k.dead; watch.push(k); }
}
const asof = Object.values(last).sort().at(-1) || null;
for (const k of Object.keys(last)) if (last[k] !== asof) skipped.push({ sym: k, why: `prices stop at ${last[k]}` });
setups.sort((a, b) => a.age - b.age || b.rr - a.rr); watch.sort((a, b) => a.pos - b.pos); log.sort((a, b) => (a.sig < b.sig ? 1 : -1));
writeFileSync("data/range.json", JSON.stringify({ asof, generated: new Date().toISOString(), scanned, skipped, setups, watch, log, bt: read("data/range-backtest.json") }) + "\n");
const msg = `Range trades (${asof}): ${setups.length ? setups.map((s) => `${s.sym} fired ${s.fired}`).join(", ") : "no setup found"}; at support: ${watch.map((s) => s.sym).join(", ") || "none"}; scanned ${scanned.length}/${base.length}`;
console.log(msg); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n${msg}\n`);
