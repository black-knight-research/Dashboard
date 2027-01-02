/* Page shell for every desk and stock page: phone menu, and one view at a time behind the tabs.
   Load it after the markup and before the page scripts. Sections stay laid out while away, so charts keep their size. */
(function () {
  "use strict";
  var all = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var nav = document.querySelector(".jump, nav.sec"), main = document.querySelector("main"); if (!nav || !main) return;
  var stock = nav.matches("nav.sec");

  // Sections that share a tab: [section, tab it joins, label for the shared tab]
  var JOIN = stock
    ? [["price", "overview"], ["annual", "revenue"], ["leaders", "mgmt"], ["calendar", "watch"]]
    : [["value", "trades", "Trades and value"], ["history", "curves", "Curves"], ["futures", "prices", "Futures"], ["bench", "bonds", "Bonds"], ["curve", "strip", "SOFR strip"], ["tenor", "irs", "Swap curve"], ["regime", "flows", "Foreign flows"]];
  var link = function (id) { return nav.querySelector('a[href="#' + id + '"]'); }, join = {};
  JOIN.forEach(function (j) { var a = link(j[1]); if (!stock && (!a || !document.getElementById(j[0]))) return; join[j[0]] = j[1]; if (j[2]) a.textContent = j[2]; });

  // mean reversion used to sit at the foot of range trades; it gets a view of its own
  var mr = document.getElementById("meanrev");
  if (mr && mr.tagName !== "SECTION") {
    var sec = document.createElement("section"), w = document.createElement("div"); sec.className = "band"; w.className = "wrap"; sec.appendChild(w);
    while (mr.firstChild) w.appendChild(mr.firstChild);
    mr.closest("section").after(sec); mr.remove(); sec.id = "meanrev";
  }

  var first = all("a[href^='#']", nav)[0].hash.slice(1), current = first;
  var opening = all(stock ? ".hero, .hero + .cells" : ".note > .wrap");
  var sections = function () { return all(":scope > section", main); };
  var viewOf = function (id) { return join[id] || id; };
  function paint() {
    var secs = sections(), live = {};
    secs.forEach(function (s) { if (!s.hidden) live[viewOf(s.id)] = 1; });
    live[first] = 1; if (!live[current]) current = first;
    secs.forEach(function (s) { s.classList.toggle("away", viewOf(s.id) !== current); });
    opening.forEach(function (e) { e.classList.toggle("away", current !== first); });
    all("a[href^='#']", nav).forEach(function (a) {
      var id = a.hash.slice(1); a.hidden = !!join[id] || !live[id];
      if (id === current) { if (!a.hasAttribute("aria-current")) a.setAttribute("aria-current", "true"); } else a.removeAttribute("aria-current");
    });
  }
  // open the view that holds an element; true when the view changed
  function open(el) {
    var s = el && el.closest && (opening.indexOf(el) >= 0 ? el : el.closest("main > section")); if (!s) return false;
    var v = opening.indexOf(s) >= 0 ? first : viewOf(s.id); if (v === current) return false;
    current = v; paint(); reveal(); return true;
  }
  // the tab row fades at an edge while there is more to scroll to
  function edges() { nav.classList.toggle("more", row().scrollWidth - row().clientWidth - row().scrollLeft > 4); }
  function row() { return stock ? nav : nav.firstElementChild; }
  function reveal() { var a = link(current); if (!a) return; var box = a.parentElement; box.scrollLeft = a.offsetLeft - box.offsetLeft - (box.clientWidth - a.offsetWidth) / 2; }
  function route(boot) {
    var id = decodeURIComponent(location.hash.slice(1)), t = id && document.getElementById(id);
    if (boot && !id) { paint(); return; }
    if (id === "main") return;
    if (t && !t.matches("main > section") && opening.indexOf(t) < 0) { t.scrollIntoView(); return; }
    current = t && opening.indexOf(t) < 0 ? viewOf(t.id) : first; paint(); reveal();
    if (t && join[t.id] && t.id !== sections().filter(function (s) { return viewOf(s.id) === current && !s.hidden; })[0].id) t.scrollIntoView(); else scrollTo(0, 0);
  }
  // page scripts jump to a chart with scrollIntoView: bring its view forward first
  var into = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (o) {
    if (open(this)) { if (this.id && this.matches("main > section")) history.replaceState(null, "", "#" + this.id); return into.call(this, { block: "start" }); }
    return into.call(this, o);
  };
  addEventListener("hashchange", function () { route(false); });
  new MutationObserver(paint).observe(main, { childList: true });
  new MutationObserver(function () { paint(); edges(); }).observe(nav, { childList: true, subtree: true });
  window.Shell = { refresh: paint };
  route(true); addEventListener("load", function () { if (location.hash) route(false); });

  row().addEventListener("scroll", edges, { passive: true }); addEventListener("resize", edges); addEventListener("load", edges); edges();

  // long tables open at a readable length
  ["t-issues", "t-strip", "t-fair", "t-fv"].forEach(function (i) {
    var t = document.getElementById(i), body = t && t.tBodies[0]; if (!body) return;
    var full = false, b = document.createElement("button"); b.type = "button"; b.className = "more-rows"; t.parentElement.after(b);
    var run = function () { var r = [].slice.call(body.rows); r.forEach(function (x, n) { x.classList.toggle("cut", !full && n >= 12); }); b.hidden = r.length <= 12; b.textContent = full ? "Show fewer" : "Show all " + r.length + " rows"; b.setAttribute("aria-expanded", String(full)); };
    b.onclick = function () { full = !full; run(); }; new MutationObserver(run).observe(body, { childList: true }); run();
  });

  // side menu on phones
  var side = document.querySelector(".mast .wrap, .site .in"), desks = side && side.querySelector("nav");
  if (desks) {
    desks.id = "desks"; var b = document.createElement("button"); b.type = "button"; b.id = "menu"; b.textContent = "Menu";
    b.setAttribute("aria-expanded", "false"); b.setAttribute("aria-controls", "desks"); side.insertBefore(b, desks);
    b.onclick = function () { var o = b.getAttribute("aria-expanded") !== "true"; b.setAttribute("aria-expanded", String(o)); side.classList.toggle("menu-open", o); };
  }
})();
