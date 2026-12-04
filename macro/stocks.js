/* Home page, Plate 2: delayed prices (about 15 minutes) for the 20 equity-research stocks, from
   macro/data/tape.json. "Now" is the latest trade in whichever session is open: pre-market, regular
   or after hours. Outside those hours it holds the last after-hours print. */
(function () {
  "use strict";
  var tb = document.querySelector("#stk-t tbody");
  if (!tb) return;
  var NAMES = {
    amat: ["AMAT", "Applied Materials"], ant: ["ANT", "Anthropic"], arm: ["ARM", "Arm"], asml: ["ASML", "ASML"],
    avgo: ["AVGO", "Broadcom"], brk: ["BRK-B", "Berkshire"], cohr: ["COHR", "Coherent"], glw: ["GLW", "Corning"],
    googl: ["GOOGL", "Alphabet"], lite: ["LITE", "Lumentum"], meta: ["META", "Meta"], mrvl: ["MRVL", "Marvell"],
    mu: ["MU", "Micron"], pltr: ["PLTR", "Palantir"], rok: ["ROK", "Rockwell"], skhy: ["SKHY", "SK hynix"],
    sndk: ["SNDK", "Sandisk"], spcx: ["SPCX", "SpaceX"], tesla: ["TSLA", "Tesla"], tsm: ["TSM", "TSMC"]
  };
  var TAG = { PRE_MKT: "Pre-market", POST_MKT: "After hours", REG_MKT: "Regular" };

  var css = document.createElement("style");
  css.textContent = "#stk-t .lv{background:color-mix(in srgb,var(--blue) 5%,transparent)}" +
    "#stk-t td b{font-weight:600}#stk-t td small{display:block;font-size:11.5px;line-height:1.2;color:var(--mute)}" +
    "#stk-t small i{font-style:normal}#stk-t i.up{color:var(--blue)}#stk-t i.dn{color:var(--red)}" +
    "#stk-t td:first-child a{text-decoration:none;font-weight:600;color:inherit}#stk-t td:first-child a:hover{color:var(--red)}" +
    "#stk-t td.st b{color:var(--mute);font-weight:500}#stk-t td{padding-top:4px;padding-bottom:4px}";
  document.head.appendChild(css);

  var fmt = function (v) { return v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var pct = function (chg, base) {
    if (chg == null || !base) return "";
    var p = chg / base * 100, s = Math.abs(p).toFixed(2);
    var c = +s === 0 ? "" : p > 0 ? "up" : "dn";
    return '<i class="' + c + '">' + (+s === 0 ? "" : p > 0 ? "+" : "−") + s + "%</i>";
  };
  var sg = function (t, o) { return new Date(t).toLocaleString("en-GB", Object.assign({ timeZone: "Asia/Singapore" }, o)); };
  var nyDay = function (d) { return d ? new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) : ""; };

  function row(k, x) {
    var n = NAMES[k], link = '<a href="equity/' + k + '/">' + n[0] + "</a><small>" + n[1] + "</small>";
    if (!x || !x.reg) return "<tr><td>" + link + '</td><td class="r">–</td><td class="r lv">–</td></tr>';
    var r = x.reg, e = x.ext, st = r.state || null, close, now;
    if (st === "REG_MKT") {
      // regular session is open: the last close is the prior day's, Now is the live regular price
      close = "<b>" + fmt(r.prev) + "</b><small>Prior close</small>";
      now = "<b>" + fmt(r.px) + "</b><small>" + pct(r.chg, r.prev) + " · Regular</small>";
    } else {
      close = "<b>" + fmt(r.px) + "</b><small>" + pct(r.chg, r.prev) + (r.day ? " · " + nyDay(r.day) : "") + "</small>";
      if (e && e.px != null) {
        var tag = TAG[e.type] || "Extended";
        if (e.type === "POST_MKT" && st === "PRE_MKT") tag = "After hours, " + nyDay(e.day); // no pre-market trade yet
        now = "<b>" + fmt(e.px) + "</b><small>" + pct(e.chg, e.px - e.chg) + " · " + tag + "</small>";
      } else now = "<b>" + fmt(r.px) + "</b><small>No extended trade</small>";
    }
    return "<tr><td>" + link + '</td><td class="r">' + close + '</td><td class="r lv' + (x.stale ? " st" : "") + '">' + now + (x.stale ? "<small>stale</small>" : "") + "</td></tr>";
  }

  function render(T) {
    var S = T && T.s;
    if (!S) { tb.innerHTML = '<tr><td colspan="3">Delayed quotes are not available yet.</td></tr>'; return; }
    tb.innerHTML = Object.keys(NAMES).map(function (k) { return row(k, S[k]); }).join("");
    document.getElementById("stk-when").textContent = T.updated ? "as of " + sg(T.updated, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }) + " SGT" : "";
    document.getElementById("stk-note").textContent =
      "Delayed about 15 minutes. Now is the latest trade in the open session: pre-market (04:00–09:30 New York time, 17:00–22:30 SGT in winter), regular hours, or after hours (16:00–20:00 New York, 05:00–09:00 SGT). Its change is against the last regular close. Our feeds do not carry the overnight session (20:00–04:00 New York, 09:00–17:00 SGT), so during Asian hours Now holds the after-hours close. Prices refresh Mon 06:00 to Sat 06:00 SGT. Tap a ticker for its research page.";
  }

  function load() {
    fetch("macro/data/tape.json?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(render)
      .catch(function () { render(null); });
  }
  load();
  setInterval(function () { if (!document.hidden) load(); }, 5 * 60e3);
})();
