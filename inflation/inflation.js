/* Inflation section: bottom-up US CPI model (back-test, accuracy, November nowcast, December scenarios, weekly fuel) */
(() => {
  const V = "?v=" + Math.floor(Date.now() / 6e5);
  const get = (f) => fetch("inflation/data/" + f + ".json" + V).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const $ = (s) => document.querySelector(s);
  const sg = (v, d = 2) => (v == null || !isFinite(v) ? "–" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(d));
  const mon = (s, long) => new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { month: "short", year: long ? "numeric" : "2-digit", timeZone: "UTC" });
  const col = (v) => { const e = document.createElement("i"); e.style.color = `var(${v})`; document.body.appendChild(e); const c = getComputedStyle(e).color; e.remove(); return c; };
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  let C = {}, charts = {}, D = {};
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
    const merge = (a, b) => { for (const k in b) a[k] = b[k] && typeof b[k] === "object" && !Array.isArray(b[k]) && a[k] ? merge({ ...a[k] }, b[k]) : b[k]; return a; };
    charts[id] = new Chart(el, { ...cfg, options: merge(base, cfg.options || {}) });
  }

  const full = (s) => new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });
  const day = (s) => new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  function figs() {
    const M = D.meta || { now_month: "2026-11-01" }, NM = M.now_month, n = D.accuracy[0].months;
    const nov = D.backtest.find((r) => r.month === NM), acc = Object.fromEntries(D.accuracy.map((r) => [r.version, r]));
    const nm = full(NM) + " " + NM.slice(0, 4);
    $("#inf-figs").innerHTML = [
      [sg(nov.v3) + "%", nm + " nowcast, headline CPI m/m"],
      [sg(nov.v3_core) + "%", nm + " nowcast, core CPI m/m"],
      [acc.v3.mae.toFixed(3) + "pp", `Average miss over ${n} prints (naive model: ${acc.v1.mae.toFixed(3)}pp)`],
      [`${acc.v3.exact} / ${n}`, "Prints matched to the rounded 0.1"],
    ].map(([b, t]) => `<div><b>${b}</b><span>${t}</span></div>`).join("");
    const gas = D.nov_breakdown.find((r) => r.component === "Gasoline"), prev = full(M.last_cpi || "2026-10-01");
    const mid = D.dec_scenarios[Math.floor(D.dec_scenarios.length / 2)];
    let t = `The model expects ${full(NM)} CPI to ${nov.v3 < 0 ? "fall" : "rise"} ${Math.abs(nov.v3).toFixed(2)}% on the month, with gasoline ${gas.contribution < 0 ? "subtracting" : "adding"} ${Math.abs(gas.contribution).toFixed(2)} percentage points as pump prices ${gas.mom < 0 ? "fell" : "rose"} from ${prev}` +
      (M.pump_avg && M.prev_pump ? ` (a $${M.pump_avg.toFixed(2)} average${M.pump_weeks < 4 ? " so far" : ""} against $${M.prev_pump.toFixed(2)})` : "") + `. Core is expected at ${sg(nov.v3_core)}%.`;
    if (mid && M.next_month) t += ` If pump prices hold near $${mid.dec_gas_price.toFixed(2)}, ${full(M.next_month)} headline CPI would be about ${sg(mid.headline)}% with core at ${sg(mid.core)}%.`;
    $("#inf-lede").textContent = t;
    if (D.meta) {
      $("#inf-range").textContent = "Sep 2024 to " + mon(NM, true);
      $("#inf-comp-h").textContent = nm + " nowcast by component";
      const nx = full(M.next_month) + " " + M.next_month.slice(0, 4);
      $("#inf-dec-h").textContent = nx + " scenarios";
      const mt = M.next_drivers_mtd || {}, any = Object.values(mt).some((v) => v.obs > 0);
      $("#inf-dec-note").textContent = any
        ? `Diesel, crude and natural gas use ${full(M.next_month)} prices published so far against their ${full(NM)} averages (Brent ${sg(mt.brent?.chg_pct, 1)}%, Henry Hub ${sg(mt.hh?.chg_pct, 1)}%); ${full(NM)} CPI is taken at the model's nowcast.`
        : `Assumes diesel, crude and natural gas flat at ${full(NM)} levels, and ${full(NM)} CPI at the model's nowcast.`;
      $("#inf-asof").innerHTML = `<b>Data as of:</b> EIA gasoline to ${day(M.gas_last)}, Brent to ${day(M.brent_last)}, Henry Hub to ${day(M.hh_last)}; BLS CPI to ${full(M.last_cpi)} ${M.last_cpi.slice(0, 4)}; Zillow rents to ${full(M.zori_last)} ${M.zori_last.slice(0, 4)}. ${full(NM)} uses ${M.pump_weeks >= 4 ? `all ${M.pump_weeks} weekly pump prices for the month` : `the ${M.pump_weeks} weekly pump price${M.pump_weeks === 1 ? "" : "s"} published so far, so the nowcast will move as more weeks arrive`}. Model last run ${day(M.updated.slice(0, 10))}.`;
    }
  }

  function main() {
    const B = D.backtest, L = B.map((r) => mon(r.month));
    chart("inf-main", { data: { labels: L, datasets: [
      { type: "bar", label: "Actual CPI", data: B.map((r) => r.actual), backgroundColor: C.bar, borderWidth: 0, order: 4 },
      { type: "line", label: "v1 Naive", data: B.map((r) => r.v1), borderColor: C.mute, borderDash: [4, 3], borderWidth: 1.4, order: 3, spanGaps: true },
      { type: "line", label: "v2 Fitted drivers", data: B.map((r) => r.v2), borderColor: C.alt, order: 2, spanGaps: true, pointRadius: 2 },
      { type: "line", label: "v3 Fine-tuned", data: B.map((r) => r.v3), borderColor: C.blue, borderWidth: 2.4, order: 1, spanGaps: true, pointRadius: 2.5 }] },
      options: { scales: { y: { ticks: { callback: (v) => v.toFixed(1) + "%" } } },
        plugins: { tooltip: { callbacks: { title: (it) => mon(B[it[0].dataIndex].month, true),
          label: (it) => { const r = B[it.dataIndex]; if (it.dataset.label === "Actual CPI" && r.actual == null) return "Actual CPI: " + (D.meta && r.month === D.meta.now_month ? "not yet released" : "no print (shutdown)"); return `${it.dataset.label}: ${sg(it.raw)}%`; } } } } } });
  }

  function progress() {
    const rows = D.backtest.filter((r) => r.actual != null), out = [];
    rows.forEach((r, i) => {
      const w = rows.slice(Math.max(0, i - 5), i + 1); if (w.length < 4) return;
      const m = (k) => w.reduce((s, x) => s + Math.abs(x[k] - x.actual), 0) / w.length;
      out.push({ month: r.month, v1: m("v1"), v2: m("v2"), v3: m("v3") });
    });
    chart("inf-progress", { type: "line", data: { labels: out.map((r) => mon(r.month)), datasets: [
      { label: "v1 Naive", data: out.map((r) => +r.v1.toFixed(3)), borderColor: C.mute, borderDash: [4, 3], borderWidth: 1.4, pointRadius: 2 },
      { label: "v2 Fitted drivers", data: out.map((r) => +r.v2.toFixed(3)), borderColor: C.alt, pointRadius: 2 },
      { label: "v3 Fine-tuned", data: out.map((r) => +r.v3.toFixed(3)), borderColor: C.blue, borderWidth: 2.4, pointRadius: 2.5 }] },
      options: { scales: { y: { min: 0, title: { display: true, text: "avg miss, pp", color: C.mute } } },
        plugins: { tooltip: { callbacks: { title: (it) => "6 prints to " + mon(out[it[0].dataIndex].month, true), label: (it) => `${it.dataset.label}: ${it.raw.toFixed(3)}pp` } } } } });
    $("#inf-acc tbody").innerHTML = D.accuracy.map((r) => `<tr><td>${esc(r.label.replace(/\s*\(.*$/, ""))}</td><td class="r">${r.mae.toFixed(3)}</td><td class="r">${r.rmse.toFixed(3)}</td><td class="r">${sg(r.bias, 3)}</td><td class="r">${r.mae_core.toFixed(3)}</td><td class="r">${r.exact} / ${r.months}</td></tr>`).join("");
  }

  function components() {
    const R = D.nov_breakdown;
    chart("inf-comp", { type: "bar", data: { labels: R.map((r) => r.component), datasets: [{ label: "Contribution to CPI (pp)", data: R.map((r) => r.contribution),
      backgroundColor: R.map((r) => (r.contribution < 0 ? C.red : C.blue)), borderWidth: 0 }] },
      options: { indexAxis: "y", interaction: { mode: "nearest", axis: "y", intersect: false }, plugins: { legend: { display: false },
        tooltip: { callbacks: { label: (it) => { const r = R[it.dataIndex]; return [`Contribution: ${sg(r.contribution, 3)}pp`, `Component m/m: ${sg(r.mom)}%`, `Weight: ${r.weight.toFixed(2)}%`]; } } } },
        scales: { x: { grid: { color: C.rule }, ticks: { callback: (v) => sg(v, 2) } }, y: { grid: { display: false } } } } });
    $("#inf-comp-t tbody").innerHTML = R.map((r) => `<tr><td>${esc(r.component)}</td><td class="r">${r.weight.toFixed(2)}</td><td class="r">${sg(r.mom)}</td><td class="r"><b>${sg(r.contribution, 3)}</b></td></tr>`).join("") +
      `<tr class="tot"><td>Headline CPI</td><td class="r">100</td><td class="r"></td><td class="r"><b>${sg(R.reduce((s, r) => s + r.contribution, 0), 3)}</b></td></tr>`;
  }

  function fuel() {
    const W = D.weekly_fuel;
    chart("inf-fuel", { type: "line", data: { labels: W.map((r) => r.week), datasets: [
      { label: "Regular gasoline", data: W.map((r) => r.gasoline), borderColor: C.alt },
      { label: "Diesel", data: W.map((r) => r.diesel), borderColor: C.blue, spanGaps: true }] },
      options: { scales: { x: { ticks: { callback: function (v) { return mon(this.getLabelForValue(v)); } } }, y: { ticks: { callback: (v) => "$" + v.toFixed(2) } } },
        plugins: { tooltip: { callbacks: { title: (it) => "Week of " + new Date(W[it[0].dataIndex].week + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }),
          label: (it) => `${it.dataset.label}: $${(+it.raw).toFixed(3)}` } } } } });
  }

  function december() {
    $("#inf-dec tbody").innerHTML = D.dec_scenarios.map((r) => `<tr><td>$${r.dec_gas_price.toFixed(2)}</td><td class="r">${sg(r.gasoline_sa)}</td><td class="r"><b>${sg(r.headline)}</b></td><td class="r">${sg(r.core)}</td></tr>`).join("");
  }

  async function boot() {
    const names = ["backtest", "accuracy", "nov_breakdown", "dec_scenarios", "weekly_fuel", "meta"];
    (await Promise.all(names.map(get))).forEach((d, i) => (D[names[i]] = d));
    if (!D.backtest) { $("#inf-lede").textContent = "The inflation model data could not be loaded."; return; }
    pal();
    if (window.Chart) { Chart.defaults.font.family = "Inter, Arial, sans-serif"; Chart.defaults.color = C.mute; }
    const run = (f) => { try { f(); } catch (e) { console.error(e); } };
    [figs, main, progress, components, fuel, december].forEach(run);
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { pal(); [main, progress, components, fuel].forEach(run); });
  }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", boot) : boot();
})();
