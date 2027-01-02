/* Mean reversion on the FX tab: scans data/fx.json in the browser with the rules tested in data/meanrev-backtest.json.
   20-day z-score of the log close on every pair except the dollar index. Groups differ a lot in the back-test, so each has its own tab and label. Pairs that lost money in the back-test are left out of the scan; their statistics stay in the table. |z| >= 2 at a close, trade against it at the next close, leave when z is back through 0 or after 60 sessions. */
(() => {
  const $ = (i) => document.getElementById(i), L = 20, Z = 2, M = 60, COST = { KRW: 6e-4, TWD: 6e-4, INR: 6e-4, IDR: 8e-4, MYR: 8e-4, THB: 6e-4, MXN: 6e-4 }, COST0 = 3e-4;
  const CROSS = "eurgbp eurchf gbpchf audnzd audcad nzdcad euraud eurcad eurnzd gbpaud gbpcad gbpnzd audchf nzdchf cadchf eurjpy gbpjpy audjpy nzdjpy cadjpy chfjpy".split(" ");
  const ASIA = ["CNH", "CNY", "HKD", "SGD", "KRW", "TWD", "INR", "IDR", "MYR", "THB"], DP = { JPY: 2, KRW: 1, IDR: 0, INR: 2, TWD: 2, THB: 2, MXN: 3 };
  const group = (it) => (CROSS.includes(it.k) ? "cross" : ASIA.includes(it.base) || ASIA.includes(it.quote) ? "asia" : "usd");
  const label = (it) => (it.k === "usdcnh" ? "Not back-tested" : CROSS.includes(it.k) ? "" : it.base === "USD" && ASIA.includes(it.quote) ? "Lost in back-test" : "Low confidence");
  const TABS = [["cross", "Crosses"], ["asia", "Asian FX"], ["usd", "Dollar pairs"]];
  const px = (x, v) => v.toLocaleString("en-US", { minimumFractionDigits: x.dp, maximumFractionDigits: x.dp });
  const pc = (v, d = 2) => (Math.abs(v * 100) < 0.5 / 10 ** d ? "" : v > 0 ? "+" : "−") + Math.abs(v * 100).toFixed(d) + "%", p0 = (v) => Math.round(v * 100) + "%";
  const sg = (v) => (v < 0 ? "−" : "+") + Math.abs(v).toFixed(1), cls = (v) => (v < 0 ? "neg" : "pos");
  const day = (s, y = true) => new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(y ? { year: "numeric" } : {}), timeZone: "UTC" });
  let R = [], sel = null, tab = "cross", BT = null;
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
  const of = (k) => R.filter((x) => x.kind === k && x.g === tab);
  function list() {
    const G = (h, a) => (a.length ? `<h3>${h}</h3>` + a.map(item).join("") : ""), now = of("now"), old = now.slice(5), w = of("watch").slice(0, 3);
    $("mrSeg").innerHTML = TABS.map(([k, n]) => `<button type="button" data-g="${k}" aria-pressed="${k === tab}">${n} (${R.filter((x) => x.g === k && x.kind === "now").length})</button>`).join("");
    $("mrTabNote").textContent = { cross: "The group where the rules made money in the back-test.", asia: "Only EUR/SGD, SGD/JPY and USD/CNH. The other Asian pairs are hidden because they lost money in the back-test; see the statistics below.", usd: "About break-even in the back-test, so these are low confidence." }[tab];
    $("mrList").innerHTML = G("Trades now", now.slice(0, 5)) + (old.length ? `<details class="more" style="margin:6px 0 0"${old.includes(sel) ? " open" : ""}><summary>${old.length} older open trade${old.length > 1 ? "s" : ""}, ${pc(old.reduce((v, x) => v + x.ret, 0) / old.length, 1)} on average so far</summary>${old.map(item).join("")}</details>` : "") + G("Close to a signal", w) + G("Latest closed trades", of("log").slice(0, now.length + w.length > 4 ? 1 : 3));
  }
  function chart() {
    const x = sel; if (!x) { $("mrCap").innerHTML = $("mrChart").innerHTML = ""; return; } const q = BT?.pair?.[x.k];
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
    $("mrCap").innerHTML = `<b>${x.name}</b><span>${q ? `Since 2018: ${q[0]} trades, ${p0(q[1])} won, ${pc(q[2])} on average` : "Not back-tested"}</span>`;
    $("mrChart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${x.name} daily closes with the 20-day average ${px(x, mi.at(-1))} and the two-standard-deviation band from ${px(x, dn.at(-1))} to ${px(x, up.at(-1))}">${g}</svg>`;
  }
  const pick = (g) => { tab = g; sel = of("now")[0] || of("watch")[0] || of("log")[0] || null; list(); chart(); };
  function record(b) {
    BT = b; if (sel) chart(); const A = b.groups.asia, AE = b.groups.asiaEarly, H = b.groups.managed, D = b.groups.usd, SG = b.groups.sgd;
    const a = b.late, e = b.early, yrs = Object.values(b.years), up = yrs.filter((v) => v > 0).length;
    $("mrRec").innerHTML = `<b>Track record: a small, unproven edge on crosses and a loss on Asian pairs, so use this as a prompt to research, not a signal to act on.</b> Since 2018, ${a.n.toLocaleString("en-US")} trades on ${b.pairs} crosses won ${p0(a.win)} of the time and returned ${pc(a.avg)} on average after costs and carry. Winners averaged ${pc(a.avgWin, 1)}, losers ${pc(a.avgLoss, 1)}, and the worst trade returned ${pc(a.worst, 1)}. On seven Asian currencies against the dollar, ${A.n} trades won ${p0(A.win)} of the time but returned ${pc(A.avg)} on average, because the losers (${pc(A.avgLoss, 1)}) were about twice the size of the winners (${pc(A.avgWin, 1)}).`;
    const row = (n, x, s) => `<tr><td class="w"><b>${n}</b></td><td class="r">${x.n.toLocaleString("en-US")}</td><td class="r">${p0(x.win)}</td><td class="r ${cls(x.avg)}">${pc(x.avg)}</td><td class="r">${x.pf.toFixed(2)}</td><td class="r">${x.t.toFixed(1)}</td><td class="w">${s}</td></tr>`;
    $("mrTab").innerHTML = `<thead><tr><th>Test</th><th class="r">Trades</th><th class="r">Won</th><th class="r">Average trade</th><th class="r">Profit factor</th><th class="r">t-stat</th><th>What it shows</th></tr></thead><tbody>`
      + row("Crosses, 1999 to 2017", e, "The period used to choose the settings") + row("Crosses, 2018 to 2026", a, "Not used to choose them: the edge held up")
      + row("Second price source", b.second, "Closing prices from Yahoo, 2018 on, before carry: a weaker edge") + row("Costs of 0.10%", b.cost10, "Instead of 0.03%: most of the edge goes")
      + row("With a stop-loss", b.stop2, "Two standard deviations against: smaller worst loss, about half the return") + row("Asian pairs, to 2017", AE, "Against the dollar, six currencies (early USD/TWD prices are unreliable): a clear loss") + row("Asian pairs, 2018 to 2026", A, "SGD, KRW, TWD, INR, IDR, MYR, THB: still a loss")
      + row("USD/CNY and USD/HKD", H, "Managed or pegged: a loss") + row("EUR/SGD and SGD/JPY", SG, "About break-even") + row("Main dollar pairs", D, "Seven majors and USD/MXN: no edge") + `</tbody>`;
    $("mrWhy").innerHTML = `<p><b>Why it might work.</b> A cross between two non-dollar currencies has no dollar trend in it, so a sharp move is more often temporary flow than a lasting change. The variance ratio tests this: 1.0 is a random walk and less means moves tend to reverse. Over 60 days the crosses average ${b.vr.cross[0].toFixed(2)} before 2018 and ${b.vr.cross[1].toFixed(2)} since, against ${b.vr.usd[0].toFixed(2)} and ${b.vr.usd[1].toFixed(2)} for the main dollar pairs. Asian pairs against the dollar are the opposite, at ${b.vr.asia[0].toFixed(2)} and ${b.vr.asia[1].toFixed(2)}. A likely reason is that central banks smooth those currencies, so a move comes in stages and carries on. Only short stretches reverse: a unit-root test finds a stable long-run level in just ${b.adf[0]} of ${b.pairs} crosses before 2018 and ${b.adf[1]} since.</p>
<p><b>Why most Asian pairs are hidden.</b> Trading against the move lost money on USD/SGD, KRW, TWD, INR, IDR, MYR, THB, CNY and HKD as groups, so they are left out of the list above and only their results are kept. USD/KRW alone was slightly positive, too little to tell from luck. USD/CNH has no long price history to test, but its onshore twin USD/CNY lost. Nine combinations of lookback and trigger were tried on the seven floating Asian pairs since 2018 and all nine lost money, so this is not a matter of settings.</p>
<p><b>Why the crosses are not proven.</b> Many crosses share a currency and trade together, so the t-stats count trades entered in the same month as one group. At ${a.t.toFixed(1)} the cross result misses the usual 2.0 hurdle: the 95% range for the average trade runs from ${pc(a.lo)} to ${pc(a.hi)}. Random entry dates did as well in only ${p0(b.placebo)} of 2,000 tries, and ${up} of the ${yrs.length} years since 2018 made money, which is encouraging but not enough.</p>
<p><b>Rules.</b> When a close is two or more standard deviations from its 20-day average, trade against the move at the next close. Leave at the close after price is back through the average, or after 60 sessions. After a trade, price must come back inside the band before a new signal counts. There is no stop-loss, so size for a loss of 10% or more: the yen crosses fell up to 13% against a trade since 2018, and up to 26% before; USD/MXN moved 24% against one in 2020.</p>
<p><b>Settings and data.</b> Twelve settings were compared on 1999 to 2017 only. All three 20-day versions made money on the crosses, and the middle one was kept. Prices are European Central Bank daily reference rates; USD/TWD is from Yahoo. Carry uses 3-month interbank rates; for SGD, INR, MYR, THB and HKD it uses today's 2-year yield throughout, which is rough, and USD/TWD leaves carry out. Without carry the Asian loss is slightly larger. Cost is 0.03% a round trip, or 0.06% to 0.08% for most Asian pairs and USD/MXN. The list above uses this page's New York closes and leaves out carry. Research, not investment advice.</p>`;
  }
  const get = (u, o) => fetch(u, o).then((r) => (r.ok ? r.json() : Promise.reject()));
  get("data/meanrev-backtest.json?v=2").then(record).catch(() => { $("mrRec").textContent = "Back-test not available."; });
  get("data/fx.json?t=" + Math.floor(Date.now() / 6e5), { cache: "no-store" }).then((fx) => {
    const ny = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" })), p2 = (v) => String(v).padStart(2, "0"), today = `${ny.getFullYear()}-${p2(ny.getMonth() + 1)}-${p2(ny.getDate())}`, done = ny.getHours() * 60 + ny.getMinutes() >= 1025;
    let asof = "", n = 0;
    const pairs = fx.items.filter((v) => v.k !== "dxy"), all = pairs.filter((v) => label(v) !== "Lost in back-test"), hid = pairs.length - all.length;
    for (const it of all) {
      const k = it.k;
      const d = [], c = []; it.hist.d.forEach((q, i) => { if (it.hist.c[i] > 0 && (q < today || (q === today && done))) { d.push(q); c.push(it.hist.c[i]); } });
      if (c.length < 60) continue; n++; if (d.at(-1) > asof) asof = d.at(-1);
      const b = bands(c), base = { k, name: it.name, g: group(it), tag: label(it), dp: DP[it.quote] ?? 4, d, c, z: b.z, m: b.m, s2: b.s }, T = sim(c, b.z, COST[it.quote] ?? COST0), last = T.at(-1), live = last && (last.why === "new" || last.why === "open");
      T.forEach((t) => { if (t.why !== "new" && t.why !== "open") R.push({ ...base, ...t, kind: "log" }); });
      const zn = b.z.at(-1); if (live) R.push({ ...base, ...last, kind: "now" }); else if (Math.abs(zn) >= 1.5 && Math.abs(zn) < Z) R.push({ ...base, s: zn > 0 ? -1 : 1, t: c.length - 1, kind: "watch" });
    }
    // leave out any pair whose prices stopped more than four days before the rest
    const old = new Set(R.filter((x) => Date.parse(asof) - Date.parse(x.d.at(-1)) > 4 * 864e5).map((x) => x.k)); R = R.filter((x) => !old.has(x.k)); n -= old.size;
    const end = (x) => (x.kind === "log" ? x.d[x.j] : x.d[x.t]), az = (x) => Math.abs(x.z.at(-1));
    R.sort((a, b) => (a.kind === "watch" && b.kind === "watch" ? az(b) - az(a) : end(a) < end(b) ? 1 : -1));
    const now = R.filter((x) => x.kind === "now"), nw = now.filter((x) => x.why === "new"), f = nw.filter((x) => x.g === "cross"), weak = nw.length - f.length;
    $("mrStatus").classList.toggle("on", f.length > 0);
    $("mrStatus").innerHTML = `<b>${f.length ? `New signal${f.length > 1 ? "s" : ""}: ${f.map((x) => side(x).toLowerCase() + " " + x.name).join(", ")}` : "No new signal on crosses"}</b><span>New York close, ${day(asof)}. ${n} of ${all.length} pairs checked, ${hid} hidden because they lost money in the back-test${weak ? `. Also ${weak} new signal${weak > 1 ? "s" : ""} in weaker groups: ${nw.filter((x) => x.g !== "cross").map((x) => side(x).toLowerCase() + " " + x.name).join(", ")}` : ""}</span>`;
    pick(tab);
  }).catch(() => { $("mrStatus").innerHTML = "<b>Scan not available</b><span>Prices did not load. Try again after the next refresh.</span>"; });
  $("mrList").addEventListener("click", (e) => { const t = e.target.closest(".rt-it"); if (!t) return; sel = R.find((x) => key(x) === t.dataset.k); list(); chart(); $("mrList").querySelector("[aria-pressed=true]")?.focus({ preventScroll: true }); });
  $("mrSeg").addEventListener("click", (e) => { const t = e.target.closest("button"); if (!t) return; pick(t.dataset.g); $("mrSeg").querySelector("[aria-pressed=true]")?.focus({ preventScroll: true }); });
  let w = innerWidth; addEventListener("resize", () => { if (Math.abs(innerWidth - w) > 60) { w = innerWidth; chart(); } });
})();
