/* Payrolls section: real-time nonfarm payrolls nowcast (back-test, accuracy, drivers, ensemble weights, 51-state map) */
(() => {
  const V = "?v=" + Math.floor(Date.now() / 6e5);
  const get = (f) => fetch("payrolls/data/" + f + ".json" + V).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const $ = (s) => document.querySelector(s);
  const k = (v, d = 0) => (v == null || !isFinite(v) ? "–" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(d) + "k");
  const sg = (v, d = 1) => (v == null || !isFinite(v) ? "–" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(d));
  const mon = (s, long) => new Date(s + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: long ? "long" : "short", year: long ? "numeric" : "2-digit", timeZone: "UTC" });
  const day = (s) => new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const col = (v) => { const e = document.createElement("i"); e.style.color = `var(${v})`; document.body.appendChild(e); const c = getComputedStyle(e).color; e.remove(); return c; };
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  let C = {}, charts = {}, D = {}, mapMode = "claims";
  const pal = () => (C = { ink: col("--ink"), red: col("--red"), blue: col("--blue"), mute: col("--mute"), rule: col("--rule"), bar: col("--bar"), alt: col("--alt") });

  function chart(id, cfg) {
    if (charts[id]) charts[id].destroy();
    const el = document.getElementById(id); if (!el || !window.Chart) return;
    const base = {
      responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: "index", intersect: false },
      plugins: { legend: { labels: { color: C.mute, boxWidth: 18, boxHeight: 2, font: { family: "Inter", size: 13 } } },
        tooltip: { backgroundColor: getComputedStyle(document.body).backgroundColor, titleColor: C.ink, bodyColor: C.ink, borderColor: C.ink, borderWidth: 1, padding: 10,
          titleFont: { family: "Inter", weight: "600" }, bodyFont: { family: "Inter" } } },
      scales: { x: { ticks: { color: C.mute, maxRotation: 0, autoSkip: true, maxTicksLimit: innerWidth < 600 ? 5 : 9, font: { family: "Inter", size: 12 } }, grid: { display: false } },
        y: { ticks: { color: C.mute, font: { family: "Inter", size: 12 } }, grid: { color: C.rule } } },
      elements: { point: { radius: 0, hoverRadius: 4 }, line: { borderWidth: 1.8 } },
    };
    const merge = (a, b) => { for (const x in b) a[x] = b[x] && typeof b[x] === "object" && !Array.isArray(b[x]) && a[x] ? merge({ ...a[x] }, b[x]) : b[x]; return a; };
    charts[id] = new Chart(el, { ...cfg, options: merge(base, cfg.options || {}) });
  }

  function figs() {
    const M = D.meta, A = Object.fromEntries(D.accuracy.map((r) => [r.version, r])), n = A.v3.n;
    $("#nfp-figs").innerHTML = [
      [k(M.now_v3), `${mon(M.now_month, true)} nowcast (due ${day(M.now_release)}); 80% range ${k(M.now_v3 + M.band.q10)} to ${k(M.now_v3 + M.band.q90)}`],
      [A.v3.mae.toFixed(0) + "k", `Average miss over ${n} first prints (naive model: ${A.v1.mae.toFixed(0)}k)`],
      [`${A.v3.within50} / ${n}`, "Prints called within ±50k"],
      [`${A.v3.sign} / ${n}`, "Direction right (gain vs loss)"],
    ].map(([b, t]) => `<div><b>${b}</b><span>${t}</span></div>`).join("");
    const last = D.backtest.filter((r) => r.actual != null).at(-1);
    const top = Object.entries(M.contrib).filter(([x]) => x !== "base").sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 2)
      .map(([x, v]) => `${(D.labels[x] || x).replace(/^([A-Z])(?=[a-z])/, (c) => c.toLowerCase())} (${k(v)})`);
    $("#nfp-lede").textContent = `The model expects ${mon(M.now_month, true)} payrolls to ${M.now_v3 < 0 ? "fall" : "rise"} by about ${Math.abs(M.now_v3).toFixed(0)}k, ` +
      `against ${k(last.actual)} first reported for ${mon(last.month, true)}. The largest pushes come from ${top.join(" and ")}. ` +
      `Its own past misses put an 80% range of ${k(M.now_v3 + M.band.q10)} to ${k(M.now_v3 + M.band.q90)} around that. ` +
      (M.rev_next ? `The ${mon(M.now_month, true)} report should also revise ${M.rev_next.months.map((x) => mon(x, true).split(" ")[0]).join(" and ")} by about ${k(M.rev_next.expected)} combined, so measured against today's figures the net change in jobs works out to about ${k(M.now_v3 + M.rev_next.expected)}. ` : "") +
      (M.partial ? `The ${mon(M.now_month, true)} survey-week claims are not out yet, so this is provisional and updates each week.` : "");
  }

  function revisions() {
    const R = D.revisions, N = D.meta.rev_next; if (!R || !N) return;
    const cell = (v, ref) => { if (v == null) return `<td class="r" style="color:var(--mute)">–</td>`;
      const d = ref == null ? 0 : v - ref; const c = ref == null || Math.abs(d) < 0.5 ? "" : d < 0 ? "color:var(--red)" : "color:var(--blue)";
      return `<td class="r" style="${c}">${k(v)}</td>`; };
    const delta = (v) => (v == null ? `<td class="r" style="color:var(--mute)">–</td>` : `<td class="r" style="${v < 0 ? "color:var(--red)" : v > 0 ? "color:var(--blue)" : ""}">${k(v)}</td>`);
    $("#nfp-rev tbody").innerHTML = R.map((r) => `<tr><td>${mon(r.month, true)}</td><td>${day(r.release)}</td><td class="r"><b>${k(r.first)}</b></td>${cell(r.second, r.first)}${cell(r.third, r.second ?? r.first)}${cell(r.latest, r.third ?? r.second ?? r.first)}` +
      `${delta(r.latest != null && r.first != null ? r.latest - r.first : null)}<td class="r" title="${esc(r.net_rev_months.map((x) => mon(x, true)).join(" + "))}" style="${r.net_rev < 0 ? "color:var(--red)" : r.net_rev > 0 ? "color:var(--blue)" : ""}">${r.net_rev == null ? (r.month === "2025-10" ? "with Nov" : "–") : k(r.net_rev)}</td><td class="r">${k(r.v3)}</td></tr>`).join("");
    const T = N.score.test;
    $("#nfp-rev-sum").innerHTML = `Revisions have run mostly one way: across 2025–26, ${N.share_down_2025_26}% of months ended lower after their two monthly revisions, and the average month lost ${Math.abs(N.avg_total_2025_26).toFixed(0)}k. ` +
      `In ${T.down} of the last ${T.n} reports the two prior months were revised down, and the average report took ${Math.abs(T.mean_actual).toFixed(0)}k off them. ` +
      `<b>Next report (${day(N.release)}):</b> expected net revision to ${N.months.map((x) => mon(x, true)).join(" and ")} of about ${k(N.expected)} (${mon(N.months[1], true).split(" ")[0]} first-to-second ${k(N.d1)}, ${mon(N.months[0], true).split(" ")[0]} second-to-third ${k(N.d2)}). ` +
      `Red means revised down from the previous estimate, blue up.`;
  }

  function main() {
    const B = D.backtest, L = B.map((r) => mon(r.month));
    chart("nfp-main", { data: { labels: L, datasets: [
      { type: "bar", label: "First print (actual)", data: B.map((r) => r.actual), backgroundColor: C.bar, borderWidth: 0, order: 5 },
      { type: "line", label: "Revised since", data: B.map((r) => r.revised), borderColor: C.ink, backgroundColor: C.ink, borderWidth: 1.5, showLine: false, pointRadius: 4, pointHoverRadius: 5, pointStyle: "crossRot", pointBorderColor: C.ink, pointBorderWidth: 1.5, order: 0 },
      { type: "line", label: "v1 Naive", data: B.map((r) => r.v1), borderColor: C.mute, borderDash: [4, 3], borderWidth: 1.4, order: 3, spanGaps: true },
      { type: "line", label: "v2 One regression", data: B.map((r) => r.v2), borderColor: C.alt, order: 2, spanGaps: true, pointRadius: 2 },
      { type: "line", label: "v3 Fine-tuned ensemble", data: B.map((r) => r.v3), borderColor: C.blue, borderWidth: 2.4, order: 1, spanGaps: true, pointRadius: 2.5 }] },
      options: { scales: { y: { ticks: { callback: (v) => v + "k" } } },
        plugins: { tooltip: { callbacks: { title: (it) => mon(B[it[0].dataIndex].month, true) + " · released " + day(B[it[0].dataIndex].release),
          label: (it) => { const r = B[it.dataIndex]; if (it.raw == null) return it.datasetIndex === 0 ? "First print: not yet released" : null; return `${it.dataset.label}: ${k(it.raw)}`; },
          afterBody: (it) => { const r = B[it[0].dataIndex]; return r.actual != null && r.v3 != null ? ["", `v3 miss: ${k(r.v3 - r.actual)}`] : []; } } } } } });
  }

  function progress() {
    const rows = D.backtest.filter((r) => r.actual != null), out = [];
    rows.forEach((r, i) => {
      const w = rows.slice(Math.max(0, i - 5), i + 1); if (w.length < 4) return;
      const m = (x) => w.reduce((s, y) => s + Math.abs(y[x] - y.actual), 0) / w.length;
      out.push({ month: r.month, v1: m("v1"), v2: m("v2"), v3: m("v3") });
    });
    chart("nfp-progress", { type: "line", data: { labels: out.map((r) => mon(r.month)), datasets: [
      { label: "v1 Naive", data: out.map((r) => +r.v1.toFixed(1)), borderColor: C.mute, borderDash: [4, 3], borderWidth: 1.4, pointRadius: 2 },
      { label: "v2 One regression", data: out.map((r) => +r.v2.toFixed(1)), borderColor: C.alt, pointRadius: 2 },
      { label: "v3 Fine-tuned", data: out.map((r) => +r.v3.toFixed(1)), borderColor: C.blue, borderWidth: 2.4, pointRadius: 2.5 }] },
      options: { scales: { y: { min: 0, title: { display: true, text: "avg miss, thousands", color: C.mute } } },
        plugins: { tooltip: { callbacks: { title: (it) => "6 prints to " + mon(out[it[0].dataIndex].month, true), label: (it) => `${it.dataset.label}: ${it.raw.toFixed(0)}k` } } } } });
    const dm = D.meta.dm;
    if (dm) $("#nfp-dm").textContent = `Is the gain real? A Diebold–Mariano test on the 24 reports gives p = ${dm.v3_vs_v1.p_one_sided.toFixed(2)} for v3 beating the naive model (borderline significant) and p = ${dm.v3_vs_trend.p_one_sided.toFixed(2)} for beating the trend alone (no evidence it does: in 2025–26 the trend was as good as anything).`;
    $("#nfp-acc tbody").innerHTML = D.accuracy.map((r) => `<tr><td>${esc(r.label)}</td><td class="r">${r.mae.toFixed(0)}k</td><td class="r">${r.rmse.toFixed(0)}k</td><td class="r">${k(r.bias)}</td><td class="r">${r.within50} / ${r.n}</td><td class="r">${r.sign} / ${r.n}</td></tr>`).join("");
  }

  function drivers() {
    const c = Object.entries(D.meta.contrib).filter(([x]) => x !== "base").sort((a, b) => b[1] - a[1]);
    chart("nfp-drv", { type: "bar", data: { labels: c.map(([x]) => D.labels[x] || x), datasets: [{ label: "Push on the nowcast (k)", data: c.map(([, v]) => +v.toFixed(1)),
      backgroundColor: c.map(([, v]) => (v < 0 ? C.red : C.blue)), borderWidth: 0 }] },
      options: { indexAxis: "y", interaction: { mode: "nearest", axis: "y", intersect: false }, plugins: { legend: { display: false },
        tooltip: { callbacks: { label: (it) => { const x = c[it.dataIndex][0], f = D.meta.features[x]; return [`Push: ${k(it.raw, 1)}`, f != null ? `Reading: ${sg(f, 2)} ${D.units[x] || ""}` : ""]; } } } },
        scales: { x: { grid: { color: C.rule }, ticks: { callback: (v) => v + "k" } }, y: { grid: { display: false }, ticks: { font: { size: 12 } } } } } });
    $("#nfp-drv-note").textContent = `Pushes are measured from a ${k(D.meta.contrib.base)} baseline: the payroll trend as known now (the average of the 6- and 12-month trend) plus the model's average deviation from it. From the v2 regression refitted on data to ${day(D.meta.cutoff)}; drivers not yet published for this month are left out.`;
  }

  function weights() {
    const W = D.weights;
    $("#nfp-w tbody").innerHTML = W.map((r) => `<tr><td>${esc(r.label)}</td><td class="r">${r.weight == null ? (r.now == null ? "after ADP" : "–") : (r.weight * 100).toFixed(0) + "%"}</td><td class="r">${r.now == null ? "–" : k(r.now)}</td><td class="r">${r.mae == null ? "–" : r.mae.toFixed(0) + "k"}</td></tr>`).join("");
  }

  // 51-state tile map: claims vs a year ago, or payroll growth over three months
  const TILE = { AK: [0, 0], ME: [0, 10], WI: [1, 5], VT: [1, 9], NH: [1, 10], WA: [2, 0], ID: [2, 1], MT: [2, 2], ND: [2, 3], MN: [2, 4], IL: [2, 5], MI: [2, 6], NY: [2, 8], MA: [2, 9],
    OR: [3, 0], NV: [3, 1], WY: [3, 2], SD: [3, 3], IA: [3, 4], IN: [3, 5], OH: [3, 6], PA: [3, 7], NJ: [3, 8], CT: [3, 9], RI: [3, 10], CA: [4, 0], UT: [4, 1], CO: [4, 2], NE: [4, 3],
    MO: [4, 4], KY: [4, 5], WV: [4, 6], VA: [4, 7], MD: [4, 8], DE: [4, 9], AZ: [5, 1], NM: [5, 2], KS: [5, 3], AR: [5, 4], TN: [5, 5], NC: [5, 6], SC: [5, 7], DC: [5, 8],
    OK: [6, 3], LA: [6, 4], MS: [6, 5], AL: [6, 6], GA: [6, 7], HI: [7, 0], TX: [7, 3], FL: [7, 8] };
  function states() {
    const S = D.states.rows, key = mapMode === "claims" ? "claims_yoy" : "pay3_pct";
    const vals = S.map((r) => r[key]).filter((v) => v != null && isFinite(v)), lim = Math.max(...vals.map(Math.abs)) || 1;
    const good = (v) => (mapMode === "claims" ? -v : v);   // fewer claims or more jobs = good
    const fill = (v) => { if (v == null) return "var(--hair)"; const g = good(v) / lim, a = Math.min(1, Math.abs(g)) * 0.5 + 0.08;
      return `color-mix(in srgb, ${g >= 0 ? "var(--blue)" : "var(--red)"} ${Math.round(a * 100)}%, var(--bg))`; };
    const by = Object.fromEntries(S.map((r) => [r.st, r]));
    $("#nfp-map").innerHTML = Object.entries(TILE).map(([st, [r, c]]) => { const x = by[st] || {}, v = x[key];
      return `<button type="button" class="nfp-tile" style="grid-row:${r + 1};grid-column:${c + 1};background:${fill(v)}" data-st="${st}" aria-label="${esc(x.name || st)}: ${mapMode === "claims" ? "claims " + sg(v) + "% vs a year ago" : "payrolls " + sg(v, 2) + "% over 3 months"}"><b>${st}</b><span>${v == null ? "–" : sg(v, mapMode === "claims" ? 0 : 1) + "%"}</span></button>`; }).join("");
    const info = (st) => { const x = by[st]; if (!x) return; $("#nfp-st-info").innerHTML = `<b>${esc(x.name)}</b> · initial claims ${sg(x.claims_yoy, 0)}% vs a year ago (week of ${day(D.states.claims_week)}) · continuing claims ${sg(x.cclaims_yoy, 0)}% · payrolls ${k(x.pay1, 1)} in ${mon(D.states.pay_month, true)}, ${sg(x.pay3_pct, 2)}% over 3 months · ${(x.weight * 100).toFixed(1)}% of US payrolls`; };
    document.querySelectorAll(".nfp-tile").forEach((b) => { b.addEventListener("mouseenter", () => info(b.dataset.st)); b.addEventListener("click", () => info(b.dataset.st)); b.addEventListener("focus", () => info(b.dataset.st)); });
    const sorted = [...S].filter((r) => r[key] != null).sort((a, b) => good(b[key]) - good(a[key]));
    const row = (r) => `<tr><td>${esc(r.name)}</td><td class="r">${sg(r.claims_yoy, 0)}%</td><td class="r">${sg(r.pay3_pct, 2)}%</td><td class="r">${k(r.pay1, 1)}</td></tr>`;
    $("#nfp-st-t tbody").innerHTML = sorted.slice(0, 5).map(row).join("") + `<tr class="tot"><td colspan="4" style="color:var(--mute);font-size:13px">…weakest</td></tr>` + sorted.slice(-5).map(row).join("");
    $("#nfp-st-sum").textContent = `${D.states.improving.toFixed(0)}% of US payrolls sit in states where initial claims are below a year ago; ${D.states.adding.toFixed(0)}% sit in states that added jobs over the latest three months.`;
  }

  async function boot() {
    const names = ["backtest", "accuracy", "weights", "states", "meta", "revisions"];
    (await Promise.all(names.map(get))).forEach((d, i) => (D[names[i]] = d));
    if (!D.backtest || !D.meta) { $("#nfp-lede").textContent = "The payrolls model data could not be loaded."; return; }
    D.labels = D.meta.labels; D.units = D.meta.units;
    pal();
    const run = (f) => { try { f(); } catch (e) { console.error(e); } };
    [figs, main, revisions, progress, drivers, weights, states].forEach(run);
    document.querySelectorAll("#nfp-mapmode button").forEach((b) => b.addEventListener("click", () => {
      mapMode = b.dataset.m; document.querySelectorAll("#nfp-mapmode button").forEach((x) => x.setAttribute("aria-pressed", x === b)); run(states); }));
    $("#nfp-asof").innerHTML = D.meta.asof_html;
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { pal(); [main, progress, drivers].forEach(run); });
  }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", boot) : boot();
})();
