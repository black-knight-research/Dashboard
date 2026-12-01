const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36";
const r = await fetch("https://pasardana.id/api/Bond/GetAll", { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(90000) });
const a = await r.json();
const g = a.filter((x) => x.Type === "G" && x.MatureDate > "2026-12-01");
console.log("gov live", g.length);
for (const c of ["FR0108", "FR0109", "FR0106", "PBS030", "FR0100", "SR021T3", "ORI027T3", "INDO35"]) { const x = a.find((y) => y.SecurityCode === c); console.log("REC", c, x ? JSON.stringify({ n: x.Name, isin: x.IsinCode, cpn: x.InterestRate, mat: x.MatureDate, out: x.OriginatedMount, cur: x.CurrentAmount, sh: x.IsSharia, last: x.BondLastData, phei: x.BondPhei }).slice(0, 1400) : "none"); }
const dm = g.map((x) => (x.BondLastData?.DateModified || "").slice(0, 10)).sort(); const cnt = {}; dm.forEach((d) => (cnt[d] = (cnt[d] || 0) + 1)); console.log("lastdata dates (tail)", JSON.stringify(Object.entries(cnt).slice(-12)));
const pre = {}; g.forEach((x) => { const p = (x.SecurityCode.match(/^[A-Z]+/) || [""])[0]; pre[p] = (pre[p] || 0) + 1; }); console.log("prefixes", JSON.stringify(pre));
console.log("ytm present", g.filter((x) => x.BondLastData?.Ytm != null).length, "ibpa present", g.filter((x) => x.BondLastData?.IbpaLastPrice != null).length, "phei present", g.filter((x) => x.BondPhei).length);
const [h] = [await (await fetch("https://pasardana.id/api/Bond/GetBondHistoricalData?bondId=" + (a.find((y) => y.SecurityCode === "FR0108")?.Id), { headers: { "User-Agent": UA } })).text()]; console.log("hist try", h.slice(0, 300));
