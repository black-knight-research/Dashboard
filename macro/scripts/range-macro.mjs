// Scans every instrument on the Macro tab for range trades, with the FX tab's rules (both directions, range sized in
// ATRs; see fx/scripts/make-range.mjs and equity/scripts/range-core.mjs).
// For yields the scan runs on the yield and the side names the BOND: a yield turning down from its ceiling is "buy",
// a yield turning up from its floor is "sell". Yield results are in basis points, commodity results in percent.
// Runs inside every deploy; writes macro/data/range.json (not committed). Completed New York days only.
// Usage, from the repo root: node macro/scripts/range-macro.mjs
import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { atr14, scan } from "../../equity/scripts/range-core.mjs";
import { P, clean, flip, history } from "../../fx/scripts/make-range.mjs";
const COST = 5e-4, COST_BP = 1; // round trip: 0.05% for commodities, 1bp for yields
const DIR = new URL("../data/", import.meta.url).pathname, KEYS = ["d", "o", "h", "l", "c"];
const read = (f) => { try { return JSON.parse(readFileSync(DIR + f, "utf8")); } catch { return null; } };
const { items } = read("macro.json");
const ny = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" })), p2 = (x) => String(x).padStart(2, "0");
const today = `${ny.getFullYear()}-${p2(ny.getMonth() + 1)}-${p2(ny.getDate())}`, done = ny.getHours() * 60 + ny.getMinutes() >= 1025;
const sig = (x) => (x == null ? null : +x.toPrecision(7)), setups = [], watch = [], log = [], skipped = [], last = {};
for (const it of items) {
  const Y = it.unit === "%";
  // the feed sends stray bars on 25 December and 1 January, when none of these markets trade a full day
  const keep = it.hist.d.map((_, i) => i).filter((i) => !/-(12-25|01-01)$/.test(it.hist.d[i]) && (it.hist.d[i] < today || (it.hist.d[i] === today && done)));
  const b = clean(Object.fromEntries(KEYS.map((k) => [k, keep.map((i) => it.hist[k][i])])));
  const n = b.d.length; if (n < P.W + 1) { skipped.push({ sym: it.name, why: `only ${n} days of history` }); continue; }
  last[it.name] = b.d.at(-1);
  const id = { k: it.k, sym: it.name, dp: it.dp, y: Y, conf: Y ? "thin" : "low" }, act = (edge) => (Y ? (edge === "floor" ? "sell" : "buy") : edge === "floor" ? "buy" : "sell");
  const bars = (from, to) => { const i0 = Math.max(0, b.d.indexOf(from) - 122), i1 = Math.min(n, to + 1); return Object.fromEntries(KEYS.map((k) => [k, k === "d" ? b.d.slice(i0, i1) : b[k].slice(i0, i1).map(sig)])); };
  for (const t of history(b, Y ? 0 : COST)) {
    const edge = t.side === "buy" ? "floor" : "ceiling", ret = Y ? (edge === "floor" ? t.x - t.en : t.en - t.x) * 100 - COST_BP : t.ret;
    log.push({ ...id, edge, side: act(edge), sig: t.sig, ent: t.ent, en: sig(t.en), out: t.out, x: sig(t.x), why: t.why, ret: +ret.toFixed(5), S: sig(t.S), R: sig(t.R), stop: sig(t.stop), target: sig(t.target), mk: () => bars(t.sig, b.d.indexOf(t.out) + 8) });
  }
  for (const edge of ["floor", "ceiling"]) {
    const up = edge === "floor", m = up ? b : flip(b), K = m.K, back = (x) => (up ? x : K - x), atr = atr14(m), cm = m.c.at(-1); let hit = null;
    for (let age = 0; age < 3 && !hit; age++) { const r = scan(m, atr, n - 1 - age, P); if (r?.signal) hit = { r, age }; }
    const pack = (r, age) => ({ ...id, edge, side: act(edge), fired: b.d[n - 1 - age], age, close: sig(b.c.at(-1)), prev: sig(back(m.h.at(-1))), S: sig(up ? r.S : K - r.R), R: sig(up ? r.R : K - r.S), stop: sig(back(r.stop)), target: sig(back(r.target)),
      rr: +((r.target - cm) / (cm - r.stop)).toFixed(2), pos: +(up ? (cm - r.S) / (r.R - r.S) : 1 - (cm - r.S) / (r.R - r.S)).toFixed(4), bars: bars(b.d[n - 1 - age], n) });
    if (hit) {
      const a = hit.age, dead = a > 0 && (Math.min(...m.l.slice(n - a)) <= hit.r.stop || Math.max(...m.h.slice(n - a)) >= hit.r.target), x = pack(hit.r, a);
      if (!dead && cm > hit.r.stop && x.rr >= 1) { setups.push(x); continue; }
    }
    const now = scan(m, atr, n - 1, P), lvl = m.h.at(-1); // wait only if a turn at the trigger would still pay enough
    if (now?.setup && (now.target - lvl) / (lvl - now.stop) >= P.minRR) watch.push(pack(now, 0));
  }
}
const asof = Object.values(last).sort().at(-1);
for (const s of Object.keys(last)) if (Date.parse(asof) - Date.parse(last[s]) > 4 * 864e5) skipped.push({ sym: s, why: `prices stop at ${last[s]}` });
const far = (x) => (x.edge === "floor" ? x.pos : 1 - x.pos);
setups.sort((a, b) => a.age - b.age || b.rr - a.rr); watch.sort((a, b) => far(a) - far(b)); log.sort((a, b) => (a.sig < b.sig ? 1 : -1));
writeFileSync(DIR + "range.json", JSON.stringify({ asof, generated: new Date().toISOString(), total: items.length, scanned: Object.keys(last), skipped, setups, watch, log: log.slice(0, 12).map(({ mk, ...x }) => ({ ...x, bars: mk() })), bt: read("range-backtest.json") }) + "\n");
const msg = `Macro range trades (${asof}): ${setups.map((s) => `${s.side} ${s.sym} fired ${s.fired}`).join(", ") || "no trade found"}; waiting: ${watch.map((s) => `${s.side} ${s.sym}`).join(", ") || "none"}; scanned ${Object.keys(last).length}`;
console.log(msg); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n${msg}\n`);
