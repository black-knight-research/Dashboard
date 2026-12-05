"""Turn nfp/results.json, nfp/backtest.csv and nfp/data into the JSON the Payrolls section reads (payrolls/data)."""
import json, os, datetime as dt
import numpy as np, pandas as pd
OUT = "payrolls/data"; os.makedirs(OUT, exist_ok=True)
res = json.load(open("nfp/results.json"))
R = pd.read_csv("nfp/backtest.csv", index_col=0)
num = lambda v, d=1: None if v is None or not np.isfinite(v) else round(float(v), d)

json.dump([{"month": m, "release": r["release"], "actual": num(r["actual"]), "revised": num(r["revised"]),
            "v1": num(r["v1"]), "v2": num(r["v2"]), "v3": num(r["v3"])} for m, r in R.iterrows()], open(f"{OUT}/backtest.json", "w"))

# standalone revisions table: every estimate of each month, newest first
json.dump([{"month": r["month"], "release": r["release"], "first": num(r["first"], 0), "second": num(r["second"], 0), "third": num(r["third"], 0),
            "latest": num(r["latest"], 0), "net_rev": num(r["net_rev_in_report"], 0), "net_rev_months": r["net_rev_months"], "v3": num(r["v3"], 0)}
           for r in reversed(res.get("revisions", []))], open(f"{OUT}/revisions.json", "w"))

LAB = {"v1": "v1 Naive (3-month average as known then)", "v2": "v2 One regression on all drivers", "v3": "v3 Fine-tuned ensemble"}
json.dump([{"version": v, "label": LAB[v], **s} for v, s in res["summary"].items()], open(f"{OUT}/accuracy.json", "w"))

CL = {"trend": "Trend only (6- and 12-month average)", "momentum": "Naive: 3-month average",
      "claims_adp_flows": "Trend + claims, ADP, JOLTS", "adp_flows": "Trend + ADP, JOLTS",
      "claims_states_flows": "Trend + claims, 51 states, JOLTS", "adp_states_flows": "Trend + ADP, 51 states, JOLTS",
      "claims_adp": "Trend + claims, ADP", "states51": "Trend + 51-state claims and breadth",
      "hiring": "Trend + hiring (postings, re-employment, JOLTS hires)", "revision": "Trend + revision drift"}
now = R.iloc[-1]
json.dump([{"key": k, "label": CL.get(k, k), "weight": (res["now_weights"] or {}).get(k), "now": num(now.get(f"c_{k}")),
            "mae": res["candidate_mae"].get(k)} for k in sorted(CL, key=lambda x: -((res["now_weights"] or {}).get(x) or 0)) if f"c_{k}" in R.columns], open(f"{OUT}/weights.json", "w"))

# ------------------------------------------------------------------ 51-state snapshot
NAMES = {"AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CA": "California", "CO": "Colorado", "CT": "Connecticut", "DE": "Delaware",
  "DC": "District of Columbia", "FL": "Florida", "GA": "Georgia", "HI": "Hawaii", "ID": "Idaho", "IL": "Illinois", "IN": "Indiana", "IA": "Iowa", "KS": "Kansas",
  "KY": "Kentucky", "LA": "Louisiana", "ME": "Maine", "MD": "Maryland", "MA": "Massachusetts", "MI": "Michigan", "MN": "Minnesota", "MS": "Mississippi", "MO": "Missouri",
  "MT": "Montana", "NE": "Nebraska", "NV": "Nevada", "NH": "New Hampshire", "NJ": "New Jersey", "NM": "New Mexico", "NY": "New York", "NC": "North Carolina",
  "ND": "North Dakota", "OH": "Ohio", "OK": "Oklahoma", "OR": "Oregon", "PA": "Pennsylvania", "RI": "Rhode Island", "SC": "South Carolina", "SD": "South Dakota",
  "TN": "Tennessee", "TX": "Texas", "UT": "Utah", "VT": "Vermont", "VA": "Virginia", "WA": "Washington", "WV": "West Virginia", "WI": "Wisconsin", "WY": "Wyoming"}
rd = lambda f: pd.read_csv(f"nfp/data/{f}", index_col=0, parse_dates=True)
IC, CC, SP = rd("state_iclaims.csv"), rd("state_cclaims.csv"), rd("state_payrolls.csv").dropna(how="all")
def yoy(F, col):
    s = F[col].dropna()
    if len(s) < 60: return None, None
    wk = s.index[-1]; ly = s.index[np.argmin(np.abs((s.index - (wk - pd.Timedelta(days=364))).days))]
    return (None if s[ly] <= 0 else round((s[wk] / s[ly] - 1) * 100, 1)), wk
rows, tot = [], SP.iloc[-1].sum()
for st, name in NAMES.items():
    c, wk = yoy(IC, f"{st}ICLAIMS"); cc, _ = yoy(CC, f"{st}CCLAIMS"); p = SP[f"{st}NA"]
    rows.append({"st": st, "name": name, "claims_yoy": c, "cclaims_yoy": cc, "pay1": num(p.iloc[-1] - p.iloc[-2]),
                 "pay3_pct": num((p.iloc[-1] / p.iloc[-4] - 1) * 100, 2), "weight": round(float(p.iloc[-1] / tot), 4)})
improving = sum(r["weight"] for r in rows if r["claims_yoy"] is not None and r["claims_yoy"] < 0) * 100
adding = sum(r["weight"] for r in rows if r["pay3_pct"] is not None and r["pay3_pct"] > 0) * 100
wk = IC.dropna(how="all").index[-1]
json.dump({"rows": rows, "claims_week": wk.strftime("%Y-%m-%d"), "pay_month": SP.index[-1].strftime("%Y-%m"),
           "improving": round(improving, 1), "adding": round(adding, 1)}, open(f"{OUT}/states.json", "w"))

# ------------------------------------------------------------------ meta: nowcast, drivers, data dates
LABELS = {"rt1": "Last month's payrolls (as known)", "rt3": "3-month payroll trend", "rt6": "6-month payroll trend", "rt12": "12-month payroll trend",
          "ic_chg": "Initial claims, survey week vs prior", "ic_z": "Initial claims vs past year", "cc_chg": "Continuing claims, survey week",
          "st_claims_yoy": "State claims vs a year ago (51)", "st_claims_improving": "Share of states with fewer claims", "st_cclaims_yoy": "State continuing claims",
          "st_breadth1": "States adding jobs, last month", "st_breadth3": "States adding jobs, 3 months", "st_sum3": "Sum of state job gains",
          "adp": "ADP private payrolls", "jolts_hires": "JOLTS hires vs trend", "jolts_layoffs": "JOLTS layoffs vs trend", "jolts_quits": "JOLTS quits vs trend",
          "indeed_chg": "Indeed job postings, 1 month", "temp3": "Temp-help hiring", "fed3": "Federal government jobs", "five_week": "5 weeks between surveys",
          "st_sum3_dev": "Sum of state job gains vs trend", "indeed_3m": "Job postings, 3 months", "indeed_breadth": "Occupations with rising postings",
          "indeed_front": "Frontline postings (retail, driving, service)", "adp_small_dev": "ADP small-business hiring vs trend", "cc_z": "Continuing claims vs past year",
          "rev_drift": "Revisions to recent prints", "adp_dev": "ADP vs payroll trend", "rt1_dev": "Last month vs trend"}
UNITS = {"rt1": "k", "rt3": "k", "rt6": "k", "rt12": "k", "ic_chg": "% (log)", "ic_z": "s.d.", "cc_chg": "% (log)", "st_claims_yoy": "% (log)",
         "st_claims_improving": "% of payrolls", "st_cclaims_yoy": "% (log)", "st_breadth1": "% of payrolls", "st_breadth3": "% of payrolls", "st_sum3": "k/month",
         "adp": "k", "jolts_hires": "% vs trend", "jolts_layoffs": "% vs trend", "jolts_quits": "% vs trend", "indeed_chg": "% (log)", "temp3": "k/month",
         "fed3": "k/month", "five_week": "(1 = yes)", "st_sum3_dev": "k/month", "adp_dev": "k", "rt1_dev": "k"}
nat = pd.read_csv("nfp/data/national.csv", index_col=0, parse_dates=True)
lastd = lambda c: nat[c].dropna().index[-1].strftime("%Y-%m-%d") if c in nat else None
day = lambda s: pd.Timestamp(s).strftime("%-d %b %Y") if s else "n/a"
lastm = lambda c: pd.Timestamp(lastd(c)).strftime("%B %Y") if lastd(c) else "n/a"
meta = {"updated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "now_month": res["now"], "now_release": res["now_release"],
        "now_v3": num(now["v3"]), "now_v1": num(now["v1"]), "now_v2": num(now["v2"]), "partial": not res["ic_ref_known"],
        "contrib": {k: round(v, 1) for k, v in res["contrib"].items()}, "features": res["features_now"], "cutoff": res.get("cutoff"),
        "labels": LABELS, "units": UNITS, "band": res["band"], "dm": res["dm"], "rev_next": res.get("rev_next"), "revision_mae": res["revision_mae"], "validation_mae": res["validation_mae"],
        "asof_html": (f"<b>Data as of:</b> jobless claims to the week of {day(lastd('ICSA'))} (51 states to {day(wk.strftime('%Y-%m-%d'))}); "
                      f"ADP to {lastm('ADPMNUSNERSA')}; JOLTS to {lastm('JTSHIL')}; Indeed postings to {day(lastd('IHLIDXUS'))}; "
                      f"state payrolls to {SP.index[-1].strftime('%B %Y')}; payroll vintages from ALFRED to the {day(R['release'].iloc[-2])} release. "
                      f"Model last run {dt.datetime.now(dt.timezone.utc).strftime('%-d %b %Y')}.")}
json.dump(meta, open(f"{OUT}/meta.json", "w"), indent=1)
print(json.dumps({k: meta[k] for k in ["now_month", "now_v3", "now_v1", "now_v2", "partial"]}), "\n", meta["asof_html"])
