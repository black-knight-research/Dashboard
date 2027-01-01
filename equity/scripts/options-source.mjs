// Option chains for the stock pages and the fear & greed gauge.
// Source: Nasdaq's delayed option chain (bid, ask, last, volume, open interest; one request per symbol), or Yahoo's when Nasdaq
// does not answer: it stalls for some of GitHub's servers and not others.
// Cboe's delayed feed, used until Nov 2026, now refuses these requests. Nasdaq gives no implied volatility and Yahoo's is patchy,
// so IV and delta are worked out here from the quotes:
//   - forward price per expiry from put-call parity at the strikes nearest the share price (so dividends are included)
//   - Black-76 on the out-of-the-money side's bid-ask midpoint, used for both the call and the put at that strike
//   - 30-day IV: at-the-money variance interpolated between the expiries either side of 30 days
// Returns the same shape the Cboe feed had: { current_price, last_trade_time, iv30, options: [{ option, bid, ask, last_trade_price, volume, open_interest, iv, delta }] }, iv in percent.
import { readFileSync, existsSync } from "node:fs";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const DAY = 864e5, ETF = new Set(["SPY", "QQQ", "SMH"]);
const num = (x) => { if (x == null || x === "--" || x === "") return null; const v = +String(x).replace(/[$,]/g, ""); return isFinite(v) ? v : null; };
const MON = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
const iso = (s) => { const m = /([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),\s*(\d{4})/.exec(s || ""); const k = m && MON[m[1].toUpperCase()]; return k ? `${m[3]}-${String(k).padStart(2, "0")}-${m[2].padStart(2, "0")}` : null; };
// New York wall time on a date, as a UTC timestamp
export const nyTime = (d, hm = "16:00") => { const u = Date.parse(`${d}T${hm}:00Z`); const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(u).reduce((a, x) => (a[x.type] = x.value, a), {}); return u + (u - Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`)); };

export function rate() { // overnight SOFR, the US Rates tab's latest fixing
  for (const f of ["../us-rates/data/sofr.json", "us-rates/data/sofr.json"]) try { if (existsSync(f)) { const v = JSON.parse(readFileSync(f, "utf8")).fix.sofr.at(-1)[1]; if (v > 0 && v < 15) return v / 100; } } catch (e) {}
  return 0.04;
}

const N = (x) => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989422804 * Math.exp(-x * x / 2), p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return x > 0 ? 1 - p : p; };
const b76 = (cp, F, K, T, s, df) => { const v = s * Math.sqrt(T), d1 = Math.log(F / K) / v + v / 2, d2 = d1 - v; return df * (cp === "C" ? F * N(d1) - K * N(d2) : K * N(-d2) - F * N(-d1)); };
export function impliedVol(cp, px, F, K, T, df) {
  const floor = df * Math.max(0, cp === "C" ? F - K : K - F);
  if (!(px > floor + 1e-4)) return null;
  let lo = 0.01, hi = 6; if (b76(cp, F, K, T, hi, df) < px || b76(cp, F, K, T, lo, df) > px) return null;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; b76(cp, F, K, T, m, df) > px ? hi = m : lo = m; }
  return (lo + hi) / 2;
}
const mid = (q) => (q && q.bid > 0 && q.ask >= q.bid && (q.ask <= 3 * q.bid || q.ask - q.bid <= 0.25) ? (q.bid + q.ask) / 2 : null);

let down = 0; // symbols in a row that got no answer: after one, stop asking, so a stalled source cannot hold up a deploy
async function nasdaq(sym) {
  if (down >= 1) throw new Error("Nasdaq not answering, not asked again this run");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(Date.now()), to = new Date(Date.now() + 405 * DAY).toISOString().slice(0, 10);
  const u = `https://api.nasdaq.com/api/quote/${encodeURIComponent(sym.replace("-", "."))}/option-chain?assetclass=${ETF.has(sym) ? "etf" : "stocks"}&limit=10000&fromdate=${today}&todate=${to}&excode=oprac&callput=callput&money=all&type=all`;
  let err;
  for (let i = 0; i < 1; i++) {
    try {
      const r = await fetch(u, { headers: { "User-Agent": UA, Accept: "application/json, text/plain, */*" }, signal: AbortSignal.timeout(12000) });
      if (r.status === 403 || r.status === 404 || r.status === 429) throw Object.assign(new Error(`Nasdaq HTTP ${r.status}`), { fatal: true });
      if (!r.ok) throw new Error(`Nasdaq HTTP ${r.status}`);
      const j = await r.json(), rows = j.data?.table?.rows;
      if (!Array.isArray(rows) || !rows.length) throw Object.assign(new Error("Nasdaq: no chain"), { empty: true });
      down = 0;
      return j.data;
    } catch (e) { err = e; if (e.fatal) break; await new Promise((s) => setTimeout(s, 2500 * (i + 1))); }
  }
  if (!err.empty) down++;
  throw err;
}

// one Nasdaq reply as { spot, date, t24, by: expiry -> strike -> { k, C, P } }; spot and date can be missing (BRK.B)
async function fromNasdaq(sym) {
  const d = await nasdaq(sym), lt = d.lastTrade || "", spot = num((/\$\s*([\d,.]+)/.exec(lt) || [])[1]), by = new Map(); let exp = null;
  const hm = /(\d{1,2}):(\d{2})\s*([AP])M/i.exec(lt), t24 = hm ? `${String(hm[1] % 12 + (/p/i.test(hm[3]) ? 12 : 0)).padStart(2, "0")}:${hm[2]}` : null;
  for (const x of d.table.rows) {
    if (x.expirygroup) { exp = iso(x.expirygroup); continue; }
    const k = num(x.strike); if (!exp || !(k > 0)) continue;
    const q = (p) => ({ bid: num(x[p + "_Bid"]), ask: num(x[p + "_Ask"]), last: num(x[p + "_Last"]), vol: num(x[p + "_Volume"]) || 0, oi: num(x[p + "_Openinterest"]) || 0 });
    if (!by.has(exp)) by.set(exp, new Map());
    const m = by.get(exp); if (!m.has(k)) m.set(k, { k, C: q("c"), P: q("p") }); // the first listing of a strike is the standard contract
  }
  return { spot, date: iso(lt), t24, by, source: "Nasdaq" };
}

// Yahoo serves one expiry per request, so take every expiry in the next 60 days and the monthlies out to 405 (all of them for the ETFs)
let yS = null;
async function yahoo(sym, date) {
  if (!yS) {
    const r = await fetch("https://fc.yahoo.com", { headers: { "User-Agent": UA }, redirect: "manual", signal: AbortSignal.timeout(15000) });
    const cookie = (r.headers.getSetCookie?.() || []).map((c) => c.split(";")[0]).join("; ");
    const crumb = await (await fetch("https://query2.finance.yahoo.com/v1/test/getcrumb", { headers: { "User-Agent": UA, Cookie: cookie }, signal: AbortSignal.timeout(15000) })).text();
    if (!cookie || !crumb || crumb.includes("<")) throw new Error("no Yahoo session");
    yS = { cookie, crumb };
  }
  const u = `https://query2.finance.yahoo.com/v7/finance/options/${encodeURIComponent(sym)}?crumb=${encodeURIComponent(yS.crumb)}${date ? "&date=" + date : ""}`;
  let err;
  for (let i = 0; i < 2; i++) {
    try { const r = await fetch(u, { headers: { "User-Agent": UA, Cookie: yS.cookie }, signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(`Yahoo HTTP ${r.status}`); const x = (await r.json()).optionChain?.result?.[0]; if (!x) throw new Error("Yahoo: no chain"); return x; }
    catch (e) { err = e; await new Promise((s) => setTimeout(s, 1500)); }
  }
  throw err;
}
async function fromYahoo(sym) {
  const first = await yahoo(sym), by = new Map(), day = (t) => new Date(t * 1000).toISOString().slice(0, 10), monthly = (e) => { const x = new Date(e + "T12:00:00Z"); return x.getUTCDate() >= 14 && x.getUTCDate() <= 21 && x.getUTCDay() >= 4 && x.getUTCDay() <= 5; };
  const want = (first.expirationDates || []).filter((t) => { const n = (t * 1000 - Date.now()) / DAY; return n > -1.5 && n <= 405 && (n <= 60 || ETF.has(sym) || monthly(day(t))); });
  for (const t of want) {
    const o = (await yahoo(sym, t)).options?.[0]; await new Promise((s) => setTimeout(s, 60)); if (!o) continue;
    const m = new Map(), q = (x) => ({ bid: x?.bid ?? null, ask: x?.ask ?? null, last: x?.lastPrice ?? null, vol: x?.volume || 0, oi: x?.openInterest || 0 });
    for (const [s, a] of [["C", o.calls || []], ["P", o.puts || []]]) for (const x of a) { if (x.contractSize && x.contractSize !== "REGULAR") continue; if (!m.has(x.strike)) m.set(x.strike, { k: x.strike, C: q(), P: q() }); m.get(x.strike)[s] = q(x); }
    if (m.size) by.set(day(t), m);
  }
  if (!by.size) throw new Error("Yahoo: no chain");
  const Q = first.quote || {}, p = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/New_York", dateStyle: "short", timeStyle: "short" }).format((Q.regularMarketTime || 0) * 1000).split(" ");
  return { spot: Q.regularMarketPrice || null, date: Q.regularMarketTime ? p[0] : null, t24: p[1], by, source: "Yahoo" };
}

// Nasdaq first (one request), Yahoo when it does not answer.
// fallback {px, date}: the share price to use when the reply has none (Nasdaq's for BRK.B)
export async function optionChain(sym, fallback) {
  let R;
  try { if (process.env.OPT_SOURCE === "yahoo") throw new Error("Nasdaq skipped"); R = await fromNasdaq(sym); } catch (e) { try { R = await fromYahoo(sym); } catch (y) { throw new Error(`${e.message}; ${y.message}`); } }
  let { spot, date, t24, by } = R;
  if (!(spot > 0) || !date) { if (!fallback?.px || !fallback?.date) throw new Error("no share price"); spot = fallback.px; date = fallback.date; t24 = null; }
  const now = Date.now(), asof = Math.min(now, nyTime(date, t24 && t24 < "16:00" ? t24 : "16:00")); // after the close the quotes are the 16:00 ones
  const r = rate();
  const options = [], atm = [], occ = (e, cp, k) => sym.replace(/[^A-Z]/g, "") + e.slice(2).replace(/-/g, "") + cp + String(Math.round(k * 1000)).padStart(8, "0");
  for (const [e, m] of [...by].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const T = (nyTime(e) - asof) / (365 * DAY), rows = [...m.values()].sort((a, b) => a.k - b.k), ok = T > 1 / 8760, df = Math.exp(-r * Math.max(T, 0));
    const fs = [...rows].sort((a, b) => Math.abs(a.k - spot) - Math.abs(b.k - spot)).slice(0, 7).map((x) => { const c = mid(x.C), p = mid(x.P); return c != null && p != null ? x.k + (c - p) / df : null; }).filter((x) => x != null).sort((a, b) => a - b);
    let F = fs.length >= 3 ? fs[fs.length >> 1] : spot / df; if (Math.abs(F / spot - 1) > 0.05 + 0.1 * T) F = spot / df;
    for (const x of rows) {
      const cp = x.k >= F ? "C" : "P", px = ok ? mid(x[cp]) : null; x.iv = px == null ? null : impliedVol(cp, px, F, x.k, T, df);
      const v = x.iv && x.iv * Math.sqrt(T), g = df * F / spot, dc = v ? g * N(Math.log(F / x.k) / v + v / 2) : null;
      for (const s of ["C", "P"]) options.push({ option: occ(e, s, x.k), bid: x[s].bid ?? 0, ask: x[s].ask ?? 0, last_trade_price: x[s].last, volume: x[s].vol, open_interest: x[s].oi, iv: x.iv == null ? null : x.iv * 100, delta: dc == null ? null : s === "C" ? dc : dc - g });
    }
    const I = rows.filter((x) => x.iv), lo = I.filter((x) => x.k <= F).at(-1), hi = I.find((x) => x.k > F);
    if (ok && lo && hi && (hi.k - lo.k) / F < 0.15) atm.push({ t: T * 365, v: lo.iv + (hi.iv - lo.iv) * (F - lo.k) / (hi.k - lo.k) });
  }
  const A = atm.filter((x) => x.t >= 6); let iv30 = null;
  if (A.length) {
    const a = A.filter((x) => x.t <= 30).at(-1), b = A.find((x) => x.t > 30);
    if (a && b) { const w = (30 - a.t) / (b.t - a.t); iv30 = Math.sqrt((a.v ** 2 * a.t * (1 - w) + b.v ** 2 * b.t * w) / 30); } else { const x = a && a.t > 20 ? a : b && b.t < 45 ? b : null; iv30 = x ? x.v : null; }
  }
  const ny = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/New_York", dateStyle: "short", timeStyle: "short" }).format(asof);
  return { source: R.source, current_price: spot, last_trade_time: ny.replace(" ", "T"), iv30: iv30 == null ? null : iv30 * 100, options, atm };
}
