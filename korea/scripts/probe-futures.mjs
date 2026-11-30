// temporary probe: which sources give per-contract KTB futures quotes and daily bars
const H = { "User-Agent": "Mozilla/5.0", Origin: "https://www.tradingview.com", Referer: "https://www.tradingview.com/" };
const j = async (u, o = {}) => { const r = await fetch(u, { ...o, headers: { ...H, ...(o.headers || {}) } }); const t = await r.text(); return [r.status, t]; };
const cols = ["name", "description", "close", "change_abs", "open", "high", "low", "volume", "open_interest", "expiration", "type", "currency"];
let [s, t] = await j("https://scanner.tradingview.com/futures/scan", { method: "POST", body: JSON.stringify({ filter: [{ left: "exchange", operation: "equal", right: "KRX" }], columns: cols, range: [0, 400] }) });
console.log("futures scan KRX", s, t.length);
try { const d = JSON.parse(t).data || []; for (const x of d) if (/^KRX:(BM|KTB|LKTB)/i.test(x.s) || /bond|ktb|treasury/i.test(x.d[1] || "")) console.log(x.s, JSON.stringify(x.d)); console.log("total", d.length, d.slice(0, 5).map((x) => x.s).join(" ")); } catch (e) { console.log(t.slice(0, 500)); }
const tick = []; for (const p of ["BM3", "BM5", "BMA", "BML"]) for (const m of ["Z2026", "H2027", "M2027", "1!", "2!"]) tick.push(`KRX:${p}${m}`);
[s, t] = await j("https://scanner.tradingview.com/global/scan", { method: "POST", body: JSON.stringify({ symbols: { tickers: tick }, columns: cols }) });
console.log("global by ticker", s); try { for (const x of JSON.parse(t).data || []) console.log(x.s, JSON.stringify(x.d)); } catch { console.log(t.slice(0, 400)); }
// websocket history
async function hist(sym) {
  return new Promise((res) => {
    const ws = new WebSocket("wss://data.tradingview.com/socket.io/websocket?type=chart", { headers: H });
    const cs = "cs_" + Math.random().toString(36).slice(2, 12); let out = null;
    const send = (m, p) => { const s = JSON.stringify({ m, p }); ws.send("~m~" + s.length + "~m~" + s); };
    const tm = setTimeout(() => { try { ws.close(); } catch {} res("timeout " + (out || "")); }, 20000);
    ws.onopen = () => { send("set_auth_token", ["unauthorized_user_token"]); send("chart_create_session", [cs, ""]); send("resolve_symbol", [cs, "s1", "=" + JSON.stringify({ symbol: sym, adjustment: "splits" })]); send("create_series", [cs, "sds_1", "s1", "s1", "1D", 300, ""]); };
    ws.onmessage = (e) => { const d = String(e.data); for (const part of d.split(/~m~\d+~m~/).filter(Boolean)) { if (part.startsWith("~h~")) { ws.send("~m~" + part.length + "~m~" + part); continue; } try { const m = JSON.parse(part); if (m.m === "timescale_update") { const b = m.p[1].sds_1?.s || []; out = `${b.length} bars, first ${JSON.stringify(b[0]?.v)}, last ${JSON.stringify(b.at(-1)?.v)}`; clearTimeout(tm); ws.close(); res(out); } else if (/error|critical/.test(m.m)) { out = m.m + " " + JSON.stringify(m.p).slice(0, 200); } } catch {} } };
    ws.onerror = (e) => { clearTimeout(tm); res("ws error " + e.message); };
  });
}
for (const sym of ["KRX:BM3Z2026", "KRX:BM3H2027", "KRX:BMAZ2026", "KRX:BMAH2027", "KRX:BM31!", "KRX:BML1!", "KRX:BM51!"]) console.log("hist", sym, await hist(sym));
// KRX data portal
[s, t] = await j("https://data.krx.co.kr/comm/bldAttendant/getJsonData.cmd", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Referer: "https://data.krx.co.kr/contents/MDC/MDI/mdiLoader/index.cmd" }, body: "bld=dbms/MDC/STAT/standard/MDCSTAT12501&locale=ko_KR&trdDd=20261127&prodId=KRDRVFUBM3&mktTpCd=T&rghtTpCd=T" });
console.log("krx", s, t.slice(0, 600));
