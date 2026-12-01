const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36";
async function get(url, opt = {}) { try { const r = await fetch(url, { ...opt, headers: { "User-Agent": UA, Accept: "*/*", ...(opt.headers || {}) }, signal: AbortSignal.timeout(60000) }); return [r.status, await r.text()]; } catch (e) { return [0, String(e.cause?.code || e.message)]; } }
const TV = (body) => get("https://scanner.tradingview.com/bond/scan", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://www.tradingview.com" }, body: JSON.stringify(body) });
for (const f of [[{ left: "country_code", operation: "equal", right: "ID" }], [{ left: "issuer_country_code", operation: "equal", right: "ID" }], [{ left: "description", operation: "match", right: "Indonesia" }], [{ left: "isin", operation: "match", right: "^IDG" }]]) {
  const [s, t] = await TV({ filter: f, columns: ["name", "description", "close", "yield_to_maturity", "coupon", "maturity_date", "isin", "change", "update_time"], range: [0, 8] }); console.log("TVB", JSON.stringify(f), s, t.slice(0, 1500));
}
const [s0, t0] = await TV({ symbols: { tickers: ["BONDSCOM:IDG000020702", "TVC:ID10Y"] }, columns: ["name", "description", "close", "yield_to_maturity"] }); console.log("TVB sym", s0, t0.slice(0, 600));
const [s3, t3] = await get("https://scanner.tradingview.com/global/scan", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://www.tradingview.com" }, body: JSON.stringify({ filter: [{ left: "name", operation: "match", right: "^(GB05|GB10|IGBF)" }], columns: ["name", "description", "close", "exchange", "type"], range: [0, 10] }) }); console.log("TV gbf", s3, t3.slice(0, 600));
const [s, t] = await get("https://pasardana.id/api/Bond/GetAll");
try { const a = JSON.parse(t); console.log("PD n", a.length, "types", JSON.stringify(a.reduce((m, x) => (m[x.Type] = (m[x.Type] || 0) + 1, m), {})), "status", JSON.stringify(a.reduce((m, x) => (m[x.Status] = (m[x.Status] || 0) + 1, m), {})));
  const fr = a.filter((x) => /^FR0108|^PBS030|^SPN/.test(x.SecurityCode)).slice(0, 3); console.log("PD sample", JSON.stringify(fr).slice(0, 3000)); console.log("PD keys", Object.keys(a[0]).join(","));
  const g = a.filter((x) => x.Type === "G" || /^(FR|PBS|SR|ORI|SPN|VR|INDO)/.test(x.SecurityCode)).filter((x) => x.MatureDate > "2026-12-01"); console.log("PD gov live", g.length, g.slice(0, 40).map((x) => x.SecurityCode).join(" "));
} catch (e) { console.log("pd err", e.message, s, t.slice(0, 200)); }
