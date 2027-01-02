/* Shell for the Overview page: view switching, commentary tabs, price filters. Load after the markup, before overview.js. */
(function () {
  "use strict";
  var $ = function (i) { return document.getElementById(i); }, all = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var make = function (t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  var esc = function (s) { return make("i", "", s).innerHTML; };

  // helpers overview.js calls
  window.Desk = {
    headline: function (title, sub, text) {
      text = String(text || "").trim(); var h = text, r = "", m = text.length > 210 && text.match(/^(.{18,150}?)(?:([.!?])|:)\s+(.+)$/);
      if (m) { h = m[1] + (m[2] || ""); r = m[3].charAt(0).toUpperCase() + m[3].slice(1); }
      title.textContent = h; sub.textContent = r; sub.hidden = !r;
    },
    figs: function (el, rows) {
      el.innerHTML = rows.map(function (r) { return "<div><span>" + esc(r[0]) + "</span><b>" + esc(r[1]) + '</b><em class="' + r[3] + '">' + esc(r[2]) + "</em></div>"; }).join("");
    },
    bars: function (el, rows, pick) {
      var v = rows.map(function (r) { return r.v; }), hi = Math.max.apply(0, v.concat(0)), lo = Math.min.apply(0, v.concat(0)), w = hi - lo || 1, z = -lo / w * 100;
      el.innerHTML = rows.map(function (r) {
        var a = Math.abs(r.v) / w * 100;
        return '<a href="equity/' + esc(r.k) + '/" class="' + (r.v > 0 ? "up" : "dn") + '"><b>' + esc(r.label) + '</b><span><i style="left:' + (r.v > 0 ? z : z - a).toFixed(2) + "%;width:" + Math.max(a, .6).toFixed(2) + '%"></i></span><em>' + esc(r.txt) + "</em></a>";
      }).join("");
    }
  };

  // a row of buttons that shows one panel at a time
  function segment(label, names, onpick, first) {
    var box = make("div", "seg"); box.setAttribute("role", "group"); box.setAttribute("aria-label", label);
    var bs = names.map(function (n, i) { var b = make("button", "", n); b.type = "button"; b.onclick = function () { set(i); }; box.appendChild(b); return b; });
    function set(i) { bs.forEach(function (b, j) { b.setAttribute("aria-pressed", String(i === j)); }); onpick(i); }
    set(first || 0); box.set = set; return box;
  }

  // commentary: one tab per heading, read from the markup so the morning rewrite keeps working
  var main = document.querySelector("#overnight .oc-main"), side = document.querySelector("#overnight .oc-side"), scen = document.querySelector("#overnight .oc-scen");
  if (main) {
    var parts = [];
    [main, side].forEach(function (box) {
      var cur = null;
      box && [].slice.call(box.children).forEach(function (n) {
        if (n.tagName === "H4") { cur = { name: n.textContent.trim(), el: make("div", "oc part") }; parts.push(cur); }
        if (!cur) { cur = { name: "Commentary", el: make("div", "oc part") }; parts.push(cur); }
        cur.el.appendChild(n);
      });
    });
    parts.sort(function (a, b) { return /our read/i.test(b.name) - /our read/i.test(a.name); });
    if (scen) { var sh = scen.querySelector("h4"); scen.classList.add("part"); parts.push({ name: sh ? sh.textContent.split(":")[0].trim() : "Scenarios", el: scen }); }
    var holder = make("div", "card commentary"), grid = document.querySelector("#overnight .oc-grid");
    grid.parentNode.insertBefore(holder, grid); grid.remove();
    holder.appendChild(segment("Commentary", parts.map(function (p) { return p.name; }), function (i) { parts.forEach(function (p, j) { p.el.hidden = i !== j; }); }));
    parts.forEach(function (p) { holder.appendChild(p.el); });
    // scenario odds beside the headline, read from the scenario table
    var odds = all("tbody tr", scen || make("div")).map(function (r) { var n = r.querySelector("b"), p = r.querySelector(".p"); return n && p && parseFloat(p.textContent) ? { n: n.textContent.trim(), p: parseFloat(p.textContent) } : null; }).filter(Boolean);
    if (odds.length) {
      var box = make("div", "odds");
      box.innerHTML = '<div class="cardhead"><h2>' + esc(parts[parts.length - 1].name) + '</h2><button type="button">See the scenarios</button></div><div class="bar">' + odds.map(function (o) { return '<div class="' + esc(o.n.toLowerCase()) + '" style="--p:' + o.p + '"><i></i>' + esc(o.n) + " <b>" + o.p + "%</b></div>"; }).join("") + "</div>";
      box.querySelector("button").onclick = function () { holder.firstChild.set(parts.length - 1); holder.scrollIntoView(); holder.firstChild.lastChild.focus({ preventScroll: true }); };
      $("recap-sub").insertAdjacentElement("afterend", box);
    }
  }

  // short price table for the opening: the markets not already shown as key figures
  var tape = document.querySelector("#tape table.oc-t"), shown = /^(s&p 500|ust 10|dollar index|gold)/i;
  if (tape) {
    all("tbody tr", tape).forEach(function (r) { if (!shown.test(r.cells[0].textContent.trim())) { var c = r.cloneNode(true); c.className = ""; $("brief").querySelector("tbody").appendChild(c); } });
    $("brief").hidden = false;
  }

  // second-level panels
  all(".panels").forEach(function (box) {
    var ps = all(":scope > .panel", box);
    box.insertBefore(segment(box.getAttribute("aria-label"), ps.map(function (p) { return p.dataset.label; }), function (i) { ps.forEach(function (p, j) { p.hidden = i !== j; }); }), box.firstChild);
    box.open = function (el) { var i = ps.findIndex(function (p) { return p.contains(el); }); if (i >= 0) box.firstChild.set(i); };
  });

  // price groups: tape.js appends further groups and marks the first row of each
  addEventListener("DOMContentLoaded", function () {
    if (!tape) return;
    var groups = [{ name: "US and majors", rows: [] }], lead = null;
    all("tbody tr", tape).forEach(function (r) { var g = r.getAttribute("data-grp"); if (g) groups.push({ name: g, rows: [] }); groups[groups.length - 1].rows.push(r); });
    groups.push({ name: "All", rows: null });
    var cap = document.querySelector("#tape figcaption");
    cap.insertAdjacentElement("afterend", segment("Market group", groups.map(function (g) { return g.name; }), function (i) {
      var g = groups[i];
      groups.forEach(function (x) { x.rows && x.rows.forEach(function (r) { r.hidden = !!g.rows && g !== x; }); });
      tape.classList.toggle("short", i > 0 && !!g.rows); tape.classList.toggle("one", !!g.rows);
    }));
  });

  // long tables open at a readable length
  [["stk-t", 10, "stocks"], ["nfp-rev", 8, "months"]].forEach(function (c) {
    var t = $(c[0]), body = t && t.tBodies[0]; if (!body) return;
    var open = false, b = make("button", "more-rows"); b.type = "button"; t.parentElement.insertAdjacentElement("afterend", b);
    var run = function () { var r = [].slice.call(body.rows); r.forEach(function (x, i) { x.hidden = !open && i >= c[1]; }); b.hidden = r.length <= c[1]; b.textContent = open ? "Show fewer" : "Show all " + r.length + " " + c[2]; b.setAttribute("aria-expanded", String(open)); };
    b.onclick = function () { open = !open; run(); };
    new MutationObserver(run).observe(body, { childList: true }); run();
  });

  // tables under a chart fold away
  ["inf-acc", "inf-comp-t", "nfp-acc"].forEach(function (i) {
    var s = $(i) && $(i).parentElement; if (!s) return;
    var d = make("details", "more"); d.appendChild(make("summary", "", "Show the figures")); s.parentNode.insertBefore(d, s); d.appendChild(s);
  });

  // model record, from the same accuracy files the model sections use
  var get = function (u) { return fetch(u).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); };
  Promise.all([get("inflation/data/accuracy.json"), get("payrolls/data/accuracy.json")]).then(function (A) {
    var pick = function (a, v) { return a && a.find(function (r) { return r.version === v; }); };
    var block = function (name, href, best, naive, fmt, note) {
      var top = Math.max(best, naive), row = function (l, v, c) { return '<div class="rec"><span>' + l + '</span><i class="' + c + '" style="--w:' + (v / top).toFixed(4) + '"></i><b>' + fmt(v) + "</b></div>"; };
      return '<section><h3><a href="' + href + '">' + name + "</a></h3>" + row("v3", best, "ours") + row("Naive", naive, "") + "<p>" + note + "</p></section>";
    };
    var i3 = pick(A[0], "v3"), i1 = pick(A[0], "v1"), p3 = pick(A[1], "v3"), p1 = pick(A[1], "v1"), h = "";
    if (i3 && i1) h += block("Inflation model", "#inflation", i3.mae, i1.mae, function (v) { return v.toFixed(3) + "pp"; }, i3.exact + " / " + i3.months + " prints matched to the rounded 0.1");
    if (p3 && p1) h += block("Payrolls model", "#payrolls", p3.mae, p1.mae, function (v) { return v.toFixed(0) + "k"; }, p3.within50 + " / " + p3.n + " prints called within ±50k");
    if (h) { $("record-body").innerHTML = h; $("record").hidden = false; }
  });

  // one view at a time, addressed by the same #links as before
  var views = all("main > section"), links = all(".jump a");
  function show(first) {
    var id = decodeURIComponent(location.hash.slice(1)); if (id === "main") return;
    var t = id && $(id), v = (t && t.closest("main > section")) || views[0];
    views.forEach(function (s) { s.hidden = s !== v; });
    links.forEach(function (a) { if (a.hash === "#" + v.id) { a.setAttribute("aria-current", "true"); var n = a.parentElement; n.scrollLeft = a.offsetLeft - (n.clientWidth - a.offsetWidth) / 2; } else a.removeAttribute("aria-current"); });
    if (t && t !== v) { var p = t.closest(".panels"); if (p) p.open(t); t.scrollIntoView(); } else if (!first || id) scrollTo(0, 0);
  }
  addEventListener("hashchange", function () { show(false); }); show(true);

  $("menu").onclick = function () { var o = this.getAttribute("aria-expanded") !== "true"; this.setAttribute("aria-expanded", String(o)); document.body.classList.toggle("menu-open", o); };
})();
