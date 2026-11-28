/* Insider trades section, shared by every stock page.
   Reads insiders.json next to the page, written by scripts/fetch-analysts.mjs from Yahoo Finance's
   summary of SEC Form 4 filings (refreshed with the analyst job). Shows the 6-month net buying/selling,
   an interactive monthly chart of insider buys and sells by value, and a filterable table of every trade.
   EN / 中文 follows <html lang>. Placed after the holders section (or cash flow). */
(function () {
  let host = document.getElementById("insiders");
  if (!host) {
    host = document.createElement("section");
    host.id = "insiders";
    const after = document.getElementById("holders") || document.getElementById("cashflow") || document.getElementById("revenue");
    if (!after) return;
    after.after(host);
  }
  host.setAttribute("aria-label", "Insider trades");

  const L = {
    en: {
      nav: "Insiders", h: "Insider trades",
      sub: "Purchases and sales by directors, officers and 10% owners, from SEC Form 4 filings, over the last two years. Hover the chart for each month's totals.",
      kNet: "Net insider shares, 6 months", kBuy: "Buys, 6 months", kSell: "Sales, 6 months", kVal: "Value sold, 12 months",
      sNet: (p) => p == null ? "of shares held by insiders" : `${p} of shares held by insiders`, sTx: (n) => `${n} transactions`,
      sVal: (b) => `bought ${b}`,
      all: "All", buys: "Buys", sells: "Sales", other: "Awards & other",
      date: "Date", who: "Insider", role: "Role", what: "Transaction", sh: "Shares", val: "Value",
      cBuy: "Bought", cSell: "Sold", none: "No insider transactions were reported in the last two years.",
      foreign: "This company files as a foreign private issuer, so its insiders do not file US Form 4 reports and no trades appear here.",
      loading: "Loading insider trades…", fail: "Insider data is not available right now.",
      note: (d) => `Source: Yahoo Finance summary of SEC Form 4 filings, updated ${d}. Value is reported where the filing gives a price; awards, gifts and option exercises are listed under "Awards & other" and left out of the chart. Many sales are pre-planned under Rule 10b5-1.`,
      more: (n) => `Show all ${n}`, less: "Show fewer",
    },
    zh: {
      nav: "内部人", h: "内部人交易",
      sub: "董事、高管及持股 10% 以上股东近两年的买入与卖出，来自 SEC Form 4 申报。将鼠标移到图表上可查看每月合计。",
      kNet: "内部人净买卖股数（6个月）", kBuy: "买入（6个月）", kSell: "卖出（6个月）", kVal: "卖出金额（12个月）",
      sNet: (p) => p == null ? "占内部人持股" : `占内部人持股 ${p}`, sTx: (n) => `${n} 笔`,
      sVal: (b) => `买入 ${b}`,
      all: "全部", buys: "买入", sells: "卖出", other: "授予及其他",
      date: "日期", who: "内部人", role: "职位", what: "交易", sh: "股数", val: "金额",
      cBuy: "买入", cSell: "卖出", none: "近两年没有内部人交易申报。",
      foreign: "该公司为外国私人发行人，其内部人无需申报美国 Form 4，因此此处没有交易记录。",
      loading: "正在载入内部人交易…", fail: "暂时无法取得内部人数据。",
      note: (d) => `来源：Yahoo Finance 汇总的 SEC Form 4 申报，更新于 ${d}。仅在申报含价格时显示金额；股票授予、赠与及期权行权列于"授予及其他"，不计入图表。许多卖出是按 10b5-1 规则预先安排的。`,
      more: (n) => `显示全部 ${n} 笔`, less: "收起",
    },
  };
  const FOREIGN = { SKHY: 1, ASML: 1, TSM: 1, ARM: 1 };
  const lang = () => (document.documentElement.lang || "en").startsWith("zh") ? "zh" : "en";
  const t = (k) => L[lang()][k];
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dfmt = (s) => { const [y, m, d] = s.split("-").map(Number); return lang() === "zh" ? `${y}/${m}/${d}` : `${MON[m - 1]} ${d}, ${y}`; };
  const num = (v) => {
    if (v == null || !isFinite(v)) return "—";
    const a = Math.abs(v), s = v < 0 ? "−" : "";
    if (a >= 1e9) return s + (a / 1e9).toFixed(2) + "B";
    if (a >= 1e6) return s + (a / 1e6).toFixed(a >= 1e8 ? 0 : 1) + "M";
    if (a >= 1e3) return s + (a / 1e3).toFixed(a >= 1e5 ? 0 : 1) + "K";
    return s + Math.round(a);
  };
  const usd = (v) => v == null || !v ? "—" : "$" + num(v);
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || "#888";

  const st = document.createElement("style");
  st.textContent = `
  #insiders .in-cells{grid-template-columns:repeat(auto-fit,minmax(170px,1fr));margin-bottom:16px}
  #insiders .chart{height:260px;position:relative}
  #insiders .flt{display:flex;flex-wrap:wrap;gap:6px;margin:16px 0 10px}
  #insiders .flt button{font:inherit;font-size:13px;padding:6px 12px;min-height:36px;border-radius:999px;border:1px solid var(--line);background:transparent;color:var(--muted);cursor:pointer}
  #insiders .flt button[aria-pressed=true]{background:var(--ink);color:var(--panel);border-color:var(--ink)}
  #insiders table{min-width:680px}
  #insiders th,#insiders td{white-space:nowrap}
  #insiders td.nm{white-space:normal;min-width:150px;font-weight:500;text-align:left}
  #insiders td.wh{white-space:normal;min-width:200px;color:var(--muted);text-align:left}
  #insiders th.nm,#insiders th.wh{text-align:left}
  #insiders .more{margin-top:10px;font:inherit;font-size:13px;background:none;border:0;color:var(--accent);cursor:pointer;padding:8px 0;min-height:36px}
  #insiders .in-note{font-size:12px;color:var(--muted);margin:12px 0 0;max-width:100ch;line-height:1.55}
  `;
  document.head.appendChild(st);

  let D = null, failed = false, filter = "all", showAll = false, chart = null;

  function navLink() {
    const nav = document.querySelector("nav.sec"); if (!nav) return;
    let a = nav.querySelector('a[href="#insiders"]');
    if (!a) {
      a = document.createElement("a"); a.href = "#insiders";
      const after = nav.querySelector('a[href="#holders"]') || nav.querySelector('a[href="#cashflow"]');
      after ? after.after(a) : nav.appendChild(a);
    }
    a.textContent = t("nav");
  }

  function monthly(tx) {
    const now = new Date(), M = [];
    for (let i = 23; i >= 0; i--) { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)); M.push(d.toISOString().slice(0, 7)); }
    const buy = M.map(() => 0), sell = M.map(() => 0);
    tx.forEach((x) => { const k = M.indexOf(x.date.slice(0, 7)); if (k < 0 || !x.value) return; if (x.kind === "buy") buy[k] += x.value; else if (x.kind === "sell") sell[k] -= x.value; });
    const lab = M.map((m) => { const [y, mo] = m.split("-").map(Number); return lang() === "zh" ? `${y}/${mo}` : `${MON[mo - 1]} '${String(y).slice(2)}`; });
    return { lab, buy, sell };
  }

  function drawChart() {
    const cv = host.querySelector("canvas"); if (!cv || typeof Chart === "undefined") return;
    if (chart) chart.destroy();
    const m = monthly(D.tx);
    chart = new Chart(cv, {
      type: "bar",
      data: { labels: m.lab, datasets: [
        { label: t("cBuy"), data: m.buy, backgroundColor: css("--up"), borderRadius: 2, stack: "s" },
        { label: t("cSell"), data: m.sell, backgroundColor: css("--down"), borderRadius: 2, stack: "s" },
      ] },
      options: {
        responsive: true, maintainAspectRatio: false, interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { labels: { boxWidth: 10, color: css("--muted") } },
          tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${usd(Math.abs(c.parsed.y))}` } },
        },
        scales: {
          x: { stacked: true, grid: { display: false }, ticks: { color: css("--muted"), maxRotation: 0, autoSkip: true, maxTicksLimit: 8 } },
          y: { stacked: true, grid: { color: css("--line") }, ticks: { color: css("--muted"), callback: (v) => usd(Math.abs(v)) } },
        },
      },
    });
  }

  function render() {
    navLink();
    const head = `<h2>${t("h")}</h2><p class="sub">${t("sub")}</p>`;
    const tick = (D && D.symbol) || (document.querySelector(".tick")?.textContent.split(":").pop().trim() || "");
    if (!D) {
      host.innerHTML = head + `<div class="panel"><p class="sub" style="margin:0">${FOREIGN[tick] ? t("foreign") : failed ? t("fail") : t("loading")}</p></div>`;
      return;
    }
    if (!D.tx.length) {
      host.innerHTML = head + `<div class="panel"><p class="sub" style="margin:0">${FOREIGN[tick] ? t("foreign") : t("none")}</p></div>`;
      return;
    }
    const N = D.net6m || {}, yr = Date.now() - 365 * 864e5;
    const last12 = D.tx.filter((x) => Date.parse(x.date) >= yr);
    const sold = last12.filter((x) => x.kind === "sell").reduce((s, x) => s + (x.value || 0), 0);
    const bought = last12.filter((x) => x.kind === "buy").reduce((s, x) => s + (x.value || 0), 0);
    const netPct = N.netPct != null ? (N.netPct * 100).toFixed(1) + "%" : null;
    const cells = `<div class="cells in-cells">
      <div class="cell"><div class="k">${t("kNet")}</div><div class="v ${N.netSh > 0 ? "up" : N.netSh < 0 ? "down" : ""}">${N.netSh == null ? "—" : (N.netSh > 0 ? "+" : "") + num(N.netSh)}</div><div class="s">${t("sNet")(netPct)}</div></div>
      <div class="cell"><div class="k">${t("kBuy")}</div><div class="v up">${num(N.buySh)}</div><div class="s">${t("sTx")(N.buyN ?? 0)}</div></div>
      <div class="cell"><div class="k">${t("kSell")}</div><div class="v down">${num(N.sellSh)}</div><div class="s">${t("sTx")(N.sellN ?? 0)}</div></div>
      <div class="cell"><div class="k">${t("kVal")}</div><div class="v">${usd(sold)}</div><div class="s">${t("sVal")(usd(bought))}</div></div>
    </div>`;
    const rows = D.tx.filter((x) => filter === "all" || x.kind === filter);
    const vis = showAll ? rows : rows.slice(0, 15);
    const tr = vis.map((x) => `<tr>
      <td>${dfmt(x.date)}</td><td class="nm">${esc(x.name)}</td><td>${esc(x.role)}</td>
      <td class="wh"><span class="${x.kind === "buy" ? "up" : x.kind === "sell" ? "down" : ""}">${esc(x.text || "—")}</span></td>
      <td>${num(x.shares)}</td><td>${usd(x.value)}</td></tr>`).join("");
    const btn = (k, lab) => `<button type="button" data-f="${k}" aria-pressed="${filter === k}">${lab}</button>`;
    host.innerHTML = head + cells + `
      <div class="panel"><div class="chart"><canvas aria-label="${esc(t("h"))}"></canvas></div></div>
      <div class="flt">${btn("all", t("all"))}${btn("buy", t("buys"))}${btn("sell", t("sells"))}${btn("other", t("other"))}</div>
      <div class="panel tbl"><table>
        <thead><tr><th>${t("date")}</th><th class="nm">${t("who")}</th><th>${t("role")}</th><th class="wh">${t("what")}</th><th>${t("sh")}</th><th>${t("val")}</th></tr></thead>
        <tbody>${tr}</tbody></table></div>
      ${rows.length > 15 ? `<button type="button" class="more">${showAll ? t("less") : t("more")(rows.length)}</button>` : ""}
      <p class="in-note">${esc(t("note")(dfmt(D.updated.slice(0, 10))))}</p>`;
    host.querySelectorAll(".flt button").forEach((b) => b.addEventListener("click", () => { filter = b.dataset.f; showAll = false; render(); }));
    const mb = host.querySelector(".more"); if (mb) mb.addEventListener("click", () => { showAll = !showAll; render(); });
    drawChart();
  }

  render();
  fetch("insiders.json?t=" + Math.floor(Date.now() / 3600e3), { cache: "no-store" })
    .then((r) => r.ok ? r.json() : Promise.reject())
    .then((j) => { D = j; render(); })
    .catch(() => { failed = true; render(); });
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
})();
