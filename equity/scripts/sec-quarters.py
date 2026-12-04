#!/usr/bin/env python3
"""Quarterly fundamentals from SEC XBRL company facts, for building a stock's spec (specs/<dir>.json).
Writes data/sec/<TICKER>.json: per fiscal quarter (period end) revenue, gross profit, operating income,
diluted EPS, operating cash flow and capex (PP&E + capitalised software). Year-to-date cash flows and
10-K annual figures are differenced into single quarters.
Usage: python3 scripts/sec-quarters.py CRWD:1535527 ZS:1713683"""
import json, os, sys, urllib.request, datetime as dt
UA = os.environ.get("SEC_USER_AGENT") or "stock-dashboard/1.0 (github.com/black-knight-research)"
C = {"rev": ["RevenueFromContractWithCustomerExcludingAssessedTax", "RevenueFromContractWithCustomerIncludingAssessedTax"], "gp": ["GrossProfit"],
     "op": ["OperatingIncomeLoss"], "ni": ["NetIncomeLoss"], "eps": ["EarningsPerShareDiluted"],
     "ocf": ["NetCashProvidedByUsedInOperatingActivities"], "ppe": ["PaymentsToAcquirePropertyPlantAndEquipment"],
     "sw": ["PaymentsToDevelopSoftware", "PaymentsForSoftware"], "sbc": ["ShareBasedCompensation"]}
D = lambda s: dt.date.fromisoformat(s)

def series(facts, names):
    out = {}
    for n in names:
        f = facts.get("us-gaap", {}).get(n)
        if not f: continue
        for unit, rows in f["units"].items():
            for r in rows:
                if "start" not in r or r.get("form") not in ("10-Q", "10-K", "10-Q/A", "10-K/A"): continue
                k = (r["start"], r["end"])
                if k not in out or r["filed"] > out[k][1]: out[k] = (r["val"], r["filed"])
    return {k: v[0] for k, v in out.items()}

def quarterly(s):
    q = {}
    for (a, b), v in s.items():
        if 80 <= (D(b) - D(a)).days <= 100: q[b] = v
    ends = sorted({b for (_, b) in s})
    for (a, b), v in s.items():           # YTD / annual minus the YTD ending one quarter earlier, same start
        if b in q or (D(b) - D(a)).days < 150: continue
        prev = [e for (aa, e) in s if aa == a and 60 <= (D(b) - D(e)).days <= 100]
        if prev: q[b] = v - s[(a, max(prev))]
    return q

def eps_q(s):
    q = {b: v for (a, b), v in s.items() if 80 <= (D(b) - D(a)).days <= 100}
    for (a, b), v in s.items():           # Q4 EPS ~ FY minus the three reported quarters
        if b in q or (D(b) - D(a)).days < 340: continue
        three = [v2 for e, v2 in q.items() if D(a) < D(e) < D(b)]
        if len(three) == 3: q[b] = round(v - sum(three), 2)
    return q

for arg in sys.argv[1:]:
    t, cik = arg.split(":")
    req = urllib.request.Request(f"https://data.sec.gov/api/xbrl/companyfacts/CIK{int(cik):010d}.json", headers={"User-Agent": UA, "Accept-Encoding": "identity", "Host": "data.sec.gov"})
    facts = json.load(urllib.request.urlopen(req, timeout=60))["facts"]
    import re
    keep = {ns: {n: v for n, v in facts.get(ns, {}).items() if re.search(r"Revenue|GrossProfit|OperatingIncome|NetIncomeLoss|EarningsPerShare|NetCashProvidedBy|PaymentsToAcquireProperty|Software|ShareBasedCompensation", n)} for ns in facts}
    os.makedirs("data/sec", exist_ok=True)
    json.dump(keep, open(f"data/sec/{t}-raw.json", "w"))
    print(t, {ns: len(v) for ns, v in facts.items()}, sorted(keep.get("us-gaap", {}))[:40])
    cols = {k: (eps_q if k == "eps" else quarterly)(series(facts, v)) for k, v in C.items()}
    ends = sorted(set(cols["rev"]))[-24:]
    rows = [{"end": e, **{k: cols[k].get(e) for k in C}} for e in ends]
    os.makedirs("data/sec", exist_ok=True)
    json.dump({"ticker": t, "cik": cik, "rows": rows}, open(f"data/sec/{t}.json", "w"), indent=1)
    print(t, len(rows), rows[-1] if rows else None)
