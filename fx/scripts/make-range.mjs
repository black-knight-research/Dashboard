// Scans every pair on the FX tab for range trades: buy near the floor or sell near the ceiling.
// Same rules as the equity scan (equity/scripts/range-core.mjs) with two changes for currencies: sells are allowed
// (the same rules on the price series turned upside down), and the range is sized in ATRs only, without the 12% minimum.
// Runs inside every deploy; writes fx/data/range.json (not committed). Uses completed New York days only.
// Usage, from the repo root: node fx/scripts/make-range.mjs
import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { P as BASE, atr14, scan, trades } from "../../equity/scripts/range-core.mjs";
export const P = { ...BASE, minW: 0, cost: 0 };
export const COST = { usdkrw: 6e-4, usdtwd: 6e-4, usdinr: 6e-4, usdidr: 8e-4, usdmyr: 8e-4, usdthb: 6e-4, usdmxn: 6e-4 }, COST0 = 3e-4; // round trip
// Back-test, 2018 on: dollar pairs (G10, Asia, Mexico) lost money on average, so they carry a low-confidence label. The dollar index was not tested.
export const conf = (k, name) => (k === "dxy" || !name.includes("/") ? "untested" : /USD/.test(name) ? "low" : null);
const DIR = new URL("../data/", import.meta.url).pathname;
const read = (f) => { try { return JSON.parse(readFileSync(DIR + f, "utf8")); } catch { return null; } };
// cap stray wicks at 4x the median range of the previous 20 days
export function clean(h) {
  const good = h.d.map((_, i) => i).filter((i) => h.o[i] > 0 && h.h[i] > 0 && h.l[i] > 0 && h.c[i] > 0), pk = (a) => good.map((i) => a[i]);
  if (good.length < h.d.length) h = { d: pk(h.d), o: pk(h.o), h: pk(h.h), l: pk(h.l), c: pk(h.c) };
  const b = { d: [...h.d], o: [...h.o], h: h.h.map((x, i) => Math.max(x, h.o[i], h.c[i])), l: h.l.map((x, i) => Math.min(x, h.o[i], h.c[i])), c: [...h.c] };
  for (let i = 20; i < b.d.length; i++) {
    const r = []; for (let j = i - 20; j < i; j++) r.push(b.h[j] - b.l[j]); r.sort((x, y) => x - y);
    b.h[i] = Math.min(b.h[i], Math.max(b.o[i], b.c[i]) + 4 * r[10]); b.l[i] = Math.max(b.l[i], Math.min(b.o[i], b.c[i]) - 4 * r[10]);
  }
  return b;
}
export const flip = (b) => { const K = 2 * Math.max(...b.h), f = (x) => K - x; return { K, d: b.d, o: b.o.map(f), h: b.l.map(f), l: b.h.map(f), c: b.c.map(f) }; };
export function history(b, cost) {
  const out = trades(b, atr14(b), P).map((t) => ({ ...t, side: "buy", ret: t.x / t.en - 1 - cost }));
  const m = flip(b), K = m.K;
  for (const t of trades(m, atr14(m), P)) { const en = K - t.en, x = K - t.x; out.push({ ...t, side: "sell", en, x, S: K - t.R, R: K - t.S, stop: K - t.stop, target: K - t.target, ret: (en - x) / en - cost }); }
  return out;
}
function main() {
  const fx = read("fx.json"); if (!fx?.items) { console.log("no fx.json"); return; }
  const items = fx.items;
  const yl = Object.fromEntries((fx.yields || []).map((y) => [y.ccy, y.live?.px ?? y.hist?.c?.at(-1)]));
  const ny = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" })), p2 = (x) => String(x).padStart(2, "0");
  const today = `${ny.getFullYear()}-${p2(ny.getMonth() + 1)}-${p2(ny.getDate())}`, done = ny.getHours() * 60 + ny.getMinutes() >= 1025;
  const sig = (x) => (x == null ? null : +x.toPrecision(7)), setups = [], watch = [], log = [], skipped = [], last = {};
  for (const it of items) {
    const b = clean(it.hist); while (b.d.length && (b.d.at(-1) > today || (b.d.at(-1) === today && !done))) for (const k of ["d", "o", "h", "l", "c"]) b[k].pop();
    const n = b.d.length; if (n < P.W + 1) { skipped.push({ sym: it.name, why: `only ${n} days of history` }); continue; }
    last[it.name] = b.d.at(-1);
    const id = { k: it.k, sym: it.name, quote: it.quote, conf: conf(it.k, it.name) }, bars = (from, to) => { const i0 = Math.max(0, b.d.indexOf(from) - 122), i1 = Math.min(n, to + 1); return { d: b.d.slice(i0, i1), o: b.o.slice(i0, i1).map(sig), h: b.h.slice(i0, i1).map(sig), l: b.l.slice(i0, i1).map(sig), c: b.c.slice(i0, i1).map(sig) }; };
    for (const t of history(b, COST[it.k] ?? COST0)) log.push({ ...id, side: t.side, sig: t.sig, ent: t.ent, en: sig(t.en), out: t.out, x: sig(t.x), why: t.why, ret: +t.ret.toFixed(5), S: sig(t.S), R: sig(t.R), stop: sig(t.stop), target: sig(t.target), mk: () => bars(t.sig, Math.max(b.d.indexOf(t.out), b.d.indexOf(t.sig)) + 8) });
    const cy = yl[it.base] != null && yl[it.quote] != null ? yl[it.base] - yl[it.quote] : null, c = b.c.at(-1);
    for (const side of ["buy", "sell"]) {
      const m = side === "buy" ? b : flip(b), K = m.K, back = (x) => (side === "buy" ? x : K - x), atr = atr14(m), cm = m.c.at(-1); let hit = null;
      for (let age = 0; age < 3 && !hit; age++) { const r = scan(m, atr, n - 1 - age, P); if (r?.signal) hit = { r, age }; }
      const pack = (r, age) => ({ ...id, side, fired: b.d[n - 1 - age], age, close: sig(c), prev: sig(back(m.h.at(-1))), S: sig(side === "buy" ? r.S : K - r.R), R: sig(side === "buy" ? r.R : K - r.S), stop: sig(back(r.stop)), target: sig(back(r.target)),
        rr: +((r.target - cm) / (cm - r.stop)).toFixed(2), pos: +(side === "buy" ? (cm - r.S) / (r.R - r.S) : 1 - (cm - r.S) / (r.R - r.S)).toFixed(4), carry: cy == null ? null : +(side === "buy" ? cy : -cy).toFixed(2), bars: bars(b.d[n - 1 - age], n) });
      if (hit) {
        const a = hit.age, dead = a > 0 && (Math.min(...m.l.slice(n - a)) <= hit.r.stop || Math.max(...m.h.slice(n - a)) >= hit.r.target), x = pack(hit.r, a);
        if (!dead && cm > hit.r.stop && x.rr >= 1) { setups.push(x); continue; }
      }
      const now = scan(m, atr, n - 1, P), lvl = m.h.at(-1); // wait only if a turn at the trigger would still pay enough
      if (now?.setup && (now.target - lvl) / (lvl - now.stop) >= P.minRR) watch.push(pack(now, 0));
    }
  }
  const dates = Object.values(last).sort(), asof = dates.at(-1);
  // a pair a day behind is normal for onshore Asian markets; flag only longer gaps
  for (const s of Object.keys(last)) if (Date.parse(asof) - Date.parse(last[s]) > 4 * 864e5) skipped.push({ sym: s, why: `prices stop at ${last[s]}` });
  const edge = (x) => (x.side === "buy" ? x.pos : 1 - x.pos);
  setups.sort((a, b) => a.age - b.age || b.rr - a.rr); watch.sort((a, b) => edge(a) - edge(b)); log.sort((a, b) => (a.sig < b.sig ? 1 : -1));
  const past = log.slice(0, 12).map(({ mk, ...x }) => ({ ...x, bars: mk() }));
  writeFileSync(DIR + "range.json", JSON.stringify({ asof, generated: new Date().toISOString(), total: items.length, scanned: Object.keys(last), skipped, setups, watch, log: past, bt: read("range-backtest.json") }) + "\n");
  const msg = `FX range trades (${asof}): ${setups.map((s) => `${s.side} ${s.sym} fired ${s.fired}${s.conf ? ` [${s.conf === "low" ? "low confidence" : "not back-tested"}]` : ""}`).join(", ") || "no trade found"}; waiting: ${watch.map((s) => `${s.side} ${s.sym}`).join(", ") || "none"}; scanned ${Object.keys(last).length}`;
  console.log(msg); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n${msg}\n`);
}
if (process.argv[1]?.endsWith("make-range.mjs")) main();
