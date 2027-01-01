/* Range trades on the US Rates tab: draws data/range.json, built by us-rates/scripts/range-rates.mjs in every deploy.
   Daily closes only. Futures are shown as prices, packs as average rates, spreads and flies in basis points. */
(() => {
  const $ = (i) => document.getElementById(i), esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const px = (x, v) => (v == null ? "–" : x.u === "px" ? v.toFixed(3) : x.u === "pack" ? v.toFixed(3) + "%" : (v < -0.05 ? "−" : "") + Math.abs(v).toFixed(1) + "bp");
  const pc = (v, d = 1) => (Math.abs(v * 100) < 0.5 / 10 ** d ? "" : v > 0 ? "+" : "−") + Math.abs(v * 100).toFixed(d) + "%", p0 = (v) => Math.round(v * 100) + "%", cls = (v) => (v < 0 ? "neg" : "pos");
  const day = (s, y = true) => new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(y ? { year: "numeric" } : {}), timeZone: "UTC" });
  const Side = (x) => x.side, res = (x) => (x.ret > 0 ? "+" : "−") + Math.abs(x.ret).toFixed(1) + "bp", thing = (x) => ({ px: "Price", pack: "Rate", bp: "Spread" })[x.u];
  const WHAT = { SR3: "3-month SOFR future", SR1: "1-month SOFR future", pack: "Average rate of four quarterly contracts", packsp: "Rate gap between the packs", cal: "Calendar spread", fly: "Butterfly" };
  let J = null, sel = null;
  const key = (x) => x.t + x.side + x.sym + (x.fired || x.sig);
  function item(x) {
    let a, m;
    if (x.t === "log") { a = `<span>${{ target: "Reached target", stop: "Stopped out", time: "Closed after 60 days", open: "Still open" }[x.why]} <span class="${cls(x.ret)}">${res(x)}</span></span>`; m = `Signal ${day(x.sig)}. In at ${px(x, x.en)}, ${x.why === "open" ? "last" : "out at"} ${px(x, x.x)} on ${day(x.out)}`; }
    else if (x.t === "setup") { a = `<span class="num">${px(x, x.close)}</span>`; m = `${thing(x)} turned ${x.edge === "floor" ? "up" : "down"} ${day(x.fired)}. Floor ${px(x, x.S)}, ceiling ${px(x, x.R)}<br>Target ${px(x, x.target)}, stop ${px(x, x.stop)}, reward/risk ${x.rr.toFixed(1)}`; }
    else { a = `<span class="num">${px(x, x.close)}</span>`; m = `${thing(x)} is ${p0(Math.min(1, Math.max(0, x.pos)))} of the way up its range, ${px(x, x.S)} to ${px(x, x.R)}. ${x.edge === "floor" ? "Needs a close above" : "Needs a close below"} ${px(x, x.prev)}`; }
    return `<button type="button" class="rt-it" data-k="${esc(key(x))}" aria-pressed="${!!sel && key(sel) === key(x)}"><span class="a"><b>${Side(x)} ${esc(x.sym)}</b>${a}</span><span class="m">${m}</span></button>`;
  }
  function list() {
    const L = (h, a) => (a.length ? `<h3>${h}</h3>` + a.map(item).join("") : "");
    $("rtList").innerHTML = L("Trades now", J.setups) + L("Near an edge, not turned yet", J.watch) + L("Latest past signals", J.log.slice(0, J.setups.length + J.watch.length > 3 ? 4 : 5));
  }
  function chart() {
    const x = sel, b = x && x.bars; if (!b) { $("rtCap").textContent = ""; $("rtChart").innerHTML = ""; return; }
    const past = x.t === "log", buy = x.edge === "floor", n = b.d.length;
    $("rtCap").innerHTML = `<b>${esc(x.name)}</b><span>${WHAT[x.grp]}, daily close. Floor ${px(x, x.S)}, ceiling ${px(x, x.R)}</span>`;
    const nar = $("rtChart").clientWidth < 520, W = nar ? 420 : 760, H = nar ? 320 : 340, R = 62, T = 14, B = 24;
    let lo = Math.min(x.stop, x.S, ...b.c), hi = Math.max(x.stop, x.R, ...b.c); const pad = (hi - lo) * 0.04; lo -= pad; hi += pad;
    const st = (W - R) / n, X = (i) => (i + 0.5) * st, Y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B);
    let g = `<rect x="0" y="${Y(x.R)}" width="${W - R}" height="${Y(x.S) - Y(x.R)}" fill="var(--rule)" opacity=".28"/>`, pm = "", lx = -99;
    b.d.forEach((d, i) => { const mo = d.slice(0, 7); if (mo !== pm) { if (pm && X(i) - lx > 52 && X(i) < W - R - 24) { g += `<text x="${X(i)}" y="${H - 6}">${new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" })}</text>`; lx = X(i); } pm = mo; } });
    const ls = [[x.R, "Ceiling", "var(--ink)", ""], [x.target, "Target", "var(--blue)", "5 4"], [x.S, "Floor", "var(--ink)", ""], [x.stop, "Stop", "var(--red)", "5 4"]].sort((p, q) => q[0] - p[0]), ly = ls.map((l) => Y(l[0]));
    for (let i = 1; i < 4; i++) ly[i] = Math.max(ly[i], ly[i - 1] + 28);
    const over = ly[3] + 14 - (H - 4); if (over > 0) { ly[3] -= over; for (let i = 2; i >= 0; i--) ly[i] = Math.min(ly[i], ly[i + 1] - 28); }
    ls.forEach((l, i) => { g += `<line x1="0" x2="${W - R}" y1="${Y(l[0])}" y2="${Y(l[0])}" stroke="${l[2]}" stroke-width="1.2" stroke-dasharray="${l[3]}"/><text x="${W - R + 5}" y="${ly[i] + 1}" style="fill:${l[2]}">${l[1]}</text><text x="${W - R + 5}" y="${ly[i] + 14}" style="fill:${l[2]};font-weight:600">${px(x, l[0])}</text>`; });
    g += `<path d="M${b.c.map((v, i) => X(i).toFixed(1) + " " + Y(v).toFixed(1)).join("L")}" fill="none" stroke="var(--blue)" stroke-width="2" stroke-linejoin="round"/>`;
    const mk = (i, v, s, below) => { if (i < 0) return; const r = X(i) > W - R - 90; g += `<circle cx="${X(i)}" cy="${Y(v)}" r="4.5" fill="var(--bg)" stroke="var(--ink)" stroke-width="2"/><text x="${X(i) + (r ? -8 : 8)}" y="${Y(v) + (below ? 20 : -10)}" text-anchor="${r ? "end" : "start"}" style="fill:var(--ink);font-weight:600;paint-order:stroke;stroke:var(--bg);stroke-width:3px">${s}</text>`; };
    if (past) { mk(b.d.indexOf(x.ent), x.en, `${Side(x)} ${px(x, x.en)}`, buy); if (x.why !== "open") mk(b.d.indexOf(x.out), x.x, `Out ${px(x, x.x)}`, x.why === "stop" ? buy : !buy); }
    else if (x.t === "setup") { const i = b.d.indexOf(x.fired); mk(i, b.c[i], buy ? "Turned up" : "Turned down", buy); }
    $("rtChart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(x.sym)} daily closes with floor ${px(x, x.S)}, ceiling ${px(x, x.R)}, target ${px(x, x.target)} and stop ${px(x, x.stop)}">${g}</svg>`;
  }
  fetch("data/range.json?t=" + Math.floor(Date.now() / 6e5), { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject())).then((j) => {
    J = j; j.setups.forEach((x) => (x.t = "setup")); j.watch.forEach((x) => (x.t = "watch")); j.log.forEach((x) => (x.t = "log"));
    const n = j.setups.length; $("rtStatus").classList.toggle("on", n > 0);
    const more = n > 4 ? ` and ${n - 4} more` : "";
    $("rtStatus").innerHTML = `<b>${n ? `${n} range trade${n > 1 ? "s" : ""} found: ${j.setups.slice(0, 4).map((x) => `${x.side.toLowerCase()} ${esc(x.sym)}`).join(", ")}${more}` : "No trade found"}</b><span>CME close, ${day(j.asof)}. ${j.scanned.length} of ${j.total} checked</span>`;
    sel = j.setups[0] || j.watch[0] || j.log[0] || null; list(); chart();
    const b = j.bt, u = b?.futures, v = b?.spreads, sb = (k) => (k < 0 ? "−" : "+") + Math.abs(k).toFixed(1) + "bp";
    if (b) $("rtRec").innerHTML = `<b>Track record: short, and poor for outright futures. Treat a trade as a prompt to research, not a signal to act on.</b> The price history only allows a test of about a year, from ${day(b.from)}. Outright futures and packs: ${u.n} signals, ${p0(u.win)} made money, ${sb(u.avg)} on average after costs; most were buys stopped out as the market priced in more Fed hikes. Spreads and flies: ${v.n} signals, ${p0(v.win)} made money, ${sb(v.avg)} on average. Contracts along the strip move together, so the ${b.all.n} signals fell on only ${b.all.days} different days. That is too few to rely on.`;
    $("rtNote").innerHTML = `Same rules as the FX and Macro tabs, run on daily closes because this page stores no highs or lows: a 120-day range at least four average days' moves wide (taken as twice the average close-to-close change) and at least 10bp wide for futures and packs or 5bp for spreads, with two or more tests of both edges and no strong trend; a close in the outer quarter in the last 5 days; then a close beyond the previous two closes. Entry is the next close, the stop sits half an average day's move beyond the edge or the recent extreme, the target is 80% of the way across, and a trade is closed after 60 days. Stops and targets are checked at the close, so a loss can be larger than the stop implies. The edges leave out the latest 10 days. Results are in basis points after 1bp of cost; 1bp is worth $25 on one SR3 contract and about $41.67 on one SR1. Buying a future gains when rates fall. Buying a spread means buying the first contract and selling the second. A steepener gains when the later pack's rate rises against the earlier one. Only futures trading at least 1,000 contracts a day are included. Fed funds futures are left out because they track SR1.${j.skipped.length ? " Not checked: " + j.skipped.map((x) => `${esc(x.sym)} (${esc(x.why)})`).join("; ") + "." : ""} Research, not investment advice.`;
  }).catch(() => { $("rtStatus").innerHTML = "<b>Range scan not available</b><span>It is rebuilt with the next site refresh.</span>"; });
  $("rtList").addEventListener("click", (e) => { const t = e.target.closest(".rt-it"); if (!t) return; sel = [...J.setups, ...J.watch, ...J.log].find((x) => key(x) === t.dataset.k); list(); chart(); $("rtList").querySelector("[aria-pressed=true]")?.focus({ preventScroll: true }); });
  let w = innerWidth; addEventListener("resize", () => { if (Math.abs(innerWidth - w) > 60) { w = innerWidth; if (J) chart(); } });
})();
