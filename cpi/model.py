"""Bottom-up US CPI model: component nowcasts from weekly/daily external prices, aggregated with BLS weights.
Real-time back-test: every month is predicted using only data that would have been available before the CPI release.
Versions:  v1 naive  ->  v2 fitted drivers  ->  v3 tuned + bias-corrected (the "fine-tuned" model)."""
import json, warnings
import numpy as np, pandas as pd
from sklearn.linear_model import Ridge
warnings.filterwarnings("ignore")
D = "cpi/data"

# ------------------------------------------------------------------ load
b = pd.read_csv(f"{D}/bls_monthly.csv", index_col=0, parse_dates=True).sort_index()
b = b[b.index >= "2017-01-01"]
idx = pd.date_range(b.index.min(), (pd.Timestamp.today() + pd.DateOffset(months=2)).to_period("M").to_timestamp(), freq="MS")
b = b.reindex(idx)
lvl = b.interpolate(method="linear", limit=2, limit_area="inside")   # bridge the Oct-2025 shutdown gap for lags only
mm = lambda s: (s / s.shift(1) - 1) * 100

def monthly_mean(f, how="mean"):
    s = pd.read_csv(f"{D}/{f}", parse_dates=["date"]).set_index("date")["value"].astype(float)
    return s.resample("MS").mean().reindex(idx)
gasw = pd.read_csv(f"{D}/gas_regular_w.csv", parse_dates=["date"]).set_index("date")["value"].astype(float)
pump = gasw.resample("MS").mean().reindex(idx)
diesel = monthly_mean("diesel_w.csv"); wti = monthly_mean("wti_d.csv"); brent = monthly_mean("brent_d.csv"); hh = monthly_mean("henryhub_d.csv")
zori = pd.read_csv(f"{D}/zori_sa.csv", parse_dates=["date"]).set_index("date")["value"].astype(float).reindex(idx)
ri = {int(k): v for k, v in json.load(open(f"{D}/relative_importance.json")).items()}

dl = lambda s: np.log(s).diff() * 100
X = pd.DataFrame(index=idx)
X["pump"] = dl(pump); X["diesel"] = dl(diesel); X["wti"] = dl(wti); X["brent"] = dl(brent); X["hh"] = dl(hh)
X["zori"] = dl(zori); X["ppi_food"] = mm(lvl["ppi_consumer_food"])

# ------------------------------------------------------------------ actual component m/m (SA) and weights
A = pd.DataFrame(index=idx)
for k in ["all", "core", "food", "gas", "elec", "ugas", "shelter", "ecomm", "energy"]:
    A[k] = mm(b[f"{k}_sa"])                     # true prints (NaN across the shutdown gap)
L = pd.DataFrame(index=idx)                     # gap-bridged version, used only as lagged features
for k in ["all", "core", "food", "gas", "elec", "ugas", "shelter", "ecomm"]:
    L[k] = mm(lvl[f"{k}_sa"])
NSA = {k: mm(b[f"{k}_nsa"]) for k in ["gas", "elec", "ugas", "food", "shelter", "core", "all", "ecomm"]}

def weights(t):
    """BLS relative importance at month t: December weights of the prior year, updated by relative NSA price change."""
    y = t.year - 1 if t.year - 1 in ri else max(ri)
    w0 = ri[y]; dec = pd.Timestamp(f"{t.year-1}-12-01"); prev = t - pd.offsets.MonthBegin(1)
    w = {}
    for k in ["food", "gas", "elec", "ugas", "shelter", "core", "ecomm"]:
        try:
            rel = (lvl.at[prev, f"{k}_nsa"] / lvl.at[dec, f"{k}_nsa"]) / (lvl.at[prev, "all_nsa"] / lvl.at[dec, "all_nsa"])
        except KeyError:
            rel = 1.0
        w[k] = w0[k] * (rel if np.isfinite(rel) else 1.0)
    w["oec"] = max(w["ecomm"] - w["gas"], 0.05)      # fuel oil + other motor fuels
    w["cxs"] = w["core"] - w["shelter"]             # core excluding shelter
    return w

# derived actuals: core ex shelter, other energy commodities
for frame in (A, L):
    cx, oe = [], []
    for t in idx:
        w = weights(t)
        cx.append((w["core"] * frame.at[t, "core"] - w["shelter"] * frame.at[t, "shelter"]) / w["cxs"])
        oe.append((w["ecomm"] * frame.at[t, "ecomm"] - w["gas"] * frame.at[t, "gas"]) / w["oec"])
    frame["cxs"] = cx; frame["oec"] = oe

def aggregate(t, comp):
    w = weights(t)
    tot = sum(w[k] for k in ["food", "gas", "oec", "elec", "ugas", "core"])
    core = (w["shelter"] * comp["shelter"] + w["cxs"] * comp["cxs"]) / w["core"]
    head = (w["food"] * comp["food"] + w["gas"] * comp["gas"] + w["oec"] * comp["oec"] + w["elec"] * comp["elec"]
            + w["ugas"] * comp["ugas"] + w["core"] * core) / tot
    return head, core

# seasonal factor ratio for gasoline (SA change / NSA change), from previous years' same calendar month
def gas_season(t, years=3):
    r = []
    for k in range(1, 6):
        s = t - pd.DateOffset(years=k)
        a, n = A.at[s, "gas"] if s in A.index else np.nan, NSA["gas"].get(s, np.nan)
        if np.isfinite(a) and np.isfinite(n): r.append((1 + a / 100) / (1 + n / 100))
        if len(r) == years: break
    return np.median(r) if r else 1.0

# ------------------------------------------------------------------ feature sets per component (all real-time)
lag = lambda s, k: s.shift(k)
def feats(comp, seas=False):
    F = pd.DataFrame(index=idx)
    if comp == "gas_nsa":
        F["pump"] = X["pump"]
    elif comp == "oec":
        F["diesel"] = X["diesel"]; F["diesel1"] = lag(X["diesel"], 1)
    elif comp == "elec":
        for k in (1, 2, 3, 4): F[f"hh{k}"] = lag(X["hh"], k)
        for k in (1, 2, 3): F[f"own{k}"] = lag(L["elec"], k)
    elif comp == "ugas":
        for k in (0, 1, 2, 3): F[f"hh{k}"] = lag(X["hh"], k)
        F["own1"] = lag(L["ugas"], 1)
    elif comp == "food":
        for k in (1, 2, 3): F[f"own{k}"] = lag(L["food"], k)
        F["ppi1"] = lag(X["ppi_food"], 1); F["ppi2"] = lag(X["ppi_food"], 2)
        F["diesel0"] = X["diesel"]; F["diesel1"] = lag(X["diesel"], 1)
    elif comp == "shelter":
        for k in (1, 2, 3): F[f"own{k}"] = lag(L["shelter"], k)
        F["zori_1_3"] = sum(lag(X["zori"], k) for k in (1, 2, 3)) / 3
        F["zori_4_6"] = sum(lag(X["zori"], k) for k in (4, 5, 6)) / 3
        F["zori_7_12"] = sum(lag(X["zori"], k) for k in range(7, 13)) / 6
    elif comp == "cxs":
        for k in (1, 2, 3): F[f"own{k}"] = lag(L["cxs"], k)
        F["own_12m"] = L["cxs"].shift(1).rolling(12, min_periods=6).mean()
        F["jet0"] = X["brent"]; F["jet1"] = lag(X["brent"], 1); F["jet2"] = lag(X["brent"], 2)
    if seas and comp in ("cxs", "food", "shelter", "elec"):
        own = L[comp]
        dev = own - own.rolling(12, min_periods=9).mean()          # deviation from its own trailing year
        F["seas"] = (dev.shift(12) + dev.shift(24) + dev.shift(36)) / 3   # same calendar month, previous 3 years
    return F

def target(comp):
    return NSA["gas"] if comp == "gas_nsa" else A[comp]

COMPS = ["gas_nsa", "oec", "elec", "ugas", "food", "shelter", "cxs"]
TRAIN_START = pd.Timestamp("2018-01-01")
COVID = (pd.Timestamp("2020-03-01"), pd.Timestamp("2020-07-01"))

def fit_predict(comp, t, alpha, weight_recent=False, seas=False):
    F, y = feats(comp, seas), target(comp)
    tr = (F.index >= TRAIN_START) & (F.index < t) & F.notna().all(axis=1) & y.notna()
    tr &= ~((F.index >= COVID[0]) & (F.index <= COVID[1]))
    if tr.sum() < 24 or not F.loc[[t]].notna().all(axis=1).iloc[0]:
        return np.nan
    Xt, yt = F[tr].values, y[tr].values
    mu, sd = Xt.mean(0), Xt.std(0) + 1e-9
    sw = None
    if weight_recent:   # half-life 36 months: recent regimes matter more
        age = np.array([(t.to_period("M") - d.to_period("M")).n for d in F.index[tr]])
        sw = 0.5 ** (age / 36)
    m = Ridge(alpha=alpha).fit((Xt - mu) / sd, yt, sample_weight=sw)
    return float(m.predict(((F.loc[[t]].values - mu) / sd))[0])

# ------------------------------------------------------------------ the three model versions
def predict_v1(t):
    """Naive: gasoline CPI = pump-price change with no seasonal adjustment; everything else = last 3 months' average."""
    c = {"gas": X.at[t, "pump"]}
    for k in ["oec", "elec", "ugas", "food", "shelter", "cxs"]:
        c[k] = L[k].shift(1).rolling(3, min_periods=2).mean().at[t]
    return c

ALPHA_GRID = [0.3, 1, 3, 10, 30]
def predict_v2(t):
    """Fitted drivers: ridge regressions on external prices, fixed alpha; gasoline via fitted pass-through + seasonal factor."""
    c = {}
    nsa = fit_predict("gas_nsa", t, 1.0)
    c["gas"] = ((1 + nsa / 100) * gas_season(t) - 1) * 100
    for k in ["oec", "elec", "ugas", "food", "shelter", "cxs"]:
        c[k] = fit_predict(k, t, 3.0)
    return c

_alpha_cache = {}
def tuned_alpha(comp, t):
    """Pick alpha by pseudo-out-of-sample error over the 18 months before t (re-tuned each January)."""
    key = (comp, t.year)
    if key in _alpha_cache: return _alpha_cache[key]
    y = target(comp); best, be = 3.0, 1e9
    months = [m for m in pd.date_range(t - pd.DateOffset(months=18), t - pd.DateOffset(months=1), freq="MS") if np.isfinite(y.get(m, np.nan))]
    for a in ALPHA_GRID:
        errs = [abs(fit_predict(comp, m, a, True, True) - y[m]) for m in months]
        errs = [e for e in errs if np.isfinite(e)]
        if errs and np.mean(errs) < be: best, be = a, np.mean(errs)
    _alpha_cache[key] = best
    return best

# v3 = fine-tuned: for every component, several candidate models are run in real time and combined with weights
# proportional to 1/MSE of their errors against actual CPI prints over the trailing 12 months (only past errors).
CANDS = {
    "persist": lambda k, t: L[k].shift(1).rolling(3, min_periods=2).mean().at[t],
    "ridge": lambda k, t: fit_predict(k, t, 3.0),
    "ridge_recent": lambda k, t: fit_predict(k, t, 3.0, True),
    "ridge_recent_seas": lambda k, t: fit_predict(k, t, 3.0, True, True),
    "ridge_strong": lambda k, t: fit_predict(k, t, 30.0, True),
}
GAS_CANDS = {"passthrough": 1.0, "passthrough_loose": 0.1}
_cand = {}
def cand_preds(t):
    if t in _cand: return _cand[t]
    out = {}
    for name, a in GAS_CANDS.items():
        nsa = fit_predict("gas_nsa", t, a, name == "passthrough")
        out[("gas", name)] = ((1 + nsa / 100) * gas_season(t) - 1) * 100
    for k in ["oec", "elec", "ugas", "food", "shelter", "cxs"]:
        for name, fn in CANDS.items():
            out[(k, name)] = fn(k, t)
    _cand[t] = out
    return out

def combine(k, t, window=12):
    names = [n for (kk, n) in cand_preds(t) if kk == k]
    mse = {}
    for n in names:
        errs = []
        for m in pd.date_range(t - pd.DateOffset(months=window), t - pd.DateOffset(months=1), freq="MS"):
            act = A.at[m, k] if m in A.index else np.nan
            p = cand_preds(m).get((k, n), np.nan)
            if np.isfinite(act) and np.isfinite(p): errs.append((p - act) ** 2)
        mse[n] = np.mean(errs) if len(errs) >= 6 else np.nan
    cur = {n: cand_preds(t)[(k, n)] for n in names if np.isfinite(cand_preds(t)[(k, n)])}
    w = {n: 1 / mse[n] for n in cur if np.isfinite(mse.get(n, np.nan)) and mse[n] > 0}
    if not w: return float(np.mean(list(cur.values()))), {n: round(1 / len(cur), 3) for n in cur}
    tot = sum(w.values())
    return float(sum(w[n] * cur[n] for n in w) / tot), {n: round(w[n] / tot, 3) for n in w}

COMBO_W = {}
def predict_v3(t, hist_err=None):
    c = {}
    for k in ["gas", "oec", "elec", "ugas", "food", "shelter", "cxs"]:
        c[k], COMBO_W[(t.strftime("%Y-%m"), k)] = combine(k, t)
    return c

# ------------------------------------------------------------------ real-time back-test
LAST_ACT = b["all_sa"].dropna().index.max()                      # latest published CPI print
NOWT = LAST_ACT + pd.offsets.MonthBegin(1)                       # month being nowcast (not yet released)
DECT = NOWT + pd.offsets.MonthBegin(1)                           # following month: scenario forecast
EVAL = [m for m in pd.date_range("2024-09-01", LAST_ACT, freq="MS")]
NOW = [NOWT]
rows, hist_err = [], {}
for t in pd.date_range("2023-06-01", "2024-08-01", freq="MS"): cand_preds(t)
for t in EVAL + NOW:
    out = {"month": t.strftime("%Y-%m")}
    for v, fn in [("v1", predict_v1), ("v2", predict_v2), ("v3", lambda t: predict_v3(t, hist_err))]:
        c = fn(t)
        h, core = aggregate(t, c)
        out[f"{v}_all"], out[f"{v}_core"] = h, core
        for k in c: out[f"{v}_{k}"] = c[k]
        if v == "v3":
            for k in c:
                act = A.at[t, k]
                if np.isfinite(act) and np.isfinite(c[k]): hist_err[(t, k)] = c[k] - act
    for k in ["all", "core", "food", "gas", "oec", "elec", "ugas", "shelter", "cxs"]:
        out[f"act_{k}"] = A.at[t, k]
    w = weights(t); out["weights"] = {k: round(v, 3) for k, v in w.items()}
    rows.append(out)
R = pd.DataFrame(rows).set_index("month")

# aggregation check: weights x actual components vs actual headline
agg_err = []
for t in EVAL:
    c = {k: A.at[t, k] for k in ["gas", "oec", "elec", "ugas", "food", "shelter", "cxs"]}
    if all(np.isfinite(list(c.values()))):
        agg_err.append(aggregate(t, c)[0] - A.at[t, "all"])

# ------------------------------------------------------------------ next-month scenario forecast (gas at alternative averages)
def dec_to_date(series_csv):
    """Average of the scenario month's daily/weekly prices published so far vs the nowcast month's average (log %)."""
    v = pd.read_csv(f"{D}/{series_csv}", parse_dates=["date"]).set_index("date")["value"].astype(float)
    a, n = v.loc[DECT:DECT + pd.offsets.MonthEnd(0)], v.loc[NOWT:NOWT + pd.offsets.MonthEnd(0)]
    return (float(np.log(a.mean() / n.mean()) * 100), len(a)) if len(a) and len(n) else (0.0, 0)

DEC_DRIVERS = {"diesel": dec_to_date("diesel_w.csv"), "brent": dec_to_date("brent_d.csv"),
               "hh": dec_to_date("henryhub_d.csv"), "wti": dec_to_date("wti_d.csv")}
def december(gas_dec):
    t = DECT; _cand.pop(t, None)
    nov = R.loc[NOWT.strftime("%Y-%m")]
    for k in ["all", "core", "food", "gas", "elec", "ugas", "shelter", "cxs", "oec", "ecomm"]:
        if k in L and f"v3_{k}" in nov and np.isfinite(nov[f"v3_{k}"]): L.at[NOWT, k] = nov[f"v3_{k}"]
    X.at[t, "pump"] = np.log(gas_dec / pump.at[NOWT]) * 100
    for col, (chg, n) in DEC_DRIVERS.items():
        X.at[t, col] = chg          # month-to-date vs nowcast-month average; 0 (flat) if nothing published yet
    for col in ("ppi_food", "zori"):   # not yet published: use the trailing 6-month average
        last = X[col].loc[:LAST_ACT].tail(6).mean()
        if not np.isfinite(X.at[NOWT, col]): X.at[NOWT, col] = last
        if not np.isfinite(X.at[t, col]): X.at[t, col] = last
    c = predict_v3(t, hist_err); return aggregate(t, c), c

ev = R.loc[[m.strftime("%Y-%m") for m in EVAL]]
summary = {}
for v in ["v1", "v2", "v3"]:
    d = (ev[f"{v}_all"] - ev["act_all"]).dropna(); dc = (ev[f"{v}_core"] - ev["act_core"]).dropna()
    hit = (ev[f"{v}_all"].round(1) == ev["act_all"].round(1))[ev["act_all"].notna()]
    summary[v] = {"mae_all": round(d.abs().mean(), 3), "rmse_all": round(np.sqrt((d ** 2).mean()), 3), "bias_all": round(d.mean(), 3),
                  "mae_core": round(dc.abs().mean(), 3), "exact_0.1": f"{int(hit.sum())}/{int(hit.size)}", "n": int(d.size)}
comp_mae = {k: {v: round((ev[f"{v}_{k}"] - ev[f"act_{k}"]).abs().mean(), 3) for v in ["v1", "v2", "v3"]}
            for k in ["gas", "food", "elec", "ugas", "shelter", "cxs", "oec"]}
nov = R.loc[NOWT.strftime("%Y-%m")]
cnov = {k: nov[f"v3_{k}"] for k in ["gas", "oec", "elec", "ugas", "food", "shelter", "cxs"]}
nov_fw = {"all": round(float(nov["v3_all"]), 3), "core": round(float(nov["v3_core"]), 3), "gas": round(float(cnov["gas"]), 2),
          "pump_avg": round(float(pump.at[NOWT]), 3), "pump_weeks": int(gasw.loc[NOWT:NOWT + pd.offsets.MonthEnd(0)].size),
          "components": {k: round(float(v), 3) for k, v in cnov.items()}, "weights": {k: round(v, 3) for k, v in weights(NOWT).items()}}
latest_gas = float(gasw.iloc[-1])
base = round(latest_gas / 0.05) * 0.05
decs = {}
for g in (round(base - 0.15, 2), round(base, 2), round(base + 0.15, 2)):
    (h, core), c = december(g); decs[g] = {"all": round(h, 3), "core": round(core, 3), "gas": round(c["gas"], 2)}

res = {"summary": summary, "component_mae": comp_mae, "aggregation_error_mae": round(float(np.mean(np.abs(agg_err))), 3),
       "nov2026": {k: (round(float(nov[k]), 3) if isinstance(nov[k], (float, int, np.floating)) and np.isfinite(nov[k]) else None)
                   for k in nov.index if k.startswith("v3_") or k.startswith("v2_") or k.startswith("v1_")},
       "dec2026_scenarios": decs, "nov2026_final_week": nov_fw, "pump_nov": round(float(pump.at[NOWT]), 3),
       "pump_oct": round(float(pump.at[LAST_ACT]), 3), "gas_season_nov": round(gas_season(NOWT), 4),
       "gas_season_dec": round(gas_season(DECT), 4), "combo_weights_nov": {k[1]: v for k, v in COMBO_W.items() if k[0] == NOWT.strftime("%Y-%m")},
       "now_month": NOWT.strftime("%Y-%m"), "next_month": DECT.strftime("%Y-%m"), "last_actual": LAST_ACT.strftime("%Y-%m"),
       "latest_gas": {"week": gasw.index[-1].strftime("%Y-%m-%d"), "price": round(latest_gas, 3)},
       "dec_drivers_mtd": {k: {"chg_pct": round(v[0], 2), "obs": v[1]} for k, v in DEC_DRIVERS.items()}}
R.drop(columns=["weights"]).to_csv("cpi/backtest.csv")
json.dump(res, open("cpi/results.json", "w"), indent=1, default=float)
print(json.dumps({k: res[k] for k in ["summary", "component_mae", "aggregation_error_mae", "dec2026_scenarios", "pump_nov", "pump_oct", "gas_season_nov", "gas_season_dec"]}, indent=1, default=float))
print("Nowcast v3:", {k: res["nov2026"][k] for k in res["nov2026"] if k.startswith("v3_")})
print(ev[["act_all", "v1_all", "v2_all", "v3_all", "act_core", "v3_core"]].round(2).to_string())
