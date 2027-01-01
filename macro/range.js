/* Range trades on the Macro tab: draws data/range.json, built by macro/scripts/range-macro.mjs in every deploy.
   For yields, "buy" means buy the bond (yield falling from its ceiling); results are in basis points. */
(() => {
  const $ = (i) => document.getElementById(i), esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const px = (x, v) => (v == null ? "–" : (+v).toLocaleString("en-US", { minimumFractionDigits: x.dp, maximumFractionDigits: x.dp }) + (x.y ? "%" : ""));
  const pc = (v, d = 1) => (Math.abs(v * 100) < 0.5 / 10 ** d ? "" : v > 0 ? "+" : "−") + Math.abs(v * 100).toFixed(d) + "%", p0 = (v) => Math.round(v * 100) + "%", cls = (v) => (v < 0 ? "neg" : "pos");
  const day = (s, y = true) => new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(y ? { year: "numeric" } : {}), timeZone: "UTC" });
  const Side = (x) => (x.side === "buy" ? "Buy" : "Sell"), bp = (v) => (Math.abs(v) < 0.5 ? "" : v > 0 ? "+" : "−") + Math.abs(v).toFixed(0) + "bp", res = (x) => (x.y ? bp(x.ret) : pc(x.ret)), thing = (x) => (x.y ? "Yield" : "Price");
  const tag = (x) => (x.conf && x.t !== "log" ? `<i class="rt-lc">${x.conf === "low" ? "Low confidence" : "Thin test"}</i>` : "");
  let J = null, sel = null;
  const key = (x) => x.t + x.side + x.sym + (x.fired || x.sig);
  function item(x) {
    let a, m;
    if (x.t === "log") { a = `<span>${{ target: "Reached target", stop: "Stopped out", time: "Closed after 60 days", open: "Still open" }[x.why]} <span class="${cls(x.ret)}">${res(x)}</span></span>`; m = `Signal ${day(x.sig)}. ${x.side === "buy" ? "Bought" : "Sold"} at ${px(x, x.en)}, ${x.why === "open" ? "last" : "closed"} ${px(x, x.x)} on ${day(x.out)}`; }
    else if (x.t === "setup") { a = `<span class="num">${px(x, x.close)}</span>`; m = `${thing(x)} turned ${x.edge === "floor" ? "up" : "down"} ${day(x.fired)}. Floor ${px(x, x.S)}, ceiling ${px(x, x.R)}<br>Target ${px(x, x.target)}, stop ${px(x, x.stop)}, reward/risk ${x.rr.toFixed(1)}`; }
    else { a = `<span class="num">${px(x, x.close)}</span>`; m = `${thing(x)} is ${p0(Math.min(1, Math.max(0, x.pos)))} of the way up a ${px(x, x.S)} to ${px(x, x.R)} range. ${x.edge === "floor" ? "Needs a close above" : "Needs a close below"} ${px(x, x.prev)}`; }
    return `<button type="button" class="rt-it" data-k="${esc(key(x))}" aria-pressed="${!!sel && key(sel) === key(x)}"><span class="a"><b>${Side(x)} ${esc(x.sym)}${tag(x)}</b>${a}</span><span class="m">${m}</span></button>`;
  }
  function list() {
    const L = (h, a) => (a.length ? `<h3>${h}</h3>` + a.map(item).join("") : "");
    $("rtList").innerHTML = L("Trades now", J.setups) + L("Near an edge, not turned yet", J.watch) + L("Latest past signals", J.log.slice(0, J.setups.length + J.watch.length > 3 ? 4 : 5));
  }
  function chart() {
    const x = sel, b = x && x.bars; if (!b) { $("rtCap").textContent = ""; $("rtChart").innerHTML = ""; return; }
    const past = x.t === "log", buy = x.edge === "floor", n = b.d.length;
    $("rtCap").innerHTML = `<b>${esc(x.sym)}</b><span>Daily ${x.y ? "yield" : "prices"}. Floor ${px(x, x.S)}, ceiling ${px(x, x.R)}</span>`;
    const nar = $("rtChart").clientWidth < 520, W = nar ? 420 : 760, H = nar ? 320 : 340, R = 62, T = 14, B = 24;
    let lo = Math.min(x.stop, x.S, ...b.l), hi = Math.max(x.stop, x.R, ...b.h); const pad = (hi - lo) * 0.04; lo -= pad; hi += pad;
    const st = (W - R) / n, X = (i) => (i + 0.5) * st, Y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B);
    let g = `<rect x="0" y="${Y(x.R)}" width="${W - R}" height="${Y(x.S) - Y(x.R)}" fill="var(--rule)" opacity=".28"/>`, pm = "", lx = -99;
    b.d.forEach((d, i) => { const mo = d.slice(0, 7); if (mo !== pm) { if (pm && X(i) - lx > 52 && X(i) < W - R - 24) { g += `<text x="${X(i)}" y="${H - 6}">${new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" })}</text>`; lx = X(i); } pm = mo; } });
    const ls = [[x.R, "Ceiling", "var(--ink)", ""], [x.target, "Target", "var(--blue)", "5 4"], [x.S, "Floor", "var(--ink)", ""], [x.stop, "Stop", "var(--red)", "5 4"]].sort((p, q) => q[0] - p[0]), ly = ls.map((l) => Y(l[0]));
    for (let i = 1; i < 4; i++) ly[i] = Math.max(ly[i], ly[i - 1] + 28);
    const over = ly[3] + 14 - (H - 4); if (over > 0) { ly[3] -= over; for (let i = 2; i >= 0; i--) ly[i] = Math.min(ly[i], ly[i + 1] - 28); }
    ls.forEach((l, i) => { g += `<line x1="0" x2="${W - R}" y1="${Y(l[0])}" y2="${Y(l[0])}" stroke="${l[2]}" stroke-width="1.2" stroke-dasharray="${l[3]}"/><text x="${W - R + 5}" y="${ly[i] + 1}" style="fill:${l[2]}">${l[1]}</text><text x="${W - R + 5}" y="${ly[i] + 14}" style="fill:${l[2]};font-weight:600">${px(x, l[0])}</text>`; });
    const bw = Math.max(1.2, st * 0.62);
    for (let i = 0; i < n; i++) { const c = b.c[i] >= b.o[i] ? "var(--blue)" : "var(--red)", a = Y(Math.max(b.o[i], b.c[i])), z = Y(Math.min(b.o[i], b.c[i])); g += `<path d="M${X(i).toFixed(1)} ${Y(b.h[i]).toFixed(1)}V${Y(b.l[i]).toFixed(1)}" stroke="${c}"/><rect x="${(X(i) - bw / 2).toFixed(1)}" y="${a.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, z - a).toFixed(1)}" fill="${c}"/>`; }
    const mk = (i, v, s, below) => { if (i < 0) return; const r = X(i) > W - R - 90; g += `<circle cx="${X(i)}" cy="${Y(v)}" r="4.5" fill="var(--bg)" stroke="var(--ink)" stroke-width="2"/><text x="${X(i) + (r ? -8 : 8)}" y="${Y(v) + (below ? 20 : -10)}" text-anchor="${r ? "end" : "start"}" style="fill:var(--ink);font-weight:600;paint-order:stroke;stroke:var(--bg);stroke-width:3px">${s}</text>`; };
    if (past) { mk(b.d.indexOf(x.ent), x.en, `${Side(x)} ${px(x, x.en)}`, buy); if (x.why !== "open") mk(b.d.indexOf(x.out), x.x, `Close ${px(x, x.x)}`, x.why === "stop" ? buy : !buy); }
    else if (x.t === "setup") { const i = b.d.indexOf(x.fired); mk(i, b.c[i], buy ? "Turned up" : "Turned down", buy); }
    $("rtChart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(x.sym)} daily ${x.y ? "yield" : "prices"} with floor ${px(x, x.S)}, ceiling ${px(x, x.R)}, target ${px(x, x.target)} and stop ${px(x, x.stop)}">${g}</svg>`;
  }
  fetch("data/range.json?t=" + Math.floor(Date.now() / 6e5), { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject())).then((j) => {
    J = j; j.setups.forEach((x) => (x.t = "setup")); j.watch.forEach((x) => (x.t = "watch")); j.log.forEach((x) => (x.t = "log"));
    const n = j.setups.length; $("rtStatus").classList.toggle("on", n > 0);
    $("rtStatus").innerHTML = `<b>${n ? `${n} range trade${n > 1 ? "s" : ""} found: ${j.setups.map((x) => `${x.side} ${esc(x.sym)}${x.conf === "low" ? " (low confidence)" : " (thin test)"}`).join(", ")}` : "No trade found"}</b><span>Daily closes to ${day(j.asof)}. ${j.scanned.length} of ${j.total} checked</span>`;
    sel = j.setups[0] || j.watch[0] || j.log[0] || null; list(); chart();
    const b = j.bt, a = b?.cmd?.late, y = b?.yld, c = b?.cmd;
    if (a) $("rtRec").innerHTML = `<b>Track record: no reliable edge here either, so treat a trade as a prompt to research, not a signal to act on.</b> In a back-test on gold, silver, WTI and Brent, ${a.n} signals since 2018 won ${p0(a.win)} of the time and ${p0(a.stop)} hit the stop. The average trade returned ${pc(a.avg, 2)} after dealing costs, and ${pc(c.lateExBest.avg, 2)} without the single best one (Brent in ${new Date(c.best.sig + "T00:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}, ${pc(c.best.ret, 0)}). Metals averaged ${pc(c.metals.avg, 2)}, oil ${pc(c.oil.avg, 2)}. Yields could only be tested on two years of data: ${y.n} signals, ${p0(y.win)} won, ${y.avg >= 0 ? "+" : "−"}${Math.abs(y.avg).toFixed(1)}bp on average. That is too few to judge.`;
    $("rtNote").innerHTML = `Same rules as the FX tab: a 120-day range at least four average days' moves (ATR) wide, with two or more tests of both edges and no strong trend; a touch of the outer quarter in the last 5 days; then a close beyond the previous day's high (off the floor) or low (off the ceiling). Entry is the next open, the stop sits half an ATR beyond the edge or the recent extreme, the target is 80% of the way across, and a trade is closed after 60 days. The edges leave out the latest 10 days. For yields, buy means buy the bond, when its yield turns down from the ceiling; sell means the yield has turned up from the floor. Yield results are in basis points after 1bp of cost and leave out the income from holding the bond. Oil and metals are front-month futures, so a monthly contract change can move the price without a trade; the back-test used Twelve Data's gold, silver and WTI prices and FMP's Brent futures, so its levels differ slightly. Yields in the same country, and the two oils, usually move together: several at once are one bet.${j.skipped.length ? " Not checked: " + j.skipped.map((x) => `${esc(x.sym)} (${esc(x.why)})`).join("; ") + "." : ""} Research, not investment advice.`;
  }).catch(() => { $("rtStatus").innerHTML = "<b>Range scan not available</b><span>It is rebuilt with the next site refresh.</span>"; });
  $("rtList").addEventListener("click", (e) => { const t = e.target.closest(".rt-it"); if (!t) return; sel = [...J.setups, ...J.watch, ...J.log].find((x) => key(x) === t.dataset.k); list(); chart(); $("rtList").querySelector("[aria-pressed=true]")?.focus({ preventScroll: true }); });
  let w = innerWidth; addEventListener("resize", () => { if (Math.abs(innerWidth - w) > 60) { w = innerWidth; if (J) chart(); } });
})();
