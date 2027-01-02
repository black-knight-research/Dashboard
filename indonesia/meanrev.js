/* Mean reversion on the Indonesia tab: scans the 5s10s government curve from data/curves.json with the rules from the FX tab
   (fx/meanrev.js), on the spread in basis points. Single yields are left out because they lost money in the back-test; their
   results are in the table on the page. |z| >= 2 against the 20-day average at a close, trade against it at the next close,
   leave when z is back through 0 or after 60 sessions. */
(() => {
  const $ = (i) => document.getElementById(i), L = 20, Z = 2, M = 60, COST = 3;
  const px = (x, v) => (v < -0.05 ? "−" : "") + Math.abs(v).toFixed(1) + "bp", bp = (v) => (Math.abs(v) < 0.05 ? "" : v > 0 ? "+" : "−") + Math.abs(v).toFixed(1) + "bp";
  const sg = (v) => (v < 0 ? "−" : "+") + Math.abs(v).toFixed(1), cls = (v) => (v < 0 ? "neg" : "pos");
  const day = (s, y = true) => new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(y ? { year: "numeric" } : {}), timeZone: "UTC" });
  let R = [], sel = null;
  function bands(c) {
    const lp = c, z = [], m = [], s = [];
    for (let i = 0; i < c.length; i++) {
      if (i < L - 1) { z.push(null); m.push(null); s.push(null); continue; }
      let a = 0, v = 0; for (let k = i - L + 1; k <= i; k++) a += lp[k]; a /= L;
      for (let k = i - L + 1; k <= i; k++) v += (lp[k] - a) ** 2; v = Math.sqrt(v / (L - 1));
      z.push(v > 0 ? (lp[i] - a) / v : 0); m.push(a); s.push(v);
    }
    return { z, m, s };
  }
  // same engine as the back-test; "new" = signal at the latest close, not entered yet
  function sim(c, z) {
    const n = c.length, T = []; let t = L - 1;
    while (t < n) {
      if (Math.abs(z[t]) < Z) { t++; continue; }
      const s = z[t] > 0 ? -1 : 1, i = t + 1; if (i >= n) { T.push({ s, t, why: "new" }); break; }
      let j = i, why = "open";
      while (j < n - 1) { j++; if (s * z[j - 1] >= 0) { why = "mean"; break; } if (j - i >= M) { why = "time"; break; } }
      T.push({ s, t, i, j, why, ret: s * (c[j] - c[i]) - COST });
      if (why === "open") break;
      t = j; while (t < n && Math.abs(z[t]) >= Z) t++;
    }
    return T;
  }
  const key = (x) => x.k + x.t + x.kind, side = (x) => (x.s > 0 ? "Steepener" : "Flattener");
  function item(x) {
    let a = `<span class="num">${px(x, x.c.at(-1))}</span>`, m; const mean = px(x, x.m.at(-1));
    if (x.kind === "log") { a = `<span class="${cls(x.ret)}">${bp(x.ret)}</span>`; m = `${x.why === "mean" ? "Returned to average" : "Closed after 60 days"}. ${day(x.d[x.i], false)} at ${px(x, x.c[x.i])} to ${day(x.d[x.j], false)} at ${px(x, x.c[x.j])}`; }
    else if (x.kind === "watch") m = `${sg(x.z.at(-1))} standard deviations from its average of ${mean}. Needs ${x.s > 0 ? "−" : "+"}2.0`;
    else if (x.why === "new") m = `Signal ${day(x.d[x.t], false)}, ${sg(x.z[x.t])} standard deviations. Enter at the next close, target the average, now ${mean}`;
    else m = `Entered ${day(x.d[x.i], false)} at ${px(x, x.c[x.i])}, ${bp(x.ret)} so far. Target the average, now ${mean}`;
    return `<button type="button" class="rt-it" data-k="${key(x)}" aria-pressed="${!!sel && key(sel) === key(x)}"><span class="a"><b>${side(x)} ${x.name}${x.tag ? `<i class="rt-lc">${x.tag}</i>` : ""}</b>${a}</span><span class="m">${m}</span></button>`;
  }
  const of = (k) => R.filter((x) => x.kind === k);
  function list() {
    const G = (h, a) => (a.length ? `<h3>${h}</h3>` + a.map(item).join("") : ""), now = of("now");
    $("mrList").innerHTML = (now.length ? "" : `<h3>Trades now</h3><p class="mute" style="margin:0 0 6px">None open.</p>`) + G("Trades now", now) + G("Close to a signal", of("watch")) + G("Latest closed trades", of("log").slice(0, 4));
  }
  function chart() {
    const x = sel; if (!x) { $("mrCap").innerHTML = $("mrChart").innerHTML = ""; return; }
    const nar = $("mrChart").clientWidth < 520, W = nar ? 420 : 760, H = nar ? 290 : 300, RM = 92, T = 12, B = 24, n0 = x.c.length, a = Math.max(L - 1, n0 - (nar ? 80 : 120)), n = n0 - a;
    const up = [], dn = [], mi = [], c = x.c.slice(a), d = x.d.slice(a);
    for (let i = a; i < n0; i++) { mi.push(x.m[i]); up.push(x.m[i] + Z * x.s2[i]); dn.push(x.m[i] - Z * x.s2[i]); }
    let lo = Math.min(...dn, ...c), hi = Math.max(...up, ...c); const pad = (hi - lo) * 0.05; lo -= pad; hi += pad;
    const X = (i) => ((i + 0.5) * (W - RM)) / n, Y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B), P = (q) => q.map((v, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1)).join("");
    let g = `<path d="${P(up)}${dn.map((v, i) => [i, v]).reverse().map(([i, v]) => "L" + X(i).toFixed(1) + " " + Y(v).toFixed(1)).join("")}Z" fill="var(--rule)" opacity=".35"/><path d="${P(mi)}" fill="none" stroke="var(--blue)" stroke-width="1.3" stroke-dasharray="5 4"/><path d="${P(c)}" fill="none" stroke="var(--ink)" stroke-width="1.8" stroke-linejoin="round"/>`;
    let pm = "", lx = -99; d.forEach((q, i) => { const mo = q.slice(0, 7); if (mo !== pm) { if (pm && X(i) - lx > 52 && X(i) < W - RM - 24) { g += `<text x="${X(i)}" y="${H - 6}">${new Date(q + "T00:00:00Z").toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" })}</text>`; lx = X(i); } pm = mo; } });
    const ls = [[up.at(-1), "Flatten above", "var(--mute)"], [mi.at(-1), "Average", "var(--blue)"], [dn.at(-1), "Steepen below", "var(--mute)"]], ly = ls.map((l) => Y(l[0]));
    ly[1] = Math.max(ly[1], ly[0] + 28); ly[2] = Math.max(ly[2], ly[1] + 28); const ov = ly[2] + 14 - (H - 4); if (ov > 0) { ly[2] -= ov; ly[1] = Math.min(ly[1], ly[2] - 28); ly[0] = Math.min(ly[0], ly[1] - 28); }
    ls.forEach((l, i) => { g += `<text x="${W - RM + 5}" y="${ly[i] + 1}" style="fill:${l[2]}">${l[1]}</text><text x="${W - RM + 5}" y="${ly[i] + 14}" style="fill:${l[2]};font-weight:600">${px(x, l[0])}</text>`; });
    const mk = (i, s) => { i -= a; if (!(i >= 0)) return; const r = X(i) > W - RM - 100, hiP = c[i] > mi[i]; g += `<circle cx="${X(i)}" cy="${Y(c[i])}" r="4.5" fill="var(--bg)" stroke="var(--ink)" stroke-width="2"/><text x="${X(i) + (r ? -8 : 8)}" y="${Y(c[i]) + (hiP ? -9 : 19)}" text-anchor="${r ? "end" : "start"}" style="fill:var(--ink);font-weight:600;paint-order:stroke;stroke:var(--bg);stroke-width:3px">${s}</text>`; };
    if (x.i != null && x.i < n0) { mk(x.i, `${side(x)} ${px(x, x.c[x.i])}`); if (x.why !== "open") mk(x.j, `Close ${px(x, x.c[x.j])}`); } else if (x.why === "new") mk(x.t, `${side(x)} signal`);
    $("mrCap").innerHTML = `<b>${x.name}</b><span>10Y minus 5Y government yield. Since June 2024: 27 trades, 78% won, +3.7bp on average</span>`;
    $("mrChart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${x.name} daily closes with the 20-day average ${px(x, mi.at(-1))} and the two-standard-deviation band from ${px(x, dn.at(-1))} to ${px(x, up.at(-1))}">${g}</svg>`;
  }
  // as in scripts/range-asia.mjs: completed days only, and one-day spikes that reverse the next day are bad prints
  const sgt = new Date(Date.now() + 8 * 3600e3).toISOString(), today = sgt.slice(0, 10), done = sgt.slice(11, 16) >= "18:30", med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  function leg(h, i) {
    let k = h.d.map((_, n) => n).filter((n) => h.v[n][i] != null && !/-(12-25|01-01)$/.test(h.d[n]) && (h.d[n] < today || (h.d[n] === today && done))); const v = (n) => h.v[n][i] * 100;
    const big = Math.max(10, 8 * med(k.slice(1).map((n, q) => Math.abs(v(n) - v(k[q])))));
    k = k.filter((n, q) => { const p = k[q - 1], r = k[q + 1]; if (p == null || r == null) return true; const a = v(n) - v(p), b = v(n) - v(r); return !(a * b > 0 && Math.min(Math.abs(a), Math.abs(b)) > big); });
    return new Map(k.map((n) => [h.d[n], v(n)]));
  }
  fetch("data/curves.json?t=" + Math.floor(Date.now() / 6e5), { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject())).then((C) => {
    const h = C.curves.bm.hist, a = leg(h, C.key.indexOf(5)), b10 = leg(h, C.key.indexOf(10)), d = [...b10.keys()].filter((x) => a.has(x)), c = d.map((x) => b10.get(x) - a.get(x)); if (c.length < 60) throw 0;
    const b = bands(c), base = { k: "5s10s", name: "INDOGB 5s10s", tag: "Low confidence", d, c, z: b.z, m: b.m, s2: b.s }, T = sim(c, b.z), last = T.at(-1), live = last && (last.why === "new" || last.why === "open"), zn = b.z.at(-1);
    T.forEach((t) => { if (t.why !== "new" && t.why !== "open") R.push({ ...base, ...t, kind: "log" }); }); R.reverse();
    if (live) R.push({ ...base, ...last, kind: "now" }); else if (Math.abs(zn) >= 1.5 && Math.abs(zn) < Z) R.push({ ...base, s: zn > 0 ? -1 : 1, t: c.length - 1, kind: "watch" });
    const now = of("now")[0], nw = now?.why === "new", stale = (Date.parse(today) - Date.parse(d.at(-1))) / 864e5 > 15;
    $("mrStatus").classList.toggle("on", !!nw && !stale);
    $("mrStatus").innerHTML = `<b>${stale ? "Prices are out of date" : nw ? `New signal: ${side(now).toLowerCase()} INDOGB 5s10s` : now ? `No new signal, one ${side(now).toLowerCase()} open` : "No new signal on the curve"}</b><span>Closing yields, ${day(d.at(-1))}. Curve checked; single yields are hidden because they lost money in the back-test</span>`;
    sel = now || of("watch")[0] || of("log")[0] || null; list(); chart();
  }).catch(() => { $("mrStatus").innerHTML = "<b>Scan not available</b><span>Prices did not load. Try again after the next refresh.</span>"; });
  $("mrList").addEventListener("click", (e) => { const t = e.target.closest(".rt-it"); if (!t) return; sel = R.find((x) => key(x) === t.dataset.k); list(); chart(); $("mrList").querySelector("[aria-pressed=true]")?.focus({ preventScroll: true }); });
  let w = innerWidth; addEventListener("resize", () => { if (Math.abs(innerWidth - w) > 60) { w = innerWidth; chart(); } });
})();
