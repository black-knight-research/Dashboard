/* Macro tab indicators, shared by the page (window.MacroTA) and Node (module.exports).
   Same formulas as the equity technicals: SMA, EMA, MACD (12, 26, 9), Wilder RSI (14),
   Parabolic SAR (0.02, 0.2), ATR (14), plus a simple signal read. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MacroTA = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  function sma(a, n) { const o = []; let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; o.push(i >= n - 1 ? s / n : null); } return o; }
  function ema(a, n) { const o = [], k = 2 / (n + 1); let e = null; for (let i = 0; i < a.length; i++) { if (i < n - 1) { o.push(null); continue; } if (e == null) { e = a.slice(0, n).reduce((x, y) => x + y, 0) / n; } else e = a[i] * k + e * (1 - k); o.push(e); } return o; }
  function macd(c, f = 12, s = 26, g = 9) {
    const a = ema(c, f), b = ema(c, s), m = c.map((_, i) => (a[i] == null || b[i] == null ? null : a[i] - b[i]));
    const start = m.findIndex((x) => x != null), sig = new Array(c.length).fill(null);
    if (start >= 0) { const e = ema(m.slice(start), g); e.forEach((v, i) => (sig[start + i] = v)); }
    return { macd: m, signal: sig, hist: m.map((v, i) => (v == null || sig[i] == null ? null : v - sig[i])) };
  }
  function rsi(c, n = 14) {
    const o = new Array(c.length).fill(null); if (c.length <= n) return o;
    let g = 0, l = 0;
    for (let i = 1; i <= n; i++) { const d = c[i] - c[i - 1]; if (d > 0) g += d; else l -= d; }
    g /= n; l /= n; o[n] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
    for (let i = n + 1; i < c.length; i++) { const d = c[i] - c[i - 1]; g = (g * (n - 1) + Math.max(d, 0)) / n; l = (l * (n - 1) + Math.max(-d, 0)) / n; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); }
    return o;
  }
  function psar(h, l, step = 0.02, mx = 0.2) {
    const n = h.length, out = new Array(n).fill(null), up = new Array(n).fill(null); if (n < 3) return { sar: out, up };
    let bull = h[1] >= h[0], ep = bull ? h[0] : l[0], sar = bull ? l[0] : h[0], af = step;
    out[0] = sar; up[0] = bull;
    for (let i = 1; i < n; i++) {
      sar = sar + af * (ep - sar);
      if (bull) {
        sar = Math.min(sar, l[i - 1], i >= 2 ? l[i - 2] : l[i - 1]);
        if (l[i] < sar) { bull = false; sar = ep; ep = l[i]; af = step; }
        else if (h[i] > ep) { ep = h[i]; af = Math.min(af + step, mx); }
      } else {
        sar = Math.max(sar, h[i - 1], i >= 2 ? h[i - 2] : h[i - 1]);
        if (h[i] > sar) { bull = true; sar = ep; ep = h[i]; af = step; }
        else if (l[i] < ep) { ep = l[i]; af = Math.min(af + step, mx); }
      }
      out[i] = sar; up[i] = bull;
    }
    return { sar: out, up };
  }
  function atr(h, l, c, n = 14) {
    const tr = h.map((x, i) => (i ? Math.max(x - l[i], Math.abs(x - c[i - 1]), Math.abs(l[i] - c[i - 1])) : x - l[i]));
    const o = new Array(c.length).fill(null); if (c.length <= n) return o;
    let a = tr.slice(1, n + 1).reduce((x, y) => x + y, 0) / n; o[n] = a;
    for (let i = n + 1; i < c.length; i++) { a = (a * (n - 1) + tr[i]) / n; o[i] = a; }
    return o;
  }
  // date of the last change of a boolean/sign series
  function since(arr, d) { const n = arr.length - 1; let i = n; while (i > 0 && arr[i - 1] === arr[n]) i--; return d[i]; }
  // summary read for one instrument; yields are inverted for "bullish" (bullish = price up = yield down)
  function read(x) {
    const h = x.hist, c = h.c, n = c.length - 1;
    const m = macd(c), r = rsi(c), p = psar(h.h, h.l), a = atr(h.h, h.l, c), s20 = sma(c, 20), s50 = sma(c, 50), s200 = sma(c, 200);
    const bull = m.hist.map((v) => (v == null ? null : v > 0));
    const yr = c.slice(-252), pct = yr.filter((v) => v <= c[n]).length / yr.length * 100;
    return {
      last: c[n], d: h.d[n],
      rsi: r[n], macd: m.macd[n], sig: m.signal[n], hist: m.hist[n], histPrev: m.hist[n - 1], macdUp: m.hist[n] > 0, macdSince: since(bull, h.d),
      sar: p.sar[n], sarUp: p.up[n], sarSince: since(p.up, h.d),
      atr: a[n], sma20: s20[n], sma50: s50[n], sma200: s200[n],
      hi52: Math.max(...yr), lo52: Math.min(...yr), pct52: pct,
    };
  }
  return { sma, ema, macd, rsi, psar, atr, read };
});
