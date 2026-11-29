"""Download CPI components and external drivers (weekly where available) for the bottom-up CPI model.
Runs on GitHub Actions; writes cpi/data/*.csv. Each series is optional: failures are logged, not fatal."""
import csv, io, os, sys, time, urllib.request

OUT = "cpi/data"
os.makedirs(OUT, exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0 (research script)"}

FRED = {
    # CPI, seasonally adjusted
    "CPIAUCSL": "cpi_all_sa", "CPILFESL": "cpi_core_sa", "CUSR0000SAF1": "cpi_food_sa",
    "CUSR0000SAF11": "cpi_foodhome_sa", "CUSR0000SEFV": "cpi_foodaway_sa", "CUSR0000SA0E": "cpi_energy_sa",
    "CUSR0000SETB01": "cpi_gas_sa", "CUSR0000SEHF01": "cpi_elec_sa", "CUSR0000SEHF02": "cpi_ugas_sa",
    "CUSR0000SAH1": "cpi_shelter_sa", "CUSR0000SEHA": "cpi_rent_sa", "CUSR0000SEHC": "cpi_oer_sa",
    "CUSR0000SACE": "cpi_ecomm_sa", "CUSR0000SEHE": "cpi_fueloil_sa", "CUSR0000SAS2RS": "cpi_coreserv_exrent_sa",
    # CPI, not seasonally adjusted (for seasonal factors)
    "CPIAUCNS": "cpi_all_nsa", "CUUR0000SETB01": "cpi_gas_nsa", "CUUR0000SAF1": "cpi_food_nsa",
    "CUUR0000SEHF01": "cpi_elec_nsa", "CUUR0000SEHF02": "cpi_ugas_nsa", "CUUR0000SAH1": "cpi_shelter_nsa",
    "CUUR0000SA0LFE": "cpi_core_nsa",
    # weekly / daily external drivers
    "GASREGW": "w_gas_regular", "GASDESW": "w_diesel", "WCOILWTICO": "w_wti", "DHHNGSP": "d_henryhub",
    "WCOILBRENTEU": "w_brent",
    # monthly external drivers
    "WPSFD4111": "m_ppi_consumer_food", "WPU02": "m_ppi_processed_food", "PFOODINDEXM": "m_imf_food",
    "WPU0543": "m_ppi_electric_power", "APU000072610": "m_avg_price_elec_kwh",
}

def get(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return r.read().decode("utf-8", "replace")
        except Exception as e:
            err = e; time.sleep(3 * (i + 1))
    raise err

ok, bad = [], []
for sid, name in FRED.items():
    try:
        t = get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={sid}&cosd=2016-01-01")
        rows = list(csv.reader(io.StringIO(t)))
        if len(rows) < 10: raise ValueError("too few rows")
        with open(f"{OUT}/{name}.csv", "w") as f:
            f.write("date,value\n")
            for d, v in rows[1:]:
                f.write(f"{d},{'' if v in ('.', '') else v}\n")
        ok.append(f"{name}({len(rows)-1}, last {rows[-1][0]})")
    except Exception as e:
        bad.append(f"{sid}:{e}")
    time.sleep(0.5)

# Zillow Observed Rent Index (national, smoothed, all homes + multifamily)
for url, name in [("https://files.zillowstatic.com/research/public_csvs/zori/Metro_zori_uc_sfrcondomfr_sm_month.csv", "m_zori"),
                  ("https://files.zillowstatic.com/research/public_csvs/zori/Metro_zori_uc_sfrcondomfr_sm_sa_month.csv", "m_zori_sa")]:
    try:
        t = get(url)
        rows = list(csv.reader(io.StringIO(t)))
        hdr = rows[0]; us = next(r for r in rows[1:] if r[2] == "United States")
        dates = [h for h in hdr if h[:2] == "20"]
        with open(f"{OUT}/{name}.csv", "w") as f:
            f.write("date,value\n")
            for d in dates:
                v = us[hdr.index(d)]
                f.write(f"{d[:7]}-01,{v}\n")
        ok.append(f"{name}({len(dates)}, last {dates[-1]})")
    except Exception as e:
        bad.append(f"{name}:{e}")

print("OK:", *ok, sep="\n  ")
print("FAILED:", *bad, sep="\n  ")
