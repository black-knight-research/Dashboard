const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36";
for (const id of ["yield_curves_daily", "benchmark_yields_daily", "gov_securities_trading_daily", "indicative_yields_daily", "foreign_holdings_debt_daily", "auction_results", "klibor_daily", "interbank_rates_daily", "opr_decisions", "short_term_bill_yields_daily"]) {
  try {
    const t0 = Date.now(); const r = await fetch(`https://data.bnm.gov.my/dataset/${id}.csv`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(90000) }); const t = await r.text();
    const L = t.trim().split(/\r?\n/), H = L[0].split(",");
    const rows = L.slice(1).map((l) => l.split(","));
    const di = H.indexOf("date"); const ds = di >= 0 ? rows.map((r) => r[di]).sort() : [];
    console.log(`\nCSV ${id} ${r.status} ${(t.length / 1e6).toFixed(1)}MB ${rows.length} rows ${Date.now() - t0}ms cols=${H.join("|")} dates ${ds[0]}..${ds.at(-1)}`);
    for (const c of ["principle", "curve", "tenure", "instrument", "category", "description", "tenor", "issuer", "rate", "product"]) { const i = H.indexOf(c); if (i >= 0) { const s = new Set(rows.filter((r) => r[di] === ds.at(-1)).map((r) => r[i])); console.log(`  ${c}: ${[...s].slice(0, 40).join(" | ")}`); } }
    console.log("  last rows:", L.slice(-3).join(" || ").slice(0, 600));
  } catch (e) { console.log("CSV", id, "ERR", e.message); }
}
