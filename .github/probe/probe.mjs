const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36";
const r = await fetch("https://www.phei.co.id/Data/HPW-dan-Imbal-Hasil", { headers: { "User-Agent": UA } });
const h = await r.text(); const ck = r.headers.getSetCookie?.() || [];
console.log("cookies", ck.map((c) => c.split(";")[0].split("=")[0]).join(","));
for (const m of h.matchAll(/<input[^>]*>/g)) { const t = m[0]; const name = /name="([^"]+)"/.exec(t)?.[1]; if (!name) continue; const v = /value="([^"]*)"/.exec(t)?.[1] || ""; const ty = /type="([^"]+)"/.exec(t)?.[1]; console.log("INPUT", ty, name, v.length > 80 ? `[${v.length} chars]` : v); }
for (const m of h.matchAll(/<(select|button|a)[^>]*(?:onclick|href)="[^"]*(?:__doPostBack|WebForm_DoPostBackWithOptions)[^"]*"[^>]*>/g)) console.log("PB", m[0].slice(0, 300));
for (const m of h.matchAll(/RadDatePicker|RadDateInput|calendar|Calendar|txtDate|dtp|Tanggal/g)) {}
const i = h.indexOf("per 30"); console.log("CTX", h.slice(Math.max(0, i - 2500), i + 200).replace(/\s+/g, " "));
