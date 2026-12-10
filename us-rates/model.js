/* US Rates analytics: Fed path bootstrap from SOFR / Fed funds futures, scenario valuation.
   Runs in the browser (window.RatesModel) and in Node (module.exports) so the published
   commentary uses exactly the numbers the page shows. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.RatesModel = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const DAY = 864e5;
  const T = (s) => Date.parse(s + "T00:00:00Z");
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const addD = (s, n) => iso(T(s) + n * DAY);

  // FOMC decision days. 2027 is the Fed's revised calendar of 12 Nov 2026 (no decision at the
  // 26-27 Oct strategy meeting; final 2027 decision brought forward to 17 Nov). 2028 after
  // January is not published yet: dates marked est are the usual pattern.
  // Optional 5th item = the target range decided. The NY Fed publishes the new range one business day
  // after it takes effect, so this fills the gap; without it the meeting stays on the path until then.
  const FOMC = [
    ["2026-12-09", "Dec 26", 1, null, [4, 4.25]], ["2027-01-27", "Jan 27"], ["2027-03-17", "Mar 27", 1], ["2027-04-28", "Apr 27"],
    ["2027-06-09", "Jun 27", 1], ["2027-07-28", "Jul 27"], ["2027-09-15", "Sep 27", 1], ["2027-11-17", "Nov 27", 1],
    ["2028-01-26", "Jan 28"], ["2028-03-15", "Mar 28", 1, "est"], ["2028-05-03", "May 28", 0, "est"], ["2028-06-14", "Jun 28", 1, "est"],
    ["2028-07-26", "Jul 28", 0, "est"], ["2028-09-20", "Sep 28", 1, "est"], ["2028-11-01", "Nov 28", 0, "est"], ["2028-12-13", "Dec 28", 1, "est"],
  ].map(([d, label, sep, est, out]) => ({ d, label, sep: !!sep, est: !!est, out: out || null }));

  const imp = (p) => 100 - p; // futures price -> implied rate %
  // SR3 settles on daily-compounded SOFR; compounded minus simple average ~ r^2 * days / 720 (r in decimal)
  const compAdj = (ratePct, start, end) => { const r = ratePct / 100, n = (T(end) - T(start)) / DAY; return r * r * n / 720 * 100; };

  // Convexity: futures rate exceeds the forward rate. Ho-Lee approximation 0.5*s^2*t1*t2,
  // s = normal vol of the short rate (decimal). Returns percent.
  const convexity = (asOf, start, end, vol = 0.009) => {
    const t1 = Math.max(0, (T(start) - T(asOf)) / (365 * DAY)), t2 = Math.max(0, (T(end) - T(asOf)) / (365 * DAY));
    return 0.5 * vol * vol * t1 * t2 * 100;
  };

  // Path nodes: every FOMC decision after asOf (or past, if its outcome is not known yet: pending), then quarterly nodes on SR3 start dates.
  function nodes(asOf, contracts, pending = () => false) {
    const out = FOMC.filter((m) => m.d >= asOf || pending(m)).map((m) => ({ ...m, eff: addD(m.d, 1), kind: "fomc" }));
    const lastM = out.length ? out.at(-1).eff : asOf;
    const far = contracts.filter((c) => c.type === "SR3" && c.start > addD(lastM, 60)).map((c) => c.start);
    for (const d of far) out.push({ d, eff: d, label: d.slice(0, 7), kind: "fwd" });
    return out;
  }

  // Least-squares fit of a step path (one level per node) to contract average rates.
  // obs: [{type, start, end, rate, w}], fixes: Map(date -> overnight fix) for elapsed days,
  // spot: level before the first node. Returns levels (%), the overnight rate in force after each node.
  function fit(asOf, obs, nd, spot, fixes, { lambda = 0.004 } = {}) {
    const J = nd.length + 1; // segment 0 = spot level until first node
    const segOf = (t) => { let k = 0; while (k < nd.length && T(nd[k].eff) <= t) k++; return k; };
    const A = [], y = [], w = [];
    for (const o of obs) {
      const s = T(o.start), e = T(o.end), n = Math.round((e - s) / DAY);
      if (n <= 0) continue;
      const row = new Array(J).fill(0); let known = 0;
      for (let t = s; t < e; t += DAY) {
        const d = iso(t);
        if (t <= T(asOf)) { const f = fixes.get(d) ?? lastFixBefore(fixes, d) ?? spot; known += f; }
        else row[segOf(t)] += 1;
      }
      const unk = row.reduce((a, b) => a + b, 0);
      if (unk < 1) continue;
      A.push(row.map((x) => x / n)); y.push(o.rate - known / n); w.push(o.w ?? 1);
    }
    // normal equations with an anchor on the spot level and a small first-difference penalty
    const M = Array.from({ length: J }, () => new Array(J).fill(0)), b = new Array(J).fill(0);
    A.forEach((row, i) => { for (let p = 0; p < J; p++) { if (!row[p]) continue; b[p] += w[i] * row[p] * y[i]; for (let q = 0; q < J; q++) if (row[q]) M[p][q] += w[i] * row[p] * row[q]; } });
    const anchor = 50; M[0][0] += anchor; b[0] += anchor * spot;
    for (let k = 1; k < J; k++) { const l = nd[k - 1]?.kind === "fwd" ? lambda * 0.2 : lambda; M[k][k] += l; M[k - 1][k - 1] += l; M[k][k - 1] -= l; M[k - 1][k] -= l; }
    for (let k = 0; k < J; k++) M[k][k] += 1e-9;
    return solve(M, b);
  }
  function lastFixBefore(fixes, d) { let best = null, bd = ""; for (const [k, v] of fixes) if (k <= d && k > bd) { bd = k; best = v; } return best; }
  function solve(M, b) {
    const n = b.length, a = M.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
      [a[c], a[p]] = [a[p], a[c]];
      for (let r = 0; r < n; r++) if (r !== c) { const f = a[r][c] / a[c][c]; for (let k = c; k <= n; k++) a[r][k] -= f * a[c][k]; }
    }
    return a.map((r, i) => r[n] / r[i]);
  }

  // price of contract c on date d (or the last date before), from hist
  function pxOn(h, d) { if (!h?.d?.length) return null; let i = h.d.length - 1; while (i >= 0 && h.d[i] > d) i--; return i >= 0 ? h.p[i] : null; }
  function dateBack(dates, asOf, kind) {
    const ds = dates.filter((d) => d <= asOf); if (!ds.length) return null;
    const i = ds.length - 1;
    if (kind === "1D") return ds[i - 1] ?? null;
    if (kind === "WTD") { const wd = new Date(T(asOf)).getUTCDay(); const lastFri = addD(asOf, -(((wd + 2) % 7) || 7)); return ds.filter((d) => d <= lastFri).at(-1) ?? null; }
    if (kind === "MTD") return ds.filter((d) => d < asOf.slice(0, 7) + "-01").at(-1) ?? null;
    if (kind === "1M") { const t = addD(asOf, -30); return ds.filter((d) => d <= t).at(-1) ?? null; }
    if (kind === "3M") { const t = addD(asOf, -91); return ds.filter((d) => d <= t).at(-1) ?? null; }
    return null;
  }
  // all trade dates seen in the strip (union of the liquid contracts)
  function tradeDates(D) {
    const s = new Set();
    for (const c of D.contracts) if (c.type !== "ZQ" && D.hist[c.s]?.d?.length > 100) D.hist[c.s].d.forEach((d) => s.add(d));
    return [...s].sort();
  }

  // overnight fixes map and spreads to the target midpoint
  function fixMaps(D, asOf) {
    const sofr = new Map(), effr = new Map();
    const bands = []; // [date, range in force]
    for (const r of D.fix?.effr || []) if (r[0] <= asOf) { effr.set(r[0], r[1]); if (r[2] != null) bands.push([r[0], [r[2], r[3]]]); }
    const pubTo = bands.at(-1)?.[0] || "";
    const dec = FOMC.filter((m) => m.d < asOf && addD(m.d, 1) > pubTo); // decided, but the new range is not in the fixings yet
    for (const m of dec) if (m.out) bands.push([addD(m.d, 1), m.out]);
    const pending = (m) => bands.length > 0 && !m.out && dec.includes(m);
    const midOn = (d) => { const b = bands.filter((x) => x[0] <= d).at(-1) || bands[0]; return b ? (b[1][0] + b[1][1]) / 2 : null; };
    const band = bands.at(-1)?.[1] || null;
    for (const r of D.fix?.sofr || []) if (r[0] <= asOf) sofr.set(r[0], r[1]);
    const mid = band ? (band[0] + band[1]) / 2 : null;
    const lastN = (m, n) => [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-n).map((x) => x[1]);
    const avg = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
    // spreads use the midpoint in force on each fixing's own date, so a move in the range does not leak into them
    const over = (m, n) => avg([...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-n).map(([d, v]) => v - midOn(d)));
    const spotOf = (m) => (mid == null ? avg(lastN(m, 5)) : mid + over(m, 5));
    const sofrSpot = spotOf(sofr), effrSpot = spotOf(effr);
    const res = { sofr, effr, band, mid, pending, sofrSpot, effrSpot, sofrSpread: mid == null ? 0.07 : over(sofr, 20), effrSpread: mid == null ? 0.005 : over(effr, 20) };
    // elapsed days under the new range that have no fixing yet accrue at the new level, not the last old fixing
    for (const m of dec) if (m.out) { const e = addD(m.d, 1); if (e <= asOf) for (const [mp, s] of [[sofr, sofrSpot], [effr, effrSpot]]) if (![...mp.keys()].some((k) => k >= e)) mp.set(e, s); }
    return res;
  }

  // Market-implied path at date asOf. src: "SOFR" (SR1 + SR3) or "FF" (ZQ).
  function marketPath(D, asOf, { src = "SOFR", vol = 0.009 } = {}) {
    const F = fixMaps(D, asOf);
    const cs = D.contracts.filter((c) => (src === "FF" ? c.type === "ZQ" : c.type !== "ZQ") && c.end > asOf);
    const nd = nodes(asOf, cs, F.pending).filter((n) => src !== "FF" || n.d < "2027-11-01");
    const obs = [];
    for (const c of cs) {
      const p = pxOn(D.hist[c.s], asOf); if (p == null) continue;
      const age = D.hist[c.s].d.filter((d) => d <= asOf).at(-1);
      if (!age || T(asOf) - T(age) > 10 * DAY) continue; // stale quote
      let rate = imp(p);
      if (c.type === "SR3") rate -= convexity(asOf, c.start, c.end, vol) + compAdj(rate, c.start, c.end);
      const thin = c.type === "SR3" && c.start > "2032-01-01";
      obs.push({ s: c.s, type: c.type, start: c.start, end: c.end, rate, w: c.type === "SR1" ? 1.5 : thin ? 0.3 : 1 });
    }
    const spot = src === "FF" ? F.effrSpot : F.sofrSpot, fixes = src === "FF" ? F.effr : F.sofr;
    const lv = fit(asOf, obs, nd, spot, fixes);
    const spread = src === "FF" ? F.effrSpread : F.sofrSpread;
    const mid0 = F.mid ?? spot - spread;
    const path = nd.map((n, k) => ({ ...n, rate: lv[k + 1], mid: lv[k + 1] - spread }));
    path.forEach((n, k) => { n.step = (n.mid - (k ? path[k - 1].mid : mid0)) * 100; n.cum = (n.mid - mid0) * 100; });
    // residuals for diagnostics
    const resid = obs.map((o) => ({ s: o.s, bp: (o.rate - avgOnPath(asOf, o.start, o.end, path, spot, fixes, "rate")) * 100 }));
    return { asOf, src, spot, spread, mid0, band: F.band, path, resid, fix: F };
  }

  // average of a path's overnight rate over [start, end) with elapsed days at the fixes
  function avgOnPath(asOf, start, end, path, spot, fixes, key = "rate", shift = 0) {
    let s = T(start), e = T(end), sum = 0, n = 0, k = 0;
    for (let t = s; t < e; t += DAY) {
      const d = iso(t);
      let v;
      if (t <= T(asOf)) v = fixes.get(d) ?? lastFixBefore(fixes, d) ?? spot;
      else { while (k < path.length && T(path[k].eff) <= t) k++; v = k ? path[k - 1][key] + shift : spot; }
      sum += v; n++;
    }
    return sum / n;
  }

  // Value every contract under a given target-midpoint path (array aligned with mkt.path; mids in %)
  function valueStrip(D, mkt, mids, { vol = 0.009 } = {}) {
    const path = mkt.path.map((n, k) => ({ ...n, rate: mids[k] + mkt.spread }));
    return D.contracts.filter((c) => c.type !== "ZQ" && c.end > mkt.asOf).map((c) => {
      const p = pxOn(D.hist[c.s], mkt.asOf); if (p == null) return null;
      let r = avgOnPath(mkt.asOf, c.start, c.end, path, mkt.spot, mkt.fix.sofr);
      if (c.type === "SR3") r += convexity(mkt.asOf, c.start, c.end, vol) + compAdj(r, c.start, c.end);
      const fair = 100 - r;
      return { s: c.s, type: c.type, start: c.start, mkt: p, fair, dPx: fair - p, dBp: (p - fair) * 100, pnl: (fair - p) * 100 * (c.type === "SR1" ? 41.67 : 25) };
    }).filter(Boolean);
  }

  // Inertial Taylor-type rule on a meeting grid. Inputs in % (pce0 now, pceEnd at horizon months, u0, uEnd, rstar).
  function rulePath(mkt, { pce0 = 3.3, pceEnd = 2.4, uNow = 4.1, uEnd = 4.3, ustar = 4.2, rstar = 1.0, rho = 0.8, months = 24 } = {}) {
    // shadow rate follows an inertial rule (rho per quarter); the policy rate is the shadow rounded
    // to 25bp steps at decision meetings, and the shadow itself on the far quarterly nodes
    const out = []; let sh = mkt.mid0, prev = T(mkt.asOf); const t0 = prev;
    for (const n of mkt.path) {
      const t = T(n.eff), m = Math.min(1, (t - t0) / (months * 30.4 * DAY));
      const pi = pce0 + (pceEnd - pce0) * (1 - Math.exp(-3 * m)) / (1 - Math.exp(-3));
      const u = uNow + (uEnd - uNow) * Math.min(1, m * 1.4);
      const star = rstar + pi + 0.5 * (pi - 2) + 2 * (ustar - u);
      const r = Math.pow(rho, (t - prev) / (91 * DAY)); prev = t;
      sh = r * sh + (1 - r) * star;
      out.push(n.kind === "fomc" ? mkt.mid0 + Math.round((sh - mkt.mid0) / 0.25) * 0.25 : sh);
    }
    return out;
  }
  // Build a path (mids, %) from per-meeting moves in bp for FOMC nodes; far nodes drift toward an anchor
  function movesPath(mkt, moves, { tailTo = null } = {}) {
    const out = []; let i = mkt.mid0, last = null;
    mkt.path.forEach((n, k) => {
      if (n.kind === "fomc") { i += (moves[k] || 0) / 100; last = i; }
      else if (tailTo != null) i = i + (tailTo - i) * 0.25;
      out.push(i);
    });
    return out;
  }

  return { FOMC, imp, compAdj, movesPath, convexity, nodes, fit, marketPath, valueStrip, rulePath, pxOn, dateBack, tradeDates, avgOnPath, fixMaps };
});
