"""Turn cpi/results.json + cpi/backtest.csv + cpi/data into the JSON files the Inflation section reads (inflation/data)."""
import json, datetime as dt
import numpy as np, pandas as pd
OUT = "inflation/data"
res = json.load(open("cpi/results.json"))
R = pd.read_csv("cpi/backtest.csv", index_col=0)
num = lambda v, d=3: None if v is None or not np.isfinite(v) else round(float(v), d)

bt = []
for m, r in R.iterrows():
    row = {"month": m + "-01", "actual": num(r["act_all"]), "v1": num(r["v1_all"]), "v2": num(r["v2_all"]), "v3": num(r["v3_all"]),
           "actual_core": num(r["act_core"]), "v3_core": num(r["v3_core"])}
    for k in ["gas", "food", "elec", "ugas", "shelter", "cxs"]:
        row[f"v3_{k}"] = num(r.get(f"v3_{k}")); row[f"act_{k}"] = num(r.get(f"act_{k}"))
    bt.append(row)
json.dump(bt, open(f"{OUT}/backtest.json", "w"))

LAB = {"v1": "v1 Naive (pump change, no seasonal; others = last 3 months)",
       "v2": "v2 Fitted drivers (ridge on external prices + gasoline seasonal factor)",
       "v3": "v3 Fine-tuned (candidate models weighted by real-time accuracy)"}
acc = [{"version": v, "label": LAB[v], "mae": s["mae_all"], "rmse": s["rmse_all"], "bias": s["bias_all"], "mae_core": s["mae_core"],
        "exact": int(s["exact_0.1"].split("/")[0]), "months": s["n"]} for v, s in res["summary"].items()]
json.dump(acc, open(f"{OUT}/accuracy.json", "w"))

fw = res["nov2026_final_week"]; w, c = fw["weights"], fw["components"]
tot = sum(w[k] for k in ["food", "gas", "oec", "elec", "ugas", "core"])
names = [("gas", "Gasoline"), ("oec", "Diesel & fuel oil"), ("elec", "Electricity"), ("ugas", "Utility (piped) gas"),
         ("food", "Food"), ("shelter", "Shelter (rent + OER)"), ("cxs", "Core excluding shelter")]
br = [{"component": n, "weight": round(w[k] / tot * 100, 2), "mom": round(c[k], 2), "contribution": round(w[k] / tot * c[k], 3)} for k, n in names]
json.dump(br, open(f"{OUT}/nov_breakdown.json", "w"))

json.dump([{"dec_gas_price": float(g), "headline": v["all"], "core": v["core"], "gasoline_sa": v["gas"]}
           for g, v in sorted(res["dec2026_scenarios"].items(), key=lambda x: float(x[0]))], open(f"{OUT}/dec_scenarios.json", "w"))

g = pd.read_csv("cpi/data/gas_regular_w.csv", parse_dates=["date"]).set_index("date")["value"]
d = pd.read_csv("cpi/data/diesel_w.csv", parse_dates=["date"]).set_index("date")["value"]
W = pd.DataFrame({"gasoline": g, "diesel": d}).loc["2024-06-01":]
json.dump([{"week": t.strftime("%Y-%m-%d"), "gasoline": num(r.gasoline), "diesel": num(r.diesel)} for t, r in W.iterrows()],
          open(f"{OUT}/weekly_fuel.json", "w"))

last = lambda f: pd.read_csv(f"cpi/data/{f}")["date"].dropna().iloc[-1]
zl = pd.read_csv("cpi/data/zori_sa.csv").dropna()["date"].iloc[-1]
meta = {"updated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "now_month": res["now_month"] + "-01", "next_month": res["next_month"] + "-01",
        "last_cpi": res["last_actual"] + "-01", "gas_last": last("gas_regular_w.csv"), "brent_last": last("brent_d.csv"),
        "hh_last": last("henryhub_d.csv"), "zori_last": zl, "pump_avg": fw["pump_avg"], "pump_weeks": fw["pump_weeks"],
        "latest_gas": res["latest_gas"], "next_drivers_mtd": res["dec_drivers_mtd"], "prev_pump": res["pump_oct"],
        "accuracy_months": acc[-1]["months"]}
json.dump(meta, open(f"{OUT}/meta.json", "w"), indent=1)
print(json.dumps(meta, indent=1)); print(json.dumps(br)); print(open(f"{OUT}/dec_scenarios.json").read())
