// Writes <dir>/ta.json for every stock: a dated technical read (EN / 中文), a bias label and three
// support and three resistance levels, all computed from <dir>/data/history.json.
// Runs in the deploy workflow right after the price refresh, so the read always matches the chart.
// Usage: node scripts/make-ta.mjs [dir ...]
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const STOCKS = [
  ["arm", "Arm", "Arm"], ["tesla", "Tesla", "特斯拉"], ["sndk", "Sandisk", "闪迪"], ["spcx", "SpaceX", "SpaceX"],
  ["mu", "Micron", "美光"], ["lite", "Lumentum", "Lumentum"], ["cohr", "Coherent", "Coherent"], ["googl", "Alphabet", "Alphabet"],
  ["meta", "Meta", "Meta"], ["skhy", "SK hynix", "SK 海力士"], ["tsm", "TSMC", "台积电"], ["avgo", "Broadcom", "博通"],
  ["pltr", "Palantir", "Palantir"], ["mrvl", "Marvell", "迈威尔"], ["rok", "Rockwell", "罗克韦尔"], ["be", "Bloom Energy", "Bloom Energy"],
  ["crwd", "CrowdStrike", "CrowdStrike"], ["ant", "Anthropic", "Anthropic"], ["zs", "Zscaler", "Zscaler"], ["brk", "Berkshire", "伯克希尔"],
];

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const en = (s) => { const [y, m, d] = s.split("-").map(Number); return `${MON[m - 1]} ${d}`; };
const enY = (s) => { const [y, m, d] = s.split("-").map(Number); return `${MON[m - 1]} ${d}, ${y}`; };
const zh = (s) => { const [, m, d] = s.split("-").map(Number); return `${m}月${d}日`; };
const P = (x) => "$" + (x >= 1000 ? x.toLocaleString("en-US", { maximumFractionDigits: 0 }) : x >= 100 ? x.toFixed(0) : x.toFixed(2));
const lvl = (x) => +(x >= 100 ? x.toFixed(0) : x.toFixed(2));

const sma = (a, n, i) => { if (i < n - 1) return null; let s = 0; for (let k = i - n + 1; k <= i; k++) s += a[k]; return s / n; };
function ema(a, n) { const k = 2 / (n + 1), o = []; a.forEach((v, i) => o.push(i ? v * k + o[i - 1] * (1 - k) : v)); return o; }
function rsi(c, n = 14) {
  const o = Array(c.length).fill(null); let g = 0, l = 0;
  for (let i = 1; i < c.length; i++) {
    const ch = c[i] - c[i - 1], up = Math.max(ch, 0), dn = Math.max(-ch, 0);
    if (i <= n) { g += up; l += dn; if (i === n) { g /= n; l /= n; o[i] = 100 - 100 / (1 + g / (l || 1e-9)); } }
    else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; o[i] = 100 - 100 / (1 + g / (l || 1e-9)); }
  }
  return o;
}
function psar(h, l, step = 0.02, max = 0.2) {
  const o = Array(h.length).fill(null); let up = true, af = step, ep = h[0], sar = l[0];
  for (let i = 1; i < h.length; i++) {
    sar = sar + af * (ep - sar);
    if (up) {
      sar = Math.min(sar, l[i - 1], l[i - 2] ?? l[i - 1]);
      if (l[i] < sar) { up = false; sar = ep; ep = l[i]; af = step; }
      else if (h[i] > ep) { ep = h[i]; af = Math.min(af + step, max); }
    } else {
      sar = Math.max(sar, h[i - 1], h[i - 2] ?? h[i - 1]);
      if (h[i] > sar) { up = true; sar = ep; ep = h[i]; af = step; }
      else if (l[i] < ep) { ep = l[i]; af = Math.min(af + step, max); }
    }
    o[i] = { v: sar, up };
  }
  return o;
}

function levels(H, i0, price) {
  const { d, h, l } = H, N = d.length, W = 5, piv = [];
  for (let i = Math.max(i0, W); i < N - 2; i++) {
    const a = Math.max(0, i - W), b = Math.min(N - 1, i + W);
    let hi = true, lo = true;
    for (let k = a; k <= b; k++) { if (h[k] > h[i]) hi = false; if (l[k] < l[i]) lo = false; }
    if (hi) piv.push({ p: h[i], date: d[i], t: "high" });
    if (lo) piv.push({ p: l[i], date: d[i], t: "low" });
  }
  piv.sort((a, b) => a.p - b.p);
  const cl = [];
  piv.forEach((x) => { const c = cl.at(-1); if (c && Math.abs(x.p / c.p - 1) < 0.018) { c.m.push(x); c.p = c.m.reduce((s, y) => s + y.p, 0) / c.m.length; } else cl.push({ p: x.p, m: [x] }); });
  cl.forEach((c) => {
    let n = 0; for (let i = i0; i < N; i++) if ((h[i] >= c.p * 0.99 && l[i] <= c.p * 1.01)) n++;
    c.touch = n; c.last = c.m.reduce((a, x) => (x.date > a.date ? x : a));
  });
  const R = cl.filter((c) => c.p > price * 1.006).sort((a, b) => a.p - b.p).slice(0, 3);
  const S = cl.filter((c) => c.p < price * 0.994).sort((a, b) => b.p - a.p).slice(0, 3);
  return { R, S };
}

function build(dir, name, nameZh) {
  const f = `${dir}/data/history.json`;
  if (!existsSync(f)) return null;
  const H = JSON.parse(readFileSync(f, "utf8"));
  const { d, c } = H; H.h = H.h || c; H.l = H.l || c;
  const N = c.length; if (N < 60) return null;
  const i = N - 1, px = c[i];
  const s50 = sma(c, 50, i), s200 = sma(c, 200, i), s20 = sma(c, 20, i);
  const e12 = ema(c, 12), e26 = ema(c, 26), macd = e12.map((v, k) => v - e26[k]), sig = ema(macd, 9);
  const R = rsi(c), r = R[i], ps = psar(H.h, H.l), sar = ps[i];
  const i52 = Math.max(0, N - 252); let hi = -1e9, hiD = d[i], lo = 1e9, loD = d[i];
  for (let k = i52; k < N; k++) { if (H.h[k] > hi) { hi = H.h[k]; hiD = d[k]; } if (H.l[k] < lo) { lo = H.l[k]; loD = d[k]; } }
  let mx = i; while (mx > 0 && (macd[mx] > sig[mx]) === (macd[i] > sig[i])) mx--;
  let sx = i; while (sx > 1 && ps[sx - 1] && ps[sx - 1].up === sar.up) sx--;
  const macdUp = macd[i] > sig[i], above50 = s50 && px > s50, above200 = s200 && px > s200, golden = s50 && s200 && s50 > s200;
  let score = 0;
  [above50, above200, golden, macdUp, r > 50, sar.up].forEach((x) => { if (x) score++; });
  const dd = (px / hi - 1) * 100;
  const B = score >= 5 ? ["Bullish · uptrend intact", "看多 · 上升趋势完好"] : score === 4 ? ["Constructive · trend improving", "偏多 · 趋势改善"]
    : score >= 2 ? ["Neutral · mixed signals", "中性 · 信号分歧"] : ["Bearish · downtrend in force", "看空 · 下降趋势延续"];
  if (r >= 70) { B[0] += " · overbought"; B[1] += " · 超买"; } else if (r <= 30) { B[0] += " · oversold"; B[1] += " · 超卖"; }

  const rL = r >= 70 ? ["overbought", "超买"] : r <= 30 ? ["oversold", "超卖"] : r >= 55 ? ["firm", "偏强"] : r <= 45 ? ["soft", "偏弱"] : ["neutral", "中性"];
  const avg = (a, b, n) => a == null ? ["", ""] : [`${b ? "above" : "below"} the ${n}-day average (${P(a)})`, `${b ? "高于" : "低于"} ${n} 日均线（${P(a)}）`];
  const a50 = avg(s50, above50, 50), a200 = avg(s200, above200, 200);
  const p1en = `${name} closed at ${P(px)} on ${enY(d[i])}, ${dd < -0.5 ? `${Math.abs(dd).toFixed(0)}% below its 52-week high of ${P(hi)} (${en(hiD)})` : "at its 52-week high"}. ` +
    `Price is ${a50[0]}${s200 ? ` and ${a200[0]}` : ""}${s50 && s200 ? `, and the 50-day is ${golden ? "above" : "below"} the 200-day` : ""}. ` +
    `MACD has been ${macdUp ? "above" : "below"} its signal line since ${en(d[mx + 1] || d[i])}, RSI is ${r.toFixed(0)} (${rL[0]}), and Parabolic SAR is ${sar.up ? "below" : "above"} price at ${P(sar.v)}, ${sar.up ? "bullish" : "bearish"} since ${en(d[sx])}.`;
  const p1zh = `${nameZh}于 ${zh(d[i])} 收于 ${P(px)}，${dd < -0.5 ? `较 52 周高点 ${P(hi)}（${zh(hiD)}）低 ${Math.abs(dd).toFixed(0)}%` : "处于 52 周高点"}。` +
    `股价${a50[1]}${s200 ? `，并${a200[1]}` : ""}${s50 && s200 ? `；50 日均线${golden ? "位于" : "低于"} 200 日均线${golden ? "上方" : ""}` : ""}。` +
    `MACD 自 ${zh(d[mx + 1] || d[i])} 起${macdUp ? "位于" : "低于"}信号线${macdUp ? "上方" : ""}，RSI 为 ${r.toFixed(0)}（${rL[1]}），抛物线 SAR 在股价${sar.up ? "下方" : "上方"}的 ${P(sar.v)}，自 ${zh(d[sx])} 起${sar.up ? "看多" : "看空"}。`;

  const { R: Rs, S: Ss } = levels(H, i52, px);
  const near = (p) => {
    const tags = [];
    if (s50 && Math.abs(p / s50 - 1) < 0.02) tags.push(["50-day average", "50 日均线"]);
    if (s200 && Math.abs(p / s200 - 1) < 0.02) tags.push(["200-day average", "200 日均线"]);
    return tags;
  };
  const desc = (cl) => {
    const x = cl.last, tg = near(cl.p);
    const e = `${x.t === "high" ? "Swing high" : "Swing low"} ${en(x.date)}${cl.touch > 2 ? `; traded through ${cl.touch} sessions` : ""}${tg.length ? "; near the " + tg.map((t) => t[0]).join(" and ") : ""}`;
    const z = `${zh(x.date)}${x.t === "high" ? "波段高点" : "波段低点"}${cl.touch > 2 ? `；${cl.touch} 个交易日触及` : ""}${tg.length ? "；接近" + tg.map((t) => t[1]).join("与") : ""}`;
    return { en: e, zh: z };
  };
  const lr = Rs.map((x) => [lvl(x.p), desc(x)]), ls = Ss.map((x) => [lvl(x.p), desc(x)]);
  if (!lr.length) lr.push([lvl(hi), { en: "52-week high", zh: "52 周高点" }]);
  if (!ls.length) ls.push([lvl(lo), { en: "52-week low", zh: "52 周低点" }]);
  const rr = lr.map((x) => P(x[0])), ss = ls.map((x) => P(x[0]));
  const p2en = `Resistance is ${rr[0]}${rr[1] ? `, then ${rr.slice(1).join(" and ")}` : ""}; support is ${ss[0]}${ss[1] ? `, then ${ss.slice(1).join(" and ")}` : ""}. ` +
    (score >= 4 ? `While price holds above ${ss[0]}, the trend favours buyers; a close above ${rr[0]} would open the next leg.`
      : score >= 2 ? `A close above ${rr[0]} would tilt the picture positive; a break below ${ss[0]} would put the lower levels in play.`
        : `Rallies are likely to meet sellers near ${rr[0]} until price reclaims ${s50 ? "the 50-day average" : rr[0]}; a close below ${ss[0]} would extend the decline.`);
  const p2zh = `阻力位为 ${rr[0]}${rr[1] ? `，其次 ${rr.slice(1).join(" 与 ")}` : ""}；支撑位为 ${ss[0]}${ss[1] ? `，其次 ${ss.slice(1).join(" 与 ")}` : ""}。` +
    (score >= 4 ? `只要股价守住 ${ss[0]}，趋势对多方有利；收盘站上 ${rr[0]} 将打开下一段升势。`
      : score >= 2 ? `收盘站上 ${rr[0]} 将使格局转正；跌破 ${ss[0]} 则可能下探更低支撑。`
        : `在股价重新站上${s50 ? " 50 日均线" : ` ${rr[0]}`}之前，反弹料在 ${rr[0]} 附近遇到卖压；收盘跌破 ${ss[0]} 将延续跌势。`);

  return {
    asof: enY(d[i]), close: px, generated: new Date().toISOString(), score,
    bias: { en: B[0], zh: B[1] },
    read: [{ en: p1en, zh: p1zh }, { en: p2en, zh: p2zh }],
    levels: { r: lr, s: ls },
  };
}

const pick = process.argv.slice(2);
for (const [dir, name, nz] of STOCKS) {
  if (pick.length && !pick.includes(dir)) continue;
  try {
    const out = build(dir, name, nz);
    if (!out) { console.log(`${dir}: no history`); continue; }
    writeFileSync(`${dir}/ta.json`, JSON.stringify(out, null, 1) + "\n");
    console.log(`${dir}: ${out.bias.en} · R ${out.levels.r.map((x) => x[0]).join("/")} · S ${out.levels.s.map((x) => x[0]).join("/")}`);
  } catch (e) { console.log(`${dir}: failed (${e.message})`); }
}
