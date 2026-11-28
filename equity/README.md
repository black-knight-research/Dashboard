# Equity research

- `index.html` — quant ranking and research notes on 20 stocks.
- `<stock>/` — one analysis page per stock: live price, technical analysis (candles, SMA 5/10/30/100, Parabolic SAR, MACD, RSI, key levels), options and volatility, revenue and margins, management review, CEO/CFO, free cash flow with estimates, top 20 holders (SEC 13F), insider trades (SEC Form 4), analyst ratings, watch list, news, calendar and sources. All charts are interactive (hover, zoom, range buttons).

Automation (`.github/workflows/`, run from this folder):
- `deploy.yml` — prices every 30 minutes in US hours plus after the close, then `scripts/make-ta.mjs` rewrites each `ta.json` (technical read and levels) from the latest prices, option chains and news (every 3 hours); deploys the site.
- `analysts.yml` — analyst ratings and insider trades, before the open and after the close.
- `holders.yml` — SEC 13F holders, weekly.
- `vol.yml` — 30-day implied volatility, daily.

Fundamentals (`specs/<stock>.json`, `<stock>/mgmt.json`, `<stock>/fcf-data.js`) are edited by hand after each earnings report; regenerate a page with `python3 scripts/make-stock-page.py specs/<stock>.json`.

For research and education only, not investment advice.
