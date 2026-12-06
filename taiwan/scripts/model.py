"""Taiwan tab analytics -> taiwan/data/*.json
  irs.json     TWD IRS 1W-15Y: EOD history, daily candles from TAIFEX snapshots, latest table, curve shapes
  fx.json      USDTWD OHLC, NDF forward curve, forward points and implied TWD yields, onshore vs offshore basis
  flows.json   foreign equity flows vs USDTWD: correlation, lead/lag, regime, walk-forward backtest, recommendation
  tsmc.json    2330 futures across every contract month vs spot: basis, implied carry, dividend-adjusted fair value"""
import json, math, os, re, datetime as dt
import numpy as np, pandas as pd

RAW, OUT = "taiwan/data/raw", "taiwan/data"
rd = lambda f, **k: pd.read_csv(f"{RAW}/{f}.csv", index_col=0, **k) if os.path.exists(f"{RAW}/{f}.csv") else None
r4 = lambda v, d=4: None if v is None or (isinstance(v, float) and not math.isfinite(v)) else round(float(v), d)
lst = lambda s, d=4: [r4(v, d) for v in s]
def dump(name, obj): json.dump(obj, open(f"{OUT}/{name}.json", "w"), separators=(",", ":"), default=float)
TEN = ["1W", "2W", "1M", "2M", "3M", "6M", "1Y", "2Y", "3Y", "4Y", "5Y", "7Y", "10Y", "12Y", "15Y"]
YRS = {"1W": 7 / 365, "2W": 14 / 365, "1M": 1 / 12, "2M": 2 / 12, "3M": .25, "6M": .5, "9M": .75, "1Y": 1, "2Y": 2, "3Y": 3, "4Y": 4, "5Y": 5, "7Y": 7, "10Y": 10, "12Y": 12, "15Y": 15}
summary = {}

# ==================================================================== TWD IRS
E = rd("irs_E"); B = rd("irs_B"); I = rd("irs_I")
E = E[[t for t in TEN if t in E.columns]].dropna(how="all")
d = list(E.index)
def candles(t):
    o, h, l, c = [], [], [], []
    for i, k in enumerate(d):
        snaps = [x.at[k, t] for x in (B, I) if x is not None and k in x.index and t in x.columns and pd.notna(x.at[k, t])]
        cl = E.at[k, t]; op = snaps[0] if snaps and B is not None and k in B.index else (E[t].iloc[i - 1] if i else cl)
        allv = [v for v in snaps + [cl, op] if pd.notna(v)]
        o.append(op); c.append(cl); h.append(max(allv)); l.append(min(allv))
    return {"o": lst(o), "h": lst(h), "l": lst(l), "c": lst(c)}
last, idx = d[-1], len(d) - 1
def back(days):
    t0 = pd.Timestamp(last) - pd.Timedelta(days=days); k = [x for x in d if pd.Timestamp(x) <= t0]
    return k[-1] if k else d[0]
ytd0 = [x for x in d if x < f"{last[:4]}-01-01"]
refs = {"d1": d[-2], "w1": back(7), "m1": back(30), "m3": back(91), "ytd": ytd0[-1] if ytd0 else d[0], "y1": back(365)}
rows = []
for t in E.columns:
    s = E[t]; v = s.iloc[-1]; yr = s.loc[back(365):]
    rows.append({"t": t, "y": r4(v), **{k: r4((v - s[ref]) * 100, 1) for k, ref in refs.items()},
                 "hi": r4(yr.max()), "lo": r4(yr.min()), "pct": r4((yr <= v).mean() * 100, 0)})
sp = lambda a, b, k=last: (E.at[k, b] - E.at[k, a]) * 100
spreads = [{"name": n, "now": r4(sp(a, b), 1), "m1": r4(sp(a, b) - sp(a, b, refs["m1"]), 1), "y1": r4(sp(a, b) - sp(a, b, refs["y1"]), 1),
            "hist": lst((E[b] - E[a]) * 100, 2)} for n, a, b in [("3M–2Y", "3M", "2Y"), ("1Y–5Y", "1Y", "5Y"), ("2Y–10Y", "2Y", "10Y"), ("5Y–15Y", "5Y", "15Y")]]
fly = (2 * E["5Y"] - E["2Y"] - E["10Y"]) * 100
# PCA on daily changes: level / slope / curvature share of variance over the past year
X = (E.loc[back(365):].diff().dropna() * 100)[[t for t in ["3M", "1Y", "2Y", "3Y", "5Y", "7Y", "10Y", "15Y"] if t in E.columns]]
ev, evec = np.linalg.eigh(np.cov(X.values.T)); o = np.argsort(ev)[::-1]; ev, evec = ev[o], evec[:, o]
pca = {"share": [r4(x / ev.sum() * 100, 1) for x in ev[:3]], "tenors": list(X.columns), "loadings": [lst(evec[:, i] * np.sign(evec[:, i].sum() or 1), 3) for i in range(3)]}
dump("irs", {"asof": last, "tenors": list(E.columns), "d": d, "eod": {t: lst(E[t]) for t in E.columns}, "candles": {t: candles(t) for t in E.columns},
             "table": rows, "refs": refs, "spreads": spreads, "fly": {"now": r4(fly.iloc[-1], 1), "hist": lst(fly, 2)}, "pca": pca,
             "curves": {k: lst(E.loc[ref]) for k, ref in [("now", last), ("w1", refs["w1"]), ("m1", refs["m1"]), ("m3", refs["m3"]), ("y1", refs["y1"])]}})
summary["irs"] = {"asof": last, "3M": rows[TEN.index("3M")]["y"] if "3M" in E.columns else None, "2Y": float(E["2Y"].iloc[-1]), "10Y": float(E["10Y"].iloc[-1]),
                  "2s10s": spreads[2]["now"], "d2Y": rows[list(E.columns).index("2Y")]["d1"]}

# ==================================================================== USDTWD: spot, NDF term structure, implied yields
FX = rd("usdtwd"); REF = rd("usdntd_ref"); N = rd("ndf_E"); US = rd("us_rates")
spot = (REF["usdntd"] if REF is not None and len(REF) else FX["close"]).rename("spot")
US = US.ffill() if US is not None else None
DAYS = {"1W": 7, "1M": 30, "2M": 61, "3M": 91, "6M": 182, "9M": 273, "1Y": 365, "2Y": 730}
def usd_rate(k, days):
    if US is None: return np.nan
    u = US.loc[:k].iloc[-1] if len(US.loc[:k]) else US.iloc[0]
    pts = [(30, u.get("DGS1MO")), (91, u.get("DGS3MO")), (182, u.get("DGS6MO")), (365, u.get("DGS1")), (730, u.get("DGS2"))]
    pts = [(a, b) for a, b in pts if pd.notna(b)]
    if not pts: return np.nan
    xs, ys = zip(*pts); return float(np.interp(days, xs, ys)) / 100
def implied(k, ten, fwd, s):
    n = DAYS[ten]; iu = usd_rate(k, n)
    if n <= 365: return ((fwd / s) * (1 + iu * n / 360) - 1) * 365 / n          # money-market: USD act/360, TWD act/365
    return ((fwd / s) ** (365 / n) * (1 + iu) - 1)
nd = [k for k in N.index if k in spot.index]
ndt = [t for t in DAYS if t in N.columns]
imp = {t: [implied(k, t, N.at[k, t], spot[k]) * 100 for k in nd] for t in ndt}
pts = {t: [(N.at[k, t] - spot[k]) * 1000 for k in nd] for t in ndt}                # forward points in pips (0.001 TWD)
k0 = nd[-1]
term = [{"t": t, "fwd": r4(N.at[k0, t]), "pips": r4(pts[t][-1], 1), "ann_pct": r4((N.at[k0, t] / spot[k0] - 1) * 365 / DAYS[t] * 100, 2),
         "implied": r4(imp[t][-1], 3), "usd": r4(usd_rate(k0, DAYS[t]) * 100, 3),
         "irs": r4(E.at[k0, t], 3) if t in E.columns and k0 in E.index else None} for t in ndt]
for r in term: r["basis_bp"] = r4((r["implied"] - r["irs"]) * 100, 1) if r["implied"] is not None and r["irs"] is not None else None
irs3 = E["3M"].reindex(nd); irs1 = E["1Y"].reindex(nd)
fxd = [k for k in FX.index if k >= nd[0]]
# Yahoo's TWD=X open is almost always a copy of the close, which flattens every candle into a bar. FX trades
# nearly round the clock, so open each day at the prior close and widen the high/low to contain it.
FXc = FX.copy(); po = FXc["close"].shift(1)
bad = (FXc["open"] - FXc["close"]).abs() <= (FXc["high"] - FXc["low"]) * 0.02
FXc.loc[bad & po.notna(), "open"] = po
FXc["high"] = FXc[["high", "open", "close"]].max(axis=1); FXc["low"] = FXc[["low", "open", "close"]].min(axis=1)
# NDF outright candles per tenor: spot candle shifted by that day's TAIFEX end-of-day forward points
# (NDF evaluation minus the USD/NTD reference), closing on the NDF evaluation itself
ndf_c = {}
for t in ndt:
    ptw = pd.Series({k: N.at[k, t] - spot[k] for k in nd}).reindex(fxd).ffill()
    o = FXc.loc[fxd, "open"] + ptw; c = (FXc.loc[fxd, "close"] + ptw).where(~N[t].reindex(fxd).notna(), N[t].reindex(fxd))
    h = pd.concat([FXc.loc[fxd, "high"] + ptw, o, c], axis=1).max(axis=1); l = pd.concat([FXc.loc[fxd, "low"] + ptw, o, c], axis=1).min(axis=1)
    ndf_c[t] = {"o": lst(o), "h": lst(h), "l": lst(l), "c": lst(c), "pips": lst(ptw * 1000, 1)}
dump("fx", {"asof": k0, "spot": r4(spot[k0], 4), "spot_src": "TAIFEX USD/NTD reference" if REF is not None else "Yahoo",
            "ohlc": {"d": fxd, "o": lst(FXc.loc[fxd, "open"]), "h": lst(FXc.loc[fxd, "high"]), "l": lst(FXc.loc[fxd, "low"]), "c": lst(FXc.loc[fxd, "close"])}, "ndf": ndf_c,
            "term": term, "hist": {"d": nd, "spot": lst(spot[nd]), "imp3m": lst(imp.get("3M", []), 3), "imp1y": lst(imp.get("1Y", []), 3),
                                   "irs3m": lst(irs3, 3), "irs1y": lst(irs1, 3), "pts3m": lst(pts.get("3M", []), 1), "pts1y": lst(pts.get("1Y", []), 1)}})
summary["fx"] = {"spot": float(spot[k0]), "imp3m": term[[r["t"] for r in term].index("3M")]["implied"], "pts1y": term[[r["t"] for r in term].index("1Y")]["pips"]}

# ==================================================================== foreign equity flows vs USDTWD
def flows_block():
    global summary
    F = rd("fini"); TX = rd("taiex")
    df = pd.DataFrame({"usd": spot, "fini": F["foreign"] / 10 if F is not None else np.nan,     # NT$bn
                       "taiex": TX["close"]}).dropna()
    # guard: a bad TWSE pull repeats one day's figure across history; never publish a flat flow series
    if len(df) < 250 or df["fini"].round(2).nunique() < 0.8 * len(df):
        raise ValueError(f"FINI series looks degenerate ({df['fini'].round(2).nunique()} distinct of {len(df)}); keeping last flows.json")
    if os.path.exists(f"{RAW}/fut_inst_raw.csv"):                                             # TAIFEX: foreign institutions' net open interest in TAIEX futures
        fi = pd.read_csv(f"{RAW}/fut_inst_raw.csv"); fi = fi[fi["身份別"].astype(str).str.contains("外資")]
        fi["date"] = pd.to_datetime(fi["日期"]).dt.strftime("%Y-%m-%d")
        net = fi.drop_duplicates("date", keep="last").set_index("date")["多空未平倉契約金額淨額(千元)"].astype(float) / 1e6      # NT$bn
        df = df.join(net.rename("foreign_net_oi"), how="left"); df["foreign_net_oi"] = df["foreign_net_oi"].ffill(limit=3)
    df["r"] = np.log(df["usd"]).diff() * 1e4                                                    # USDTWD daily change, bp (+ = TWD weaker)
    df["eq"] = np.log(df["taiex"]).diff() * 100
    carry = pd.Series({k: (usd_rate(k, 91) - E.at[k, "3M"] / 100) if k in E.index else np.nan for k in df.index}).ffill()   # USD minus TWD 3M rate
    df["carry_bp"] = carry * 1e4 / 365 * 1.4                                                      # per trading day (~1.4 calendar days)
    if df["carry_bp"].isna().all(): print("carry: no US rates available, backtests run without carry")
    df["carry_bp"] = df["carry_bp"].bfill().fillna(0)                                              # a missing US rate must not blank the backtest
    df = df.dropna(subset=["r"])
    dates = list(df.index)
    # --- descriptive: contemporaneous link and lead/lag
    beta = np.polyfit(df["fini"], df["r"], 1)[0] * 10                                              # bp of USDTWD per NT$10bn of foreign net buying
    corr0 = df["fini"].corr(df["r"])
    lags = {k: r4(df["fini"].corr(df["r"].shift(-k)), 3) for k in range(-5, 6)}                  # k>0: flow today vs FX k days later
    roll = df["fini"].rolling(60).corr(df["r"])
    cum = df["fini"].cumsum()
    eqcorr = df["eq"].corr(df["r"])
    # --- signals (all computed from data published by the close of day t)
    z = lambda s, n: (s - s.rolling(n).mean()) / s.rolling(n).std()
    S = pd.DataFrame(index=df.index)
    for n in (1, 3, 5, 10, 20): S[f"flow{n}"] = z(df["fini"].rolling(n).sum(), 120)
    for n in (5, 20): S[f"eqmom{n}"] = z(df["eq"].rolling(n).sum(), 120)
    for n in (5, 20): S[f"fxmom{n}"] = z(df["r"].rolling(n).sum(), 120)
    if "foreign_net_oi" in df: S["futpos5"] = z(df["foreign_net_oi"].diff(5), 120)
    S["carry"] = z(df["carry_bp"], 120)
    fwd = {h: df["r"].rolling(h).sum().shift(-h) for h in (1, 5, 20)}                            # USDTWD change over the next h days
    ic = {c: {h: r4(S[c].corr(fwd[h]), 3) for h in fwd} for c in S.columns}
    # --- walk-forward strategy: each month, pick the signal, horizon and sign that worked best over the prior 252 days
    COST = 1.0                                                                                     # bp per unit of turnover (USDTWD spot spread ~0.003)
    CANDS = [(c, h) for c in S.columns for h in (1, 5, 20)]
    def pnl(pos, i0, i1):
        p = pos.iloc[i0:i1]; ret = df["r"].iloc[i0 + 1:i1 + 1].values; cr = df["carry_bp"].iloc[i0:i1].values
        g = p.values * (ret + cr); tc = np.abs(np.diff(np.r_[0, p.values])) * COST
        return g - tc
    def position(c, h, sign):
        """Hold the sign of the signal (z beyond +-0.5) for h days; long USDTWD = +1."""
        raw = np.sign(S[c].where(S[c].abs() > 0.5, 0)) * sign
        return raw.rolling(h, min_periods=1).mean().fillna(0)                                     # overlapping h-day holds, averaged
    months = sorted({k[:7] for k in dates})
    WARM = 252
    choice, strat = [], pd.Series(0.0, index=df.index)
    for mth in months:
        i0 = next(i for i, k in enumerate(dates) if k[:7] == mth); i1 = max(i for i, k in enumerate(dates) if k[:7] == mth)
        if i0 < WARM: continue
        best = None
        for c, h in CANDS:
            for sign in (1, -1):
                pos = position(c, h, sign); g = pnl(pos, i0 - WARM, i0 - 1)
                sh = g.mean() / (g.std() + 1e-9) * math.sqrt(252)
                if best is None or sh > best[0]: best = (sh, c, h, sign)
        choice.append({"month": mth, "signal": best[1], "h": best[2], "sign": best[3], "train_sharpe": r4(best[0], 2)})
        pos = position(best[1], best[2], best[3]); strat.iloc[i0:i1 + 1] = pos.iloc[i0:i1 + 1]
    # one fixed, economically motivated rule for comparison: follow foreign flows (inflow -> long TWD), 5-day sum, 5-day hold
    fixed = position("flow5", 5, -1)
    oos0 = next(i for i, k in enumerate(dates) if i >= WARM)
    def stats(pos, name):
        g = pnl(pos, oos0, len(dates) - 1); eqc = np.cumsum(g)
        dd = (eqc - np.maximum.accumulate(eqc)).min() if len(eqc) else 0
        act = pos.iloc[oos0:len(dates) - 1].values != 0
        hit = (g[act] > 0).mean() * 100 if act.any() else None
        t = g.mean() / (g.std(ddof=1) / math.sqrt(len(g))) if len(g) > 2 else None
        return {"name": name, "ann_bp": r4(g.mean() * 252, 0), "vol_bp": r4(g.std() * math.sqrt(252), 0), "sharpe": r4(g.mean() / (g.std() + 1e-9) * math.sqrt(252), 2),
                "maxdd_bp": r4(dd, 0), "hit": r4(hit, 0), "t": r4(t, 2), "turnover": r4(np.abs(np.diff(pos.iloc[oos0:].values)).sum() / max(1, (len(dates) - oos0) / 252), 1),
                "curve": lst(eqc, 1)}
    bench_long = pd.Series(1.0, index=df.index); bench_short = pd.Series(-1.0, index=df.index)
    res = [stats(strat, "Walk-forward model"), stats(fixed, "Follow foreign flows (5-day)"), stats(bench_long, "Always long USD (earns carry)"), stats(bench_short, "Always long TWD")]
    # --- current read
    k = dates[-1]; cur = {c: r4(S[c].iloc[-1], 2) for c in S.columns}
    lastc = choice[-1] if choice else None
    cur_pos = float(position(lastc["signal"], lastc["h"], lastc["sign"]).iloc[-1]) if lastc else 0.0
    fl5 = float(df["fini"].iloc[-5:].sum()); fl20 = float(df["fini"].iloc[-20:].sum())
    exp5 = float(beta / 10 * 0)  # placeholder, contemporaneous beta is not a forecast
    # conditional history: what USDTWD did over the next 5 days when 5-day flows were as weak/strong as now
    q = S["flow5"].iloc[-1]; band = S["flow5"].between(q - 0.5, q + 0.5) & fwd[5].notna()
    cond = fwd[5][band]
    regime = regime_block(df, COST)
    dump("flows", {"asof": k, "d": dates, "futoi": lst(df["foreign_net_oi"], 1) if "foreign_net_oi" in df else None, "usd": lst(df["usd"], 4), "fini": lst(df["fini"], 2), "cum": lst(cum, 1), "taiex": lst(df["taiex"], 1),
                   "roll60": lst(roll, 3), "beta_bp_per_10bn": r4(beta, 2), "corr0": r4(corr0, 3), "eqcorr": r4(eqcorr, 3), "lags": lags, "ic": ic,
                   "choice": choice, "results": res, "oos_start": dates[oos0], "current": cur, "pos": r4(cur_pos, 2), "pick": lastc,
                   "fl5": r4(fl5, 1), "fl20": r4(fl20, 1), "cond": {"n": int(band.sum()), "mean_bp": r4(cond.mean(), 1), "up_pct": r4((cond > 0).mean() * 100, 0)},
                   "carry_bp_yr": r4(df["carry_bp"].iloc[-1] * 252 / 1.0, 0), "has_futpos": "futpos5" in S.columns, "regime": regime})
    summary["flows"] = {"beta": beta, "corr0": corr0, "pos": cur_pos, "fl5": fl5, "fl20": fl20,
                        "regime_sig": regime["sig"][-1] if regime else None, "regime": regime["now"]["label"] if regime else None}


def regime_block(df, COST, N=20, WIN=250, TH=0.5, H=10, GAP=3):
    """TWD Flow Regime Signal: TWD rally vs sell-off regime from foreign equity money.
    Average of four z-scores (trailing WIN days, data known by the close of day t), each oriented so + = supports TWD:
      flow  foreign net buying of TWSE stocks, N-day sum
      fut   foreign institutions' TAIEX-futures net open interest, N-day change
      eq    TAIEX N-day return
      fx    USDTWD N-day change, inverted (TWD trend)
    Above +TH = TWD rally regime (short USDTWD), below -TH = sell-off regime (long USDTWD), flat in between.
    Signs are fixed in advance from the economics, never fitted, so the whole history is out of sample."""
    zz = lambda s: (s - s.rolling(WIN, min_periods=60).mean()) / s.rolling(WIN, min_periods=60).std()
    comp = pd.DataFrame({"flow": zz(df["fini"].rolling(N).sum()), "eq": zz(np.log(df["taiex"]).diff(N)), "fx": zz(-np.log(df["usd"]).diff(N))}, index=df.index)
    if "foreign_net_oi" in df: comp["fut"] = zz(df["foreign_net_oi"].diff(N))
    comp = comp[[c for c in ("flow", "fut", "eq", "fx") if c in comp]]
    sig = comp.mean(axis=1).where(comp.notna().sum(axis=1) >= 3)
    reg = pd.Series(np.where(sig > TH, 1, np.where(sig < -TH, -1, 0)), index=df.index).where(sig.notna())
    dates = list(df.index); i0 = int(np.argmax(sig.notna().values)); n = len(dates)
    # position decided at the Taipei close of t, earns t+1 USDTWD move plus carry; +1 = long USDTWD
    pos = (-reg).fillna(0)
    r, cr = df["r"].values, df["carry_bp"].values
    g = np.zeros(n)
    for i in range(i0 + 1, n):
        g[i] = pos.iloc[i - 1] * (r[i] + cr[i - 1]) - abs(pos.iloc[i - 1] - (pos.iloc[i - 2] if i >= 2 else 0)) * COST
    gl = g[i0 + 1:]; cum = np.r_[np.zeros(i0 + 1), np.cumsum(gl)]
    bh = np.r_[np.zeros(i0 + 1), np.cumsum(-(r[i0 + 1:]) - cr[i0:n - 1])]           # always long TWD, the regime's natural benchmark
    act = pos.iloc[i0:n - 1].values != 0
    gact = gl[act]
    # hit rates: TWD move over the next H sessions after each regime day
    twd = -df["r"]; fwdH = twd.rolling(H).sum().shift(-H)
    hr = {}
    for k, nm in ((1, "rally"), (-1, "selloff")):
        m = (reg == k) & fwdH.notna(); hr[nm] = {"n": int(m.sum()), "hit": r4(((fwdH[m] * k) > 0).mean() * 100, 0) if m.any() else None, "avg_bp": r4((fwdH[m] * k).mean(), 1) if m.any() else None}
    # episodes: runs of one regime, bridging up to GAP neutral sessions; P&L from the day after entry to the day after the last regime day
    eps, cur, gap = [], None, 0
    for i in range(i0, n):
        v = reg.iloc[i]
        if cur and v == cur["reg"]: cur["e"] = i; gap = 0; continue
        if cur and v == 0 and gap < GAP: gap += 1; continue
        if cur: eps.append(cur); cur = None
        gap = 0
        if v in (1, -1): cur = {"reg": int(v), "s": i, "e": i}
    if cur: eps.append(cur)
    out_eps = []
    for e in eps:
        s, e_ = e["s"], e["e"]; x = min(e_ + 1, n - 1); open_ = e is eps[-1] and reg.iloc[-1] == e["reg"]
        move = (np.log(df["usd"].iloc[x]) - np.log(df["usd"].iloc[s])) * -1e4              # + = TWD stronger
        pl = float(g[s + 1:x + 1].sum())
        out_eps.append({"reg": e["reg"], "start": dates[s], "end": dates[e_], "exit": dates[x], "days": int(sum(reg.iloc[s:e_ + 1] == e["reg"])), "span": e_ - s + 1,
                        "usd0": r4(df["usd"].iloc[s], 3), "usd1": r4(df["usd"].iloc[x], 3), "twd_bp": r4(move, 0), "pnl_bp": r4(pl, 0),
                        "flow_bn": r4(df["fini"].iloc[s:e_ + 1].sum(), 0), "peak": r4(sig.iloc[s:e_ + 1].abs().max() * e["reg"], 2),
                        "right": bool(move * e["reg"] > 0), "open": bool(open_)})
    closed = [e for e in out_eps if not e["open"]]
    # how each ingredient fares alone with the same rule (for attribution, not selection)
    def alone(s):
        rg = pd.Series(np.where(s > TH, 1, np.where(s < -TH, -1, 0)), index=df.index).where(s.notna()); p = (-rg).shift(1).fillna(0)
        x = (p * (df["r"] + df["carry_bp"].shift(1).fillna(0))).iloc[i0 + 1:]
        return {"ann_bp": r4(x.mean() * 252, 0), "sharpe": r4(x.mean() / (x.std() + 1e-9) * math.sqrt(252), 2), "corr10": r4(s.corr(fwdH), 3)}
    k = sig.iloc[-1]; now = int(reg.iloc[-1]); streak = 0
    for v in reversed(reg.values):
        if v == now: streak += 1
        else: break
    label = {1: "TWD rally", -1: "TWD sell-off", 0: "Neutral"}[now]
    yrs = len(gl) / 252
    stats = {"from": dates[i0 + 1], "ann_bp": r4(gl.mean() * 252, 0), "vol_bp": r4(gl.std() * math.sqrt(252), 0), "sharpe": r4(gl.mean() / (gl.std() + 1e-9) * math.sqrt(252), 2),
             "t": r4(gl.mean() / (gl.std(ddof=1) / math.sqrt(len(gl))), 2), "maxdd_bp": r4((cum - np.maximum.accumulate(cum)).min(), 0), "total_bp": r4(cum[-1], 0),
             "bh_bp": r4(bh[-1], 0), "in_mkt": r4(act.mean() * 100, 0), "day_hit": r4((gact > 0).mean() * 100, 0) if len(gact) else None,
             "eps": len(closed), "eps_right": sum(e["right"] for e in closed), "eps_win": sum(e["pnl_bp"] > 0 for e in closed),
             "eps_avg_bp": r4(np.mean([e["pnl_bp"] for e in closed]), 0) if closed else None, "hit": hr, "H": H, "years": r4(yrs, 1),
             "top": [{"d": dates[i0 + 1 + j], "bp": r4(gl[j], 0)} for j in np.argsort(np.abs(gl))[::-1][:2]], "ex_top5_bp": r4(cum[-1] - np.sort(gl)[::-1][:5].sum(), 0)}
    return {"asof": dates[-1], "d": dates[i0:], "sig": lst(sig.iloc[i0:], 3), "usd": lst(df["usd"].iloc[i0:], 3),
            "comp": {c: lst(comp[c].iloc[i0:], 2) for c in comp}, "cum": lst(cum[i0:], 1), "bh": lst(bh[i0:], 1),
            "now": {"sig": r4(k, 2), "reg": now, "label": label, "streak": streak, "comp": {c: r4(comp[c].iloc[-1], 2) for c in comp}},
            "stats": stats, "episodes": out_eps[-10:][::-1], "alone": {c: alone(comp[c]) for c in comp},
            "params": {"N": N, "WIN": WIN, "TH": TH, "GAP": GAP, "cost_bp": COST}}


if os.path.exists(f"{RAW}/fini.csv"):
    try: flows_block()
    except Exception as e: print("flows failed", repr(e))
# ==================================================================== 2330 futures vs spot
try:
    rows = json.load(open(f"{RAW}/tsmc_futures.json"))
    T = rd("tsmc"); DV = pd.read_csv(f"{RAW}/tsmc_div.csv") if os.path.exists(f"{RAW}/tsmc_div.csv") else None
    fdate = rows[0]["Date"]; fd = f"{fdate[:4]}-{fdate[4:6]}-{fdate[6:]}"
    S0 = float(T.loc[:fd, "close"].iloc[-1]); sdate = T.loc[:fd].index[-1]
    try:
        tw = json.load(open(f"{RAW}/twse_2330.json")); m = [x for x in tw.get("data", []) if x[0].replace("/", "-") == fd]
        if m: S0, sdate = float(m[0][6].replace(",", "")), fd
    except Exception: pass
    def expiry(ym):                                                                           # third Wednesday of the contract month
        y, mth = int(ym[:4]), int(ym[4:6]); d1 = dt.date(y, mth, 1); return d1 + dt.timedelta(days=(2 - d1.weekday()) % 7 + 14)
    divs = []
    if DV is not None and len(DV):
        lastdiv = float(DV["amount"].iloc[-1]); hist = DV[DV["date"] >= str(int(fd[:4]) - 2)]
        for _, r in hist.iterrows():                                                          # same calendar slots next year(s), at the latest amount
            for add in (1, 2):
                dd = pd.Timestamp(r["date"]) + pd.DateOffset(years=add)
                if dd > pd.Timestamp(fd) and dd.strftime("%m") not in [x[0].strftime("%m") + str(x[0].year) for x in divs]:
                    divs.append((dd, lastdiv))
        divs = sorted({(x.strftime("%Y-%m"), a): x for x, a in divs}.values())
        divs = sorted(set((pd.Timestamp(x.strftime("%Y-%m-15")), lastdiv) for x in divs))
    r3m = float(E["3M"].iloc[-1]) / 100
    out, spreads = [], []
    def fair(ym):
        ex = expiry(ym); n = (ex - pd.Timestamp(fd).date()).days
        pvd = sum(a / (1 + r3m * (dd - pd.Timestamp(fd)).days / 365) for dd, a in divs if pd.Timestamp(fd) < dd <= pd.Timestamp(ex))
        return (S0 - pvd) * (1 + r3m * n / 365)
    for r in [x for x in rows if "/" in x["ContractMonth(Week)"]]:                           # calendar spreads: far minus near
        a, b = r["ContractMonth(Week)"].split("/"); px = r["Last"] if r["Last"] not in ("-", "", "NULL") else None
        spreads.append({"contract": r["Contract"], "near": a, "far": b, "session": "Regular" if r["TradingSession"] == "一般" else "After-hours",
                        "last": r4(float(px), 1) if px else None, "theo": r4(fair(b) - fair(a), 1), "volume": int(r["Volume"]) if r["Volume"].isdigit() else None,
                        "bid": r["BestBid"], "ask": r["BestAsk"]})
    for r in [x for x in rows if "/" not in x["ContractMonth(Week)"]]:
        ym = r["ContractMonth(Week)"]; ex = expiry(ym); n = (ex - pd.Timestamp(fd).date()).days
        last_ = float(r["Last"]) if r["Last"] not in ("-", "", "NULL") else None
        sett = float(r["SettlementPrice"]) if r["SettlementPrice"] not in ("-", "", "NULL") else None
        px = sett or last_
        pvd = sum(a / (1 + r3m * (dd - pd.Timestamp(fd)).days / 365) for dd, a in divs if pd.Timestamp(fd) < dd <= pd.Timestamp(ex))
        fv = (S0 - pvd) * (1 + r3m * n / 365)
        out.append({"contract": r["Contract"], "size": 2000 if r["Contract"] == "CDF" else 100, "month": ym, "expiry": ex.isoformat(), "days": n,
                    "session": "Regular" if r["TradingSession"] == "一般" else "After-hours", "last": last_, "settle": sett,
                    "chg": r4(float(r["Change"]) if r["Change"] not in ("-", "") else None, 1), "chg_pct": r["%"],
                    "volume": int(r["Volume"]) if r["Volume"].isdigit() else None, "oi": int(r["OpenInterest"]) if r["OpenInterest"].isdigit() else None,
                    "bid": r["BestBid"], "ask": r["BestAsk"], "basis": r4(px - S0, 1) if px else None, "basis_pct": r4((px / S0 - 1) * 100, 2) if px else None,
                    "carry_ann": r4((px / (S0 - pvd) - 1) * 365 / max(n, 1) * 100, 2) if px and n > 3 and r["TradingSession"] == "一般" else None,      # ex-dividend carry, comparable with the TWD rate
                    "divs": r4(pvd, 2), "fair": r4(fv, 1), "rich": r4(px - fv, 1) if px else None, "rich_pct": r4((px / fv - 1) * 100, 2) if px else None})
    out.sort(key=lambda x: (x["contract"] != "CDF", x["session"] != "Regular", x["month"]))
    dump("tsmc", {"asof": fd, "spot": S0, "spot_date": sdate, "r3m": r4(r3m * 100, 3), "divs": [[d_.strftime("%Y-%m-%d"), a] for d_, a in divs],
                  "rows": out, "spreads": spreads, "spot_hist": {"d": list(T.index[-260:]), "c": lst(T["close"].iloc[-260:], 1)}})
    summary["tsmc"] = {"spot": S0, "front": next((x for x in out if x["contract"] == "CDF" and x["session"] == "Regular"), None)}
except Exception as e:
    print("tsmc failed", e)

json.dump(summary, open(f"{OUT}/summary.json", "w"), indent=1, default=float)
print(json.dumps(summary, indent=1, default=str)[:3000])
if os.path.exists(f"{OUT}/flows.json"):
    fl_ = json.load(open(f"{OUT}/flows.json"))
    for r in fl_["results"]: print(r["name"], {k: v for k, v in r.items() if k != "curve"})
    print("lags", fl_["lags"]); print("choices", [(c["month"], c["signal"], c["h"], c["sign"]) for c in fl_["choice"][-6:]])
