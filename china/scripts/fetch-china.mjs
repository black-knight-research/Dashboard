// China tab data build. Runs in GitHub Actions (ChinaBond, CFETS, Sina and Eastmoney
// are not reachable from everywhere). Every section is independent: if a source fails,
// its previous file is kept and the rest still updates.
// Writes china/data/{curves,pandas,bonds,futures,fxswap,rotation}.json, and futlive.json when ONLY=contracts
import { readFileSync, writeFileSync, appendFileSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";

const OUT = process.argv[2] || "china/data";
mkdirSync(OUT, { recursive: true });
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const CB = { Referer: "https://yield.chinabond.com.cn/" };
const CM = { Referer: "https://www.chinamoney.com.cn/", "X-Requested-With": "XMLHttpRequest" };
const SINA = { Referer: "https://finance.sina.com.cn/" };
const log = (...a) => console.log(...a);
const summary = (s) => { if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + "\n"); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const load = (f, d) => { try { return JSON.parse(readFileSync(`${OUT}/${f}`, "utf8")); } catch { return d; } };
const save = (f, o) => writeFileSync(`${OUT}/${f}`, JSON.stringify(o));
const r4 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 1e4) / 1e4);
const sgtNow = () => new Date(Date.now() + 8 * 3600e3);
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => iso(new Date(Date.parse(s + "T00:00:00Z") + n * 864e5));

async function req(url, { form, post, hdr = {}, timeout = 30000, tries = 3, text = false } = {}) {
  let err;
  for (let i = 0; i < tries; i++) {
    const t0 = Date.now();
    try {
      const isPost = !!(form || post);
      const r = await fetch(url, {
        method: isPost ? "POST" : "GET", body: form ? new URLSearchParams(form).toString() : undefined,
        headers: { "User-Agent": UA, Accept: "*/*", ...(isPost ? { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" } : {}), ...hdr },
        signal: AbortSignal.timeout(timeout),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const t = await r.text();
      if (Date.now() - t0 > 8000) log(`  slow ${Math.round((Date.now() - t0) / 1000)}s ${url.split("?")[0]}`);
      return text ? t : JSON.parse(t);
    } catch (e) { err = e; log(`  retry ${i + 1}/${tries} ${url.split("?")[0]}: ${e.message}`); await sleep(1500 * (i + 1)); }
  }
  throw new Error(`${url.split("?")[0]}: ${err.message}`);
}

// ---------------------------------------------------------------- curves (ChinaBond / CCDC)
export const CURVES = {
  cgb: { id: "2c9081e50a2f9606010a3068cae70001", name: "CGB", full: "ChinaBond government bond curve" },
  cdb: { id: "8a8b2ca037a7ca910137bfaa94fa5057", name: "CDB", full: "ChinaBond China Development Bank curve" },
  adbc: { id: "2c9081e50a2f9606010a306abdde0003", name: "ADBC", full: "ChinaBond Agricultural Development Bank curve" },
  exim: { id: "8a8b2ca0567e033b01567ea9c1d96af8", name: "EXIM", full: "ChinaBond Export-Import Bank curve" },
  ncd: { id: "8308218D1D030E0DE0540010E03EE6DA", name: "NCD AAA", full: "ChinaBond commercial bank NCD curve (AAA)" },
  bank: { id: "2c9081e9259b766a0125be8b5115149f", name: "Bank AAA", full: "ChinaBond commercial bank senior bond curve (AAA)" },
  mtn: { id: "2c9081880fa9d507010fb8505b393fe7", name: "MTN AAA", full: "ChinaBond MTN curve (AAA), SOE and corporate" },
};
const KEY = [0.25, 0.5, 1, 2, 3, 5, 7, 10, 15, 20, 30, 50];
const interp = (pts, t) => {
  if (!pts?.length) return null;
  if (t <= pts[0][0]) return pts[0][0] === t ? pts[0][1] : null;
  for (let i = 1; i < pts.length; i++) if (pts[i][0] >= t) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    return y0 + ((y1 - y0) * (t - x0)) / (x1 - x0);
  }
  return null;
};

async function cbBatch(id, dates) { // full curve for up to 5 dates (more returns nothing)
  const url = `https://yield.chinabond.com.cn/cbweb-mn/yc/searchYc?xyzSelect=txy&&workTimes=${dates.join(",")}&&dxbj=0&&qxll=0,&&yqqxN=N&&yqqxK=K&&ycDefIds=${id},&&wrjxCBFlag=0&&locale=zh_CN`;
  const j = await req(url, { post: 1, hdr: CB, timeout: 20000, tries: 2 });
  const out = {};
  for (const c of j || []) if (c.seriesData?.length) out[c.worktime] = c.seriesData.map(([t, y]) => [+t, +y]);
  return out;
}
// Whole-year file of standard tenors (one xlsx per curve per year): date -> {tenorYears: yield}
const LBL = { "3m": 0.25, "6m": 0.5, "1y": 1, "2y": 2, "3y": 3, "5y": 5, "7y": 7, "10y": 10, "15y": 15, "20y": 20, "30y": 30, "50y": 50 };
async function cbYear(id, year) {
  const url = `https://yield.chinabond.com.cn/cbweb-mn/yc/downYearBzqx?year=${year}&&wrjxCBFlag=0&&zblx=txy&&ycDefId=${id}&&locale=zh_CN`;
  let buf, err;
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(url, { headers: { "User-Agent": UA, Referer: CB.Referer }, signal: AbortSignal.timeout(90000) }); if (!r.ok) throw new Error("HTTP " + r.status); buf = Buffer.from(await r.arrayBuffer()); break; }
    catch (e) { err = e; await sleep(3000 * (i + 1)); }
  }
  if (!buf) throw new Error(`year ${year}: ${err.message}`);
  const f = `/tmp/cb-${id}-${year}.xlsx`; writeFileSync(f, buf);
  const xml = execSync(`unzip -p ${f} xl/worksheets/sheet1.xml`, { maxBuffer: 64e6 }).toString();
  const out = {};
  for (const row of xml.split("<row").slice(2)) {
    const v = [...row.matchAll(/<(?:t|v)>([^<]*)<\/(?:t|v)>/g)].map((m) => m[1]);
    if (v.length < 4) continue;
    const d = v[0].replace(/\//g, "-"), t = LBL[v[1].toLowerCase()], y = parseFloat(v[3]);
    if (t == null || !isFinite(y) || !/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    (out[d] ||= {})[t] = y;
  }
  return out;
}

async function curves() {
  const prev = load("curves.json", null);
  const today = iso(sgtNow()), year = +today.slice(0, 4), target = addDays(today, -740); // ~2 years of history
  const res = { updated: new Date().toISOString(), source: "ChinaBond (CCDC) yield curves, maturity yields", key: KEY, curves: {} };
  for (const [k, c] of Object.entries(CURVES)) {
    const old = prev?.curves?.[k];
    const map = new Map((old?.hist?.d || []).map((d, i) => [d, old.hist.v[i]]));
    // years to download: the current one every run; earlier ones until history reaches back ~2 years
    const years = [year];
    for (let y = year - 1; y >= +target.slice(0, 4); y--) if (!old?.hist?.d?.length || old.hist.d[0] > `${y}-12-31` || old.hist.d[0] > target) years.push(y);
    let n = 0;
    for (const y of years) {
      try { const yr = await cbYear(c.id, y); for (const [d, o] of Object.entries(yr)) if (d >= target) { map.set(d, KEY.map((t) => (o[t] != null ? r4(o[t]) : null))); n++; } }
      catch (e) { log(k, e.message); }
      await sleep(500);
    }
    // full-resolution curve for the most recent day (for the curve charts)
    let latest = old?.latest;
    try {
      const recent = []; for (let d = addDays(today, -4); d <= today; d = addDays(d, 1)) recent.push(d);
      const got = await cbBatch(c.id, recent), ld = Object.keys(got).sort().at(-1);
      if (ld && (!latest || ld >= latest.d)) {
        latest = { d: ld, pts: got[ld].filter(([t]) => t <= 50).map(([t, y]) => [t, r4(y)]) };
        map.set(ld, KEY.map((t) => r4(interp(got[ld], t)))); // in case the yearly file lags
      }
    } catch (e) { log(k, "latest curve:", e.message); }
    const ds = [...map.keys()].sort();
    res.curves[k] = { name: c.name, full: c.full, latest, hist: { d: ds, v: ds.map((d) => map.get(d)) } };
    log(`curve ${k}: ${ds.length} days (${ds[0]} to ${ds.at(-1)}), latest ${latest?.d}, years ${years.join("/")}, rows ${n}`);
  }
  if (!res.curves.cgb?.latest) throw new Error("no CGB curve");
  res.asOf = res.curves.cgb.latest.d;
  save("curves.json", res);
  summary(`### CCDC curves as of ${res.asOf}: ` + Object.entries(res.curves).map(([k, c]) => `${c.name} ${c.hist.d.length}d`).join(", "));
  return res;
}

// ---------------------------------------------------------------- bonds by code / ISIN (CFETS)
const PROV = "北京|天津|河北|山西|内蒙古|辽宁|吉林|黑龙江|上海|江苏|浙江|安徽|福建|江西|山东|河南|湖北|湖南|广东|广西|海南|重庆|四川|贵州|云南|西藏|陕西|甘肃|青海|宁夏|新疆|深圳|大连|青岛|宁波|厦门";
export function category(name) {
  if (/国债/.test(name)) return "CGB";
  if (/国开/.test(name)) return "CDB";
  if (/农发/.test(name)) return "ADBC";
  if (/进出/.test(name)) return "EXIM";
  if (/CD\d+/i.test(name)) return "NCD";
  if (/银行|农商|农信|二级|永续|TLAC|资本债|金融债|证券|保险|租赁|消费金融|汽车金融|信托|资产|财务/.test(name)) return "Financial";
  if (new RegExp(`^\\d{2}(${PROV})(债|专项|再融资|政府)?\\d*[A-Za-z]?\\d*$`).test(name) || new RegExp(`^\\d{2}(${PROV})债`).test(name)) return "Local gov";
  return "SOE & corporate";
}
const CURVE_FOR = { CGB: "cgb", CDB: "cdb", ADBC: "adbc", EXIM: "exim", NCD: "ncd", Financial: "bank", "SOE & corporate": "mtn", "Local gov": "cgb", Panda: "cgb" };
const term = (s) => { const m = /([\d.]+)\s*([YD])/i.exec(s || ""); if (!m) return null; return m[2].toUpperCase() === "Y" ? +m[1] : +m[1] / 365; };

// ---------------------------------------------------------------- per-bond yield history (Tenor history lines)
// Each bond's latest CFETS traded yield, one point per trade date, in 64 shard files (bh-NN.json) so the page
// loads only the shard of the bond it plots. Days count from 2020-01-01; yields are stored x 1e4.
const BH_N = 64;
export const bhShard = (code) => { let h = 5381; for (const ch of String(code)) h = (Math.imul(h, 33) ^ ch.charCodeAt(0)) >>> 0; return String(h % BH_N).padStart(2, "0"); };
const DAY0 = Date.UTC(2020, 0, 1);
const dnum = (s) => Math.round((Date.parse(s + "T00:00:00Z") - DAY0) / 864e5);
const bhPut = (a, dn, iv) => { let i = a.length - 1; while (i >= 0 && a[i][0] > dn) i--; if (i >= 0 && a[i][0] === dn) a[i][1] = iv; else a.splice(i + 1, 0, [dn, iv]); };
function history(reg) {
  const sh = {};
  for (let i = 0; i < BH_N; i++) { const k = String(i).padStart(2, "0"); sh[k] = load(`bh-${k}.json`, { h: {} }).h || {}; }
  for (const b of Object.values(reg)) {
    const a = (sh[bhShard(b.code)][b.code] ||= []);
    if (b.prevDate && b.prevY != null) bhPut(a, dnum(b.prevDate), Math.round(b.prevY * 1e4));
    if (b.date && b.y != null) bhPut(a, dnum(b.date), Math.round(b.y * 1e4));
  }
  let n = 0, pts = 0;
  for (const [k, h] of Object.entries(sh)) {
    for (const code of Object.keys(h)) {
      if (!reg[code] || !h[code].length) { delete h[code]; continue; }
      if (h[code].length > 800) h[code] = h[code].slice(-800);
      n++; pts += h[code].length;
    }
    save(`bh-${k}.json`, { day0: "2020-01-01", scale: 1e4, h });
  }
  log(`history: ${n} bonds, ${pts} daily points`);
}

// ---------------------------------------------------------------- panda bonds (CFETS bond information)
// CFETS lists three panda types on their own: international development institutions, foreign sovereigns and
// foreign sub-sovereigns. Foreign banks' pandas are booked as ordinary financial or tier-2 bonds but carry CCDC's
// international-bond codes (29xxxxxxx), so they are picked out by code. Corporate pandas (MTN, CP, PPN of foreign
// companies) sit at Shanghai Clearing House as ordinary debt instruments and are not flagged by CFETS or CCDC.
const PANDA_TYPES = { "100008": "Development bank", "100061": "Sovereign", "100062": "Sub-sovereign" };
const BANK_TYPES = ["100007", "100054"]; // 普通金融债, 二级资本工具
const INTL = /^29\d{7}$/;
const EN_NAME = { "非洲进出口银行": "African Export-Import Bank", "印度尼西亚共和国": "Republic of Indonesia", "匈牙利": "Hungary", "哈萨克斯坦共和国": "Republic of Kazakhstan", "斯洛文尼亚共和国": "Republic of Slovenia",
  "波兰共和国国库(由财政部长代表)": "Republic of Poland", "葡萄牙共和国": "Portuguese Republic", "菲律宾共和国": "Republic of the Philippines", "大韩民国": "Republic of Korea",
  "沙迦酋长国政府(由沙迦财政部代表)": "Government of Sharjah", "萨穆鲁克—卡泽纳主权财富基金股份公司": "Samruk-Kazyna (Kazakhstan sovereign wealth fund)", "加拿大不列颠哥伦比亚省": "Province of British Columbia" };
async function pandas() {
  const prev = load("pandas.json", { b: {}, gone: [] });
  const b = prev.b || {}, gone = new Set(prev.gone || []), today = iso(sgtNow());
  const listEN = async (type, stop) => { // newest issues first, 15 a page
    const out = [];
    for (let p = 1; p <= 200; p++) {
      const k = await req("https://www.chinamoney.com.cn/ags/ms/cm-u-bond-md/BondMarketInfoListEN", { form: { pageNo: p, pageSize: 15, bondType: type }, hdr: CM, timeout: 15000, tries: 2 });
      const l = k?.data?.resultList || []; out.push(...l);
      if (!l.length || (stop && (l.at(-1).issueStartDate || "9") < stop)) break;
      await sleep(250);
    }
    return out;
  };
  const seen = {};
  for (const [t, kind] of Object.entries(PANDA_TYPES)) for (const x of await listEN(t)) seen[x.bondCode] = { x, kind, type: t };
  // foreign banks: first pass back to the start of the 29 codes (2023), then only recent issues
  let full = true;
  for (const t of BANK_TYPES) {
    try { for (const x of await listEN(t, prev.full ? addDays(today, -90) : "2023-01-01")) if (INTL.test(x.bondCode || "")) seen[x.bondCode] ||= { x, kind: "Foreign bank", type: t }; }
    catch (e) { full = false; log("panda bank scan", t, e.message); }
  }
  const v = (s) => (s != null && s !== "---" && s !== "" ? s : null);
  for (const [code, { x, kind, type }] of Object.entries(seen)) {
    if (gone.has(code)) continue;
    const o = (b[code] ||= { code });
    Object.assign(o, { dc: x.bondDefinedCode, kind, type, issue: v(x.issueStartDate) || o.issue || null, isin: v(x.isin) || o.isin || null, issuerEn: v(x.entyFullName)?.replace(/\s+/g, " ").trim() || o.issuerEn || EN_NAME[o.issuer] || null });
  }
  // static terms from the bond detail page, once per bond
  const t0 = Date.now(); let nd = 0;
  for (const o of Object.values(b)) {
    if (o.mat || !o.dc || Date.now() - t0 > 150e3) continue;
    try {
      const d = (await req("https://www.chinamoney.com.cn/ags/ms/cm-u-bond-md/BondDetailInfo", { form: { bondDefinedCode: o.dc }, hdr: { ...CM, Referer: "https://www.chinamoney.com.cn/chinese/zqjc/" }, timeout: 15000, tries: 2 }))?.data?.bondBaseInfo;
      if (!d) continue;
      const r = d.creditRateEntyList?.[0] || {};
      Object.assign(o, { name: v(d.bondName), full: v(d.bondFullName), issuer: v(d.entyFullName), mat: v(d.mrtyDate), tenor: v(d.bondPeriod),
        cpn: parseFloat(d.parCouponRate) || null, amt: parseFloat(d.issueAmnt) || null, rating: /[A-Z]/.test(r.creditSubjectRating || "") ? r.creditSubjectRating : null, agency: v(r.entyFullName) });
      if (!o.issuerEn && EN_NAME[o.issuer]) o.issuerEn = EN_NAME[o.issuer];
      nd++;
    } catch (e) { log("panda detail", o.code, e.message); }
    await sleep(250);
  }
  for (const [k, o] of Object.entries(b)) if (o.mat && o.mat < today) { gone.add(k); delete b[k]; }
  const out = Object.values(b), by = {};
  for (const o of out) by[o.kind] = (by[o.kind] || 0) + 1;
  save("pandas.json", { updated: new Date().toISOString(), full: prev.full || full,
    source: "CFETS bond information: international development institution, foreign sovereign and sub-sovereign RMB bonds by type; foreign banks' bonds by CCDC international code (29xxxxxxx)",
    b, gone: [...gone].sort() });
  log(`pandas: ${out.length} outstanding (${Object.entries(by).map(([k, n]) => `${k} ${n}`).join(", ")}), ${nd} new details, ${gone.size} matured`);
  summary(`### Panda bonds: ${out.length} outstanding · ` + Object.entries(by).map(([k, n]) => `${k} ${n}`).join(", "));
}

async function bonds(cv) {
  const prev = load("bonds.json", { reg: {} });
  const j = await req("https://www.chinamoney.com.cn/ags/ms/cm-u-md-bond/CbtPri?flag=1&lang=cn&bondName=", { post: 1, hdr: CM, timeout: 60000 });
  const recs = j?.records || [];
  if (recs.length < 50) throw new Error(`CbtPri only ${recs.length} records`);
  const showDate = (recs.map((r) => r.showDate).filter(Boolean).sort().at(-1) || "").slice(0, 10) || iso(sgtNow());
  const reg = prev.reg || {}; // code -> bond, accumulates every bond ever seen trading
  for (const r of recs) {
    const name = r.abdAssetEncdShrtDesc || r.abdAssetEncdFullDescByRmb || "";
    const y = parseFloat(r.dmiLatestContraRate), w = parseFloat(r.dmiWghtdContraRate), px = parseFloat(r.dmiLatestRate);
    if (!isFinite(y)) continue;
    const code = r.bondcode, isin = r.isinCode && r.isinCode !== "---" ? r.isinCode : null, b = reg[code] || { code, name, isin };
    if (b.date && b.date !== showDate) { b.prevY = b.y; b.prevDate = b.date; }
    Object.assign(b, { name, isin: isin || b.isin, cat: category(name), y, w: isFinite(w) ? w : null, px: isFinite(px) ? px : null,
      amt: parseFloat(r.dmiTtlTradedAmnt) || null, ttm: term(r.termToMaturity), date: showDate, t: r.showDate || null });
    b.chg = b.prevY != null ? Math.round((b.y - b.prevY) * 1e4) / 100 : null; // bp vs the bond's last traded day
    reg[code] = b;
  }
  // new issues of CGB and policy bank bonds (CFETS bond information), with ISIN
  const issues = prev.issues || {};
  for (const [type, label] of [["100001", "CGB"], ["100003", "Policy bank"]]) {
    for (let p = 1; p <= 12; p++) { // the API serves at most 15 rows a page
      try {
        const k = await req("https://www.chinamoney.com.cn/ags/ms/cm-u-bond-md/BondMarketInfoListEN", { form: { pageNo: p, pageSize: 15, bondType: type }, hdr: CM, timeout: 15000, tries: 1 });
        const list = k?.data?.resultList || [];
        for (const x of list) issues[x.bondCode] = { code: x.bondCode, isin: x.isin, issuer: x.entyFullName, type: label, issue: x.issueStartDate };
        if (!list.length) break;
      } catch (e) { log("bond info", type, p, e.message); break; }
      await sleep(300);
    }
  }
  // fill ISINs for registry bonds from the issue list, and drop matured bonds
  const asOfMs = Date.parse(showDate);
  for (const b of Object.values(reg)) {
    if (b.isin === "---") b.isin = null;
    if (!b.isin && issues[b.code]?.isin) b.isin = issues[b.code].isin;
    if (b.ttm != null) b.mat = iso(new Date(Date.parse(b.date) + b.ttm * 365.25 * 864e5));
    if (b.mat && Date.parse(b.mat) < asOfMs) delete reg[b.code];
  }
  // panda bonds: CFETS panda types and CCDC international codes; priced against the CGB curve
  const PD = load("pandas.json", { b: {} }).b || {};
  for (const b of Object.values(reg)) {
    const p = PD[b.code];
    if (!p && !INTL.test(b.code)) continue;
    Object.assign(b, { cat: "Panda", pk: p?.kind || "Foreign issuer", issuer: p ? p.issuerEn || p.issuer || null : null, cpn: p?.cpn ?? null });
    if (p?.mat) b.mat = p.mat;
    if (!b.isin && p?.isin) b.isin = p.isin;
  }
  const pandaList = Object.values(PD).filter((p) => !p.mat || p.mat >= showDate)
    .map((p) => ({ code: p.code, isin: p.isin, name: p.name, issuer: p.issuerEn || p.issuer, kind: p.kind, issue: p.issue, mat: p.mat, cpn: p.cpn, amt: p.amt, rating: p.rating }));
  for (const p of pandaList) if (p.issue && p.issue >= addDays(showDate, -365)) issues[p.code] = { code: p.code, isin: p.isin, issuer: p.issuer, type: `Panda · ${p.kind}`, issue: p.issue };
  // rich / cheap against the matching CCDC curve at the bond's remaining maturity (on its own trade date)
  for (const b of Object.values(reg)) {
    const c = cv?.curves?.[CURVE_FOR[b.cat]], days = b.ttm != null && b.date ? (Date.parse(showDate) - Date.parse(b.date)) / 864e5 : 0;
    const t = b.ttm != null ? b.ttm - days / 365 : null;
    const pts = c?.latest?.d === showDate ? c.latest.pts : null;
    const fair = pts && t != null && t > 0 ? interp(pts, t) : null;
    b.vs = fair != null && b.date === showDate ? Math.round((b.y - fair) * 1e4) / 100 : null; // bp, + = cheap
    b.curve = CURVE_FOR[b.cat];
  }
  const iss = Object.values(issues).sort((a, b) => (b.issue || "").localeCompare(a.issue || "")).slice(0, 400);
  const out = { updated: new Date().toISOString(), asOf: showDate, stamp: j?.data?.showDateEN || null, source: "CFETS cash bond trading (现券市场成交行情), ChinaBond curves for rich/cheap",
    traded: recs.length, reg, issues: Object.fromEntries(iss.map((x) => [x.code, x])), pandas: pandaList };
  save("bonds.json", out);
  try { history(reg); } catch (e) { log("history:", e.message); }
  summary(`### CFETS bonds ${showDate}: ${recs.length} traded, registry ${Object.keys(reg).length}, issues ${iss.length}, pandas ${pandaList.length} (${Object.values(reg).filter((b) => b.cat === "Panda").length} in the registry)`);
}

// ---------------------------------------------------------------- CGB futures (CFFEX via Sina)
const FUT = { TS: { tenor: 2, ctd: 2, name: "2Y" }, TF: { tenor: 5, ctd: 4.5, name: "5Y" }, T: { tenor: 10, ctd: 7.5, name: "10Y" }, TL: { tenor: 30, ctd: 27, name: "30Y" } };
async function futures() {
  const out = { updated: new Date().toISOString(), source: "CFFEX via Sina Finance (main continuous contract, delayed)", spec: FUT, c: {} };
  const hq = await req("https://hq.sinajs.cn/list=" + Object.keys(FUT).map((s) => `nf_${s}0`).join(","), { hdr: SINA, text: true });
  for (const s of Object.keys(FUT)) {
    const t = await req(`https://stock2.finance.sina.com.cn/futures/api/jsonp.php/var%20x=/InnerFuturesNewService.getDailyKLine?symbol=${s}0`, { hdr: SINA, text: true, timeout: 45000 });
    const arr = JSON.parse(t.slice(t.indexOf("(") + 1, t.lastIndexOf(")")));
    const rows = arr.filter((r) => r.d >= "2023-01-01");
    const line = new RegExp(`hq_str_nf_${s}0="([^"]*)"`).exec(hq)?.[1]?.split(",") || [];
    const dt = /(\d{4}-\d{2}-\d{2}),(\d{2}:\d{2}:\d{2})/.exec(line.join(","));
    out.c[s] = {
      d: rows.map((r) => r.d), o: rows.map((r) => +r.o), h: rows.map((r) => +r.h), l: rows.map((r) => +r.l), c: rows.map((r) => +r.c), v: rows.map((r) => +r.v),
      last: { px: +line[3] || rows.at(-1)?.c, open: +line[0] || null, high: +line[1] || null, low: +line[2] || null, vol: +line[4] || null, oi: +line[6] || null, date: dt?.[1] || rows.at(-1)?.d, time: dt?.[2] || null },
    };
    log(`futures ${s}: ${rows.length} days, last ${out.c[s].last.px} ${out.c[s].last.date} ${out.c[s].last.time}`);
    await sleep(300);
  }
  save("futures.json", out);
}

// ---------------------------------------------------------------- CGB futures by contract (CFFEX via Sina, delayed quotes)
// The three listed quarterly contracts per tenor; the active one is the highest open interest,
// "following" is the next listed quarterly contract after it (none if the active is the last listed).
const secondFriday = (y, m) => { const d = new Date(Date.UTC(y, m - 1, 1)); const f = 1 + ((5 - d.getUTCDay() + 7) % 7); return iso(new Date(Date.UTC(y, m - 1, f + 7))); };
function listedMonths() {
  const today = iso(sgtNow()); const out = []; let y = sgtNow().getUTCFullYear(), m = sgtNow().getUTCMonth() + 1;
  m = Math.ceil(m / 3) * 3;
  while (out.length < 3) { if (secondFriday(y, m) >= today) out.push({ ym: String(y % 100).padStart(2, "0") + String(m).padStart(2, "0"), exp: secondFriday(y, m) }); m += 3; if (m > 12) { m -= 12; y++; } }
  return out;
}
async function contracts() {
  const months = listedMonths(), syms = [];
  for (const s of Object.keys(FUT)) for (const mo of months) syms.push({ s, code: s + mo.ym, exp: mo.exp });
  const hq = await req("https://hq.sinajs.cn/list=" + syms.map((x) => "nf_" + x.code).join(","), { hdr: SINA, text: true });
  const prevOut = load("futlive.json", { c: {} });
  const out = { updated: new Date().toISOString(), source: "CFFEX via Sina Finance, delayed quotes", c: {} };
  for (const x of syms) {
    const line = new RegExp(`hq_str_nf_${x.code}="([^"]*)"`).exec(hq)?.[1]?.split(",") || [];
    if (line.length < 8) { log(`contract ${x.code}: no quote`); continue; }
    const dt = /(\d{4}-\d{2}-\d{2}),(\d{2}:\d{2}:\d{2})/.exec(line.join(","));
    let prev = null, prevDate = null, bars = null;
    try { // previous close and the daily bar history (for the candlestick chart) from the contract's daily bars
      const t = await req(`https://stock2.finance.sina.com.cn/futures/api/jsonp.php/var%20x=/InnerFuturesNewService.getDailyKLine?symbol=${x.code}`, { hdr: SINA, text: true, timeout: 30000, tries: 2 });
      const arr = JSON.parse(t.slice(t.indexOf("(") + 1, t.lastIndexOf(")"))).filter((r) => +r.c > 0);
      const k = arr.length && arr.at(-1).d === dt?.[1] ? arr.length - 2 : arr.length - 1;
      if (k >= 0) { prev = +arr[k].c; prevDate = arr[k].d; }
      bars = { d: arr.map((r) => r.d), o: arr.map((r) => +r.o), h: arr.map((r) => +r.h), l: arr.map((r) => +r.l), c: arr.map((r) => +r.c), v: arr.map((r) => +r.v || 0) };
    } catch (e) { log(`contract ${x.code}: no daily bars (${e.message})`); }
    if (!bars) bars = prevOut.c?.[x.s]?.find((q) => q.code === x.code)?.bars || null;
    if (prev == null && +line[14] > 0) prev = +line[14]; // fallback: previous settlement in the quote line
    const q = { code: x.code, exp: x.exp, px: +line[3] || null, open: +line[0] || null, high: +line[1] || null, low: +line[2] || null,
      vol: +line[4] || 0, oi: +line[6] || 0, prev, prevDate, date: dt?.[1] || null, time: dt?.[2] || null };
    if (!q.px) q.px = prev; // no trade yet today: show the last close
    if (bars && q.date && +line[3] > 0 && q.open && q.high && q.low) { // today's bar from the delayed quote if the daily bars do not have it yet
      const j = bars.d.indexOf(q.date), bar = [q.open, q.high, q.low, q.px, q.vol];
      if (j < 0 && q.date > (bars.d.at(-1) || "")) { bars.d.push(q.date); ["o", "h", "l", "c", "v"].forEach((f, i) => bars[f].push(bar[i])); }
      else if (j === bars.d.length - 1) ["o", "h", "l", "c", "v"].forEach((f, i) => (bars[f][j] = bar[i]));
    }
    q.bars = bars;
    (out.c[x.s] ||= []).push(q);
    log(`contract ${x.code}: ${q.px} (prev ${prev} ${prevDate}) oi ${q.oi} ${q.date} ${q.time}`);
    await sleep(200);
  }
  for (const s of Object.keys(FUT)) {
    const L = out.c[s]; if (!L?.length) { if (prevOut.c?.[s]) out.c[s] = prevOut.c[s]; continue; }
    const ai = L.reduce((b, q, i) => (q.oi > L[b].oi ? i : b), 0);
    L.forEach((q) => (q.role = null)); L[ai].role = "Active";
    if (L[ai + 1]) L[ai + 1].role = "Following"; // the next quarterly contract after the active one
  }
  const stamps = Object.values(out.c).flat().filter((q) => q.date && q.time).map((q) => q.date + " " + q.time).sort();
  out.asOf = stamps.at(-1) || null;
  if (!Object.keys(out.c).length) throw new Error("no contract quotes");
  save("futlive.json", out);
  summary(`### CGB futures contracts as of ${out.asOf} (Beijing)`);
}

// ---------------------------------------------------------------- CNY implied yields from USD.CNY FX swaps (CFETS)
async function usdBills() {
  const y = sgtNow().getUTCFullYear();
  let rows = [];
  for (const yr of [y - 1, y]) {
    try {
      const t = await req(`https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${yr}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${yr}&page&_format=csv`, { text: true });
      const [h, ...ls] = t.trim().split(/\r?\n/), H = h.split(",").map((x) => x.replace(/"/g, ""));
      rows = rows.concat(ls.map((l) => { const f = l.split(","), o = {}; H.forEach((k, i) => (o[k] = f[i])); const [m, d, yy] = o.Date.split("/"); o.d = `${yy}-${m}-${d}`; return o; }));
    } catch (e) { log("treasury", yr, e.message); }
  }
  const col = { "1M": "1 Mo", "2M": "2 Mo", "3M": "3 Mo", "6M": "6 Mo", "9M": null, "1Y": "1 Yr" };
  const m = new Map();
  for (const o of rows) {
    const v = {};
    for (const [k, c] of Object.entries(col)) v[k] = c ? parseFloat(o[c]) : (parseFloat(o["6 Mo"]) + parseFloat(o["1 Yr"])) / 2;
    m.set(o.d, v);
  }
  return m;
}
const TEN = ["1M", "2M", "3M", "6M", "9M", "1Y"];
async function fxswap() {
  const prev = load("fxswap.json", { hist: { d: [], spot: [], pts: [], usd: [], cny: [] } });
  const j = await req("https://www.chinamoney.com.cn/r/cms/www/chinamoney/data/fx/fx-sw-curv-USD.CNY.json", { hdr: CM });
  const va = j?.data?.voArray || [];
  const by = Object.fromEntries(va.map((x) => [x.tenor, x]));
  const tn = by.TN || by.ON;
  const spot = parseFloat(tn.swapAllPrc) - parseFloat(tn.points) / 1e4; // TN value date = spot date
  const spotDate = tn.valueDate;
  const tradeDate = (j?.data?.showDateCN || j?.data?.time || "").slice(0, 10) || addDays(spotDate, -2);
  const bills = await usdBills();
  const bd = [...bills.keys()].filter((d) => d <= tradeDate).sort().at(-1);
  const usd = bills.get(bd) || {};
  const row = { pts: [], usd: [], cny: [], fwd: [], days: [] };
  for (const k of TEN) {
    const x = by[k];
    if (!x) { row.pts.push(null); row.usd.push(null); row.cny.push(null); row.fwd.push(null); row.days.push(null); continue; }
    const F = parseFloat(x.swapAllPrc), d = (Date.parse(x.valueDate) - Date.parse(spotDate)) / 864e5, ru = usd[k] / 100;
    const rc = ((F / spot) * (1 + (ru * d) / 360) - 1) * (365 / d);
    row.pts.push(parseFloat(x.points)); row.usd.push(r4(usd[k])); row.cny.push(r4(rc * 100)); row.fwd.push(F); row.days.push(d);
  }
  const h = prev.hist;
  const i = h.d.indexOf(tradeDate);
  const vals = [r4(spot), row.pts, row.usd, row.cny];
  if (i >= 0) [h.spot[i], h.pts[i], h.usd[i], h.cny[i]] = vals;
  else if (row.cny.some((v) => v != null)) { h.d.push(tradeDate); h.spot.push(vals[0]); h.pts.push(vals[1]); h.usd.push(vals[2]); h.cny.push(vals[3]); }
  const out = { updated: new Date().toISOString(), asOf: tradeDate, spot: r4(spot), spotDate, usdDate: bd, tenors: TEN, latest: row,
    source: "CFETS USD.CNY FX swap curve; USD leg: US Treasury constant-maturity bill yields (9M interpolated)", hist: h };
  save("fxswap.json", out);
  log("fxswap", tradeDate, "spot", spot, "cny", row.cny.join(" "));
}

// ---------------------------------------------------------------- bond <-> equity rotation (Eastmoney)
async function emKline(secid, beg = "20221001") {
  const j = await req(`https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${secid}&fields1=f1,f2&fields2=f51,f53,f57&klt=101&fqt=1&beg=${beg}&end=20500101&lmt=2000`, { hdr: { Referer: "https://quote.eastmoney.com/" } });
  return new Map((j?.data?.klines || []).map((s) => { const [d, c, a] = s.split(","); return [d, { c: +c, a: +a }]; }));
}
async function emPages(report, sort, pages, extra = "") {
  let all = [];
  for (let p = 1; p <= pages; p++) {
    const j = await req(`https://datacenter-web.eastmoney.com/api/data/v1/get?reportName=${report}&columns=ALL&sortColumns=${sort}&sortTypes=-1&pageNumber=${p}&pageSize=500${extra}`);
    const d = j?.result?.data || [];
    all = all.concat(d);
    if (d.length < 500) break;
    await sleep(300);
  }
  return all;
}
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))) || 1; };
function zs(arr, win = 250) {
  return arr.map((x, i) => { if (x == null || i < 60) return null; const w = arr.slice(Math.max(0, i - win), i + 1).filter((v) => v != null); return w.length < 60 ? null : (x - mean(w)) / sd(w); });
}
async function rotation() {
  const [csi, etfB, etfE] = [await emKline("1.000300"), await emKline("1.511090"), await emKline("1.510300")];
  const ty = await emPages("RPTA_WEB_TREASURYYIELD", "SOLAR_DATE", 2);
  const y10 = new Map(ty.map((r) => [r.SOLAR_DATE.slice(0, 10), r.EMM00166466]).filter(([, v]) => v != null));
  let mg = new Map();
  try { mg = new Map((await emPages("RPTA_RZRQ_LSHJ", "DIM_DATE", 2)).map((r) => [String(r.DIM_DATE).slice(0, 10), r.RZYE])); } catch (e) { log("margin", e.message); }
  const d = [...csi.keys()].filter((k) => y10.has(k) && etfB.has(k) && etfE.has(k) && k >= "2023-01-01").sort();
  const px = d.map((k) => csi.get(k).c), yy = d.map((k) => y10.get(k));
  let lastMg = null; const mgs = d.map((k) => (mg.has(k) ? (lastMg = mg.get(k)) : lastMg));
  const share = d.map((k) => { const b = etfB.get(k).a, e = etfE.get(k).a; return b + e > 0 ? b / (b + e) : null; });
  const N = 20, ch = (a, i) => (i >= N && a[i] != null && a[i - N] != null ? a[i] - a[i - N] : null);
  const eqMom = zs(px.map((x, i) => (i >= N ? -(x / px[i - N] - 1) : null)));
  const mgFlow = zs(mgs.map((x, i) => (i >= N && x && mgs[i - N] ? -(x / mgs[i - N] - 1) : null)));
  const sh20 = share.map((_, i) => (i >= N ? mean(share.slice(i - N + 1, i + 1).filter((v) => v != null)) : null));
  const etf = zs(sh20);
  const yTr = zs(yy.map((_, i) => { const c = ch(yy, i); return c == null ? null : -c; }));
  const sig = d.map((_, i) => { const p = [eqMom[i], mgFlow[i], etf[i], yTr[i]].filter((v) => v != null); return p.length >= 3 ? r4(mean(p)) : null; });
  // walk-forward back-test: signal known at close t, position from t+1; P&L in bp of 10Y yield
  const H = 10, start = sig.findIndex((v) => v != null);
  let cum = 0, bh = 0; const cumLS = [], cumBH = []; let rc = 0, rh = 0, sc = 0, sh = 0;
  for (let i = 0; i < d.length; i++) {
    if (i <= start || sig[i - 1] == null) { cumLS.push(null); cumBH.push(null); continue; }
    const dy = (yy[i] - yy[i - 1]) * 100, pos = sig[i - 1] > 0.5 ? 1 : sig[i - 1] < -0.5 ? -1 : 0;
    cum += -pos * dy; bh += -dy; cumLS.push(Math.round(cum * 10) / 10); cumBH.push(Math.round(bh * 10) / 10);
    if (i - 1 + H < d.length) { const fwd = yy[i - 1 + H] - yy[i - 1]; if (pos === 1) { rc++; if (fwd < 0) rh++; } if (pos === -1) { sc++; if (fwd > 0) sh++; } }
  }
  const comp = { eqMom, mgFlow, etf, yTr };
  const out = { updated: new Date().toISOString(), asOf: d.at(-1), source: "Eastmoney: CSI 300, CGB 10Y (ChinaBond), margin financing balance, ETF turnover 511090 (30Y CGB) vs 510300 (CSI 300)",
    d, csi: px, y10: yy, margin: mgs, share: share.map(r4), sig, cumLS, cumBH,
    comp: Object.fromEntries(Object.entries(comp).map(([k, a]) => [k, a.map(r4)])),
    stats: { horizon: H, rallyCalls: rc, rallyHit: rc ? rh / rc : null, selloffCalls: sc, selloffHit: sc ? sh / sc : null, lsBp: Math.round(cum), bhBp: Math.round(bh), from: d[start + 1] } };
  save("rotation.json", out);
  log("rotation", out.asOf, "signal", sig.at(-1), JSON.stringify(out.stats));
}

// ---------------------------------------------------------------- run
const only = process.env.ONLY ? process.env.ONLY.split(",") : null;
const CAP = { curves: 8, pandas: 4, bonds: 6, futures: 3, contracts: 3, fxswap: 3, rotation: 4 }; // minutes per section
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
const cv = (await run("curves", curves)) || load("curves.json", null);
await run("pandas", pandas);
await run("bonds", bonds, cv);
await run("futures", futures);
if (only) await run("contracts", contracts); // contracts run only in the intraday futures job
await run("fxswap", fxswap);
await run("rotation", rotation);

process.exit(0); // do not wait on any lingering sockets
