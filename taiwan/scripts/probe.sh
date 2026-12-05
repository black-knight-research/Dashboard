#!/usr/bin/env bash
set -u
mkdir -p taiwan/probe; cd taiwan/probe; rm -f *
UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36"
p(){ echo "== $1"; curl -sSL -m 90 -A "$UA" -o "$1" -w "%{http_code} %{size_download}\n" -X POST -d "$3" "$2" || echo fail; }
g(){ echo "== $1"; curl -sSL -m 90 -A "$UA" -o "$1" -w "%{http_code} %{size_download}\n" "$2" || echo fail; }
U=https://www.taifex.com.tw/enl/eng5/ccpEvalYieldCurve
p irs_eod_1m.html $U "contract=1101&mkt_type=E&queryStartDate=2026/11/01&queryEndDate=2026/12/05"
p irs_eod_1y.html $U "contract=1101&mkt_type=E&queryStartDate=2024/01/01&queryEndDate=2024/12/31"
p ndf_eod_1m.html $U "contract=2101&mkt_type=E&queryStartDate=2026/11/01&queryEndDate=2026/12/05"
p irs_eod_old.html $U "contract=1101&mkt_type=E&queryStartDate=2023/11/01&queryEndDate=2023/12/31"
g fut_daily.json "https://openapi.taifex.com.tw/v1/DailyMarketReportFut"
g ssf_list.json "https://openapi.taifex.com.tw/v1/SSFLists"
p futdatadown.csv "https://www.taifex.com.tw/cht/3/futDataDown" "down_type=1&commodity_id=CDF&queryStartDate=2026/11/01&queryEndDate=2026/12/05"
g tpefx_taibor.html "https://www.tpefx.com.tw/uploads/service/tw/taibor.html"
g tpefx_main.html "https://www.tpefx.com.tw/service/taibor.php"
g ba_taibor.html "https://www.ba.org.tw/Taibor"
g cbc_rates.html "https://www.cbc.gov.tw/en/lp-371-2.html"
ls -la
