/* Home page, Plate 2: delayed prices (about 15 minutes) for the 20 equity-research stocks, from
   macro/data/tape.json. "Now" is the latest trade in whichever session is open: pre-market, regular
   or after hours. Outside those hours it holds the last after-hours print. */
(function () {
  "use strict";
  var tb = document.querySelector("#stk-t tbody");
  if (!tb) return;
  var NAMES = {
    amat: ["AMAT", "Applied Materials"], ant: ["ANT", "Anthropic"], arm: ["ARM", "Arm"],
    avgo: ["AVGO", "Broadcom"], brk: ["BRK-B", "Berkshire"], cohr: ["COHR", "Coherent"], crwd: ["CRWD", "CrowdStrike"],
    googl: ["GOOGL", "Alphabet"], lite: ["LITE", "Lumentum"], meta: ["META", "Meta"], mrvl: ["MRVL", "Marvell"],
    mu: ["MU", "Micron"], pltr: ["PLTR", "Palantir"], rok: ["ROK", "Rockwell"], skhy: ["SKHY", "SK hynix"],
    sndk: ["SNDK", "Sandisk"], spcx: ["SPCX", "SpaceX"], tesla: ["TSLA", "Tesla"], tsm: ["TSM", "TSMC"], zs: ["ZS", "Zscaler"]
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

  // trading session of a trade time, by New York clock
  function session(t) {
    var p = new Date(t).toLocaleTimeString("en-GB", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hour12: false }).split(":");
    var m = +p[0] * 60 + +p[1];
    return m >= 240 && m < 570 ? "Pre-market" : m >= 570 && m < 960 ? "Regular" : m >= 960 && m < 1200 ? "After hours" : "Overnight";
  }

  function regularOpen(r) {
    var now = new Date(), ny = now.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
    var hm = now.toLocaleTimeString("en-GB", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hour12: false }).split(":");
    var m = +hm[0] * 60 + +hm[1], wd = new Date(ny + "T12:00:00Z").getUTCDay();
    return wd >= 1 && wd <= 5 && m >= 570 && m < 960 && r.day === ny;
  }

  function row(k, x) {
    var n = NAMES[k], link = '<a href="equity/' + k + '/">' + n[0] + "</a><small>" + n[1] + "</small>";
    if (!x || !x.reg) return "<tr><td>" + link + '</td><td class="r">–</td><td class="r lv">–</td></tr>';
    var r = x.reg, e = x.ext, st = r.state || null, close, now;
    // Regular session by the New York clock, not CNBC's market-status flag (which can read REG_MKT
    // hours before the open): weekday 09:30-16:00 ET and CNBC's regular quote dated today.
    if (regularOpen(r)) {
      // regular session is open: the last close is the prior day's, Now is the live regular price
      close = "<b>" + fmt(r.prev) + "</b><small>Prior close</small>";
      now = "<b>" + fmt(r.px) + "</b><small>" + pct(r.chg, r.prev) + " · Regular</small>";
    } else {
      close = "<b>" + fmt(r.px) + "</b><small>" + pct(r.chg, r.prev) + (r.day ? " · " + nyDay(r.day) : "") + "</small>";
      var h = x.h24;
      if (h && h.px != null) {
        // 24-hour last trade (covers overnight); change against the last regular close shown beside it
        var ses = h.time ? session(h.time) : "24h";
        now = "<b>" + fmt(h.px) + "</b><small>" + pct(h.px - r.px, r.px) + " · " + ses + (h.time ? " " + sg(h.time, { hour: "2-digit", minute: "2-digit", hour12: false }) : "") + "</small>";
      } else if (e && e.px != null) {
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
      "Now is the last trade in any session, 24 hours a day on weekdays: pre-market (04:00\u201309:30 New York, 17:00\u201322:30 SGT in winter), regular hours, after hours (16:00\u201320:00 New York, 05:00\u201309:00 SGT) and overnight on the Blue Ocean and Bruce venues (20:00\u201304:00 New York, 09:00\u201317:00 SGT), with its time in SGT. Its change is against the last regular close. Overnight volumes are thin, so prices can gap at the open. Sources: Robinhood 24-hour quotes (Yahoo as backup), CNBC for closes, refreshed every 15 minutes Mon 06:00 to Sat 06:00 SGT. Tap a ticker for its research page.";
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
