"""Taiwan tab intraday job (taiwan-live.yml, every 15 minutes). Standard library only.

  TAIFEX evaluation curves for TWD IRS published today (pre-open, intraday, ad hoc, end of day), each stamped with the
  time this job first saw it, plus the times TAIFEX has published its intraday curve on recent days
  USD/TWD quote snapshot (CNBC, TradingView fallback); the page also polls CNBC live from the browser
  Taiwan rates and FX headlines (Google News, English and Chinese), newest first

Writes taiwan/data/live.json and taiwan/data/news.json."""
import email.utils, html as H, json, os, re, time, urllib.parse, urllib.request, datetime as dt
import xml.etree.ElementTree as ET

OUT = "taiwan/data"
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36"}
TPE = dt.timezone(dt.timedelta(hours=8))
NOW = dt.datetime.now(dt.timezone.utc)
T = NOW.astimezone(TPE)
iso = lambda d: d.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
log = []

def http(url, data=None, headers=None, timeout=30, tries=2):
    err = None
    for i in range(tries):
        try:
            body = (data if isinstance(data, bytes) else urllib.parse.urlencode(data).encode()) if data else None
            return urllib.request.urlopen(urllib.request.Request(url, data=body, headers={**UA, **(headers or {})}), timeout=timeout).read().decode("utf-8", "replace")
        except Exception as e:
            err = e; time.sleep(2 * (i + 1))
    raise err

def load(name, default):
    try: return json.load(open(f"{OUT}/{name}"))
    except Exception: return default

# ---------------------------------------------------------------- TAIFEX same-day TWD IRS curves
KINDS = {"B": "Pre-open", "I": "Intraday", "A": "Ad hoc", "4": "Ad hoc", "5": "Ad hoc", "E": "End of day"}

def taifex(kind, day):
    h = http("https://www.taifex.com.tw/enl/eng5/ccpEvalYieldCurve", {"contract": "1101", "mkt_type": kind, "queryStartDate": day, "queryEndDate": day})
    j = h.find("<table", h.find('id="uForm"'))
    rows = [[re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", c)).strip() for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", r, re.S | re.I)]
            for r in re.findall(r"<tr[^>]*>(.*?)</tr>", h[j:], re.S | re.I)]
    head = next((c for c in rows if c and c[0] == "Tenor"), None)
    data = [c for c in rows if c and re.fullmatch(r"\d{8}", c[0]) and head and len(c) == len(head)]
    if not data: return None
    vals = [float(x) if re.fullmatch(r"-?\d+(\.\d+)?", x) else None for x in data[-1][1:]]
    return {"tenors": head[1:], "v": vals}

def irs(prev):
    key, day = T.strftime("%Y-%m-%d"), T.strftime("%Y/%m/%d")
    L = prev.get("irs") if (prev.get("irs") or {}).get("date") == key else {"date": key, "snaps": []}
    seen_hist = prev.get("published") or {}            # first-seen Taipei times of past intraday and end-of-day curves
    if T.weekday() >= 5 or not (7 <= T.hour < 21):
        return L, seen_hist
    have = {s["type"] for s in L["snaps"]}
    want = []
    if "B" not in have: want.append("B")
    if "E" not in have:
        want.append("I")                                 # re-read until the close: TAIFEX may update the intraday curve
        if T.minute < 15: want += [k for k in ("A", "4", "5") if k not in have]   # ad hoc curves are rare: check hourly
        if T.hour >= 14: want.append("E")
    absent = L.setdefault("absent", {})                 # last check today that found no curve of that kind
    for k in want:
        try:
            c = taifex(k, day)
        except Exception as e:
            log.append(f"TAIFEX {k}: {e}"); continue
        time.sleep(1)
        if not c:
            absent[k] = iso(NOW); continue
        last = next((s for s in reversed(L["snaps"]) if s["type"] == k), None)
        if last and last["v"] == c["v"]: continue
        # the publish time is known to within one check only if an earlier check today found nothing (or the older version)
        exact = bool(last) or k in absent
        L["snaps"].append({"type": k, "label": KINDS[k] + (" (revised)" if last else ""), "seen": iso(NOW), "exact": exact, "tenors": c["tenors"], "v": c["v"]})
        log.append(f"TAIFEX {k}: new curve, 5Y {c['v'][c['tenors'].index('5Y')] if '5Y' in c['tenors'] else '?'}")
        if k in ("I", "E") and not last and exact:
            h = seen_hist.setdefault(k, [])
            h.append({"date": key, "at": T.strftime("%H:%M")}); seen_hist[k] = h[-20:]
    return L, seen_hist

# ---------------------------------------------------------------- USD/TWD snapshot
def usdtwd(prev):
    num = lambda x: (lambda v: v if v == v else None)(float(re.sub(r"[^0-9.\-]", "", str(x)) or "nan"))
    q = None
    try:
        j = json.loads(http("https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=TWD%3D&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&events=1"))
        x = (j.get("FormattedQuoteResult") or {}).get("FormattedQuote", [{}])[0]
        t = re.sub(r"([+-]\d{2})(\d{2})$", r"\1:\2", x.get("last_time") or "")
        if num(x.get("last")) is not None:
            q = {"px": num(x["last"]), "prev": num(x.get("previous_day_closing")), "time": iso(dt.datetime.fromisoformat(t)) if t else None, "src": "CNBC"}
    except Exception as e:
        log.append(f"CNBC TWD=: {e}")
    try:
        j = json.loads(http("https://scanner.tradingview.com/global/scan", json.dumps({"symbols": {"tickers": ["FX_IDC:USDTWD"]}, "columns": ["close", "change_abs", "update_time"]}).encode(),
                            {"Content-Type": "application/json", "Origin": "https://www.tradingview.com"}))
        d = (j.get("data") or [{}])[0].get("d")
        if d and d[0] is not None:
            t = dt.datetime.fromtimestamp(d[2], dt.timezone.utc) if d[2] else None
            if t and (t.weekday() == 5 or (t.weekday() == 6 and t.hour < 20)): t = None   # weekend re-stamp, not a trade
            tv = {"px": d[0], "prev": round(d[0] - d[1], 6) if d[1] is not None else None, "time": iso(t) if t else None, "src": "TradingView"}
            if not q or (tv["time"] and (not q["time"] or tv["time"] > q["time"])): q = tv
    except Exception as e:
        log.append(f"TradingView USDTWD: {e}")
    return q or prev.get("fx")

# ---------------------------------------------------------------- Taiwan rates and FX headlines, newest first
EN_Q = ['"Taiwan dollar"', '"NT dollar" OR "New Taiwan dollar"', 'Taiwan central bank interest rate', 'Taiwan bond yields', 'Taiwan swap rates OR IRS',
        'Taiwan life insurers currency hedging', 'Taiwan forex OR currency intervention', 'Taiwan inflation central bank', 'Taiwan foreign exchange reserves',
        'Taiwan exporters dollar selling', 'Taiwan rate hike OR rate cut']
ZH_Q = ['國內匯市 新台幣', '新台幣 開盤 OR 收盤', '新台幣 匯率', '台灣利率市場', '利率交換 IRS 台幣', '公債 殖利率 台灣', '央行 升息 OR 降息 台灣',
        '壽險 避險 新台幣', '外匯存底 央行', '台幣 換匯 OR 外資 匯出', '拆款利率 OR 短票利率']
ZH = re.compile(r"新台幣|台幣|匯率|匯市|央行|利率|殖利率|公債|升息|降息|外匯|換匯|避險|通膨|貨幣政策|IRS|拆款|短票")
ZH_TW = re.compile(r"新台幣|台幣|國內匯市|國內金融|央行|公債|IRS|利率交換|拆款|短票|壽險|外匯存底|台灣|臺灣")   # a Taiwan anchor, so US-only rates stories stay out
ZH_FOREIGN = re.compile(r"日央行|日銀|日本央行|聯準會|美聯儲|Fed|歐洲央行|歐央行|英國央行|英央行|澳洲央行|澳洲聯準會|紐西蘭央行|韓國央行|韓央行|人行|人民銀行|美債|日債")
ZH_HOME = re.compile(r"新台幣|台幣|台灣|臺灣|國內|楊金龍|台股|(?<![日洲國蘭民])央行")   # bare 央行 in Taiwanese media is the CBC
FXW = re.compile(r"\b(dollar|currency|currencies|forex|fx|exchange rate|rate|rates|yield|yields|bond|bonds|swap|swaps|central bank|cbc|interest|inflation|hedg\w*|appreciat\w*|depreciat\w*|intervention|monetary)\b", re.I)
TW = re.compile(r"taiwan|nt dollar|\bntd\b|\btwd\b|\bnt\$", re.I)
JUNK_EN = re.compile(r"revenue|earnings|sales|profit|tariff deal|chip|semiconductor|stocks? (close|end|open)|\bconvert\b|converter|price (chart|prediction)|"
                     r"\bchart\b|\bfund\b|\(0P0|exchange rate today|\bto (usd|twd)\b|calculator|forecast \d{4}|quote|"
                     r"(million|billion) (new )?taiwan dollar|\bnt\$\s?\d|\bstake\b|acquir\w*|merger|subsidiar\w*|\bipo\b|\bshares?\b|dividend|gold price|\bprice in\b|\blive\b.*\bprice", re.I)
JUNK_ZH = re.compile(r"營收|獲利|EPS|股價|目標價|基金|換算|走勢圖|即時匯率|牌告|公告|面額|ADR|每股|折合|ETF|配息|除息|零股|\d{4,5}[A-Z]?B\b|房貸|信用卡|旅遊|機票")
BADSRC = re.compile(r"bybit|binance|coinbase|okx|kucoin|yahoo finance|xe\.com|wise|exchange-rates|exchangerates|currency converter|morningstar|investing\.com|tradingview|fx-rate|tipranks|goldbroker|bullionvault", re.I)
TICK = re.compile(r"國內匯市[》：:]\s*(新台幣)?\s*(\d{1,2}:\d{2}|開盤|午盤|收盤)")      # Fubon's quarter-hourly onshore TWD prints

def news(prev_news):
    items, seen, cut = [], set(), NOW - dt.timedelta(days=7)
    for q, lang in [(q, "en") for q in EN_Q] + [(q, "zh") for q in ZH_Q]:
        loc = {"hl": "en-SG", "gl": "SG", "ceid": "SG:en"} if lang == "en" else {"hl": "zh-TW", "gl": "TW", "ceid": "TW:zh-Hant"}
        try:
            root = ET.fromstring(http("https://news.google.com/rss/search?" + urllib.parse.urlencode({"q": q + " when:3d", **loc}), timeout=20))
        except Exception as e:
            log.append(f"news {q}: {e}"); continue
        for it in root.iter("item"):
            title = H.unescape(it.findtext("title") or ""); src = it.findtext("source") or ""
            if src and title.endswith(" - " + src): title = title[: -len(src) - 3]
            try: when = email.utils.parsedate_to_datetime(it.findtext("pubDate"))
            except Exception: continue
            if when < cut or when > NOW + dt.timedelta(minutes=10) or BADSRC.search(src): continue
            if lang == "en" and (not TW.search(title) or not FXW.search(title) or JUNK_EN.search(title)): continue
            if lang == "zh" and (not ZH.search(title) or not ZH_TW.search(title) or JUNK_ZH.search(title) or (ZH_FOREIGN.search(title) and not ZH_HOME.search(title))): continue
            k = re.sub(r"[^0-9a-z一-鿿]", "", title.lower())[:40]
            if k in seen: continue
            seen.add(k)
            items.append({"title": title.strip(), "source": src, "url": it.findtext("link"), "at": iso(when), "lang": lang})
        time.sleep(0.6)
    items.sort(key=lambda r: r["at"], reverse=True)
    # one line for Fubon's quarter-hourly TWD prints: keep only the newest
    out, tick = [], False
    for r in items:
        if TICK.search(r["title"]):
            if tick: continue
            tick = True; r["tick"] = 1
        out.append(r)
    # newest 8, keeping at least 3 English headlines when there are any from the past 3 days
    pick = out[:8]
    en_recent = [r for r in out if r["lang"] == "en" and r["at"] >= iso(NOW - dt.timedelta(days=3))]
    need = [r for r in en_recent if r not in pick][: max(0, min(3, len(en_recent)) - sum(r["lang"] == "en" for r in pick))]
    for r in need:
        drop = next((x for x in reversed(pick) if x["lang"] == "zh" and not x.get("tick")), None)
        if drop: pick.remove(drop); pick.append(r)
    pick.sort(key=lambda r: r["at"], reverse=True)
    log.append(f"news: {len(items)} relevant headlines in the past week ({sum(r['lang'] == 'en' for r in items)} English); showing {len(pick)}, newest {pick[0]['at'] if pick else '-'}")
    return {"asof": iso(NOW), "checked": iso(NOW), "items": pick} if pick else {**prev_news, "checked": iso(NOW)}

if __name__ == "__main__":
    prev = load("live.json", {})
    L, pub = irs(prev)
    fx = usdtwd(prev)
    N = news(load("news.json", {}))
    json.dump({"updated": iso(NOW), "irs": L, "published": pub, "fx": fx}, open(f"{OUT}/live.json", "w"), separators=(",", ":"))
    if N.get("items"): json.dump(N, open(f"{OUT}/news.json", "w"), ensure_ascii=False, separators=(",", ":"))
    log.append(f"irs {L['date']}: {[s['type'] + '@' + s['seen'][11:16] for s in L['snaps']]}; usdtwd {fx and fx.get('px')} {fx and fx.get('time')}")
    print("\n".join(log))
