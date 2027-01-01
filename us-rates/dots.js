/* US Rates tab: FOMC dot plot, latest round against the previous one, with the desk's read-through */
(() => {
const V = "?v=" + Math.floor(Date.now() / 6e5);
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const col = (v) => { const e = document.createElement("i"); e.style.color = `var(${v})`; document.body.appendChild(e); const c = getComputedStyle(e).color; e.remove(); return c; };
const alpha = (c, a) => (c.startsWith("rgba") ? c : c.replace(/^rgb\(/, "rgba(").replace(/\)$/, `, ${a})`));
const pct = (x, d = 3) => (x == null || !isFinite(x) ? "–" : (+x).toFixed(d) + "%");
const bpTxt = (v, zero = "unch.") => (v == null || !isFinite(v) ? "–" : Math.abs(v) < 0.5 ? zero : (v > 0 ? "+" : "−") + Math.abs(Math.round(v)) + "bp");
const yc = (v) => (v > 0.5 ? "neg" : v < -0.5 ? "pos" : ""); // rates up = red, as elsewhere on the page
const rich = (t) => esc(t).replace(/&lt;(\/?)b&gt;/g, "<$1b>"); // the written read may use <b>
let C = {}, D = null;
const charts = {};
const palette = () => { C = { ink: col("--ink"), red: col("--red"), blue: col("--blue"), mute: col("--mute"), rule: col("--rule"), bg: getComputedStyle(document.body).backgroundColor }; };

// one point per official; officials at the same level sit side by side, centred on the column
function points(dots) {
  const out = [];
  D.cols.forEach((c, i) => {
    const d = dots[c] || {}, n = Object.values(d).reduce((a, b) => a + b, 0);
    Object.entries(d).forEach(([lv, k]) => {
      const dx = k > 1 ? Math.min(0.085, 0.84 / (k - 1)) : 0;
      for (let j = 0; j < k; j++) out.push({ x: i + (j - (k - 1) / 2) * dx, y: +lv, k, n, c: i });
    });
  });
  return out;
}
const radius = (chart) => { const a = chart.chartArea, w = a ? a.right - a.left : 500; return Math.max(2.3, Math.min(4, (w / D.cols.length) * 0.032)); };
const isHalf = (v) => Math.abs(v * 2 - Math.round(v * 2)) < 1e-9;

// medians, the earlier round's median, the market and the shift, drawn over the dots
function annotations(side) {
  const R = D[side], meds = D.cols.map((c) => R.stats[c].median), prev = D.cols.map((c) => D.sep.stats[c].median);
  const mkt = D.cols.map((c) => D.market.end[c] ?? null);
  return {
    id: "dotsAnno",
    beforeDatasetsDraw(ch) {
      const { ctx, chartArea: a, scales: { x } } = ch;
      ctx.save(); ctx.strokeStyle = C.rule; ctx.lineWidth = 1;
      for (let i = 0; i < D.cols.length - 1; i++) { const px = Math.round(x.getPixelForValue(i + 0.5)) + 0.5; ctx.beginPath(); ctx.moveTo(px, a.top); ctx.lineTo(px, a.bottom); ctx.stroke(); }
      ctx.restore();
    },
    afterDatasetsDraw(ch) {
      const { ctx, chartArea: a, scales: { x, y } } = ch, W = 0.44;
      ctx.save();
      const seg = (i, v, color, w, dash) => { const py = Math.round(y.getPixelForValue(v)) + 0.5; ctx.beginPath(); ctx.setLineDash(dash); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.moveTo(x.getPixelForValue(i - W), py); ctx.lineTo(x.getPixelForValue(i + W), py); ctx.stroke(); };
      D.cols.forEach((c, i) => {
        if (side === "dec") {
          if (mkt[i] != null) seg(i, mkt[i], C.blue, 2, [2, 3]);
          if (Math.abs(prev[i] - meds[i]) > 1e-9) seg(i, prev[i], C.mute, 1.6, [6, 4]);
        }
        seg(i, meds[i], C.red, 2.2, []);
        if (side !== "dec") return;
        const d = (meds[i] - prev[i]) * 100;
        if (Math.abs(d) >= 0.5) { // arrow from the September median to the December median
          const ax = x.getPixelForValue(i + 0.475), y0 = y.getPixelForValue(prev[i]), y1 = y.getPixelForValue(meds[i]), s = Math.sign(y1 - y0), h = 6;
          ctx.setLineDash([]); ctx.strokeStyle = C.red; ctx.fillStyle = C.red; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(ax, y0); ctx.lineTo(ax, y1 - s * h); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(ax, y1); ctx.lineTo(ax - 4, y1 - s * h); ctx.lineTo(ax + 4, y1 - s * h); ctx.closePath(); ctx.fill();
        }
        ctx.setLineDash([]); ctx.font = "600 12.5px Archivo, Helvetica, Arial, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
        ctx.fillStyle = d >= 0.5 ? C.red : d <= -0.5 ? C.blue : C.mute;
        ctx.fillText(bpTxt(d), x.getPixelForValue(i), a.bottom - 7);
      });
      ctx.restore();
    },
  };
}

function dotChart(id, side) {
  const el = $(id); if (!el || !window.Chart) return;
  if (charts[id]) charts[id].destroy();
  const R = D[side], font = { family: "Archivo", size: 12 };
  charts[id] = new Chart(el, {
    type: "scatter",
    data: { datasets: [{ data: points(R.dots), backgroundColor: side === "dec" ? C.ink : alpha(C.ink, 0.72), borderColor: C.bg, borderWidth: 1,
      pointRadius: (cx) => radius(cx.chart), pointHoverRadius: (cx) => radius(cx.chart) + 1.5, pointHoverBackgroundColor: C.red }] },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      layout: { padding: { top: 4, right: 2 } },
      interaction: { mode: "nearest", intersect: true },
      plugins: {
        legend: { display: false },
        tooltip: { backgroundColor: C.bg, titleColor: C.ink, bodyColor: C.ink, borderColor: C.ink, borderWidth: 1, padding: 10, displayColors: false,
          titleFont: { family: "Archivo", weight: "600" }, bodyFont: { family: "Archivo" },
          callbacks: {
            title: (it) => `${D.labels[it[0].raw.c]}, ${side === "dec" ? "December" : "September"} round`,
            label: (it) => `${it.raw.k} of ${it.raw.n} officials at ${it.raw.y.toFixed(3)}%`,
            afterLabel: (it) => { const c = D.cols[it.raw.c], m = R.stats[c].median; return Math.abs(it.raw.y - m) < 1e-9 ? "This is the median" : `Median ${m.toFixed(3)}%`; },
          } },
      },
      scales: {
        x: { type: "linear", min: -0.5, max: D.cols.length - 0.5, grid: { display: false }, border: { color: C.ink },
          afterBuildTicks: (ax) => { ax.ticks = D.cols.map((_, i) => ({ value: i })); },
          ticks: { color: C.mute, font, autoSkip: false, maxRotation: 0, callback: (v) => [D.labels[v] ?? "", "med. " + R.pub_median[v].toFixed(1)] } },
        y: { min: 2.75, max: 5, border: { display: false },
          grid: { color: (cx) => (cx.tick && isHalf(cx.tick.value) ? C.rule : alpha(C.rule, 0.45)), drawTicks: false },
          ticks: { stepSize: 0.25, color: C.mute, font, padding: 6, callback: (v) => (isHalf(v) ? v.toFixed(1) : "") } },
      },
    },
    plugins: [annotations(side)],
  });
}

function figs() {
  const c = "2027", dec = D.dec, sep = D.sep, m = dec.stats[c].median, d = (m - sep.stats[c].median) * 100;
  const lv = Object.keys(dec.dots[c]).map(Number), top = Math.max(...lv), nTop = dec.dots[c][Object.keys(dec.dots[c]).find((k) => +k === top)];
  const hikes = Math.round((top - dec.stats["2026"].median) / 0.25), li = D.cols.indexOf("LR"), mk = D.market.end[c];
  $("dots-figs").innerHTML = [
    `<div><b>${m.toFixed(3)}%</b><span>2027 median dot, <em class="${yc(d)}">${bpTxt(d)}</em> on September</span></div>`,
    `<div><b>${nTop} of ${dec.stats[c].n}</b><span>officials see ${hikes} hikes in 2027, to ${top.toFixed(3)}%</span></div>`,
    `<div><b>${dec.pub_median[li].toFixed(1)}%</b><span>longer-run median, from ${sep.pub_median[li].toFixed(1)}%</span></div>`,
    `<div><b>${mk.toFixed(2)}%</b><span>market, end-2027, <em class="${yc((mk - m) * 100)}">${bpTxt((mk - m) * 100)}</em> on the median</span></div>`,
  ].join("");
}

function tables() {
  const rows = D.cols.map((c, i) => {
    const s = D.sep.stats[c], d = D.dec.stats[c], ch = (d.median - s.median) * 100, mk = D.market.end[c];
    return `<tr><td class="c">${esc(D.labels[i])}</td><td class="r num">${pct(s.median)}</td><td class="r num"><b>${pct(d.median)}</b></td>` +
      `<td class="r num ${yc(ch)}">${bpTxt(ch)}</td><td class="r num">${pct(s.mean, 2)}</td><td class="r num">${pct(d.mean, 2)}</td>` +
      `<td class="r num">${d.lo.toFixed(3)}–${d.hi.toFixed(3)}</td><td class="r num">${mk == null ? "–" : pct(mk, 2)}</td>` +
      `<td class="r num ${mk == null ? "" : yc((mk - d.median) * 100)}">${mk == null ? "–" : bpTxt((mk - d.median) * 100, "0bp")}</td></tr>`;
  });
  $("t-dots").innerHTML = `<thead><tr><th scope="col">Year-end</th><th scope="col" class="r">September median</th><th scope="col" class="r">December median</th><th scope="col" class="r">Change</th>` +
    `<th scope="col" class="r">September mean</th><th scope="col" class="r">December mean</th><th scope="col" class="r">December range</th><th scope="col" class="r">Market</th><th scope="col" class="r">Market − median</th></tr></thead><tbody>${rows.join("")}</tbody>`;

  const E = D.econ;
  $("t-econ").innerHTML = `<thead><tr><th scope="col">Median, %</th>${E.cols.map((c) => `<th scope="col" class="r">${esc(c)}</th>`).join("")}</tr></thead><tbody>` +
    E.rows.map((r) => `<tr><td>${esc(r.k)}</td>${r.dec.map((v, i) => {
      const p = r.sep[i];
      if (v == null) return `<td class="r mut">–</td>`;
      return p == null || Math.abs(p - v) < 1e-9 ? `<td class="r num">${v.toFixed(1)}</td>` : `<td class="r num"><span class="mut">${p.toFixed(1)} →</span> <b>${v.toFixed(1)}</b></td>`;
    }).join("")}</tr>`).join("") + `</tbody>`;

  const rateRow = (r) => r.u === "%" || r.u === "bp";
  $("t-react").innerHTML = `<thead><tr><th scope="col"></th><th scope="col" class="r">Before</th><th scope="col" class="r">After</th><th scope="col" class="r">Change</th></tr></thead><tbody>` +
    D.reaction.rows.map((r) => {
      const dp = r.u === "%" ? 3 : r.u === "bp" ? 1 : Math.abs(r.post) < 10 ? 4 : r.post > 1000 ? 2 : 2;
      const v = (x) => (r.u === "%" ? x.toFixed(3) + "%" : r.u === "bp" ? (x < 0 ? "−" : "") + Math.abs(x).toFixed(1) + "bp" : x.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp }));
      const up = r.post - r.pre, cls = rateRow(r) && r.k !== "2s10s" && !/Z27\/Z28/.test(r.k) ? yc(up * (r.u === "%" ? 100 : 1)) : "";
      return `<tr><td>${esc(r.k)}</td><td class="r num">${v(r.pre)}</td><td class="r num">${v(r.post)}</td><td class="r num ${cls}">${esc(r.chg)}</td></tr>`;
    }).join("") + `</tbody>`;
}

function prose() {
  const A = D.analysis, R = D.release;
  $("dots-when").innerHTML = `Projections released <b>${esc(R.label)}</b>, ${esc(R.time)}. ${esc(R.decision)}. Desk read written ${esc(A.written)}.`;
  $("dots-lede").textContent = A.headline;
  $("dots-body").innerHTML = A.sections.map((s) => `<h3 class="sub">${esc(s.h)}</h3>${s.p.map((p) => `<p>${rich(p)}</p>`).join("")}`).join("") +
    `<p class="verdict"><b>Bottom line.</b> ${rich(A.bottom)}</p>`;
  $("dots-watch").innerHTML = A.watch.map((w) => `<li>${rich(w)}</li>`).join("");
  $("dots-react-cap").textContent = `Before: ${D.reaction.pre}. After: ${D.reaction.post}. Release at 03:00 SGT; all figures are before the press conference.`;
  $("dots-src").innerHTML = `Sources: Federal Reserve, <a href="${esc(R.source)}">December projections</a>, <a href="${esc(R.prev_source)}">September projections</a> and <a href="${esc(R.statement)}">policy statement</a>. ` +
    `${esc(R.participants)} Market: ${esc(D.market.note)} Prices from the dashboard's delayed feeds (TradingView, CNBC).`;
}

function draw() { palette(); dotChart("c-dots-sep", "sep"); dotChart("c-dots-dec", "dec"); }

fetch("data/dots.json" + V).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => {
  if (!d) { const w = $("dots-when"); if (w) w.textContent = "Dot plot data not available."; return; }
  D = d;
  try { prose(); figs(); tables(); } catch (e) { console.error(e); }
  draw();
  document.fonts?.ready.then(draw);
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", draw);
});
})();
