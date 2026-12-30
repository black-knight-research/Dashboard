// Fills the MGS and GII curves for the days BNM has not posted yet, from BNM's own benchmark closes.
// Estimated rows are never stored as BNM data: every build starts again from BNM's file, so an official curve replaces them.
//   benchmark tenors   the benchmark's last close on or before the day
//   between benchmarks last BNM curve point + the benchmarks' move since that day (interpolated by tenor)
//   past the longest   last BNM curve point + the longest benchmark's move
//   1Y and 2Y          last BNM curve point + half the 3Y move;  3M and 6M held at the last BNM curve
// Back-test (3 years to Dec 2026, 10-day gap): mean error about 1bp at 3-20Y benchmarks, 2-2.5bp at 1Y, 2Y and 15Y.
//   curves  { mgs: {hist:{d,v}}, gii: {...} }   key  tenors in years   closes  { "MGS 3Y": {d:[], c:[]}, ... }
const r4 = (x) => Math.round(x * 1e4) / 1e4;
export function estimateCurves(curves, key, closes, { maxDays = 45 } = {}) {
  const days = [...new Set(Object.values(closes).flatMap((s) => s.d))].sort();
  for (const k of ["mgs", "gii"]) {
    const h = curves[k].hist, base = h.d.at(-1), v0 = h.v.at(-1); delete curves[k].est;
    if (!base) continue;
    const limit = new Date(Date.parse(base + "T00:00:00Z") + maxDays * 864e5).toISOString().slice(0, 10);
    const bm = key.map((t) => [t, closes[`${k.toUpperCase()} ${t}Y`]]).filter(([, s]) => s?.d.length);
    const close = (s, d) => { let i = s.d.length - 1; while (i >= 0 && s.d[i] > d) i--; return i >= 0 ? s.c[i] : null; };
    for (const d of days) {
      if (d <= base || d > limit) continue;
      const now = new Map(), mv = [];
      for (const [t, s] of bm) { const a = close(s, base), b = close(s, d); if (b == null) continue; now.set(t, b); if (a != null) mv.push([t, b - a]); }
      if (mv.length < 3) continue;
      const move = (t) => {
        const lo = mv.findLast((m) => m[0] < t), hi = mv.find((m) => m[0] > t);
        if (!lo) return t < 1 ? 0 : hi[1] / 2;
        return hi ? lo[1] + ((hi[1] - lo[1]) * (t - lo[0])) / (hi[0] - lo[0]) : lo[1];
      };
      h.d.push(d); h.v.push(key.map((t, i) => (now.has(t) ? r4(now.get(t)) : v0[i] == null ? null : r4(v0[i] + move(t)))));
      curves[k].est ||= d;
    }
  }
  return curves;
}
