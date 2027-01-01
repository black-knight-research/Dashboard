// Range-trade rules, shared by make-range.mjs and the back-test. Bars run oldest first: {d,o,h,l,c}.
// Everything is decided on completed daily bars; a trade is taken at the next session's open.
const RULES = {
  W: 120,        // sessions in the range window
  ex: 10,        // the latest sessions are left out when support and resistance are drawn
  piv: 3,        // a swing low/high must beat the 3 bars either side
  band: 0.2,     // swings within 20% of the range width of an edge count as tests of that edge
  gap: 10,       // tests must be at least 10 sessions apart
  minW: 0.12, minAtr: 4, // range at least 12% and 4 ATRs wide
  maxDrift: 0.5, // trend line over the window moves less than half the range
  zone: 0.25, look: 5,   // a low in the bottom quarter of the range in the last 5 sessions
  under: 0.5,    // no close more than half an ATR below support
  maxEntry: 0.45, // close still in the lower 45% of the range
  stopAtr: 0.5,  // stop half an ATR under the lower of support and the recent low
  tgt: 0.8,      // target 80% of the way up the range
  minRR: 1.5, hold: 60, cost: 0.002,
};
export { RULES as P };
export function atr14(b) {
  const n = b.d.length, out = Array(n).fill(null); let s = 0, a = null;
  for (let i = 1; i < n; i++) {
    const t = Math.max(b.h[i] - b.l[i], Math.abs(b.h[i] - b.c[i - 1]), Math.abs(b.l[i] - b.c[i - 1]));
    if (i <= 14) { s += t; if (i === 14) out[i] = a = s / 14; } else out[i] = a = (a * 13 + t) / 14;
  }
  return out;
}
export function scan(b, atr, t, P = RULES) {
  const a0 = t - P.W + 1; if (a0 < 0 || atr[t] == null) return null;
  const e = t - P.ex, A = atr[t];
  let S = Infinity, R = -Infinity;
  for (let j = a0; j <= e; j++) { S = Math.min(S, b.l[j]); R = Math.max(R, b.h[j]); }
  const w = R - S, tests = (lo) => {
    const out = [];
    for (let j = a0 + P.piv; j <= e; j++) {
      let ok = true;
      for (let k = 1; k <= P.piv && ok; k++) if (lo ? b.l[j - k] < b.l[j] || b.l[j + k] < b.l[j] : b.h[j - k] > b.h[j] || b.h[j + k] > b.h[j]) ok = false;
      if (ok && (lo ? b.l[j] <= S + P.band * w : b.h[j] >= R - P.band * w) && (!out.length || j - out.at(-1) >= P.gap)) out.push(j);
    }
    return out;
  };
  const lows = tests(true), highs = tests(false);
  let sx = 0, sy = 0, sxy = 0, sxx = 0; const m = P.W;
  for (let k = 0; k < m; k++) { const y = b.c[a0 + k]; sx += k; sy += y; sxy += k * y; sxx += k * k; }
  const drift = Math.abs(((m * sxy - sx * sy) / (m * sxx - sx * sx)) * (m - 1)) / w, pos = (b.c[t] - S) / w;
  let ll = Infinity, lc = Infinity;
  for (let j = t - P.look + 1; j <= t; j++) ll = Math.min(ll, b.l[j]);
  for (let j = e + 1; j <= t; j++) lc = Math.min(lc, b.c[j]);
  const range = w / ((R + S) / 2) >= P.minW && w >= P.minAtr * A && lows.length >= 2 && highs.length >= 2 && drift <= P.maxDrift;
  const held = lc >= S - P.under * A, near = ll <= S + P.zone * w && pos <= P.maxEntry;
  const turn = b.c[t] > b.h[t - 1] && b.c[t] > b.o[t];
  const stop = Math.min(ll, S) - P.stopAtr * A, target = S + P.tgt * w, rr = (target - b.c[t]) / (b.c[t] - stop);
  const setup = range && held && near;
  return { S, R, A, pos, lows, highs, drift, range, held, near, turn, stop, target, rr, setup, signal: setup && turn && rr >= P.minRR };
}
// One trade at a time per stock. If stop and target fall on the same day the stop is assumed to come first.
export function trades(b, atr = atr14(b), P = RULES) {
  const out = [], n = b.d.length; let t = P.W;
  while (t < n - 1) {
    const r = scan(b, atr, t, P), i = t + 1, en = b.o[i];
    if (!r?.signal || en <= r.stop || en >= r.target) { t++; continue; }
    let x = null, xi = null, why;
    for (let j = i; j < Math.min(n, i + P.hold); j++) {
      if (b.l[j] <= r.stop) { x = j === i ? r.stop : Math.min(b.o[j], r.stop); xi = j; why = "stop"; break; }
      if (b.h[j] >= r.target) { x = j === i ? r.target : Math.max(b.o[j], r.target); xi = j; why = "target"; break; }
    }
    if (x == null) { xi = Math.min(n - 1, i + P.hold - 1); x = b.c[xi]; why = i + P.hold - 1 > n - 1 ? "open" : "time"; }
    out.push({ sig: b.d[t], ent: b.d[i], en, out: b.d[xi], x, why, ret: x / en - 1 - P.cost, S: r.S, R: r.R, stop: r.stop, target: r.target });
    t = xi + 1;
  }
  return out;
}
