"""Taiwan tab inputs (runs on GitHub Actions). Writes taiwan/data/raw/*. Every source is optional and cached:
past days never change, so each run only asks for what is missing.

  TAIFEX evaluation yield curves (OTC clearing): TWD IRS 1W-15Y and TWD NDF 1W-2Y, EOD + pre-open + intraday
  TAIFEX USD/NTD reference rate;  Yahoo daily OHLC for USDTWD, TAIEX and 2330, plus 2330 dividends
  TWSE trading value by investor type (foreign investors' daily net buy/sell of listed stocks)
  TAIFEX foreign institutions' net open interest in TAIEX futures;  TAIFEX daily futures report (2330: CDF, QFF)
  FRED US Treasury bill/note yields (to turn NDF forwards into implied TWD yields)
  Google News RSS: the 5 latest Taiwan FX and rates headlines (English first, Chinese to fill) -> taiwan/data/news.json"""
import io, json, os, re, time, datetime as dt, urllib.parse, urllib.request
import pandas as pd

RAW = "taiwan/data/raw"; os.makedirs(RAW, exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36"}
START = dt.date(2023, 11, 1)                       # a little over 3 years of history
TODAY = dt.date.today()
log = []

def http(url, data=None, tries=3, binary=False, timeout=30):
    err = None
    for i in range(tries):
        try:
            body = urllib.parse.urlencode(data).encode() if data else None
            r = urllib.request.urlopen(urllib.request.Request(url, data=body, headers=UA), timeout=timeout).read()
            return r if binary else r.decode("utf-8", "replace")
        except Exception as e:
            err = e; time.sleep(3 * (i + 1))
    raise err

def load(name, **kw):
    p = f"{RAW}/{name}.csv"
    return pd.read_csv(p, **kw) if os.path.exists(p) else None

# ---------------------------------------------------------------- TAIFEX evaluation yield curves
def taifex_curve(contract, kind, a, b):
    h = http("https://www.taifex.com.tw/enl/eng5/ccpEvalYieldCurve",
             {"contract": contract, "mkt_type": kind, "queryStartDate": a.strftime("%Y/%m/%d"), "queryEndDate": b.strftime("%Y/%m/%d")})
    i = h.find('id="uForm"'); j = h.find("<table", i)
    rows = re.findall(r"<tr[^>]*>(.*?)</tr>", h[j:], re.S | re.I)
    cells = [[re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", c)).strip() for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", r, re.S | re.I)] for r in rows]
    head = next((c for c in cells if c and c[0] == "Tenor"), None)
    if not head: return pd.DataFrame()
    data = [c for c in cells if c and re.fullmatch(r"\d{8}", c[0]) and len(c) == len(head)]
    df = pd.DataFrame(data, columns=["date"] + head[1:])
    df["date"] = pd.to_datetime(df["date"]).dt.strftime("%Y-%m-%d")
    return df.set_index("date").apply(pd.to_numeric, errors="coerce")

def curves():
    for contract, name, kinds in [("1101", "irs", ["E", "B", "I"]), ("2101", "ndf", ["E"])]:
        for k in kinds:
            old = load(f"{name}_{k}", index_col=0)
            a = START if old is None or not len(old) else (pd.Timestamp(old.index.max()).date() - dt.timedelta(days=7))
            frames = [] if old is None else [old]
            while a <= TODAY:
                b = min(a + dt.timedelta(days=80), TODAY)
                try:
                    d = taifex_curve(contract, k, a, b); frames.append(d)
                    part = pd.concat(frames); part = part[~part.index.duplicated(keep="last")].sort_index(); part.to_csv(f"{RAW}/{name}_{k}.csv")
                except Exception as e:
                    log.append(f"TAIFEX {name} {k} {a}: {e}")
                a = b + dt.timedelta(days=1); time.sleep(1.2)
            if frames:
                df = pd.concat(frames); df = df[~df.index.duplicated(keep="last")].sort_index()
                df.to_csv(f"{RAW}/{name}_{k}.csv"); log.append(f"{name} {k}: {len(df)} days {df.index.min()}..{df.index.max()} cols {list(df.columns)}")

# ---------------------------------------------------------------- TAIFEX USD/NTD reference rate
def fxref():
    old = load("usdntd_ref", index_col=0)
    a = START if old is None or not len(old) else pd.Timestamp(old.index.max()).date() - dt.timedelta(days=7)
    frames = [] if old is None else [old]
    while a <= TODAY:
        b = min(a + dt.timedelta(days=80), TODAY)
        try:
            h = http("https://www.taifex.com.tw/enl/eng5/ccpDailyFXRate", {"queryStartDate": a.strftime("%Y/%m/%d"), "queryEndDate": b.strftime("%Y/%m/%d")})
            rows = re.findall(r"<tr[^>]*>\s*<td[^>]*>\s*(\d{8})\s*</td>\s*<td[^>]*>\s*([\d.]+)\s*</td>", h, re.S)
            if rows:
                frames.append(pd.DataFrame(rows, columns=["date", "usdntd"]).assign(date=lambda x: pd.to_datetime(x.date).dt.strftime("%Y-%m-%d")).set_index("date").astype(float))
        except Exception as e:
            log.append(f"TAIFEX fx {a}: {e}")
        a = b + dt.timedelta(days=1); time.sleep(1.2)
    if frames:
        df = pd.concat(frames); df = df[~df.index.duplicated(keep="last")].sort_index(); df.to_csv(f"{RAW}/usdntd_ref.csv")
        log.append(f"USD/NTD reference: {len(df)} days to {df.index.max()}")

# ---------------------------------------------------------------- Yahoo daily OHLC
def yahoo(sym, name):
    try:
        j = json.loads(http(f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(sym)}?range=5y&interval=1d&events=div"))
        r = j["chart"]["result"][0]; q = r["indicators"]["quote"][0]
        df = pd.DataFrame({"open": q["open"], "high": q["high"], "low": q["low"], "close": q["close"], "volume": q.get("volume")},
                          index=pd.to_datetime(r["timestamp"], unit="s", utc=True).tz_convert("Asia/Taipei").strftime("%Y-%m-%d"))
        df = df[~df.index.duplicated(keep="last")].dropna(subset=["close"]); df.index.name = "date"; df.to_csv(f"{RAW}/{name}.csv")
        divs = (r.get("events") or {}).get("dividends") or {}
        if divs:
            pd.DataFrame([{"date": pd.Timestamp(v["date"], unit="s").strftime("%Y-%m-%d"), "amount": v["amount"]} for v in divs.values()]).sort_values("date").to_csv(f"{RAW}/{name}_div.csv", index=False)
        log.append(f"Yahoo {sym}: {len(df)} days to {df.index.max()}, last {df.close.iloc[-1]:.3f}, dividends {len(divs)}")
    except Exception as e:
        log.append(f"Yahoo {sym} failed: {e}")

# ---------------------------------------------------------------- TWSE foreign investors' net buying (daily)
def fini():
    old = load("fini", index_col=0, dtype={"date": str})
    if old is not None and len(old) > 5:          # guard: identical figures on many days means a bad pull (TWSE answered for another day)
        dup = old.duplicated(subset=["foreign", "total"], keep=False)
        if dup.sum() > 3:
            log.append(f"TWSE cache: dropping {int(dup.sum())} rows with repeated figures"); old = old[~dup]
    have = set() if old is None else set(old.index.astype(str))
    try: skip = set(json.load(open(f"{RAW}/twse_closed.json")))
    except Exception: skip = set()
    rows = [] if old is None else [old]
    new, d = [], TODAY                                # newest first, so a partial run still gives the most recent history
    deadline = time.time() + float(os.environ.get("FINI_BUDGET_MIN", "50")) * 60
    while d >= START:
        if time.time() > deadline:
            log.append(f"TWSE: time budget reached at {d}, the next run resumes from here"); break
        k = d.strftime("%Y-%m-%d")
        if d.weekday() < 5 and k not in have and k not in skip:
            try:
                j = json.loads(http(f"https://www.twse.com.tw/rwd/en/fund/BFI82U?type=day&dayDate={d:%Y%m%d}&date={d:%Y%m%d}&response=json"))
                got = str(j.get("date") or (j.get("params") or {}).get("dayDate") or "")
                if j.get("stat") == "OK" and j.get("data") and got != f"{d:%Y%m%d}":
                    log.append(f"TWSE {k}: answered for {got}, ignored")        # never store another day's numbers under this date
                elif j.get("stat") == "OK" and j.get("data"):
                    rec = {"date": k}
                    for item, buy, sell, diff in j["data"]:
                        key = ("foreign" if item.startswith("Foreign Investors") else "foreign_dealers" if item.startswith("Foreign Dealers") else
                               "trust" if item.startswith("Securities Investment") else "dealer_prop" if "Proprietary" in item else
                               "dealer_hedge" if "Hedge" in item else "total" if item.startswith("Total") else None)
                        if key: rec[key] = float(diff.replace(",", "")) / 1e8; rec[key + "_buy"] = float(buy.replace(",", "")) / 1e8
                    new.append(rec)
                elif d < TODAY - dt.timedelta(days=1):
                    skip.add(k)                      # holiday or typhoon closure
            except Exception as e:
                log.append(f"TWSE {k}: {e}")
            time.sleep(2.2)                          # TWSE throttles fast clients
            if len(new) and len(new) % 50 == 0: save_fini(rows, new, skip)
        d -= dt.timedelta(days=1)
    save_fini(rows, new, skip)

def save_fini(rows, new, skip):
    frames = rows + ([pd.DataFrame(new).set_index("date")] if new else [])
    if not frames: return
    df = pd.concat(frames); df.index = df.index.astype(str); df = df[~df.index.duplicated(keep="last")].sort_index()
    df.to_csv(f"{RAW}/fini.csv"); json.dump(sorted(skip), open(f"{RAW}/twse_closed.json", "w"))
    log.append(f"TWSE FINI: {len(df)} days to {df.index.max()} (units: NT$100m)")

# ---------------------------------------------------------------- TAIFEX foreign institutions' TAIEX futures positioning
def fut_inst():
    old = load("fut_inst_raw")
    a = START if old is None or not len(old) else pd.Timestamp(pd.to_datetime(old["日期"]).max()).date() - dt.timedelta(days=7)
    frames = [] if old is None else [old]
    while a <= TODAY:
        b = min(a + dt.timedelta(days=28), TODAY)
        try:
            t, e2 = "", b
            for _ in range(5):                       # TAIFEX answers with an HTML page when the end date has no data yet (today, weekend): step it back
                raw = http("https://www.taifex.com.tw/cht/3/futContractsDateDown", {"queryStartDate": a.strftime("%Y/%m/%d"), "queryEndDate": e2.strftime("%Y/%m/%d"), "commodityId": "TXF"}, binary=True)
                t = raw.decode("big5", "replace") if raw.lstrip()[:1] != b"<" else ""
                if t or e2 <= a: break
                e2 -= dt.timedelta(days=1); time.sleep(1.5)
            if t:
                df = pd.read_csv(io.StringIO(t))
                frames.append(df)
            else:
                log.append(f"TAIFEX inst {a}: html response")
        except Exception as e:
            log.append(f"TAIFEX inst {a}: {e}")
        a = b + dt.timedelta(days=1); time.sleep(1.5)
    if frames:
        df = pd.concat(frames).drop_duplicates(subset=["日期", "商品名稱", "身份別"], keep="last"); df.to_csv(f"{RAW}/fut_inst_raw.csv", index=False)
        log.append(f"TAIFEX inst raw: {df.shape}, cols {list(df.columns)[:8]}")

# ---------------------------------------------------------------- TAIFEX daily futures report: 2330 futures, every bucket
def tsmc_futures():
    try:
        rows = json.loads(http("https://openapi.taifex.com.tw/v1/DailyMarketReportFut"))
        keep = [r for r in rows if r.get("Contract") in ("CDF", "QFF")]
        json.dump(keep, open(f"{RAW}/tsmc_futures.json", "w"), ensure_ascii=False)
        hist = load("tsmc_futures_hist")
        df = pd.DataFrame(keep)
        if len(df):
            df = pd.concat([hist, df]) if hist is not None else df
            df = df.drop_duplicates(subset=["Date", "Contract", "ContractMonth(Week)", "TradingSession"], keep="last")
            df.to_csv(f"{RAW}/tsmc_futures_hist.csv", index=False)
        log.append(f"TAIFEX 2330 futures: {len(keep)} rows for {keep[0]['Date'] if keep else '-'}")
    except Exception as e:
        log.append(f"TAIFEX futures report failed: {e}")
    try:
        j = json.loads(http(f"https://www.twse.com.tw/rwd/en/afterTrading/STOCK_DAY?date={TODAY:%Y%m01}&stockNo=2330&response=json"))
        json.dump(j, open(f"{RAW}/twse_2330.json", "w"))
    except Exception as e:
        log.append(f"TWSE 2330 failed: {e}")

# ---------------------------------------------------------------- FRED US yields (no key)
def fred():
    frames = []
    for sid in ["DGS1MO", "DGS3MO", "DGS6MO", "DGS1", "DGS2", "SOFR"]:
        try:
            t = http("https://fred.stlouisfed.org/graph/fredgraph.csv?" + urllib.parse.urlencode({"id": sid, "cosd": START.isoformat()}), tries=1, timeout=25)
            df = pd.read_csv(io.StringIO(t)); frames.append(df.rename(columns={df.columns[0]: "date"}).set_index("date").apply(pd.to_numeric, errors="coerce"))
        except Exception as e:
            log.append(f"FRED {sid} failed: {e}")
            if not frames: break                     # FRED often doesn't answer GitHub runners: go straight to the Treasury fallback
        time.sleep(1)
    if not frames:                                   # fallback: US Treasury daily par yield curve (CSV per year)
        rows = []
        for y in range(START.year, TODAY.year + 1):
            try:
                t = http(f"https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/{y}/all?type=daily_treasury_yield_curve&field_tdr_date_value={y}&page&_format=csv", timeout=60)
                rows.append(pd.read_csv(io.StringIO(t)))
            except Exception as e:
                log.append(f"Treasury {y} failed: {e}")
        if rows:
            t = pd.concat(rows); t["date"] = pd.to_datetime(t["Date"]).dt.strftime("%Y-%m-%d")
            m = {"1 Mo": "DGS1MO", "3 Mo": "DGS3MO", "6 Mo": "DGS6MO", "1 Yr": "DGS1", "2 Yr": "DGS2"}
            frames.append(t.set_index("date")[[c for c in m if c in t.columns]].rename(columns=m))
    if frames:
        df = pd.concat(frames, axis=1).sort_index(); df.to_csv(f"{RAW}/us_rates.csv"); log.append(f"US rates {list(df.columns)} to {df.dropna(how='all').index.max()}")

# ---------------------------------------------------------------- Taiwan FX and rates headlines (Google News RSS), top 5
def news():
    import email.utils, html as H, xml.etree.ElementTree as ET
    qs = ['"Taiwan dollar"', '"NT dollar" OR "New Taiwan dollar"', 'Taiwan central bank interest rate', 'Taiwan bond yields',
          'Taiwan life insurers currency hedging', 'Taiwan forex OR currency intervention', 'Taiwan inflation central bank',
          'Taiwan foreign exchange reserves', 'Taiwan government bond auction', 'Taiwan exporters dollar selling', 'Taiwan rate hike OR rate cut']
    zh_qs = ['新台幣 匯率', '央行 升息 OR 降息 台灣', '公債 殖利率 台灣', '壽險 避險 新台幣', '外匯存底 央行', '台幣 換匯 OR 外資 匯出']
    zh = re.compile(r"新台幣|台幣|匯率|匯市|央行|利率|殖利率|公債|升息|降息|外匯|換匯|避險|通膨|貨幣政策")
    fx = re.compile(r"\b(dollar|currency|currencies|forex|fx|exchange rate|rate|rates|yield|yields|bond|bonds|central bank|cbc|interest|inflation|hedg\w*|swap|appreciat\w*|depreciat\w*|intervention|monetary)\b", re.I)
    tw = re.compile(r"taiwan|nt dollar|\bntd\b|\btwd\b|\bnt\$", re.I)
    junk = re.compile(r"revenue|earnings|sales|profit|tariff deal|chip|semiconductor|stocks? (close|end|open)|\bconvert\b|converter|price (chart|prediction)|"
                      r"\bchart\b|\bfund\b|\(0P0|\btoday\b.*\brate\b|exchange rate today|\bto (usd|twd)\b|calculator|forecast \d{4}|quote", re.I)
    badsrc = re.compile(r"bybit|binance|coinbase|okx|kucoin|yahoo finance|xe\.com|wise|exchange-rates|exchangerates|currency converter|morningstar|investing\.com|tradingview|fx-rate|tipranks", re.I)
    good = re.compile(r"focus taiwan|central news agency|\bcna\b|taipei times|reuters|bloomberg|nikkei|taiwan news|wall street journal|financial times|business times|"
                      r"south china morning post|scmp|commonwealth|the edge|cnbc|barron|marketwatch|ft\.com|economist|digitimes|taiwan today|rti", re.I)
    items, seen, cut = [], set(), dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=7)
    for q, lang in [(q, "en") for q in qs] + [(q, "zh") for q in zh_qs]:
        try:
            loc = {"hl": "en-SG", "gl": "SG", "ceid": "SG:en"} if lang == "en" else {"hl": "zh-TW", "gl": "TW", "ceid": "TW:zh-Hant"}
            x = http("https://news.google.com/rss/search?" + urllib.parse.urlencode({"q": q + " when:7d", **loc}))
            root = ET.fromstring(x)
        except Exception as e:
            log.append(f"news {q}: {e}"); continue
        for it in root.iter("item"):
            title = H.unescape(it.findtext("title") or ""); src = it.findtext("source") or ""
            if src and title.endswith(" - " + src): title = title[: -len(src) - 3]
            try: when = email.utils.parsedate_to_datetime(it.findtext("pubDate"))
            except Exception: continue
            if when < cut or badsrc.search(src): continue
            if lang == "en" and (not tw.search(title) or not fx.search(title) or junk.search(title)): continue
            if lang == "zh" and (not zh.search(title) or re.search(r"營收|獲利|EPS|股價|目標價|基金|換算|走勢圖|即時匯率|牌告", title)): continue
            key = re.sub(r"[^a-z0-9]", "", title.lower())[:60]
            if key in seen: continue
            seen.add(key)
            items.append({"title": title.strip(), "source": src, "url": it.findtext("link"), "at": when.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
                          "lang": lang, "good": int(bool(good.search(src) or re.search(r"中央社|經濟日報|工商時報|鉅亨|聯合|自由時報|中時|財訊|商周|天下", src))),
                          "score": len(set(m.lower() for m in (fx.findall(title) if lang == "en" else zh.findall(title))))})
        time.sleep(1)
    # most recent day first; within a day, recognised news outlets first, then the headline hitting more FX/rates terms
    key = lambda r: (r["at"][:10], r["good"], r["score"], r["at"])
    items.sort(key=key, reverse=True)
    json.dump(items, open(f"{RAW}/news_candidates.json", "w"), ensure_ascii=False, indent=0)
    # English first; Chinese-language Taiwanese outlets fill any of the 5 slots English leaves empty
    en = [r for r in items if r["lang"] == "en"][:5]; pick = en + [r for r in items if r["lang"] == "zh"][: 5 - len(en)]
    pick.sort(key=key, reverse=True)
    top = [{k: v for k, v in r.items() if k not in ("score", "good")} for r in pick]
    if top:
        json.dump({"asof": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "items": top}, open("taiwan/data/news.json", "w"), ensure_ascii=False, separators=(",", ":"))
    log.append(f"news: {len(items)} relevant headlines ({sum(r['lang'] == 'en' for r in items)} English), kept {len(top)}")

for f in (curves, lambda: [yahoo("TWD=X", "usdtwd"), yahoo("^TWII", "taiex"), yahoo("2330.TW", "tsmc")], tsmc_futures, fred, fxref, fini, fut_inst, news):
    t0 = time.time()
    try: f()
    except Exception as e: log.append(f"{getattr(f, '__name__', 'step')} crashed: {e}")
    log.append(f"  [{getattr(f, '__name__', 'yahoo')} took {time.time() - t0:.0f}s]"); print(log[-1], flush=True)
print("\n".join(log)); open(f"{RAW}/fetch_log.txt", "w").write("\n".join(log) + "\n")
