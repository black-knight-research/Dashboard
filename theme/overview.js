/* Overview opening: the title, key figures and written time come from the overnight markup, so the morning rewrite only edits that markup.
   Load after desk.js. */
(function () {
  "use strict";
  var $ = function (i) { return document.getElementById(i); }, tape = $("tape");
  if (!tape || !window.Desk) return;
  var h = tape.querySelector(".oc-h"), cap = tape.querySelectorAll("figcaption span");
  Desk.headline($("recap-head"), $("recap-sub"), h ? h.textContent.replace(/\s+/g, " ") : "Overnight markets");
  if (cap[1]) $("recap-when").textContent = cap[1].textContent.replace(/\s*·\s*/g, ", ");
  if (cap[0]) { var b = document.createElement("b"); b.textContent = cap[0].textContent.replace(/^\s*Plate \d+\.\s*(Overnight:\s*)?/i, ""); cap[0].replaceChildren(b); }
  // key figures, read from the table by market name
  var want = [["S&P 500", /^s&p 500/i], ["US 10-year yield", /^(ust|us|treasury)\b.*\b10/i], ["Dollar index", /dollar index|dxy/i], ["Gold", /^gold/i]];
  var rows = [].slice.call(tape.querySelectorAll("tbody tr"));
  Desk.figs($("recap-figs"), want.map(function (w) {
    var r = rows.find(function (x) { return w[1].test(x.cells[0].textContent.trim()); });
    if (!r) return [w[0], "–", ""];
    var d = r.cells[2];
    return [w[0], r.cells[1].textContent.trim(), d.textContent.trim() + " on the day", d.classList.contains("up") ? "pos" : d.classList.contains("dn") ? "neg" : ""];
  }));
  // long source notes fold away
  document.querySelectorAll(".oc-src").forEach(function (p) {
    if (p.textContent.length < 260) return;
    var d = document.createElement("details"); d.className = "more";
    d.innerHTML = "<summary>" + (p.closest("#tape") ? "How changes are measured" : "Sources") + "</summary>";
    p.parentNode.insertBefore(d, p); d.appendChild(p);
  });
  // the biggest moves among the 20 research stocks in the last regular session
  var NM = { tesla: "TSLA", brk: "BRK-B" };
  fetch("macro/data/tape.json?t=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (T) {
    var S = (T && T.s) || {}, a = Object.keys(S).map(function (k) { var r = S[k] && S[k].reg; return r && r.chg != null && r.prev ? { k: k, day: r.day, v: r.chg / r.prev * 100 } : null; }).filter(Boolean);
    a.sort(function (x, y) { return y.v - x.v; });
    var up = a.filter(function (x) { return x.v > 0; }).slice(0, 5), dn = a.filter(function (x) { return x.v < 0; }).slice(-5);
    if (up.length + dn.length < 3) { $("str").parentElement.hidden = true; return; }
    var d = a.map(function (x) { return x.day; }).filter(Boolean).sort().pop();
    $("str-cap").textContent = (d ? "Change on " + new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) + ", %. " : "Change on the day, %. ") + "Pick one to open its page.";
    Desk.bars($("str"), up.concat(dn).map(function (x) { return { k: x.k, label: NM[x.k] || x.k.toUpperCase(), v: x.v, txt: (x.v > 0 ? "+" : "−") + Math.abs(x.v).toFixed(1) }; }), function (k) { location.href = "equity/" + k + "/"; }, true);
  }).catch(function () { $("str").parentElement.hidden = true; });
})();
