// Korea tab data build. Runs in GitHub Actions. Every section is independent: if a source fails,
// its previous file is kept and the rest still updates.
// Writes korea/data/{curves,bonds,futures,fxswap,rotation}.json
//   curves   Bank of Korea ECOS 817Y002 (KOFIA final quotes: KTB 1-50Y, MSB, KDB, corporates, money market),
//            same-day KTB closes from Naver when ECOS has not posted yet (flagged provisional)
//   bonds    KRX-listed bond closing prices by ISIN from data.go.kr (needs DATA_GO_KR_KEY secret)
//   futures  KRX KTB 3/5/10/30Y futures from TradingView (delayed), theoretical prices from the KTB curve
//   fxswap   USD/KRW forward points from CNBC, USD leg from US Treasury bills -> implied KRW yields
//   rotation KOSPI, KTB 10Y, bond-ETF turnover share, USD/KRW, US 10Y; foreign flows from Naver
import { readFileSync, writeFileSync, appendFileSync, mkdirSync } from "node:fs";

const OUT = process.argv[2] || "korea/data";
mkdirSync(OUT, { recursive: true });
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const log = (...a) => console.log(...a);
const summary = (s) => { if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + "\n"); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const load = (f, d) => { try { return JSON.parse(readFileSync(`${OUT}/${f}`, "utf8")); } catch { return d; } };
const save = (f, o) => writeFileSync(`${OUT}/${f}`, JSON.stringify(o));
const r4 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 1e4) / 1e4);
const kstNow = () => new Date(Date.now() + 9 * 3600e3);
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => iso(new Date(Date.parse(s + "T00:00:00Z") + n * 864e5));
const ymd = (s) => s.replace(/-/g, "");
const num = (x) => { const v = parseFloat(String(x ?? "").replace(/[^0-9.\-]/g, "")); return isFinite(v) ? v : null; };

async function req(url, { post, hdr = {}, timeout = 25000, tries = 3, text = false } = {}) {
  let err;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { method: post ? "POST" : "GET", body: post ? (typeof post === "string" ? post : JSON.stringify(post)) : undefined,
        headers: { "User-Agent": UA, Accept: "*/*", ...(post && typeof post !== "string" ? { "Content-Type": "application/json" } : {}), ...hdr }, signal: AbortSignal.timeout(timeout) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const t = await r.text();
      return text ? t : JSON.parse(t);
    } catch (e) { err = e; await sleep(1200 * (i + 1)); }
  }
  throw new Error(`${url.split("?")[0]}: ${err.message}`);
}

// ---------------------------------------------------------------- curves (ECOS 817Y002)
export const KEY = [0.25, 0.5, 1, 2, 3, 5, 10, 20, 30, 50];
const ITEM = { // ECOS item code -> [curve, tenor]
  "010190000": ["ktb", 1], "010195000": ["ktb", 2], "010200000": ["ktb", 3], "010200001": ["ktb", 5], "010210000": ["ktb", 10],
  "010220000": ["ktb", 20], "010230000": ["ktb", 30], "010240000": ["ktb", 50],
  "010400000": ["msb", 0.25], "010400001": ["msb", 1], "010400002": ["msb", 2],
  "010260000": ["kdb", 1], "010503500": ["nhb", 5],
  "010300000": ["aa", 3], "010320000": ["bbb", 3],
  "010502000": ["cd", 0.25], "010503000": ["cp", 0.25],
  "010150000": ["kor", 0.25], "010151000": ["kor", 0.5], "010152000": ["kor", 1],
  "010101000": ["call", 0.25], "010901000": ["kofr", 0.25],
};
export const CURVES = {
  ktb: { name: "KTB", full: "Korea Treasury Bonds, KOFIA final quotes" },
  msb: { name: "MSB", full: "Bank of Korea Monetary Stabilization Bonds (91-day, 1Y, 2Y)" },
  kdb: { name: "KDB", full: "Korea Development Bank bonds (산금채) 1Y" },
  nhb: { name: "Housing", full: "National Housing Bonds type 1, 5Y" },
  aa: { name: "Corp AA−", full: "Corporate bonds AA−, 3Y" },
  bbb: { name: "Corp BBB−", full: "Corporate bonds BBB−, 3Y" },
  cd: { name: "CD", full: "Certificates of deposit, 91-day" },
  cp: { name: "CP", full: "Commercial paper, 91-day" },
  kor: { name: "KORIBOR", full: "KORIBOR 3M, 6M and 12M" },
  call: { name: "Call", full: "Call rate, overnight (all trades)" },
  kofr: { name: "KOFR", full: "Korea Overnight Financing Repo Rate" },
};
const ECOS_KEY = process.env.ECOS_KEY || "sample";
async function ecos(item, from, to) {
  const rows = ECOS_KEY === "sample" ? 10 : 1000;
  const j = await req(`https://ecos.bok.or.kr/api/StatisticSearch/${ECOS_KEY}/json/kr/1/${rows}/817Y002/D/${ymd(from)}/${ymd(to)}/${item}`, { tries: 2 });
  if (j?.RESULT && j.RESULT.CODE !== "INFO-200") throw new Error(j.RESULT.CODE + " " + j.RESULT.MESSAGE);
  return (j?.StatisticSearch?.row || []).map((r) => [`${r.TIME.slice(0, 4)}-${r.TIME.slice(4, 6)}-${r.TIME.slice(6, 8)}`, num(r.DATA_VALUE)]);
}
const NAVER_KTB = { 1: "KR1YT=RR", 2: "KR2YT=RR", 3: "KR3YT=RR", 5: "KR5YT=RR", 10: "KR10YT=RR", 20: "KR20YT=RR", 30: "KR30YT=RR", 50: "KR50YT=RR" };
async function naverBond(code) {
  const j = await req(`https://m.stock.naver.com/front-api/marketIndex/prices?category=bond&reutersCode=${encodeURIComponent(code)}&page=1&pageSize=10`, { tries: 2, timeout: 15000 });
  return (j?.result || []).map((r) => [r.localTradedAt.slice(0, 10), num(r.closePrice)]).filter(([, v]) => v != null);
}

async function curves() {
  const prev = load("curves.json", null);
  const today = iso(kstNow()), start = addDays(today, -740);
  // series store: curve -> tenor -> Map(date -> v)
  const S = {};
  for (const [k, c] of Object.entries(prev?.curves || {})) {
    S[k] = {};
    KEY.forEach((t, j) => { const m = new Map(); c.hist.d.forEach((d, i) => { const v = c.hist.v[i]?.[j]; if (v != null && !c.prov?.includes(d)) m.set(d, v); }); if (m.size) S[k][t] = m; });
  }
  const items = Object.entries(ITEM);
  let calls = 0, fails = 0;
  const pool = async (tasks, n) => { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < tasks.length) { const k = i++; out[k] = await tasks[k](); } })); return out; };
  const tasks = [];
  for (const [code, [k, t]] of items) {
    const m = ((S[k] ||= {})[t] ||= new Map());
    const have = [...m.keys()].sort();
    // windows of 13 calendar days (at most 10 business days, the sample key's row cap)
    const from = have.length && have[0] <= addDays(start, 10) ? addDays(have.at(-1), -20) : start;
    const step = ECOS_KEY === "sample" ? 13 : 900;
    for (let a = from; a <= today; a = addDays(a, step + 1)) {
      const b = addDays(a, step) > today ? today : addDays(a, step);
      tasks.push(async () => { try { calls++; for (const [d, v] of await ecos(code, a, b)) if (v != null) m.set(d, v); } catch (e) { fails++; if (fails < 5) log("ecos", code, a, e.message); } });
    }
  }
  await pool(tasks, 6);
  log(`ecos: ${calls} calls, ${fails} failed`);
  // provisional same-day KTB closes (Naver, Refinitiv quotes) for days ECOS has not posted yet
  const prov = new Set();
  const lastEcos = [...(S.ktb?.[3]?.keys() || [])].sort().at(-1) || "";
  for (const [t, code] of Object.entries(NAVER_KTB)) {
    try {
      for (const [d, v] of await naverBond(code)) if (d > lastEcos && d <= today) { (S.ktb[+t] ||= new Map()).set(d, v); prov.add(d); }
    } catch (e) { log("naver", code, e.message); }
  }
  const res = { updated: new Date().toISOString(), source: "Bank of Korea ECOS 817Y002 (KOFIA final quotes); same-day KTB closes from Naver Finance when ECOS has not yet posted", key: KEY, curves: {} };
  for (const [k, c] of Object.entries(CURVES)) {
    const s = S[k] || {};
    const ds = [...new Set(Object.values(s).flatMap((m) => [...m.keys()]))].filter((d) => d >= start).sort();
    if (!ds.length) continue;
    const v = ds.map((d) => KEY.map((t) => (s[t]?.has(d) ? r4(s[t].get(d)) : null)));
    const last = ds.length - 1;
    res.curves[k] = { name: c.name, full: c.full, tenors: KEY.filter((t) => s[t]?.size), latest: { d: ds[last], pts: KEY.map((t, j) => [t, v[last][j]]).filter(([, y]) => y != null) }, hist: { d: ds, v }, prov: [...prov].filter((d) => ds.includes(d)) };
    log(`curve ${k}: ${ds.length} days ${ds[0]}..${ds[last]}`);
  }
  if (!res.curves.ktb) throw new Error("no KTB curve");
  res.asOf = res.curves.ktb.latest.d; res.provisional = prov.has(res.asOf);
  save("curves.json", res);
  summary(`### Korea curves as of ${res.asOf}${res.provisional ? " (provisional, Naver)" : ""}: ` + Object.entries(res.curves).map(([k, c]) => `${c.name} ${c.hist.d.length}d`).join(", "));
  return res;
}

// ---------------------------------------------------------------- bonds by ISIN (data.go.kr, KRX listed bonds)
export function category(name) {
  if (/국고|국채|물가채/.test(name)) return "KTB";
  if (/통안/.test(name)) return "MSB";
  if (/산금|산업은행/.test(name)) return "KDB";
  if (/중금|기업은행/.test(name)) return "IBK";
  if (/수출입|수은/.test(name)) return "KEXIM";
  if (/주택|국민주택/.test(name)) return "Housing";
  if (/지역개발|도시철도|지방채|서울|부산|경기|인천|대구|광주|대전|울산|세종/.test(name)) return "Local gov";
  if (/한전|한국전력|가스공사|도로공사|토지주택|LH|수자원|철도|공사|공단/.test(name)) return "Public corp";
  if (/은행|금융채|카드|캐피탈|증권|보험|생명|화재|금융지주/.test(name)) return "Financial";
  return "Corporate";
}
const CURVE_FOR = { KTB: "ktb", MSB: "msb", KDB: "ktb", IBK: "ktb", KEXIM: "ktb", Housing: "ktb", "Local gov": "ktb", "Public corp": "ktb", Financial: "ktb", Corporate: "ktb" };
function maturity(name) { // KTB style "국고03250-3406(24-4)" -> 2034-06-10; generic "-YYMM" at the end
  const m = /(\d{5})-(\d{2})(\d{2})/.exec(name) || /-(\d{2})(\d{2})\b/.exec(name);
  if (!m) return null;
  const [yy, mm] = m.length === 4 ? [m[2], m[3]] : [m[1], m[2]];
  if (+mm < 1 || +mm > 12) return null;
  return `20${yy}-${mm}-10`;
}
const interp = (pts, t) => { if (!pts?.length) return null; if (t <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (pts[i][0] >= t) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + ((y1 - y0) * (t - x0)) / (x1 - x0); } return pts.at(-1)[1]; };
async function bonds(cv) {
  const KEYG = process.env.DATA_GO_KR_KEY;
  const prev = load("bonds.json", { reg: {} });
  if (!KEYG) { save("bonds.json", { ...prev, needsKey: true, updated: new Date().toISOString() }); log("bonds: no DATA_GO_KR_KEY, skipped"); return; }
  let rows = [], basDt = null;
  for (let back = 0; back < 7 && !rows.length; back++) {
    const d = ymd(addDays(iso(kstNow()), -back));
    for (let p = 1; p <= 20; p++) {
      const j = await req(`https://apis.data.go.kr/1160100/service/GetBondSecuritiesInfoService/getBondPriceInfo?serviceKey=${encodeURIComponent(KEYG)}&resultType=json&numOfRows=1000&pageNo=${p}&basDt=${d}`, { timeout: 40000 });
      let it = j?.response?.body?.items?.item || []; if (!Array.isArray(it)) it = [it];
      rows = rows.concat(it); if (it.length < 1000) break;
    }
    if (rows.length) basDt = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
  }
  if (!rows.length) throw new Error("no bond prices in the last week");
  const reg = prev.reg || {};
  for (const r of rows) {
    const code = r.isinCd || r.srtnCd, name = r.itmsNm || "", y = num(r.clprBnfRt);
    if (!code || y == null || y <= 0) continue;
    const b = reg[code] || { code: r.srtnCd, isin: r.isinCd, name };
    if (b.date && b.date !== basDt) { b.prevY = b.y; b.prevDate = b.date; }
    Object.assign(b, { name, isin: r.isinCd, code: r.srtnCd, cat: category(name), y, px: num(r.clprPrc), amt: num(r.trPrc) != null ? num(r.trPrc) / 1e8 : null, vol: num(r.trqu), mkt: r.mrktCtg, date: basDt, mat: b.mat || maturity(name) });
    b.chg = b.prevY != null ? Math.round((b.y - b.prevY) * 1e4) / 100 : null;
    reg[code] = b;
  }
  for (const [key, b] of Object.entries(reg)) {
    if (b.mat && b.mat < basDt) { delete reg[key]; continue; }
    b.ttm = b.mat ? (Date.parse(b.mat) - Date.parse(b.date)) / 864e5 / 365.25 : null;
    const c = cv?.curves?.[CURVE_FOR[b.cat]], pts = c?.latest?.pts;
    const fair = pts && b.ttm != null && b.date === basDt ? interp(pts, b.ttm) : null;
    b.vs = fair != null ? Math.round((b.y - fair) * 1e4) / 100 : null;
    b.curve = CURVE_FOR[b.cat];
  }
  save("bonds.json", { updated: new Date().toISOString(), asOf: basDt, traded: rows.length, source: "KRX listed bond closing prices via data.go.kr (금융위원회 채권시세정보)", reg });
  summary(`### Korea bonds ${basDt}: ${rows.length} rows, registry ${Object.keys(reg).length}`);
}

// ---------------------------------------------------------------- KTB futures (KRX via TradingView)
// KRX quotes KTB futures as the price of a notional 5% semi-annual coupon bond at the basket average yield.
export const FUT = { KTB3: { tv: "KRX:BM31!", n: 3, name: "3Y" }, KTB5: { tv: "KRX:BM51!", n: 5, name: "5Y" }, KTB10: { tv: "KRX:BMA1!", n: 10, name: "10Y" }, KTB30: { tv: "KRX:BML1!", n: 30, name: "30Y" } };
export const futPrice = (y, n) => { const r = y / 200; let p = 0; for (let i = 1; i <= 2 * n; i++) p += 2.5 / Math.pow(1 + r, i); return p + 100 / Math.pow(1 + r, 2 * n); };
async function futures(cv) {
  const prev = load("futures.json", { c: {} });
  const j = await req("https://scanner.tradingview.com/global/scan", { post: { symbols: { tickers: Object.values(FUT).map((x) => x.tv) }, columns: ["close", "change_abs", "open", "high", "low", "volume"] }, hdr: { Origin: "https://www.tradingview.com" } });
  const tv = Object.fromEntries((j.data || []).map((x) => [x.s, x.d]));
  const day = cv?.asOf || iso(kstNow());
  const out = { updated: new Date().toISOString(), source: "KRX KTB futures via TradingView (front contract, delayed); theoretical prices from the KOFIA KTB curve", spec: FUT, c: {} };
  for (const [s, f] of Object.entries(FUT)) {
    const old = prev.c?.[s] || { d: [], o: [], h: [], l: [], c: [], v: [] };
    const q = tv[f.tv];
    if (q && q[0] > 50) {
      const i = old.d.indexOf(day), row = [q[2], q[3], q[4], q[0], q[5]];
      if (i >= 0) [old.o[i], old.h[i], old.l[i], old.c[i], old.v[i]] = row;
      else { old.d.push(day); old.o.push(row[0]); old.h.push(row[1]); old.l.push(row[2]); old.c.push(row[3]); old.v.push(row[4]); }
    }
    // theoretical series from the curve (2 years)
    const ktb = cv?.curves?.ktb, ti = cv?.key?.indexOf(f.n);
    const th = ktb && ti >= 0 ? { d: ktb.hist.d, p: ktb.hist.v.map((r) => (r[ti] == null ? null : +futPrice(r[ti], f.n).toFixed(3))) } : prev.c?.[s]?.th;
    out.c[s] = { ...old, last: q ? { px: q[0], chg: q[1], open: q[2], high: q[3], low: q[4], vol: q[5], date: day } : prev.c?.[s]?.last || null, th };
    log(`futures ${s}: live ${q?.[0]} chg ${q?.[1]}, history ${old.d.length}`);
  }
  save("futures.json", out);
}

// ---------------------------------------------------------------- KRW implied yields from USD/KRW forwards
async function usdBills() {
  const y = new Date().getUTCFullYear(); let rows = [];
  for (const yr of [y - 1, y]) {
    try {
      const t = await req(`https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${yr}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${yr}&page&_format=csv`, { text: true });
      const [h, ...ls] = t.trim().split(/\r?\n/), H = h.split(",").map((x) => x.replace(/"/g, ""));
      rows = rows.concat(ls.map((l) => { const f = l.split(","), o = {}; H.forEach((k, i) => (o[k] = f[i])); const [m, d, yy] = o.Date.split("/"); o.d = `${yy}-${m}-${d}`; return o; }));
    } catch (e) { log("treasury", yr, e.message); }
  }
  return rows.sort((a, b) => a.d.localeCompare(b.d));
}
const TEN = ["1M", "2M", "3M", "6M", "9M", "1Y"], DAYS = { "1M": 30, "2M": 61, "3M": 91, "6M": 182, "9M": 273, "1Y": 365 };
async function fxswap(cv) {
  const prev = load("fxswap.json", { hist: { d: [], spot: [], pts: [], usd: [], krw: [] } });
  const syms = ["KRW=", ...TEN.map((t) => `KRW${t}=`)];
  const j = await req(`https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent(syms.join("|"))}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&events=1`);
  const q = Object.fromEntries((j?.FormattedQuoteResult?.FormattedQuote || []).map((x) => [x.symbol, x]));
  const spot = num(q["KRW="]?.last);
  if (!spot) throw new Error("no USD/KRW spot");
  const tradeDate = (q["KRW1M="]?.last_time || q["KRW="]?.last_time || iso(new Date())).slice(0, 10);
  const bills = await usdBills(), bd = bills.filter((o) => o.d <= tradeDate).at(-1) || {};
  const col = { "1M": "1 Mo", "2M": "2 Mo", "3M": "3 Mo", "6M": "6 Mo", "1Y": "1 Yr" };
  const usdR = (t) => (t === "9M" ? (num(bd["6 Mo"]) + num(bd["1 Yr"])) / 2 : num(bd[col[t]]));
  const row = { pts: [], usd: [], krw: [], fwd: [] };
  for (const t of TEN) {
    const p = num(q[`KRW${t}=`]?.last); // CNBC quotes points in 0.01 won
    if (p == null || p === 0) { row.pts.push(null); row.usd.push(null); row.krw.push(null); row.fwd.push(null); continue; }
    const F = spot + p / 100, d = DAYS[t], ru = usdR(t) / 100;
    const rk = ((F / spot) * (1 + (ru * d) / 360) - 1) * (365 / d);
    row.pts.push(p / 100); row.usd.push(r4(usdR(t))); row.krw.push(r4(rk * 100)); row.fwd.push(r4(F));
  }
  const h = prev.hist; const i = h.d.indexOf(tradeDate);
  const vals = [r4(spot), row.pts, row.usd, row.krw];
  if (i >= 0) [h.spot[i], h.pts[i], h.usd[i], h.krw[i]] = vals;
  else if (row.krw.some((v) => v != null)) { h.d.push(tradeDate); h.spot.push(vals[0]); h.pts.push(vals[1]); h.usd.push(vals[2]); h.krw.push(vals[3]); }
  save("fxswap.json", { updated: new Date().toISOString(), asOf: tradeDate, spot: r4(spot), usdDate: bd.d || null, tenors: TEN, latest: row, source: "USD/KRW forward points from CNBC (offshore/NDF-linked quotes); USD leg: US Treasury constant-maturity bills (9M interpolated)", hist: h });
  log("fxswap", tradeDate, "spot", spot, "pts", row.pts.join(" "), "krw", row.krw.join(" "));
}

// ---------------------------------------------------------------- KOSPI <-> KTB rotation
async function yahoo(sym, range = "5y") {
  const j = await req(`https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=1d`, { tries: 2 });
  const r = j?.chart?.result?.[0]; if (!r) throw new Error(sym + " empty");
  const q = r.indicators.quote[0], m = new Map();
  r.timestamp.forEach((t, i) => { if (q.close[i] != null) m.set(new Date((t + 9 * 3600) * 1000).toISOString().slice(0, 10), { c: q.close[i], v: q.volume?.[i] || 0 }); });
  return m;
}
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))) || 1; };
function zs(arr, win = 250) { return arr.map((x, i) => { if (x == null || i < 60) return null; const w = arr.slice(Math.max(0, i - win), i + 1).filter((v) => v != null); return w.length < 60 ? null : (x - mean(w)) / sd(w); }); }
async function rotation(cv) {
  const prev = load("rotation.json", {});
  const [ks, fx, b10, b30, eq] = [await yahoo("^KS11"), await yahoo("KRW=X"), await yahoo("148070.KS"), await yahoo("439870.KS").catch(() => new Map()), await yahoo("069500.KS")];
  const ust = new Map((await usdBills()).map((o) => [o.d, num(o["10 Yr"])]).filter(([, v]) => v != null));
  const ktb = cv.curves.ktb, i10 = cv.key.indexOf(10), y10m = new Map(ktb.hist.d.map((d, i) => [d, ktb.hist.v[i][i10]]).filter(([, v]) => v != null));
  const d = [...ks.keys()].filter((k) => y10m.has(k) && eq.has(k) && k >= "2023-01-01").sort();
  const px = d.map((k) => ks.get(k).c), yy = d.map((k) => y10m.get(k));
  let lf = null; const usdkrw = d.map((k) => (fx.has(k) ? (lf = fx.get(k).c) : lf));
  // US 10Y known before the Seoul session = the last US close strictly before day k
  const ud = [...ust.keys()].sort(); const ustPrior = d.map((k) => { let j = ud.length - 1; while (j >= 0 && ud[j] >= k) j--; return j >= 0 ? ust.get(ud[j]) : null; });
  const share = d.map((k) => { const tb = (b10.get(k)?.c || 0) * (b10.get(k)?.v || 0) + (b30.get(k)?.c || 0) * (b30.get(k)?.v || 0), te = eq.get(k).c * eq.get(k).v; return tb + te > 0 ? tb / (tb + te) : null; });
  const N = 20, ch = (a, i) => (i >= N && a[i] != null && a[i - N] != null ? a[i] - a[i - N] : null);
  const eqMom = zs(px.map((x, i) => (i >= N ? -(x / px[i - N] - 1) : null)));
  const sh20 = share.map((_, i) => (i >= N ? mean(share.slice(i - N + 1, i + 1).filter((v) => v != null)) : null));
  const etf = zs(sh20);
  const yTr = zs(yy.map((_, i) => { const c = ch(yy, i); return c == null ? null : -c; }));
  const ustTr = zs(ustPrior.map((_, i) => { const c = ch(ustPrior, i); return c == null ? null : -c; }));
  const sig = d.map((_, i) => { const p = [eqMom[i], etf[i], yTr[i], ustTr[i]].filter((v) => v != null); return p.length >= 3 ? r4(mean(p)) : null; });
  // US Treasury transmission: daily KTB 10Y change on the prior US session's 10Y change (rolling 250 days)
  const dk = yy.map((v, i) => (i ? (v - yy[i - 1]) * 100 : null)), du = ustPrior.map((v, i) => (i && v != null && ustPrior[i - 1] != null ? (v - ustPrior[i - 1]) * 100 : null));
  const reg = (a, b) => { const p = a.map((x, i) => [x, b[i]]).filter(([x, y]) => x != null && y != null); const mx = mean(p.map((z) => z[1])), my = mean(p.map((z) => z[0])); const cov = mean(p.map(([y, x]) => (x - mx) * (y - my))), vx = mean(p.map(([, x]) => (x - mx) ** 2)), vy = mean(p.map(([y]) => (y - my) ** 2)); const beta = cov / vx; return { beta: r4(beta), r2: r4((cov * cov) / (vx * vy)), n: p.length }; };
  const T = d.length, w250 = (a) => a.slice(Math.max(0, T - 250)), w60 = (a) => a.slice(Math.max(0, T - 60));
  const ustStats = { y1: reg(w250(dk), w250(du)), d60: reg(w60(dk), w60(du)), overnight: { ust: du.at(-1) != null ? r4(du.at(-1)) : null, ktb: r4(dk.at(-1)) } };
  ustStats.overnight.implied = ustStats.overnight.ust != null ? r4(ustStats.y1.beta * ustStats.overnight.ust) : null;
  // 20-day KTB move split into the US-linked part (beta x US move) and the local part
  const k20 = ch(yy, T - 1), u20 = ch(ustPrior, T - 1);
  ustStats.attr20 = k20 != null && u20 != null ? { ktb: r4(k20 * 100), ust: r4(u20 * 100), global: r4(ustStats.y1.beta * u20 * 100), local: r4(k20 * 100 - ustStats.y1.beta * u20 * 100) } : null;
  // walk-forward back-test: signal at close t, position from t+1, P&L in bp of 10Y yield; hedged = minus beta x US moves
  const H = 10, start = sig.findIndex((v) => v != null);
  let cum = 0, bh = 0, cumH = 0; const cumLS = [], cumBH = [], cumHg = []; let rc = 0, rh = 0, sc = 0, sh = 0;
  for (let i = 0; i < T; i++) {
    if (i <= start || sig[i - 1] == null) { cumLS.push(null); cumBH.push(null); cumHg.push(null); continue; }
    const dy = (yy[i] - yy[i - 1]) * 100, pos = sig[i - 1] > 0.5 ? 1 : sig[i - 1] < -0.5 ? -1 : 0, loc = du[i] != null ? dy - ustStats.y1.beta * du[i] : dy;
    cum += -pos * dy; bh += -dy; cumH += -pos * loc; cumLS.push(Math.round(cum * 10) / 10); cumBH.push(Math.round(bh * 10) / 10); cumHg.push(Math.round(cumH * 10) / 10);
    if (i - 1 + H < T) { const fwd = yy[i - 1 + H] - yy[i - 1]; if (pos === 1) { rc++; if (fwd < 0) rh++; } if (pos === -1) { sc++; if (fwd > 0) sh++; } }
  }
  // foreign / institutional / retail KOSPI net buying (Naver, KRW 100m), accumulates from the first run
  const flows = prev.flows || { d: [], foreign: [], inst: [], retail: [] };
  try {
    const f = await req("https://m.stock.naver.com/api/index/KOSPI/trend", { tries: 2 });
    const fd = `${f.bizdate.slice(0, 4)}-${f.bizdate.slice(4, 6)}-${f.bizdate.slice(6, 8)}`, i = flows.d.indexOf(fd), v = [num(f.foreignValue), num(f.institutionalValue), num(f.personalValue)];
    if (i >= 0) [flows.foreign[i], flows.inst[i], flows.retail[i]] = v; else { flows.d.push(fd); flows.foreign.push(v[0]); flows.inst.push(v[1]); flows.retail.push(v[2]); }
  } catch (e) { log("flows", e.message); }
  const comp = { eqMom, etf, yTr, ustTr };
  const out = { updated: new Date().toISOString(), asOf: d.at(-1), source: "Yahoo Finance: KOSPI, USD/KRW, ETF turnover (148070 KOSEF 10Y KTB + 439870 30Y KTB vs 069500 KODEX 200); KTB 10Y: KOFIA via ECOS; US 10Y: US Treasury; flows: Naver Finance",
    d, kospi: px, y10: yy, usdkrw, ust10: ustPrior, share: share.map(r4), sig, cumLS, cumBH, cumHg,
    comp: Object.fromEntries(Object.entries(comp).map(([k, a]) => [k, a.map(r4)])), ust: ustStats, flows,
    stats: { horizon: H, rallyCalls: rc, rallyHit: rc ? rh / rc : null, selloffCalls: sc, selloffHit: sc ? sh / sc : null, lsBp: Math.round(cum), bhBp: Math.round(bh), hedgedBp: Math.round(cumH), from: d[start + 1] } };
  save("rotation.json", out);
  log("rotation", out.asOf, "signal", sig.at(-1), JSON.stringify(out.stats), "ust", JSON.stringify(ustStats));
}

// ---------------------------------------------------------------- KTB futures by contract (KRX via TradingView, delayed) → futlive.json
// Quotes and open interest from TradingView's futures scanner; daily bars from its chart websocket (needs Node 22 for WebSocket).
// TradingView lists the individual quarterly contracts for KTB3 and KTB10; KTB5 and KTB30 only as the continuous front series.
const TVH = { "User-Agent": UA, Origin: "https://www.tradingview.com", Referer: "https://www.tradingview.com/" };
const TVP = { KTB3: "BM3", KTB5: "BM5", KTB10: "BMA", KTB30: "BML" };
const MCODE = { F: "01", G: "02", H: "03", J: "04", K: "05", M: "06", N: "07", Q: "08", U: "09", V: "10", X: "11", Z: "12" };
function tvBars(sym, n = 400) {
  return new Promise((res) => {
    let ws; try { ws = new WebSocket("wss://data.tradingview.com/socket.io/websocket?type=chart", { headers: TVH }); } catch (e) { return res(null); }
    const cs = "cs_" + Math.random().toString(36).slice(2, 12);
    const send = (m, p) => { const t = JSON.stringify({ m, p }); ws.send("~m~" + t.length + "~m~" + t); };
    const done = (v) => { clearTimeout(tm); try { ws.close(); } catch {} res(v); };
    const tm = setTimeout(() => done(null), 25000);
    ws.onopen = () => { send("set_auth_token", ["unauthorized_user_token"]); send("chart_create_session", [cs, ""]); send("resolve_symbol", [cs, "s1", "=" + JSON.stringify({ symbol: sym, adjustment: "splits" })]); send("create_series", [cs, "sds_1", "s1", "s1", "1D", n, ""]); };
    ws.onmessage = (e) => {
      for (const part of String(e.data).split(/~m~\d+~m~/).filter(Boolean)) {
        if (part.startsWith("~h~")) { ws.send("~m~" + part.length + "~m~" + part); continue; }
        let m; try { m = JSON.parse(part); } catch { continue; }
        if (m.m === "timescale_update") {
          const b = (m.p?.[1]?.sds_1?.s || []).map((x) => x.v);
          const by = new Map(); // keep one bar per KST date
          for (const [t, o, h, l, c, v] of b) if (c > 0) by.set(iso(new Date(t * 1000 + 9 * 3600e3)), [o, h, l, c, v || 0]);
          const d = [...by.keys()].sort();
          done({ d, o: d.map((k) => by.get(k)[0]), h: d.map((k) => by.get(k)[1]), l: d.map((k) => by.get(k)[2]), c: d.map((k) => by.get(k)[3]), v: d.map((k) => by.get(k)[4]) });
        } else if (m.m === "symbol_error" || m.m === "series_error" || m.m === "critical_error") done(null);
      }
    };
    ws.onerror = () => done(null);
  });
}
async function contracts() {
  if (typeof WebSocket === "undefined") throw new Error("needs Node 22+ (global WebSocket)");
  const prevOut = load("futlive.json", { c: {} });
  const cols = ["name", "close", "change_abs", "open", "high", "low", "volume", "open_interest", "expiration"];
  const scan = await req("https://scanner.tradingview.com/futures/scan", { post: { filter: [{ left: "exchange", operation: "equal", right: "KRX" }], columns: cols, range: [0, 500] }, hdr: TVH });
  const listed = (scan.data || []).map((x) => ({ sym: x.s, f: Object.fromEntries(cols.map((k, i) => [k, x.d[i]])) }));
  const now = kstNow(), today = iso(now);
  const out = { updated: new Date().toISOString(), source: "KRX KTB futures via TradingView, delayed quotes", c: {} };
  for (const [s, pre] of Object.entries(TVP)) {
    const re = new RegExp(`^KRX:${pre}([FGHJKMNQUVXZ])(\\d{4})$`);
    let L = listed.filter((x) => re.test(x.sym)).map((x) => { const [, mc, yr] = re.exec(x.sym); return { ...x, code: `${s} ${yr.slice(2)}${MCODE[mc]}` }; })
      .sort((a, b) => a.code.localeCompare(b.code));
    const cont = !L.length;
    if (cont) L = [{ sym: `KRX:${pre}1!`, f: {}, code: `${s} front` }];
    const qs = [];
    for (const x of L) {
      const bars = (await tvBars(x.sym)) || prevOut.c?.[s]?.find((q) => q.code === x.code)?.bars || null;
      await sleep(300);
      const f = x.f, lastD = bars?.d?.at(-1);
      if (cont && (!lastD || lastD < addDays(today, -10))) { log(`contract ${x.code}: stale or no bars (${lastD})`); continue; }
      const px = f.close ?? bars?.c?.at(-1) ?? null;
      const date = lastD || today;
      // previous close: the bar before today's (or the last bar if today has none yet)
      // (a contract that has not traded today is compared with its own last close, so it shows no change)
      let k = bars ? bars.d.length - 1 : -1; if (k >= 0 && bars.d[k] === today) k--;
      const prev = k >= 0 ? bars.c[k] : (f.close != null && f.change_abs != null ? f.close - f.change_abs : null);
      const exp = f.expiration ? String(f.expiration).replace(/(\d{4})(\d{2})(\d{2})/, "$1-$2-$3") : null;
      const q = { code: x.code, tv: x.sym, exp, px, open: f.open ?? bars?.o?.at(-1) ?? null, high: f.high ?? bars?.h?.at(-1) ?? null, low: f.low ?? bars?.l?.at(-1) ?? null,
        vol: f.volume ?? bars?.v?.at(-1) ?? 0, oi: f.open_interest ?? null, prev, prevDate: k >= 0 ? bars.d[k] : null, date, cont, bars };
      if (bars && f.close != null && f.open && f.high && f.low && date === bars.d.at(-1)) { const j = bars.d.length - 1; [bars.o[j], bars.h[j], bars.l[j], bars.c[j]] = [f.open, f.high, f.low, f.close]; }
      qs.push(q); log(`contract ${q.code}: ${q.px} (prev ${q.prev} ${q.prevDate}) oi ${q.oi} bars ${bars?.d?.length ?? 0} last ${lastD}`);
    }
    if (!qs.length) { if (prevOut.c?.[s]) out.c[s] = prevOut.c[s]; continue; }
    const ai = qs.reduce((b, q, i) => ((q.oi || 0) > (qs[b].oi || 0) ? i : b), 0);
    qs.forEach((q) => (q.role = null)); qs[ai].role = qs[ai].cont ? "Front" : "Active";
    if (ai > 0) qs[ai - 1].role = "Preceding"; else if (qs[1]) qs[1].role = "Next";
    out.c[s] = qs;
  }
  if (!Object.keys(out.c).length) throw new Error("no contract quotes");
  const hm = now.toISOString().slice(11, 16), lastBar = Object.values(out.c).flat().map((q) => q.date).filter(Boolean).sort().at(-1);
  out.asOf = lastBar === today && hm < "15:45" ? `${today} ${hm}` : `${lastBar} 15:45`;
  save("futlive.json", out);
  summary(`### KTB futures contracts as of ${out.asOf} (Seoul)`);
}

// ---------------------------------------------------------------- run
const only = process.env.ONLY ? process.env.ONLY.split(",") : null;
const CAP = { curves: 14, bonds: 6, futures: 3, fxswap: 3, rotation: 4, contracts: 4 };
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
if (only?.includes("contracts")) { await run("contracts", contracts); process.exit(0); }
const cv = (await run("curves", curves)) || load("curves.json", null);
await run("bonds", bonds, cv);
if (cv) await run("futures", futures, cv);
await run("fxswap", fxswap, cv);
if (cv) await run("rotation", rotation, cv);
process.exit(0);
