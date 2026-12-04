/* Home page, Plate 1: adds a "Now" column of delayed quotes (about 15 minutes) to the overnight table.
   Rows are matched by the market name in their first cell, so the column survives the daily rewrite
   of the table by the overnight commentary. Equity indices and VIX show the cash index while it is
   updating and the front-month futures otherwise; data comes from macro/data/tape.json. */
(function () {
  "use strict";
  var table = document.querySelector("#tape table.oc-t");
  if (!table) return;
  var ROWS = [
    ["spx", /^S&P 500/i], ["ixic", /nasdaq/i], ["dji", /^dow/i], ["vix", /^vix/i],
    ["us2y", /^(ust|us|treasury)\b.*(2-year|\b2y\b)/i], ["us10y", /^(ust|us|treasury)\b.*(10-year|\b10y\b)/i], ["us30y", /^(ust|us|treasury)\b.*(30-year|\b30y\b)/i], ["curve", /2s10s/i],
    ["dxy", /dollar index|dxy/i], ["usdjpy", /usd\s*\/\s*jpy/i], ["eurusd", /eur\s*\/\s*usd/i],
    ["gold", /^gold/i], ["copper", /^copper/i],
    ["usdcnh", /usd\s*\/\s*cnh/i], ["usdtwd", /usd\s*\/\s*twd/i], ["usdkrw", /usd\s*\/\s*krw/i], ["usdidr", /usd\s*\/\s*idr/i], ["usdinr", /usd\s*\/\s*inr/i], ["usdsgd", /usd\s*\/\s*sgd/i], ["usdmyr", /usd\s*\/\s*myr/i], ["usdhkd", /usd\s*\/\s*hkd/i], ["usdthb", /usd\s*\/\s*thb/i],
    ["de2y", /bund.*\b2/i], ["de5y", /bund.*\b5/i], ["de10y", /bund.*\b10/i], ["fr2y", /oat.*\b2/i], ["fr5y", /oat.*\b5/i], ["fr10y", /oat.*\b10/i],
    ["jp2y", /jgb.*\b2/i], ["jp5y", /jgb.*\b5/i], ["jp10y", /jgb.*\b10/i],
    ["wti", /^wti/i], ["brent", /^brent/i], ["silver", /^silver/i]
  ];
  // rows the page adds below the commentary's table when the commentary does not already have them
  var EXTRA = [
    ["Asian FX", ["usdcnh", "usdtwd", "usdkrw", "usdidr", "usdinr", "usdsgd", "usdmyr", "usdhkd", "usdthb"]],
    ["Bunds, OATs and JGBs", ["de2y", "de5y", "de10y", "fr2y", "fr5y", "fr10y", "jp2y", "jp5y", "jp10y"]],
    ["Energy and metals", ["wti", "brent", "silver", "gold"]]
  ];
  var FRESH = 30 * 60e3; // a cash quote counts as live if it updated within 30 minutes of the refresh

  var css = document.createElement("style");
  css.textContent = ".oc-t .lv{background:color-mix(in srgb,var(--blue) 5%,transparent)}" +
    ".oc-t td.lv b{font-weight:600}.oc-t td.lv small{display:block;font-size:11.5px;line-height:1.2;color:var(--mute)}" +
    ".oc-t td.lv small i{font-style:normal}.oc-t td.lv small i.up{color:var(--blue)}.oc-t td.lv small i.dn{color:var(--red)}" +
    ".oc-t td.lv.st b{color:var(--mute);font-weight:500}" +
    ".oc-t tr.xr td.mut{color:var(--mute)}.oc-t tr.xr td:first-child small.gl{display:block;font-size:11.5px;letter-spacing:.04em;text-transform:uppercase;color:var(--mute);margin:4px 0 2px}";
  document.head.appendChild(css);

  var hr = table.querySelector("thead tr");
  // the Now column sits right after Close, so on a phone it is visible without scrolling the table
  var at = function (tr) { return tr.cells[2] || null; };
  if (hr && !hr.querySelector(".lv")) { var th = document.createElement("th"); th.className = "r lv"; th.textContent = "Now"; hr.insertBefore(th, at(hr)); }
  var cells = {};
  table.querySelectorAll("tbody tr").forEach(function (tr) {
    var name = (tr.cells[0] && tr.cells[0].textContent || "").trim(), k = null;
    for (var i = 0; i < ROWS.length; i++) if (ROWS[i][1].test(name)) { k = ROWS[i][0]; break; }
    var td = document.createElement("td"); td.className = "r lv"; td.textContent = "–";
    tr.insertBefore(td, at(tr));
    if (k) cells[k] = td;
  });
  // append the extra groups; their Close cell is filled with the previous close from the feed
  var tbody = table.querySelector("tbody"), prevCells = {};
  EXTRA.forEach(function (g) {
    var ks = g[1].filter(function (k) { return !cells[k]; });
    if (!ks.length) return;
    ks.forEach(function (k, i) {
      var tr = document.createElement("tr"); tr.className = "xr" + (i === 0 ? " g" : "");
      tr.innerHTML = "<td></td><td class=\"r\"></td><td class=\"r lv\">–</td><td class=\"r mut\">–</td><td class=\"r mut\">–</td>";
      tr.cells[0].textContent = k; // replaced with the feed's name on render
      if (i === 0) tr.setAttribute("data-grp", g[0]);
      tbody.appendChild(tr);
      cells[k] = tr.cells[2]; prevCells[k] = tr;
    });
  });
  var note = document.createElement("p");
  note.className = "oc-src"; note.id = "tape-note";
  var src = document.querySelector("#tape .oc-src");
  (src || table.closest(".oc-scroll") || table).insertAdjacentElement(src ? "beforebegin" : "afterend", note);
  note.textContent = "Now: loading delayed quotes…";

  var sg = function (t, o) { return new Date(t).toLocaleString("en-GB", Object.assign({ timeZone: "Asia/Singapore" }, o)); };
  var when = function (t) {
    if (!t) return "";
    var old = Date.now() - new Date(t) > 12 * 36e5;
    return (old ? sg(t, { day: "numeric", month: "short" }) + " " : "") + sg(t, { hour: "2-digit", minute: "2-digit", hour12: false });
  };
  var fmt = function (v, dp) { return v.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp }); };
  var sgn = function (v, dp) { var s = Math.abs(v).toFixed(dp); return (+s === 0 ? "" : v > 0 ? "+" : "−") + s; };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };

  // cash while it is updating, else futures, else whatever is left
  function choose(x, upd) {
    var c = x.cash, f = x.fut;
    var live = function (q) { return q && !q.stale && q.time && upd - new Date(q.time) < FRESH; };
    if (live(c)) return { q: c, tag: "" };
    if (f && (live(f) || !c || (f.time && c.time && f.time > c.time))) return { q: f, tag: f.label };
    if (c) return { q: c, tag: "" };
    return f ? { q: f, tag: f.label } : null;
  }

  function render(T) {
    var Q = (T && T.q) || {}, upd = T && T.updated ? new Date(T.updated) : new Date();
    var shown = {};
    Object.keys(cells).forEach(function (k) {
      var td = cells[k], x = Q[k], html = "–", stale = false;
      if (k === "curve") {
        var a = shown.us2y, b = shown.us10y;
        if (a && b) {
          var lv = (b.px - a.px) * 100, ch = a.chg != null && b.chg != null ? (b.chg - a.chg) * 100 : null;
          html = "<b>" + sgn(lv, 1) + " bp</b><small>" + (ch == null ? "" : "<i>" + sgn(ch, 1) + " bp</i> · ") + esc(when(b.time > a.time ? b.time : a.time)) + "</small>";
        }
      } else if (x) {
        var pick = choose(x, upd);
        if (pick) {
          var q = pick.q, y = x.unit === "%", d = null, cls = "";
          stale = !!q.stale;
          if (y) { if (q.chg != null) { d = sgn(q.chg * 100, 1) + " bp"; cls = q.chg > 0 ? "dn" : q.chg < 0 ? "up" : ""; } shown[k] = q; }
          else if (x.unit === "pts") { if (q.chg != null) { d = sgn(q.chg, 2); cls = q.chg > 0 ? "up" : q.chg < 0 ? "dn" : ""; } }
          else if (q.chg != null && q.prev) { var p = q.chg / q.prev * 100; d = sgn(p, 2) + "%"; cls = p > 0 ? "up" : p < 0 ? "dn" : ""; }
          var px = y ? q.px.toFixed(3) + "%" : (x.unit === "$" ? "$" : "") + fmt(q.px, x.dp);
          var xr = prevCells[k];
          if (xr) {
            xr.cells[0].innerHTML = (xr.getAttribute("data-grp") ? '<small class="gl">' + esc(xr.getAttribute("data-grp")) + "</small>" : "") + esc(x.name);
            var pv = q.prev != null ? q.prev : q.chg != null ? q.px - q.chg : null;
            xr.cells[1].textContent = pv == null ? "–" : y ? pv.toFixed(2) + "%" : (x.unit === "$" ? "$" : "") + fmt(pv, x.dp);
          }
          var sub = [d ? '<i class="' + cls + '">' + d + "</i>" : "", esc(pick.tag), esc(when(q.time)), stale ? "stale" : ""].filter(Boolean).join(" · ");
          html = "<b>" + px + "</b><small>" + sub + "</small>";
        }
      }
      td.innerHTML = html;
      td.classList.toggle("st", stale);
    });
    note.textContent = T && T.updated
      ? "Now: delayed quotes, about 15 minutes, refreshed " + when(T.updated) + " SGT (Mon 06:00 to Sat 06:00 SGT). Change is against each instrument’s previous close or settlement. Equity indices and VIX show the cash index during US hours and front-month futures (ES, NQ for the Nasdaq 100, YM, VX) otherwise; the 2s10s uses the live 2-year and 10-year. Rows from Asian FX down are added from the feed: their Close is the previous close or settlement, and Day and Week are not tracked."
      : "Now: delayed quotes are not available yet.";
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
