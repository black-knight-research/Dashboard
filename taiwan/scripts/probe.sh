#!/usr/bin/env bash
# One-off probe of Taiwan data sources; saves raw responses for inspection (taiwan/probe/*)
set -u
mkdir -p taiwan/probe; cd taiwan/probe
UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36"
g(){ echo "== $1 $2"; curl -sSL -m 60 -A "$UA" -o "$1" -w "%{http_code} %{size_download}\n" "$2" || echo fail; }
g taifex_evalcurve_en.html "https://www.taifex.com.tw/enl/eng5/ccpEvalYieldCurve"
g taifex_evalcurve_cht.html "https://www.taifex.com.tw/cht/5/ccpEvalYieldCurve"
g taifex_openapi.json "https://openapi.taifex.com.tw/swagger.json"
g taifex_futdatadown.html "https://www.taifex.com.tw/cht/3/futDataDown"
g taifex_futdaily_en.html "https://www.taifex.com.tw/enl/eng3/futDailyMarketView"
g twse_bfi82u.json "https://www.twse.com.tw/rwd/en/fund/BFI82U?date=20261204&type=day&response=json"
g twse_2330_day.json "https://www.twse.com.tw/rwd/en/afterTrading/STOCK_DAY?date=20261201&stockNo=2330&response=json"
g twse_twt38u.json "https://www.twse.com.tw/rwd/en/fund/TWT38U?date=20261204&response=json"
g yahoo_twd.json "https://query1.finance.yahoo.com/v8/finance/chart/TWD=X?range=5d&interval=1d"
g yahoo_twii.json "https://query1.finance.yahoo.com/v8/finance/chart/%5ETWII?range=5d&interval=1d"
g yahoo_2330.json "https://query1.finance.yahoo.com/v8/finance/chart/2330.TW?range=5d&interval=1d"
g tpefx_home.html "https://www.tpefx.com.tw/"
g bot_forward.html "https://rate.bot.com.tw/xrt/forward/USD"
g bot_forward_csv.csv "https://rate.bot.com.tw/xrt/flcsv/0/day"
g taifex_fxrate.html "https://www.taifex.com.tw/enl/eng5/ccpDailyFXRate"
g cbc_home.html "https://www.cbc.gov.tw/en/mp-2.html"
ls -la
