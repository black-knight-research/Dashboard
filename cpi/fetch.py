"""Download CPI components (BLS) and external drivers (EIA weekly/daily, Zillow monthly) for the bottom-up CPI model.
Runs on GitHub Actions; writes cpi/data/*.csv and *.json. Each source is optional: failures are logged."""
import csv, io, json, os, re, time, urllib.request
import pandas as pd

OUT = "cpi/data"; os.makedirs(OUT, exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0 research (rex.dashboard.research@gmail.com)", "Accept": "*/*"}
log = []

def get(url, data=None, hdr=None, tries=3, binary=False):
    err = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers={**UA, **(hdr or {})})
            b = urllib.request.urlopen(req, timeout=40).read()
            return b if binary else b.decode("utf-8", "replace")
        except Exception as e:
            err = e; time.sleep(3 * (i + 1))
    raise err

# ---------------- BLS: CPI components SA + NSA, PPI food, average prices (monthly)
BLS = {
    "CUSR0000SA0": "all_sa", "CUSR0000SA0L1E": "core_sa", "CUSR0000SAF1": "food_sa", "CUSR0000SAF11": "foodhome_sa",
    "CUSR0000SEFV": "foodaway_sa", "CUSR0000SA0E": "energy_sa", "CUSR0000SETB01": "gas_sa", "CUSR0000SEHF01": "elec_sa",
    "CUSR0000SEHF02": "ugas_sa", "CUSR0000SAH1": "shelter_sa", "CUSR0000SEHA": "rent_sa", "CUSR0000SEHC": "oer_sa",
    "CUSR0000SACE": "ecomm_sa",
    "CUUR0000SA0": "all_nsa", "CUUR0000SA0L1E": "core_nsa", "CUUR0000SAF1": "food_nsa", "CUUR0000SA0E": "energy_nsa",
    "CUUR0000SETB01": "gas_nsa", "CUUR0000SEHF01": "elec_nsa", "CUUR0000SEHF02": "ugas_nsa", "CUUR0000SAH1": "shelter_nsa",
    "CUUR0000SACE": "ecomm_nsa",
    "WPSFD4111": "ppi_consumer_food", "WPU02": "ppi_processed_food", "APU000072610": "avgprice_elec_kwh",
    "APU000074714": "avgprice_gas_gal",
}
ids = list(BLS); THIS_YEAR = pd.Timestamp.today().year
bls = {}
for chunk in (ids[:25], ids[25:]):
    for (y0, y1) in [(str(y), str(min(y + 9, THIS_YEAR))) for y in range(2017, THIS_YEAR + 1, 10)]:   # keyless API: 10 years per call
        try:
            j = json.loads(get("https://api.bls.gov/publicAPI/v2/timeseries/data/",
                               json.dumps({"seriesid": chunk, "startyear": y0, "endyear": y1}).encode(), {"Content-Type": "application/json"}))
            for s in j["Results"]["series"]:
                rows = {}
                for d in s["data"]:
                    if d["period"].startswith("M") and d["period"] != "M13":
                        try: rows[f"{d['year']}-{d['period'][1:]}-01"] = float(d["value"])
                        except ValueError: pass  # '-' = not available (e.g. Oct 2025)
                bls.setdefault(BLS[s["seriesID"]], {}).update(rows)
            log.append(f"BLS chunk ok: {j.get('message')}")
        except Exception as e:
            log.append(f"BLS chunk failed: {e}")
        time.sleep(1)
pd.DataFrame(bls).sort_index().to_csv(f"{OUT}/bls_monthly.csv", index_label="date")
log.append(f"BLS series: {len(bls)} " + ", ".join(f"{k}:{len(v)}" for k, v in bls.items()))

# ---------------- BLS relative importance (December weights) by year
ri = {}
LABELS = {"All items less food and energy": "core", "Food": "food", "Energy": "energy", "Gasoline (all types)": "gas",
          "Electricity": "elec", "Utility (piped) gas service": "ugas", "Shelter": "shelter", "Energy commodities": "ecomm"}
for yr in range(2016, THIS_YEAR):
    try:
        t = get(f"https://www.bls.gov/cpi/tables/relative-importance/{yr}.htm")
        txt = re.sub(r"<[^>]+>", "|", t)
        txt = re.sub(r"\|\s*\|+", "|", re.sub(r"\s+", " ", txt))
        out = {}
        for lab, k in LABELS.items():
            m = re.search(r"\|\s*" + re.escape(lab) + r"\s*\|\s*([\d.]+)\s*\|", txt)
            if m: out[k] = float(m.group(1))
        ri[yr] = out
    except Exception as e:
        log.append(f"RI {yr} failed: {e}")
    time.sleep(0.5)
json.dump(ri, open(f"{OUT}/relative_importance.json", "w"), indent=1)
log.append("RI: " + json.dumps(ri))

# ---------------- EIA weekly / daily prices
EIA = {"gas_regular_w": "https://www.eia.gov/dnav/pet/hist_xls/EMM_EPMR_PTE_NUS_DPGw.xls",
       "diesel_w": "https://www.eia.gov/dnav/pet/hist_xls/EMD_EPD2D_PTE_NUS_DPGw.xls",
       "wti_d": "https://www.eia.gov/dnav/pet/hist_xls/RWTCd.xls",
       "brent_d": "https://www.eia.gov/dnav/pet/hist_xls/RBRTEd.xls",
       "henryhub_d": "https://www.eia.gov/dnav/ng/hist_xls/RNGWHHDd.xls"}
for name, url in EIA.items():
    try:
        b = get(url, binary=True)
        df = pd.read_excel(io.BytesIO(b), sheet_name="Data 1", skiprows=2)
        df.columns = ["date", "value"] + list(df.columns[2:])
        df = df[["date", "value"]].dropna()
        df["date"] = pd.to_datetime(df["date"]).dt.strftime("%Y-%m-%d")
        df[df["date"] >= "2016-01-01"].to_csv(f"{OUT}/{name}.csv", index=False)
        log.append(f"EIA {name}: {len(df)} rows, last {df['date'].iloc[-1]} = {df['value'].iloc[-1]}")
    except Exception as e:
        log.append(f"EIA {name} failed: {e}")

# ---------------- Zillow Observed Rent Index (national)
for name, url in [("zori", "https://files.zillowstatic.com/research/public_csvs/zori/Metro_zori_uc_sfrcondomfr_sm_month.csv"),
                  ("zori_sa", "https://files.zillowstatic.com/research/public_csvs/zori/Metro_zori_uc_sfrcondomfr_sm_sa_month.csv")]:
    try:
        rows = list(csv.reader(io.StringIO(get(url))))
        hdr = rows[0]; us = next(r for r in rows[1:] if r[2] == "United States")
        with open(f"{OUT}/{name}.csv", "w") as f:
            f.write("date,value\n")
            for i, h in enumerate(hdr):
                if h[:2] == "20" and us[i]: f.write(f"{h[:7]}-01,{us[i]}\n")
        log.append(f"Zillow {name} ok, last {hdr[-1]}")
    except Exception as e:
        log.append(f"Zillow {name} failed: {e}")

print("\n".join(log))
open(f"{OUT}/fetch_log.txt", "w").write("\n".join(log))
