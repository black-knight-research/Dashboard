/* Mean reversion on the Macro tab: scans data/macro.json in the browser with the rules from the FX tab (fx/meanrev.js).
   Only oil is scanned. Gold, silver and all government yields are left out because they lost money in the back-test;
   their results are in the table below the list. 20-day z-score of the log close: |z| >= 2 at a close, trade against it at
   the next close, leave when z is back through 0 or after 60 sessions. Back-test figures run to 31 Dec 2026. */
(() => {
  const $ = (i) => document.getElementById(i), L = 20, Z = 2, M = 60, COST = 5e-4, SHOW = ["wti", "brent"];
  const PAIR = { wti: [72, 0.67, 0.0106], brent: [70, 0.59, 0.0057] };
  // name, trades, won %, average trade, profit factor, t-stat, unit, reading
  const ROWS = [
    ["Oil, to 2017", 223, 60, -0.02, 0.99, 0.0, "%", "WTI from 2000, Brent from 2007: no edge"],
    ["Oil, 2018 to 2026", 142, 63, 0.82, 1.27, 0.7, "%", "Positive, but too few trades to tell from luck"],
    ["Oil, spot prices", 146, 62, 0.37, 1.11, 0.3, "%", "US energy agency prices, 2018 on, no futures roll: less than half the gain"],
    ["Oil, one day later", 142, 63, 0.23, 1.07, 0.2, "%", "Entering a day late loses most of the gain"],
    ["Oil, with a stop-loss", 164, 56, 0.27, 1.08, 0.3, "%", "Two standard deviations against: smaller gain, worst trade still −34%"],
    ["Oil, without the best three", 139, 62, 0.17, 1.05, 0.2, "%", "Three trades made most of the profit"],
    ["Gold and silver, to 2017", 284, 67, 0.47, 1.29, 1.3, "%", "Worked before 2018"],
    ["Gold and silver, 2018 to 2026", 150, 65, -0.41, 0.84, -0.6, "%", "Stopped working: sells lost in the long rally"],
    ["US yields, to 2017", 897, 61, -1.94, 0.78, -1.5, "bp", "2Y, 5Y, 10Y and 30Y from 1990: a loss"],
    ["US yields, 2018 to 2026", 298, 58, -2.99, 0.68, -1.3, "bp", "A larger loss"],
    ["Bund yields, to 2017", 475, 55, -2.68, 0.64, -2.5, "bp", "2Y, 5Y and 10Y from 1997: a clear loss"],
    ["Bund yields, 2018 to 2026", 235, 57, 0.16, 1.04, 0.1, "bp", "Break-even, not enough to offset the earlier loss"],
    ["JGB yields, to 2017", 597, 45, -5.29, 0.31, -4.3, "bp", "2Y, 5Y and 10Y from 1990: a clear loss"],
    ["JGB yields, 2018 to 2026", 205, 46, -1.78, 0.49, -1.9, "bp", "Still a loss"],
    ["OAT yields, two years", 47, 51, -3.26, 0.63, -0.7, "bp", "This page's own history, the only daily data found: a loss"],
  ];
  const px = (x, v) => v.toLocaleString("en-US", { minimumFractionDigits: x.dp, maximumFractionDigits: x.dp });
  const pc = (v, d = 2) => (Math.abs(v * 100) < 0.5 / 10 ** d ? "" : v > 0 ? "+" : "−") + Math.abs(v * 100).toFixed(d) + "%", p0 = (v) => Math.round(v * 100) + "%";
  const sg = (v) => (v < 0 ? "−" : "+") + Math.abs(v).toFixed(1), cls = (v) => (v < 0 ? "neg" : "pos");
  const day = (s, y = true) => new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(y ? { year: "numeric" } : {}), timeZone: "UTC" });
  let R = [], sel = null;
  function bands(c) {
    const lp = c.map(Math.log), z = [], m = [], s = [];
    for (let i = 0; i < c.length; i++) {
      if (i < L - 1) { z.push(null); m.push(null); s.push(null); continue; }
      let a = 0, v = 0; for (let k = i - L + 1; k <= i; k++) a += lp[k]; a /= L;
      for (let k = i - L + 1; k <= i; k++) v += (lp[k] - a) ** 2; v = Math.sqrt(v / (L - 1));
      z.push(v > 0 ? (lp[i] - a) / v : 0); m.push(a); s.push(v);
    }
    return { z, m, s };
  }
  // same engine as the back-test; "new" = signal at the latest close, not entered yet
  function sim(c, z, cost) {
    const n = c.length, T = []; let t = L - 1;
    while (t < n) {
      if (Math.abs(z[t]) < Z) { t++; continue; }
      const s = z[t] > 0 ? -1 : 1, i = t + 1; if (i >= n) { T.push({ s, t, why: "new" }); break; }
      let j = i, why = "open";
      while (j < n - 1) { j++; if (s * z[j - 1] >= 0) { why = "mean"; break; } if (j - i >= M) { why = "time"; break; } }
      T.push({ s, t, i, j, why, ret: s * (c[j] / c[i] - 1) - cost });
      if (why === "open") break;
      t = j; while (t < n && Math.abs(z[t]) >= Z) t++;
    }
    return T;
  }
  const key = (x) => x.k + x.t + x.kind, side = (x) => (x.s > 0 ? "Buy" : "Sell");
  function item(x) {
    let a = `<span class="num">${px(x, x.c.at(-1))}</span>`, m; const mean = px(x, Math.exp(x.m.at(-1)));
    if (x.kind === "log") { a = `<span class="${cls(x.ret)}">${pc(x.ret, 1)}</span>`; m = `${x.why === "mean" ? "Returned to average" : "Closed after 60 days"}. ${day(x.d[x.i], false)} at ${px(x, x.c[x.i])} to ${day(x.d[x.j], false)} at ${px(x, x.c[x.j])}`; }
    else if (x.kind === "watch") m = `${sg(x.z.at(-1))} standard deviations from its average of ${mean}. Needs ${x.s > 0 ? "−" : "+"}2.0`;
    else if (x.why === "new") m = `Signal ${day(x.d[x.t], false)}, ${sg(x.z[x.t])} standard deviations. Enter at the next close, target the average, now ${mean}`;
    else m = `Entered ${day(x.d[x.i], false)} at ${px(x, x.c[x.i])}, ${pc(x.ret, 1)} so far. Target the average, now ${mean}`;
    return `<button type="button" class="rt-it" data-k="${key(x)}" aria-pressed="${!!sel && key(sel) === key(x)}"><span class="a"><b>${side(x)} ${x.name}${x.tag ? `<i class="rt-lc">${x.tag}</i>` : ""}</b>${a}</span><span class="m">${m}</span></button>`;
  }
  const of = (k) => R.filter((x) => x.kind === k);
  function list() {
    const G = (h, a) => (a.length ? `<h3>${h}</h3>` + a.map(item).join("") : ""), now = of("now"), w = of("watch");
    $("mrList").innerHTML = (now.length ? "" : `<h3>Trades now</h3><p class="mute" style="margin:0 0 6px">None open.</p>`) + G("Trades now", now) + G("Close to a signal", w) + G("Latest closed trades", of("log").slice(0, now.length + w.length > 1 ? 3 : 4));
  }
  function chart() {
    const x = sel; if (!x) { $("mrCap").innerHTML = $("mrChart").innerHTML = ""; return; } const q = PAIR[x.k];
    const nar = $("mrChart").clientWidth < 520, W = nar ? 420 : 760, H = nar ? 290 : 300, RM = 64, T = 12, B = 24, n0 = x.c.length, a = Math.max(L - 1, n0 - (nar ? 80 : 120)), n = n0 - a;
    const up = [], dn = [], mi = [], c = x.c.slice(a), d = x.d.slice(a);
    for (let i = a; i < n0; i++) { mi.push(Math.exp(x.m[i])); up.push(Math.exp(x.m[i] + Z * x.s2[i])); dn.push(Math.exp(x.m[i] - Z * x.s2[i])); }
    let lo = Math.min(...dn, ...c), hi = Math.max(...up, ...c); const pad = (hi - lo) * 0.05; lo -= pad; hi += pad;
    const X = (i) => ((i + 0.5) * (W - RM)) / n, Y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B), P = (q) => q.map((v, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1)).join("");
    let g = `<path d="${P(up)}${dn.map((v, i) => [i, v]).reverse().map(([i, v]) => "L" + X(i).toFixed(1) + " " + Y(v).toFixed(1)).join("")}Z" fill="var(--rule)" opacity=".35"/><path d="${P(mi)}" fill="none" stroke="var(--blue)" stroke-width="1.3" stroke-dasharray="5 4"/><path d="${P(c)}" fill="none" stroke="var(--ink)" stroke-width="1.8" stroke-linejoin="round"/>`;
    let pm = "", lx = -99; d.forEach((q, i) => { const mo = q.slice(0, 7); if (mo !== pm) { if (pm && X(i) - lx > 52 && X(i) < W - RM - 24) { g += `<text x="${X(i)}" y="${H - 6}">${new Date(q + "T00:00:00Z").toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" })}</text>`; lx = X(i); } pm = mo; } });
    const ls = [[up.at(-1), "Sell above", "var(--mute)"], [mi.at(-1), "Average", "var(--blue)"], [dn.at(-1), "Buy below", "var(--mute)"]], ly = ls.map((l) => Y(l[0]));
    ly[1] = Math.max(ly[1], ly[0] + 28); ly[2] = Math.max(ly[2], ly[1] + 28); const ov = ly[2] + 14 - (H - 4); if (ov > 0) { ly[2] -= ov; ly[1] = Math.min(ly[1], ly[2] - 28); ly[0] = Math.min(ly[0], ly[1] - 28); }
    ls.forEach((l, i) => { g += `<text x="${W - RM + 5}" y="${ly[i] + 1}" style="fill:${l[2]}">${l[1]}</text><text x="${W - RM + 5}" y="${ly[i] + 14}" style="fill:${l[2]};font-weight:600">${px(x, l[0])}</text>`; });
    const mk = (i, s) => { i -= a; if (!(i >= 0)) return; const r = X(i) > W - RM - 100, hiP = c[i] > mi[i]; g += `<circle cx="${X(i)}" cy="${Y(c[i])}" r="4.5" fill="var(--bg)" stroke="var(--ink)" stroke-width="2"/><text x="${X(i) + (r ? -8 : 8)}" y="${Y(c[i]) + (hiP ? -9 : 19)}" text-anchor="${r ? "end" : "start"}" style="fill:var(--ink);font-weight:600;paint-order:stroke;stroke:var(--bg);stroke-width:3px">${s}</text>`; };
    if (x.i != null && x.i < n0) { mk(x.i, `${side(x)} ${px(x, x.c[x.i])}`); if (x.why !== "open") mk(x.j, `Close ${px(x, x.c[x.j])}`); } else if (x.why === "new") mk(x.t, `${side(x)} signal`);
    $("mrCap").innerHTML = `<b>${x.name}</b><span>Since 2018: ${q[0]} trades, ${p0(q[1])} won, ${pc(q[2])} on average</span>`;
    $("mrChart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${x.name} daily closes with the 20-day average ${px(x, mi.at(-1))} and the two-standard-deviation band from ${px(x, dn.at(-1))} to ${px(x, up.at(-1))}">${g}</svg>`;
  }
  function record() {
    $("mrRec").innerHTML = `<b>Track record: no proven edge in oil and losses elsewhere, so use this as a prompt to research, not a signal to act on.</b> Since 2018, 142 oil trades won 63% of the time and returned +0.82% on average after costs, but from 2000 to 2017 the same rules made nothing. Winners averaged +6.2%, losers −8.2%, and the worst trade returned −42%. Gold, silver and government yields lost money, so they are not listed.`;
    const num = (v, u) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(2) + u;
    $("mrTab").innerHTML = `<thead><tr><th>Test</th><th class="r">Trades</th><th class="r">Won</th><th class="r">Average trade</th><th class="r">Profit factor</th><th class="r">t-stat</th><th>What it shows</th></tr></thead><tbody>` + ROWS.map(([n, c, w, a, f, t, u, s]) => `<tr><td class="w"><b>${n}</b></td><td class="r">${c.toLocaleString("en-US")}</td><td class="r">${w}%</td><td class="r ${cls(a)}">${num(a, u)}</td><td class="r">${f.toFixed(2)}</td><td class="r">${(t < 0 ? "−" : "") + Math.abs(t).toFixed(1)}</td><td class="w">${s}</td></tr>`).join("") + `</tbody>`;
    $("mrWhy").innerHTML = `<p><b>Why it might work.</b> Oil can overshoot on supply scares and forced selling, then give part of the move back once the news is absorbed. The data support this only weakly. Buying after sharp falls returned +1.9% on average since 2018, while selling after sharp rises lost 0.5%, because real supply shocks kept running.</p>
<p><b>Why it is not proven.</b> The t-stat of 0.7 is well short of the usual 2.0 hurdle, and the 95% range for the average trade runs from −1.4% to +3.1%. Random entry dates did as well in 20% of 1,500 tries. Five of the nine years since 2018 made money and 2026 lost. Changing the lookback or trigger turned the gain into a loss in five of the nine combinations tried, so the settings matter too much.</p>
<p><b>Why metals and yields are hidden.</b> A group is left out if it lost money after costs since 2018 or over its full test. Gold and silver worked until 2017, then lost as prices trended upwards. Yields lost because they follow central-bank cycles that run for months, so a sharp move tends to continue. All nine combinations lost money on US and Japanese yields, both before and after 2018.</p>
<p><b>Rules.</b> The same as on the FX tab. When a close is two or more standard deviations from its 20-day average, trade against the move at the next close. Leave at the close after price is back through the average, or after 60 sessions. Price must come back inside the band before a new signal counts. There is no stop-loss, and oil has moved more than 40% against a trade, so size for that.</p>
<p><b>Data and limits.</b> Oil and metals use Yahoo front-month futures. They jump when the contract changes each month, and those jumps count as profit or loss. WTI's one negative close, on 20 April 2020, is left out. Yields are from the Federal Reserve, the Bundesbank and Japan's finance ministry, and their results leave out the income from holding the bond. Cost is 0.05% a round trip for oil and metals and 1bp for yields. The t-stats count trades entered in the same month as one group. The list uses this page's New York closes. Research, not investment advice.</p>`;
  }
  record();
  fetch("data/macro.json?t=" + Math.floor(Date.now() / 6e5), { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject())).then((mac) => {
    const ny = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" })), p2 = (v) => String(v).padStart(2, "0"), today = `${ny.getFullYear()}-${p2(ny.getMonth() + 1)}-${p2(ny.getDate())}`, done = ny.getHours() * 60 + ny.getMinutes() >= 1025;
    let asof = "";
    for (const it of mac.items.filter((v) => SHOW.includes(v.k))) {
      // the feed sends stray bars on 25 December and 1 January, when these markets do not trade a full day
      const d = [], c = []; it.hist.d.forEach((q, i) => { if (it.hist.c[i] > 0 && !/-(12-25|01-01)$/.test(q) && (q < today || (q === today && done))) { d.push(q); c.push(it.hist.c[i]); } });
      if (c.length < 60) continue; if (d.at(-1) > asof) asof = d.at(-1);
      const b = bands(c), base = { k: it.k, name: it.name, tag: "Low confidence", dp: it.dp, d, c, z: b.z, m: b.m, s2: b.s }, T = sim(c, b.z, COST), last = T.at(-1), live = last && (last.why === "new" || last.why === "open");
      T.forEach((t) => { if (t.why !== "new" && t.why !== "open") R.push({ ...base, ...t, kind: "log" }); });
      const zn = b.z.at(-1); if (live) R.push({ ...base, ...last, kind: "now" }); else if (Math.abs(zn) >= 1.5 && Math.abs(zn) < Z) R.push({ ...base, s: zn > 0 ? -1 : 1, t: c.length - 1, kind: "watch" });
    }
    if (!asof) throw 0;
    // leave out a contract whose prices stopped more than four days before the other
    const old = new Set(R.filter((x) => Date.parse(asof) - Date.parse(x.d.at(-1)) > 4 * 864e5).map((x) => x.name)); R = R.filter((x) => !old.has(x.name));
    const end = (x) => (x.kind === "log" ? x.d[x.j] : x.d[x.t]); R.sort((a, b) => (end(a) < end(b) ? 1 : -1));
    const nw = of("now").filter((x) => x.why === "new"), hid = mac.items.length - SHOW.length;
    $("mrStatus").classList.toggle("on", nw.length > 0);
    $("mrStatus").innerHTML = `<b>${nw.length ? `New signal${nw.length > 1 ? "s" : ""}: ${nw.map((x) => side(x).toLowerCase() + " " + x.name).join(", ")}` : "No new signal in oil"}</b><span>New York close, ${day(asof)}. ${old.size ? `${[...old].join(" and ")} left out because prices are out of date` : "WTI and Brent checked"}; the other ${hid} instruments are hidden because they lost money in the back-test</span>`;
    sel = of("now")[0] || of("watch")[0] || of("log")[0] || null; list(); chart();
  }).catch(() => { $("mrStatus").innerHTML = "<b>Scan not available</b><span>Prices did not load. Try again after the next refresh.</span>"; });
  $("mrList").addEventListener("click", (e) => { const t = e.target.closest(".rt-it"); if (!t) return; sel = R.find((x) => key(x) === t.dataset.k); list(); chart(); $("mrList").querySelector("[aria-pressed=true]")?.focus({ preventScroll: true }); });
  let w = innerWidth; addEventListener("resize", () => { if (Math.abs(innerWidth - w) > 60) { w = innerWidth; chart(); } });
})();
