// Indonesia tab data build. Runs in GitHub Actions. Every section is independent: if a source fails,
// its previous file is kept and the rest still updates.
// Writes indonesia/data/{curves,bench,bonds,fxswap,rotation}.json, and quotes.json when ONLY=quotes
//   curves   PHEI IGSYC (Indonesia Government Securities Yield Curve, 0.1–30Y) and PHEI corporate curves by
//            rating (AAA/AA/A/BBB, 0.1–10Y); both accumulate one day per run. Benchmark tenor yields
//            (Refinitiv, via Naver Finance) give ~2 years of daily history for 1/3/5/10/15/20/30Y.
//   bench    Daily OHLC of the benchmark tenor yields (Naver), PHEI benchmark and retail fair yields (FR, PBS,
//            ORI/SR/ST), and PHEI IGBF (IDX government bond futures GB05/GB10) prices
//   bonds    Every listed Indonesian government security with ISIN from Pasardana (IDX last trade, YTM, volume)
//   fxswap   USD/IDR forward points from CNBC (NDF-linked), USD leg from US Treasury bills -> implied IDR yields
//   rotation JCI, INDOGB 10Y, USD/IDR, US 10Y -> Bond Rotation Signal with a walk-forward back-test
//   quotes   (intraday) delayed benchmark yields from TradingView
import { readFileSync, writeFileSync, appendFileSync, mkdirSync } from "node:fs";

const OUT = process.argv[2] || "indonesia/data";
mkdirSync(OUT, { recursive: true });
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const log = (...a) => console.log(...a);
const summary = (s) => { if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + "\n"); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const load = (f, d) => { try { return JSON.parse(readFileSync(`${OUT}/${f}`, "utf8")); } catch { return d; } };
const save = (f, o) => writeFileSync(`${OUT}/${f}`, JSON.stringify(o));
const r4 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 1e4) / 1e4);
const wibNow = () => new Date(Date.now() + 7 * 3600e3);
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => iso(new Date(Date.parse(s + "T00:00:00Z") + n * 864e5));
const num = (x) => { const v = parseFloat(String(x ?? "").replace(/[^0-9.\-]/g, "")); return isFinite(v) ? v : null; };
const numId = (x) => num(String(x ?? "").replace(/\./g, "").replace(",", ".")); // Indonesian "7,7539" / "14.019.751,00"

async function req(url, { post, hdr = {}, timeout = 30000, tries = 3, text = false } = {}) {
  let err;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { method: post ? "POST" : "GET", body: post ? (typeof post === "string" ? post : JSON.stringify(post)) : undefined,
        headers: { "User-Agent": UA, Accept: "*/*", ...(post && typeof post !== "string" ? { "Content-Type": "application/json" } : {}), ...hdr }, signal: AbortSignal.timeout(timeout) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const t = await r.text();
      return text ? t : JSON.parse(t);
    } catch (e) { err = e; await sleep(1500 * (i + 1)); }
  }
  throw new Error(`${url.split("?")[0]}: ${err.message}`);
}

// ---------------------------------------------------------------- PHEI pages (server-rendered tables)
const clean = (s) => s.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
function tables(h) {
  const out = {};
  for (const m of h.matchAll(/<table[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/table>/g)) {
    out[m[1].split("_").pop()] = [...m[2].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => clean(c[1])));
  }
  return out;
}
const MON = { januari: 1, january: 1, februari: 2, february: 2, maret: 3, march: 3, april: 4, mei: 5, may: 5, juni: 6, june: 6, juli: 7, july: 7, agustus: 8, august: 8, september: 9, oktober: 10, october: 10, november: 11, desember: 12, december: 12, des: 12, okt: 10, agu: 8, agt: 8 };
function idDate(s) { // "30-November-2026", "24-Mei-2027", "15-07-2027"
  const m = /(\d{1,2})[-\s]([A-Za-z]+|\d{1,2})[-\s](\d{4})/.exec(s || ""); if (!m) return null;
  const mo = /^\d+$/.test(m[2]) ? +m[2] : MON[m[2].toLowerCase()] || MON[m[2].toLowerCase().slice(0, 3)];
  return mo ? `${m[3]}-${String(mo).padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
}
const phei = async (p) => req("https://www.phei.co.id/" + p, { text: true, timeout: 40000 });

// ---------------------------------------------------------------- curves
export const KEY = [0.1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25, 30];
export const BM = [1, 3, 5, 10, 15, 20, 30]; // benchmark tenors with Refinitiv history
export const CURVES = {
  igs: { name: "IGSYC", full: "PHEI Indonesia Government Securities Yield Curve (IGSYC)" },
  bm: { name: "Benchmark", full: "INDOGB benchmark tenor yields (Refinitiv, via Naver Finance)" },
  aaa: { name: "Corp AAA", full: "PHEI corporate bond yield curve, AAA" },
  aa: { name: "Corp AA", full: "PHEI corporate bond yield curve, AA" },
  a: { name: "Corp A", full: "PHEI corporate bond yield curve, A" },
  bbb: { name: "Corp BBB", full: "PHEI corporate bond yield curve, BBB" },
};
const interp = (pts, t) => { if (!pts?.length) return null; if (t < pts[0][0] - 1e-9 || t > pts.at(-1)[0] + 1e-9) return null; for (let i = 0; i < pts.length; i++) { if (Math.abs(pts[i][0] - t) < 1e-9) return pts[i][1]; if (pts[i][0] > t) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + ((y1 - y0) * (t - x0)) / (x1 - x0); } } return null; };
async function naverDaily(tenor, pages) {
  const rows = [];
  for (let p = 1; p <= pages; p++) {
    const j = await req(`https://m.stock.naver.com/front-api/marketIndex/prices?category=bond&reutersCode=ID${tenor}YT%3DRR&page=${p}&pageSize=60`, { tries: 2, timeout: 20000 });
    const r = j?.result || []; if (!r.length) break;
    for (const x of r) rows.push({ d: x.localTradedAt.slice(0, 10), o: num(x.openPrice), h: num(x.highPrice), l: num(x.lowPrice), c: num(x.closePrice), t: x.localTradedAt });
    if (r.length < 60) break;
    await sleep(250);
  }
  return rows;
}
async function curves() {
  const prev = load("curves.json", null), prevB = load("bench.json", null);
  const res = { updated: new Date().toISOString(), source: "PHEI (IGSYC and corporate curves by rating); benchmark tenor yields from Refinitiv via Naver Finance", key: KEY, curves: {} };
  const maps = {}; for (const k of Object.keys(CURVES)) { const o = prev?.curves?.[k]; maps[k] = new Map((o?.hist?.d || []).map((d, i) => [d, o.hist.v[i]])); }
  // benchmark tenors: full history on the first run, then the latest page
  const ohlc = {};
  for (const t of BM) {
    const have = prevB?.c?.[t + "Y"];
    try {
      const rows = await naverDaily(t, have?.d?.length > 200 ? 1 : 10);
      const m = new Map((have?.d || []).map((d, i) => [d, { o: have.o[i], h: have.h[i], l: have.l[i], c: have.c[i] }]));
      for (const r of rows) if (r.c != null) m.set(r.d, { o: r.o ?? r.c, h: r.h ?? r.c, l: r.l ?? r.c, c: r.c });
      const ds = [...m.keys()].sort();
      ohlc[t + "Y"] = { d: ds, o: ds.map((d) => m.get(d).o), h: ds.map((d) => m.get(d).h), l: ds.map((d) => m.get(d).l), c: ds.map((d) => m.get(d).c), last: rows[0]?.t || have?.last || null };
    } catch (e) { log("naver", t, e.message); if (have) ohlc[t + "Y"] = have; }
  }
  const bmDates = [...new Set(Object.values(ohlc).flatMap((o) => o.d))].sort();
  for (const d of bmDates) maps.bm.set(d, KEY.map((t) => { const o = ohlc[t + "Y"]; if (!o) return null; const i = o.d.indexOf(d); return i >= 0 ? r4(o.c[i]) : null; }));
  // PHEI IGSYC today/yesterday + corporate curves by rating
  let latest = prev?.curves?.igs?.latest || null, credit = prev?.credit || null;
  try {
    const h = await phei("Data/HPW-dan-Imbal-Hasil"), T = tables(h);
    const d = idDate(/idIGSYC_tdTgl">\s*per\s*([^<]+)</.exec(h)?.[1]); if (!d) throw new Error("no IGSYC date");
    const pts = (k) => (T[k] || []).slice(1).map((r) => r.filter((c) => c !== "")).map((r) => [numId(r[0]), numId(r[1]), numId(r[2])]).filter((r) => r[0] != null && r[1] != null);
    const all = [...pts("gvTenor1"), ...pts("gvTenor2")].filter((r) => r[0] <= 30).sort((a, b) => a[0] - b[0]);
    if (all.length < 20) throw new Error("IGSYC table short: " + all.length);
    const prevD = bmDates.filter((x) => x < d).at(-1) || addDays(d, -1);
    latest = { d, pts: all.map(([t, y]) => [t, r4(y)]), prev: { d: prevD, pts: all.map(([t, , y]) => [t, r4(y)]) } };
    maps.igs.set(d, KEY.map((t) => r4(interp(latest.pts, t))));
    if (!maps.igs.has(prevD)) maps.igs.set(prevD, KEY.map((t) => r4(interp(latest.prev.pts, t))));
    const csm = (T.gvCSM || []).slice(1).map((r) => r.filter((c) => c !== "").map(numId)).filter((r) => r.length >= 6 && r[0] != null);
    if (csm.length) {
      credit = { d, rows: csm.map((r) => ({ t: r[0], igs: r4(r[1]), aaa: r4(r[2]), aa: r4(r[3]), a: r4(r[4]), bbb: r4(r[5]) })) };
      for (const [j, k] of ["aaa", "aa", "a", "bbb"].entries()) { const p = csm.map((r) => [r[0], r[2 + j]]).filter((x) => x[1] != null); maps[k].set(d, KEY.map((t) => r4(interp(p, t)))); }
    }
    // benchmark and retail fair prices, for bench.json
    const fair = (k, grp) => (T[k] || []).slice(1).map((r) => r.filter((c) => c !== "")).filter((r) => r.length >= 7).map((r) => ({ s: r[0], grp, ttm: numId(r[1]), y: numId(r[2]), px: numId(r[3]), py: numId(r[4]), ppx: numId(r[5]), cpn: numId(r[6]) }));
    res.fair = { d, prevD, rows: [...fair("benchmark", "FR benchmark"), ...fair("GridView2", "PBS benchmark"), ...fair("GridView1", "Retail")] };
    log("IGSYC", d, "pts", all.length, "credit rows", csm.length, "fair", res.fair.rows.length);
  } catch (e) { log("phei curves:", e.message); res.fair = prev?.fair || null; }
  for (const [k, c] of Object.entries(CURVES)) { const ds = [...maps[k].keys()].sort().slice(-800); res.curves[k] = { ...c, hist: { d: ds, v: ds.map((d) => maps[k].get(d)) } }; }
  res.curves.igs.latest = latest; res.credit = credit;
  res.asOf = latest?.d || bmDates.at(-1);
  res.ohlc = ohlc;
  if (!latest && !bmDates.length) throw new Error("no curve data");
  const { ohlc: _, ...keep } = res; save("curves.json", keep);
  summary(`### Indonesia curves as of ${res.asOf}: IGSYC ${res.curves.igs.hist.d.length}d, benchmark ${res.curves.bm.hist.d.length}d`);
  return res;
}

// ---------------------------------------------------------------- bench: OHLC by tenor, PHEI fair yields, IGBF futures
async function bench(cv) {
  const prev = load("bench.json", {});
  const out = { updated: new Date().toISOString(), source: "Benchmark tenor yields: Refinitiv via Naver Finance (daily OHLC, Jakarta time). Fair yields and IGBF: PHEI", c: cv?.ohlc || prev.c || {}, fair: cv?.fair?.rows ? cv.fair : prev.fair || null, igbf: prev.igbf || null };
  try {
    const h = await phei("Data/Lainnya/IGBF"), T = tables(h);
    const rows = (T.gvGB || []).slice(1).map((r) => r.filter((c) => c !== "")).filter((r) => r.length >= 6);
    const d = idDate(/>(\d{1,2}-[A-Za-z]+-\d{4})</.exec(h)?.[1]) || iso(wibNow());
    const hist = prev.igbf?.hist || {};
    const c = {};
    for (const r of rows) { c[r[0]] = { ttm: numId(r[1]), px: numId(r[2]), prev: numId(r[3]), week: numId(r[4]), month: numId(r[5]) }; const hh = (hist[r[0]] ||= { d: [], p: [] }); const i = hh.d.indexOf(d); if (i >= 0) hh.p[i] = c[r[0]].px; else { hh.d.push(d); hh.p.push(c[r[0]].px); } }
    if (Object.keys(c).length) out.igbf = { d, c, hist };
    log("IGBF", d, JSON.stringify(c));
  } catch (e) { log("igbf", e.message); }
  save("bench.json", out);
}

// ---------------------------------------------------------------- bonds by code / ISIN (Pasardana: IDX last trade)
export function category(code, name, cur) {
  if (cur && cur !== "IDR") return "Global (FX)";
  if (/^(FR|IFR)\d/.test(code)) return "FR";
  if (/^PBS/.test(code)) return "PBS sukuk";
  if (/^SPNS?\d/.test(code) || /^SPN/.test(code)) return "SPN / T-bill";
  if (/^(ORI|SR|SBR|ST)\d/.test(code)) return "Retail";
  if (/^VR\d/.test(code)) return "VR";
  if (/^(RI|SNI|USD|INDO)/.test(code)) return "Global (FX)";
  return "Other";
}
async function bonds(cv) {
  const prev = load("bonds.json", { reg: {}, issues: {} });
  const a = await req("https://pasardana.id/api/Bond/GetAll", { timeout: 120000, tries: 2 });
  const today = iso(wibNow());
  const gov = a.filter((x) => x.Type === "G" && x.MatureDate && x.MatureDate.slice(0, 10) > today);
  const reg = prev.reg || {}, fair = new Map((cv?.fair?.rows || []).map((r) => [r.s, r]));
  const igs = cv?.curves?.igs?.latest?.pts;
  let asOf = "";
  for (const x of gov) {
    const L = x.BondLastData || {}, code = x.SecurityCode, date = (L.DateModified || "").slice(0, 10) || null;
    const y = L.Ytm != null && isFinite(L.Ytm) && L.Ytm > 0 && L.Ytm < 0.5 ? r4(L.Ytm * 100) : null;
    const b = reg[code] || { code };
    if (b.date && date && b.date !== date && b.y != null) { b.prevY = b.y; b.prevDate = b.date; }
    const mat = x.MatureDate.slice(0, 10);
    Object.assign(b, { code, isin: x.IsinCode, name: x.Name, cat: category(code, x.Name, x.Currency), cur: x.Currency, cpn: x.InterestRate != null ? r4(x.InterestRate * 100) : null, mat, sharia: !!x.IsSharia,
      out: x.CurrentAmount ?? x.OriginatedMount ?? null, px: L.LastPrice ?? null, hi: L.HighPrice ?? null, lo: L.LowPrice ?? null, y, dur: L.ModDur != null ? r4(L.ModDur) : null,
      amt: L.TotalVol != null ? r4(L.TotalVol) : null, n: L.Freq ?? null, date, listed: (x.ListingDate || "").slice(0, 10) || null });
    b.chg = b.prevY != null && b.y != null ? Math.round((b.y - b.prevY) * 1e4) / 100 : null;
    const ttm = (Date.parse(mat) - Date.parse(today)) / 864e5 / 365.25;
    const f = fair.get(code); b.fair = f ? f.y : null;
    const cy = igs && b.cur === "IDR" && b.y != null ? interp(igs, Math.min(30, Math.max(0.1, ttm))) : null;
    b.vs = cy != null ? Math.round((b.y - cy) * 1e4) / 100 : null;
    reg[code] = b;
    if (date && date > asOf && date <= today) asOf = date;
  }
  for (const [k, b] of Object.entries(reg)) if (b.mat <= today) delete reg[k];
  const traded = Object.values(reg).filter((b) => b.date === asOf).length;
  // most recent listings (new issues and reopenings show up as new codes)
  const issues = gov.filter((x) => x.ListingDate).sort((p, q) => q.ListingDate.localeCompare(p.ListingDate)).slice(0, 40)
    .map((x) => ({ code: x.SecurityCode, isin: x.IsinCode, name: x.Name, cat: category(x.SecurityCode, x.Name, x.Currency), listed: x.ListingDate.slice(0, 10), mat: x.MatureDate.slice(0, 10), cpn: x.InterestRate != null ? r4(x.InterestRate * 100) : null, amt: x.OriginatedMount }));
  save("bonds.json", { updated: new Date().toISOString(), asOf, traded, source: "Pasardana (IDX bond trade reports: last price, YTM, volume); PHEI fair yields for benchmark and retail series", reg, issues });
  summary(`### Indonesia bonds ${asOf}: ${gov.length} live government securities, ${traded} traded`);
  log("bonds", asOf, gov.length, "live,", traded, "traded");
}

// ---------------------------------------------------------------- IDR implied yields from USD/IDR forwards
async function usTreasury() {
  const y = new Date().getUTCFullYear(); let rows = [];
  for (const yr of [y - 3, y - 2, y - 1, y]) {
    try {
      const t = await req(`https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${yr}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${yr}&page&_format=csv`, { text: true });
      const [h, ...ls] = t.trim().split(/\r?\n/), H = h.split(",").map((x) => x.replace(/"/g, ""));
      rows = rows.concat(ls.map((l) => { const f = l.split(","), o = {}; H.forEach((k, i) => (o[k] = f[i])); const [m, d, yy] = o.Date.split("/"); o.d = `${yy}-${m}-${d}`; return o; }));
    } catch (e) { log("treasury", yr, e.message); }
  }
  return rows.sort((a, b) => a.d.localeCompare(b.d));
}
let UST = null; const ust = async () => (UST ||= await usTreasury());
const TEN = ["1M", "3M", "6M", "1Y"], DAYS = { "1M": 30, "3M": 91, "6M": 182, "1Y": 365 };
async function fxswap() {
  const prev = load("fxswap.json", { hist: { d: [], spot: [], pts: [], usd: [], idr: [] } });
  const syms = ["IDR=", ...TEN.map((t) => `IDR${t}=`)];
  const j = await req(`https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent(syms.join("|"))}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&events=1`);
  const q = Object.fromEntries((j?.FormattedQuoteResult?.FormattedQuote || []).map((x) => [x.symbol, x]));
  const spot = num(q["IDR="]?.last); if (!spot) throw new Error("no USD/IDR spot");
  const tradeDate = (q["IDR1M="]?.last_time || q["IDR="]?.last_time || iso(new Date())).slice(0, 10);
  const bills = await ust(), bd = bills.filter((o) => o.d <= tradeDate).at(-1) || {};
  const col = { "1M": "1 Mo", "3M": "3 Mo", "6M": "6 Mo", "1Y": "1 Yr" };
  const row = { pts: [], usd: [], idr: [], fwd: [] };
  for (const t of TEN) {
    const p = num(q[`IDR${t}=`]?.last); // CNBC quotes USD/IDR forward points in rupiah
    const ru = num(bd[col[t]]);
    if (p == null || ru == null) { row.pts.push(null); row.usd.push(null); row.idr.push(null); row.fwd.push(null); continue; }
    const F = spot + p, d = DAYS[t];
    const ri = ((F / spot) * (1 + ((ru / 100) * d) / 360) - 1) * (365 / d);
    row.pts.push(p); row.usd.push(r4(ru)); row.idr.push(r4(ri * 100)); row.fwd.push(r4(F));
  }
  const h = prev.hist, i = h.d.indexOf(tradeDate), vals = [r4(spot), row.pts, row.usd, row.idr];
  if (i >= 0) [h.spot[i], h.pts[i], h.usd[i], h.idr[i]] = vals;
  else if (row.idr.some((v) => v != null)) { h.d.push(tradeDate); h.spot.push(vals[0]); h.pts.push(vals[1]); h.usd.push(vals[2]); h.idr.push(vals[3]); }
  save("fxswap.json", { updated: new Date().toISOString(), asOf: tradeDate, spot: r4(spot), spotTime: q["IDR="]?.last_time || null, usdDate: bd.d || null, tenors: TEN, latest: row, source: "USD/IDR forward points from CNBC (offshore NDF-linked quotes); USD leg: US Treasury constant-maturity bills", hist: h });
  log("fxswap", tradeDate, "spot", spot, "pts", row.pts.join(" "), "idr", row.idr.join(" "));
}

// ---------------------------------------------------------------- bond <-> equity / FX rotation
async function yahoo(sym, range = "5y") {
  const j = await req(`https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=1d`, { tries: 2 });
  const r = j?.chart?.result?.[0]; if (!r) throw new Error(sym + " empty");
  const q = r.indicators.quote[0], m = new Map();
  r.timestamp.forEach((t, i) => { if (q.close[i] != null) m.set(new Date((t + 7 * 3600) * 1000).toISOString().slice(0, 10), q.close[i]); });
  return m;
}
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))) || 1; };
function zs(arr, win = 250) { return arr.map((x, i) => { if (x == null || i < 60) return null; const w = arr.slice(Math.max(0, i - win), i + 1).filter((v) => v != null); return w.length < 60 ? null : (x - mean(w)) / sd(w); }); }
async function rotation(cv) {
  const [jci, fx] = [await yahoo("^JKSE"), await yahoo("IDR=X")];
  const u = new Map((await ust()).map((o) => [o.d, num(o["10 Yr"])]).filter(([, v]) => v != null));
  const bm = cv.curves.bm, i10 = cv.key.indexOf(10), y10m = new Map(bm.hist.d.map((d, i) => [d, bm.hist.v[i][i10]]).filter(([, v]) => v != null));
  const d = [...jci.keys()].filter((k) => y10m.has(k)).sort();
  const px = d.map((k) => jci.get(k)), yy = d.map((k) => y10m.get(k));
  let lf = null; const usdidr = d.map((k) => (fx.has(k) ? (lf = fx.get(k)) : lf));
  // US 10Y known before the Jakarta session = the last US close strictly before day k
  const ud = [...u.keys()].sort(); const ustPrior = d.map((k) => { let j = ud.length - 1; while (j >= 0 && ud[j] >= k) j--; return j >= 0 ? u.get(ud[j]) : null; });
  const N = 20, ch = (a, i) => (i >= N && a[i] != null && a[i - N] != null ? a[i] - a[i - N] : null);
  const eqMom = zs(px.map((x, i) => (i >= N ? x / px[i - N] - 1 : null)));                        // risk-on equities: foreign money also buys INDOGB
  const fxMom = zs(usdidr.map((x, i) => (i >= N && x && usdidr[i - N] ? -(x / usdidr[i - N] - 1) : null))); // rupiah strengthening
  const yTr = zs(yy.map((_, i) => { const c = ch(yy, i); return c == null ? null : -c; }));         // yield momentum
  const ustTr = zs(ustPrior.map((_, i) => { const c = ch(ustPrior, i); return c == null ? null : -c; }));
  const sig = d.map((_, i) => { const p = [eqMom[i], fxMom[i], yTr[i], ustTr[i]].filter((v) => v != null); return p.length >= 3 ? r4(mean(p)) : null; });
  // US Treasury transmission: daily INDOGB 10Y change on the prior US session's 10Y change (rolling 250 days)
  const dk = yy.map((v, i) => (i ? (v - yy[i - 1]) * 100 : null)), du = ustPrior.map((v, i) => (i && v != null && ustPrior[i - 1] != null ? (v - ustPrior[i - 1]) * 100 : null));
  const reg = (a, b) => { const p = a.map((x, i) => [x, b[i]]).filter(([x, y]) => x != null && y != null); const mx = mean(p.map((z) => z[1])), my = mean(p.map((z) => z[0])); const cov = mean(p.map(([y, x]) => (x - mx) * (y - my))), vx = mean(p.map(([, x]) => (x - mx) ** 2)), vy = mean(p.map(([y]) => (y - my) ** 2)); return { beta: r4(cov / vx), r2: r4((cov * cov) / (vx * vy)), n: p.length }; };
  const T = d.length, w250 = (a) => a.slice(Math.max(0, T - 250));
  const beta = reg(w250(dk), w250(du));
  const H = 10, start = sig.findIndex((v) => v != null);
  let cum = 0, bh = 0; const cumLS = [], cumBH = []; let rc = 0, rh = 0, sc = 0, sh = 0;
  for (let i = 0; i < T; i++) {
    if (i <= start || sig[i - 1] == null) { cumLS.push(null); cumBH.push(null); continue; }
    const dy = (yy[i] - yy[i - 1]) * 100, pos = sig[i - 1] > 0.5 ? 1 : sig[i - 1] < -0.5 ? -1 : 0;
    cum += -pos * dy; bh += -dy; cumLS.push(Math.round(cum * 10) / 10); cumBH.push(Math.round(bh * 10) / 10);
    if (i - 1 + H < T) { const fwd = yy[i - 1 + H] - yy[i - 1]; if (pos === 1) { rc++; if (fwd < 0) rh++; } if (pos === -1) { sc++; if (fwd > 0) sh++; } }
  }
  const comp = { eqMom, fxMom, yTr, ustTr };
  const out = { updated: new Date().toISOString(), asOf: d.at(-1), source: "Yahoo Finance: Jakarta Composite (^JKSE), USD/IDR; INDOGB 10Y: Refinitiv benchmark via Naver; US 10Y: US Treasury",
    d, jci: px.map((x) => Math.round(x * 100) / 100), y10: yy, usdidr: usdidr.map((x) => (x == null ? null : Math.round(x))), ust10: ustPrior, sig, cumLS, cumBH,
    comp: Object.fromEntries(Object.entries(comp).map(([k, a]) => [k, a.map(r4)])), ust: beta,
    stats: { horizon: H, rallyCalls: rc, rallyHit: rc ? rh / rc : null, selloffCalls: sc, selloffHit: sc ? sh / sc : null, lsBp: Math.round(cum), bhBp: Math.round(bh), from: d[start + 1] } };
  save("rotation.json", out);
  log("rotation", out.asOf, "signal", sig.at(-1), JSON.stringify(out.stats), "ust beta", JSON.stringify(beta));
}

// ---------------------------------------------------------------- delayed benchmark yields (intraday job)
const TVQ = { "1Y": "TVC:ID01Y", "3Y": "TVC:ID03Y", "5Y": "TVC:ID05Y", "10Y": "TVC:ID10Y", "15Y": "TVC:ID15Y", "20Y": "TVC:ID20Y", "30Y": "TVC:ID30Y" };
async function quotes() {
  const j = await req("https://scanner.tradingview.com/global/scan", { post: { symbols: { tickers: Object.values(TVQ) }, columns: ["close", "change_abs", "high", "low", "update_time"] }, hdr: { Origin: "https://www.tradingview.com", Referer: "https://www.tradingview.com/" } });
  const by = Object.fromEntries((j?.data || []).map((x) => [x.s, x.d]));
  const q = {}; let tmax = 0;
  for (const [t, s] of Object.entries(TVQ)) { const v = by[s]; if (!v || v[0] == null) continue; q[t] = { y: r4(v[0]), chg: v[1] != null ? r4(v[1] * 100) : null, hi: r4(v[2]), lo: r4(v[3]), t: v[4] ? new Date(v[4] * 1000).toISOString() : null }; if (v[4] > tmax) tmax = v[4]; }
  if (!Object.keys(q).length) throw new Error("no quotes");
  save("quotes.json", { updated: new Date().toISOString(), asOf: tmax ? new Date(tmax * 1000).toISOString() : new Date().toISOString(), source: "TradingView (TVC benchmark yields, delayed)", q });
  log("quotes", JSON.stringify(q));
}

// ---------------------------------------------------------------- run
const only = process.env.ONLY ? process.env.ONLY.split(",") : null;
const CAP = { curves: 10, bench: 3, bonds: 6, fxswap: 3, rotation: 4, quotes: 2 };
const run = async (name, fn, ...a) => {
  if (only && !only.includes(name)) return;
  const t0 = Date.now(); log(`▶ ${name}`);
  try {
    const cap = new Promise((_, rej) => setTimeout(() => rej(new Error(`timed out after ${CAP[name]} min`)), CAP[name] * 60e3).unref());
    const r = await Promise.race([fn(...a), cap]);
    log(`✓ ${name} in ${Math.round((Date.now() - t0) / 1000)}s`);
    return r;
  } catch (e) { log(`⚠️ ${name} failed: ${e.message}`); summary(`### ⚠️ ${name} failed: ${e.message} (kept previous data)`); }
};
await run("quotes", quotes);
if (only?.length === 1 && only[0] === "quotes") process.exit(0);
const cv = await run("curves", curves);
await run("bench", bench, cv);
const cvSaved = cv || load("curves.json", null);
await run("bonds", bonds, cvSaved);
await run("fxswap", fxswap);
if (cvSaved) await run("rotation", rotation, cvSaved);
process.exit(0);
