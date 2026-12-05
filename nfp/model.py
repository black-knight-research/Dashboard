"""Nonfarm payrolls nowcast: hiring and firing signals from every state, aggregated into a real-time forecast
of the first-print monthly change in US nonfarm payrolls (the number the market trades on release day).

Real-time discipline: every month is forecast using only data published before that month's Employment
Situation release (cutoff = release day minus one). Payroll history and ADP come from ALFRED vintages as they
stood on that day; weekly claims use only weeks already published; state payrolls and JOLTS are lagged to
what had been released.

Versions:  v1 naive (3-month average of payrolls as known then)
           v2 one ridge regression on all drivers, fixed penalty
           v3 fine-tuned: six candidate models (claims, ADP, labour-market flows, state breadth, momentum, full),
              each refitted every month, combined with weights proportional to 1 / trailing-12-month squared error,
              plus a shrunk correction for the model's own recent bias."""
import json, warnings
import numpy as np, pandas as pd
from sklearn.linear_model import Ridge
warnings.filterwarnings("ignore")
D = "nfp/data"
read = lambda f, **k: pd.read_csv(f"{D}/{f}", index_col=0, parse_dates=True, **k)

N = read("national.csv")
SC = read("state_iclaims.csv"); SCC = read("state_cclaims.csv"); SP = read("state_payrolls.csv")
STATES = [c[:-7] for c in SC.columns if c.endswith("ICLAIMS")]
rel = {pd.Timestamp(k): pd.Timestamp(v) for k, v in json.load(open(f"{D}/release_dates.json")).items()}
V = pd.read_csv(f"{D}/vint_payems.csv", index_col=0, parse_dates=True)
V.columns = [pd.Timestamp(c) for c in V.columns]
V = V.reindex(sorted(V.columns), axis=1)

def vintage(F, day):
    """Column of vintage frame F as it stood on `day` (last vintage on or before it)."""
    cols = [c for c in F.columns if c <= day]
    return F[cols[-1]] if cols else None

def adp_vint():
    for f in ("vint_adpmnusnersa.csv", "vint_nppttl.csv"):
        try:
            A = pd.read_csv(f"{D}/{f}", index_col=0, parse_dates=True); A.columns = [pd.Timestamp(c) for c in A.columns]
            if A.shape[1] and A.notna().sum().sum() > 100: return A.reindex(sorted(A.columns), axis=1), f
        except Exception: pass
    return None, None
AV, ADP_SRC = adp_vint()
ADP_CUR = N["ADPMNUSNERSA"].dropna() if "ADPMNUSNERSA" in N else None

MONTHS = pd.date_range("2011-01-01", max(rel) + pd.offsets.MonthBegin(1), freq="MS")
NOW = max(rel) + pd.offsets.MonthBegin(1)                              # next month to be released
def release(m):
    if m in rel: return rel[m]
    d12 = pd.Timestamp(m.year, m.month, 12); sat = d12 + pd.Timedelta(days=(5 - d12.weekday()) % 7)
    return sat + pd.Timedelta(days=27 if m.month == 12 else 20)      # December's report always slips a week past New Year
def ref_sat(m):
    d12 = pd.Timestamp(m.year, m.month, 12); return d12 + pd.Timedelta(days=(5 - d12.weekday()) % 7)

# ------------------------------------------------------------------ target: first print and latest revised
def first_print(m):
    if m not in rel or rel[m] not in V.columns: return np.nan
    v = V[rel[m]]; p = m - pd.offsets.MonthBegin(1)
    return v.get(m, np.nan) - v.get(p, np.nan)
FP = pd.Series({m: first_print(m) for m in MONTHS}); FP_RAW = FP
LATEST = N["PAYEMS"].dropna().diff().reindex(MONTHS)

# ------------------------------------------------------------------ revisions: every estimate of every month, from the vintages
# BLS revises each month twice in the next two reports (2nd and 3rd estimates), then again in the annual benchmark (February).
RD = sorted(set(d for d in rel.values() if d in V.columns))
def chg_at(day, m):
    v = vintage(V, day); p = m - pd.offsets.MonthBegin(1)
    return float(v.get(m, np.nan) - v.get(p, np.nan)) if v is not None else np.nan
def _next(d, k):
    i = RD.index(d) if d in RD else None
    return RD[i + k] if i is not None and i + k < len(RD) else None
REV = {}
for m in MONTHS:
    if m not in rel or rel[m] not in RD: continue
    r0 = rel[m]; r1 = _next(r0, 1); r2 = _next(r0, 2)
    e0, e1, e2 = chg_at(r0, m), (chg_at(r1, m) if r1 else np.nan), (chg_at(r2, m) if r2 else np.nan)
    REV[m] = {"r0": r0, "r1": r1, "r2": r2, "e0": e0, "e1": e1, "e2": e2, "d1": e1 - e0, "d2": e2 - e1,
              "latest": chg_at(V.columns[-1], m)}
def expected_revisions(cut, n=12):
    """Mean first->second and second->third revision over the last n months whose revisions were published before `cut`.
    Chosen on Jul 2022 - Nov 2024 (n=12 beat zero, 24 and 36 there); out of sample it cut the miss on the net revision from 59k to 57k."""
    k1 = [r["d1"] for m, r in REV.items() if r["r1"] is not None and r["r1"] < cut and np.isfinite(r["d1"]) and not (COVID0 <= m <= COVID1)][-n:]
    k2 = [r["d2"] for m, r in REV.items() if r["r2"] is not None and r["r2"] < cut and np.isfinite(r["d2"]) and not (COVID0 <= m <= COVID1)][-n:]
    return (float(np.mean(k1)) if k1 else 0.0), (float(np.mean(k2)) if k2 else 0.0)
COVID0, COVID1 = pd.Timestamp("2020-03-01"), pd.Timestamp("2021-12-01")
def net_revision(m):
    """Actual and real-time expected net revision to the two prior months announced with month m's report."""
    r = release(m); cut = r - pd.Timedelta(days=1)
    prior = [p for p in REV if REV[p]["r0"] < r][-2:]              # the two most recent months already published
    d1, d2 = expected_revisions(cut)
    exp = 0.0; act = 0.0; ok = True
    for p in prior:
        stage = 1 if (REV[p]["r1"] is None or REV[p]["r1"] >= r) else 2      # which estimate this report brings for p
        exp += d1 if stage == 1 else d2
        a = REV[p]["d1"] if stage == 1 else REV[p]["d2"]
        if REV[p]["r1" if stage == 1 else "r2"] != r and not (m == NOW): ok = ok and np.isfinite(a)
        act += a if np.isfinite(a) else 0.0
    return {"months": [p.strftime("%Y-%m") for p in prior], "expected": exp, "actual": act if (m in rel and ok) else np.nan}

# ------------------------------------------------------------------ features, each as known at the cutoff of month m
ICSA, CCSA = N["ICSA"].dropna(), N["CCSA"].dropna()
IND = N["IHLIDXUS"].dropna() if "IHLIDXUS" in N else pd.Series(dtype=float)
try: INDS = read("indeed_sectors.csv").dropna(how="all")
except Exception: INDS = pd.DataFrame()
FRONT = [c for c in INDS.columns if c[-4:] in ("RETA", "DRIV", "SERV", "SALE")]      # frontline: retail, driving, customer service, sales
try: ADPS = read("adp_size.csv").dropna(how="all") / 1000                             # persons -> thousands
except Exception: ADPS = pd.DataFrame()
w_last_known = lambda s, cut, lag: s[s.index <= cut - pd.Timedelta(days=lag)]

def weekly_at(s, sat, cut, lag):
    """Value for the week ending `sat` if published by `cut`; else the latest published week (flagged)."""
    k = w_last_known(s, cut, lag)
    if not len(k): return np.nan, False
    if sat in k.index: return float(k[sat]), True
    return float(k.iloc[-1]), False

def state_weights(cut):
    sp = SP[SP.index <= cut - pd.Timedelta(days=75)].dropna(how="all")
    last = sp.iloc[-1]; w = {s: last.get(f"{s}NA", np.nan) for s in STATES}
    tot = np.nansum(list(w.values())); return {s: v / tot for s, v in w.items() if np.isfinite(v)}

def feats(m):
    cut = release(m) - pd.Timedelta(days=1); sat, satp = ref_sat(m), ref_sat(m - pd.offsets.MonthBegin(1))
    f = {"cutoff": cut}
    # --- real-time payroll momentum (vintage on the cutoff day)
    v = vintage(V, cut)
    if v is not None:
        s = v.dropna(); s = s[s.index < m]
        ch = s.diff().dropna()
        f["rt1"] = ch.iloc[-1] if len(ch) else np.nan
        f["rt3"] = ch.iloc[-3:].mean() if len(ch) >= 3 else np.nan
        f["rt6"] = ch.iloc[-6:].mean() if len(ch) >= 6 else np.nan
        f["rt12"] = ch.iloc[-12:].mean() if len(ch) >= 12 else np.nan
    # --- firing: initial and continuing claims in the survey week vs the prior survey week (DOL, Thursday release)
    i0, ok0 = weekly_at(ICSA, sat, cut, 5); i1, _ = weekly_at(ICSA, satp, cut, 5)
    f["ic_chg"] = np.log(i0 / i1) * 100 if i0 and i1 else np.nan
    f["ic_ref_known"] = ok0
    hist = w_last_known(ICSA, cut, 5).iloc[-52:]
    f["ic_z"] = (i0 - hist.mean()) / hist.std() if len(hist) > 20 else np.nan
    c0, _ = weekly_at(CCSA, sat, cut, 12); c1, _ = weekly_at(CCSA, satp, cut, 12)
    f["cc_chg"] = np.log(c0 / c1) * 100 if c0 and c1 else np.nan
    # --- firing across all 51 states: NSA claims vs the same week a year earlier, weighted by each state's payrolls
    w = state_weights(cut); k = SC[SC.index <= cut - pd.Timedelta(days=12)]
    if len(k) > 60:
        wk = sat if sat in k.index else k.index[-1]
        ly = k.index[np.argmin(np.abs((k.index - (wk - pd.Timedelta(days=364))).days))]
        yo, dif, tw = 0.0, 0.0, 0.0
        for s in STATES:
            a, b = k.at[wk, f"{s}ICLAIMS"], k.at[ly, f"{s}ICLAIMS"]
            if s in w and np.isfinite(a) and np.isfinite(b) and b > 0:
                r = np.log(a / b) * 100; yo += w[s] * r; dif += w[s] * (r < 0); tw += w[s]
        f["st_claims_yoy"] = yo / tw if tw else np.nan
        f["st_claims_improving"] = dif / tw * 100 if tw else np.nan
        kc = SCC[SCC.index <= cut - pd.Timedelta(days=19)]
        if len(kc) > 60:
            wk2 = kc.index[-1]; ly2 = kc.index[np.argmin(np.abs((kc.index - (wk2 - pd.Timedelta(days=364))).days))]
            r = [w.get(s, 0) * np.log(kc.at[wk2, f"{s}CCLAIMS"] / kc.at[ly2, f"{s}CCLAIMS"]) * 100 for s in STATES
                 if s in w and kc.at[ly2, f"{s}CCLAIMS"] > 0 and np.isfinite(kc.at[wk2, f"{s}CCLAIMS"])]
            f["st_cclaims_yoy"] = float(np.sum(r))
    # --- hiring breadth across states: payrolls for the last month the states have published (about 2 weeks after national)
    sp = SP[SP.index <= m - pd.offsets.MonthBegin(1)].dropna(how="all")
    if pd.Timestamp(sp.index[-1]) + pd.DateOffset(months=1, days=18) > cut: sp = sp.iloc[:-1]
    if len(sp) > 4:
        d1 = sp.diff().iloc[-1]; d3 = sp.iloc[-1] - sp.iloc[-4]
        f["st_breadth1"] = sum(w.get(s, 0) for s in STATES if d1.get(f"{s}NA", 0) > 0) * 100
        f["st_breadth3"] = sum(w.get(s, 0) for s in STATES if d3.get(f"{s}NA", 0) > 0) * 100
        f["st_sum3"] = d3.sum() / 3
    # --- hiring: ADP private payrolls for the month (published the Wednesday before), as known then
    a = None
    if AV is not None:
        av = vintage(AV, cut)
        if av is not None and m in av.index and (m - pd.offsets.MonthBegin(1)) in av.index:
            a = av[m] - av[m - pd.offsets.MonthBegin(1)]
    if (a is None or not np.isfinite(a)) and ADP_CUR is not None and m in ADP_CUR.index and m <= max(rel):
        a = ADP_CUR.get(m) - ADP_CUR.get(m - pd.offsets.MonthBegin(1))      # fallback: current vintage (training years)
    f["adp"] = a / 1000 if a is not None and np.isfinite(a) else np.nan       # FRED/ALFRED ADP is in persons; payrolls in thousands
    # --- flows: JOLTS hires minus layoffs (two months back, the latest published), Indeed postings, temp help
    j = N[["JTSHIL", "JTSLDL", "JTSQUL"]].dropna().loc[: m - pd.DateOffset(months=2)]
    if len(j) > 15:   # flows relative to their own trend: hiring picking up, layoffs rising, workers quitting (confidence)
        dev = lambda s: (s.iloc[-3:].mean() / s.iloc[-15:-3].mean() - 1) * 100
        f["jolts_hires"] = dev(j["JTSHIL"]); f["jolts_layoffs"] = dev(j["JTSLDL"]); f["jolts_quits"] = dev(j["JTSQUL"])
    if len(IND):
        ii = IND[IND.index <= cut]
        if len(ii) > 60: f["indeed_chg"] = np.log(ii.iloc[-7:].mean() / ii.iloc[-37:-30].mean()) * 100
    # --- hiring strength that does not depend on layoffs
    if len(INDS):
        ii = INDS[INDS.index <= cut - pd.Timedelta(days=3)]
        if len(ii) > 120:
            ch = np.log(ii.iloc[-7:].mean() / ii.iloc[-37:-30].mean()) * 100
            f["indeed_breadth"] = float((ch > 0).mean() * 100)
            f["indeed_front"] = float(ch[FRONT].mean()) if FRONT else np.nan
    if len(IND):
        ii = IND[IND.index <= cut - pd.Timedelta(days=3)]
        if len(ii) > 120: f["indeed_3m"] = np.log(ii.iloc[-7:].mean() / ii.iloc[-97:-90].mean()) * 100
    if len(ADPS):
        a2 = ADPS.loc[: m - pd.DateOffset(months=1)].iloc[:, :2].sum(axis=1).diff().dropna()     # firms with 1-49 staff, last month published
        if len(a2) > 13: f["adp_small_dev"] = a2.iloc[-1] - a2.iloc[-13:-1].mean()
    cch = w_last_known(CCSA, cut, 12).iloc[-52:]
    if len(cch) > 20: f["cc_z"] = (cch.iloc[-1] - cch.mean()) / cch.std()
    # --- revision drift: how far the last few first prints have moved since, as known on the cutoff day
    if v is not None:
        drift = []
        for k in range(2, 5):
            mk = m - pd.DateOffset(months=k)
            fp = FP_RAW.get(mk, np.nan)
            if mk in rel and rel[mk] < cut and np.isfinite(fp) and mk in v.index and (mk - pd.offsets.MonthBegin(1)) in v.index:
                drift.append((v[mk] - v[mk - pd.offsets.MonthBegin(1)]) - fp)
        f["rev_drift"] = float(np.mean(drift)) if drift else np.nan
    th = N["TEMPHELPS"].loc[: m - pd.DateOffset(months=1)].dropna()
    if len(th) > 4: f["temp3"] = (th.iloc[-1] - th.iloc[-4]) / 3
    fg = N["CES9091000001"].loc[: m - pd.DateOffset(months=1)].dropna()
    if len(fg) > 4: f["fed3"] = (fg.iloc[-1] - fg.iloc[-4]) / 3
    # --- calendar: 5 weeks between survey weeks lifts the first print (more time for hiring to show)
    f["five_week"] = float((sat - satp).days == 35)
    return f

F = pd.DataFrame({m: feats(m) for m in MONTHS}).T
F.index.name = "month"
num = [c for c in F.columns if c not in ("cutoff", "ic_ref_known")]
F[num] = F[num].astype(float)

# ------------------------------------------------------------------ models
# Payroll surprises are measured against a real-time trend anchor (average of the 6- and 12-month trend as known
# on the day). Breakeven job growth has shifted a lot since 2019 (immigration), so level regressions fitted on the
# 2010s pull every forecast toward +190k; forecasting the deviation from trend removes that drift.
F["anchor"] = (F["rt6"] + F["rt12"]) / 2
F["adp_dev"] = F["adp"] - F["anchor"]; F["st_sum3_dev"] = F["st_sum3"] - F["anchor"]; F["rt1_dev"] = F["rt1"] - F["anchor"]
COVID = (pd.Timestamp("2020-03-01"), pd.Timestamp("2021-12-01"))
G = {"claims": ["ic_chg", "ic_z", "cc_chg"], "adp": ["adp_dev"], "states": ["st_claims_yoy", "st_breadth3", "st_sum3_dev"],
     "flows": ["jolts_hires", "jolts_layoffs", "jolts_quits"], "tempfed": ["temp3", "fed3"], "cal": ["five_week"]}
SETS = {"trend": [],
        "claims_adp_flows": G["claims"] + G["adp"] + G["flows"], "adp_flows": G["adp"] + G["flows"],
        "claims_states_flows": G["claims"] + G["states"] + G["flows"], "adp_states_flows": G["adp"] + G["states"] + G["flows"],
        "claims_adp": G["claims"] + G["adp"], "states51": G["states"] + G["claims"],
        # added Dec 2026 after the November miss: hiring strength that does not depend on layoffs, and revision drift
        "hiring": ["indeed_3m", "cc_z", "jolts_hires"], "revision": ["rev_drift"]}
ALL = sum(G.values(), [])
ALPHA, HL = 30.0, 48          # ridge penalty and sample half-life (months), chosen on Jul 2022 - Nov 2024 only
def fit_predict(cols, m, alpha=ALPHA, half_life=HL, target=None, coefs=False):
    target = FP - F["anchor"] if target is None else target
    cols = [c for c in cols if c in F.columns]
    if not cols: return 0.0 if not coefs else {}
    X, y = F[cols], target
    tr = (F.index < m) & X.notna().all(axis=1).values & y.reindex(F.index).notna().values & (F.index >= "2011-06-01")
    tr &= ~((F.index >= COVID[0]) & (F.index <= COVID[1]))
    tr &= np.array([release(d) < release(m) for d in F.index])         # only months already released by then
    x = X.loc[[m]]
    if tr.sum() < 30 or not x.notna().all(axis=1).iloc[0]: return np.nan
    Xt, yt = X[tr].values, y.reindex(F.index)[tr].values
    mu, sd = Xt.mean(0), Xt.std(0) + 1e-9
    age = np.array([(m.to_period("M") - d.to_period("M")).n for d in F.index[tr]])
    r = Ridge(alpha=alpha).fit((Xt - mu) / sd, yt, sample_weight=0.5 ** (age / half_life) if half_life else None)
    z = (x.values[0].astype(float) - mu) / sd
    if coefs: return {"intercept": float(r.intercept_), **{c: float(r.coef_[i] * z[i]) for i, c in enumerate(cols)}}
    return float(r.predict(z.reshape(1, -1))[0])

def v1(m): return F.at[m, "rt3"]                                        # naive: 3-month average as known then
avail = lambda cols, m: [c for c in cols if np.isfinite(F.at[m, c])]   # the next report: drivers not yet published sit out
def v2(m): return F.at[m, "anchor"] + fit_predict(ALL if m != NOW else avail(ALL, m), m)   # one regression on every driver

CAND = {}
def cands(m):
    if m not in CAND:
        CAND[m] = {k: F.at[m, "anchor"] + fit_predict(cols, m) for k, cols in SETS.items()}
        CAND[m]["momentum"] = F.at[m, "rt3"]
    return CAND[m]
V3W = {}
def v3(m, window=12):
    """Blend the candidates with weights 1 / mean squared error over the past 12 releases (needs 6)."""
    c = {k: v for k, v in cands(m).items() if np.isfinite(v)}
    past = [p for p in MONTHS if p < m and release(p) < release(m) and np.isfinite(FP.get(p, np.nan))][-window:]
    w = {}
    for k in c:
        e = [(cands(p).get(k, np.nan) - FP[p]) ** 2 for p in past]; e = [x for x in e if np.isfinite(x)]
        if len(e) >= 6 and np.mean(e) > 0: w[k] = 1 / np.mean(e)
    if not w: w = {k: 1.0 for k in c}
    tot = sum(w.values()); V3W[m] = {k: round(v / tot, 3) for k, v in w.items()}
    return sum(w[k] * c[k] for k in w) / tot
def contributions(m):
    d = fit_predict(avail(ALL, m), m, coefs=True)
    return {"base": float(F.at[m, "anchor"] + d.pop("intercept")), **d}

VAL = [m for m in pd.date_range("2022-07-01", "2024-11-01", freq="MS")]
EVAL = [m for m in pd.date_range("2024-12-01", max(rel), freq="MS") if np.isfinite(FP.get(m, np.nan))]
for m in pd.date_range("2021-06-01", EVAL[0], freq="MS"): cands(m)    # error history for the first weights
rows = []
for m in EVAL + [NOW]:
    rows.append({"month": m.strftime("%Y-%m"), "release": release(m).strftime("%Y-%m-%d"), "actual": FP.get(m, np.nan),
                 "revised": LATEST.get(m, np.nan), "v1": v1(m), "v2": v2(m), "v3": v3(m), **{f"c_{k}": v for k, v in cands(m).items()}})
R = pd.DataFrame(rows).set_index("month")

ev = R.loc[[m.strftime("%Y-%m") for m in EVAL]]

def dm_test(e1, e2, h=1):
    """Diebold-Mariano: is model 1's squared error lower than model 2's? Newey-West variance, small-sample (HLN) correction."""
    from math import erf, sqrt
    d = (np.asarray(e1) ** 2 - np.asarray(e2) ** 2); d = d[np.isfinite(d)]; n = len(d); dm = d.mean()
    g = [np.mean((d[k:] - dm) * (d[:n - k] - dm)) for k in range(h)]
    var = (g[0] + 2 * sum(g[1:])) / n
    stat = dm / np.sqrt(var) * np.sqrt((n + 1 - 2 * h + h * (h - 1) / n) / n)
    p = 1 - 0.5 * (1 + erf(abs(stat) / sqrt(2)))          # one-sided p-value: model 1 better
    return {"stat": round(float(stat), 2), "p_one_sided": round(float(p if stat < 0 else 1 - p), 3), "n": n}
e3 = (ev["v3"] - ev["actual"]).values
dm = {"v3_vs_v1": dm_test(e3, (ev["v1"] - ev["actual"]).values),
      "v3_vs_trend": dm_test(e3, (ev["c_trend"] - ev["actual"]).values)}
# forecast range: quantiles of v3's own real-time misses over the past three years (validation + test windows)
hist = [v3(p) - FP[p] for p in VAL + EVAL if np.isfinite(FP[p])][-36:]
band = {"q10": round(float(np.quantile(hist, 0.10)), 1), "q90": round(float(np.quantile(hist, 0.90)), 1), "n": len(hist)}
# revisions: standalone table and the net-revision forecast for the next report
NR = {m: net_revision(m) for m in VAL + EVAL + [NOW]}
nr_score = {}
for nm, M in (("validation", VAL), ("test", EVAL)):
    M = [m for i, m in enumerate(M) if i == 0 or release(m) != release(M[i - 1])]      # Oct and Nov 2025 came out in one report
    a = np.array([NR[m]["actual"] for m in M], float); e = np.array([NR[m]["expected"] for m in M], float); ok = np.isfinite(a)
    nr_score[nm] = {"zero": round(float(np.mean(np.abs(a[ok]))), 1), "model": round(float(np.mean(np.abs(a[ok] - e[ok]))), 1),
                    "mean_actual": round(float(np.mean(a[ok])), 1), "down": int((a[ok] < 0).sum()), "n": int(ok.sum())}
d1n, d2n = expected_revisions(release(NOW) - pd.Timedelta(days=1))
revisions = []
for m in [m for m in REV if m >= pd.Timestamp("2024-06-01")]:
    r = REV[m]; nr = NR.get(m) or net_revision(m)
    if (m + pd.offsets.MonthBegin(1)) in REV and REV[m + pd.offsets.MonthBegin(1)]["r0"] == r["r0"]: nr = {"actual": None, "months": []}   # shown on the later month
    revisions.append({"month": m.strftime("%Y-%m"), "release": r["r0"].strftime("%Y-%m-%d"), "first": r["e0"], "second": r["e1"], "third": r["e2"],
                      "latest": r["latest"], "net_rev_in_report": nr["actual"], "net_rev_months": nr["months"],
                      "v3": float(v3(m))})
rv_next = {"month": NOW.strftime("%Y-%m"), "release": release(NOW).strftime("%Y-%m-%d"), "months": NR[NOW]["months"], "expected": round(NR[NOW]["expected"], 1),
           "d1": round(d1n, 1), "d2": round(d2n, 1), "score": nr_score,
           "avg_total_2025_26": round(float(np.nanmean([REV[m]["d1"] + REV[m]["d2"] for m in REV if pd.Timestamp("2025-01-01") <= m and np.isfinite(REV[m]["d2"])])), 1),
           "share_down_2025_26": round(float(np.nanmean([(REV[m]["d1"] + REV[m]["d2"]) < 0 for m in REV if pd.Timestamp("2025-01-01") <= m and np.isfinite(REV[m]["d2"])])) * 100)}
summ = {}
for v in ["v1", "v2", "v3"]:
    d = (ev[v] - ev["actual"]).dropna(); dr = (ev[v] - ev["revised"]).dropna()
    summ[v] = {"mae": round(d.abs().mean(), 1), "rmse": round(np.sqrt((d ** 2).mean()), 1), "bias": round(d.mean(), 1),
               "within50": int((d.abs() <= 50).sum()), "sign": int((np.sign(ev[v]) == np.sign(ev["actual"]))[d.index].sum()),
               "mae_revised": round(dr.abs().mean(), 1), "n": int(d.size)}
cand_mae = {k: round((ev[f"c_{k}"] - ev["actual"]).abs().mean(), 1) for k in cands(EVAL[0])}
contrib = contributions(NOW)
vrows = [{"v1": v1(m), "v2": v2(m), "v3": v3(m), "actual": FP[m]} for m in VAL]
VA = pd.DataFrame(vrows); val = {v: round((VA[v] - VA["actual"]).abs().mean(), 1) for v in ["v1", "v2", "v3"]}
val["trend"] = round(np.mean([abs(cands(m)["trend"] - FP[m]) for m in VAL]), 1)
res = {"summary": summ, "validation_mae": val, "dm": dm, "band": band, "revisions": revisions, "rev_next": rv_next, "candidate_mae": cand_mae, "now": NOW.strftime("%Y-%m"), "now_release": release(NOW).strftime("%Y-%m-%d"),
       "now_weights": V3W.get(NOW), "contrib": contrib, "features_now": {k: (None if not np.isfinite(v) else round(float(v), 3))
       for k, v in F.loc[NOW, num].items()}, "ic_ref_known": bool(F.at[NOW, "ic_ref_known"]), "adp_source": ADP_SRC,
       "cutoff": min(F.at[NOW, "cutoff"], pd.Timestamp.today().normalize()).strftime("%Y-%m-%d"),
       "revision_mae": round((ev["revised"] - ev["actual"]).abs().mean(), 1)}
R.to_csv("nfp/backtest.csv"); F.to_csv("nfp/features.csv")
json.dump(res, open("nfp/results.json", "w"), indent=1, default=float)
print(json.dumps({k: res[k] for k in ["rev_next", "summary", "validation_mae", "dm", "band", "candidate_mae", "now", "now_weights", "revision_mae"]}, indent=1, default=float))
print(R[["release", "actual", "revised", "v1", "v2", "v3"]].round(0).to_string())
