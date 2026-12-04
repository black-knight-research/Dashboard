"""Download every input for the bottom-up nonfarm payrolls nowcast. Runs on GitHub Actions; writes nfp/data/*.
Each source is optional: failures are logged to nfp/data/fetch_log.txt and the model uses what arrived.

National hiring/firing flow:  initial + continuing jobless claims (DOL, weekly), ADP private payrolls,
  JOLTS hires/layoffs/quits/openings, Indeed job postings (daily), federal government and temp-help payrolls,
  regional Fed manufacturing employment indexes (Philadelphia, New York).
All 50 states + DC:  weekly initial and continuing claims (NSA) and monthly nonfarm payrolls (SA).
Target:  real-time payroll vintages (ALFRED first, Philadelphia Fed real-time data set as fallback)."""
import io, json, os, time, urllib.request, urllib.parse
import pandas as pd

OUT = "nfp/data"; os.makedirs(OUT, exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0 research (rex.dashboard.research@gmail.com)", "Accept": "*/*"}
log = []
STATES = ["AL","AK","AZ","AR","CA","CO","CT","DE","DC","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS",
          "MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY"]

def get(url, tries=4, binary=False):
    err = None
    for i in range(tries):
        try:
            b = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read()
            return b if binary else b.decode("utf-8", "replace")
        except Exception as e:
            err = e; time.sleep(3 * (i + 1))
    raise err

def fred(ids, start="2008-01-01"):
    """fredgraph.csv needs no API key; several ids per call."""
    t = get("https://fred.stlouisfed.org/graph/fredgraph.csv?" + urllib.parse.urlencode({"id": ",".join(ids), "cosd": start}))
    df = pd.read_csv(io.StringIO(t))
    df = df.rename(columns={df.columns[0]: "date"}).set_index("date")
    return df.apply(pd.to_numeric, errors="coerce")

def fred_many(ids, name, batch=10):
    frames = []
    for i in range(0, len(ids), batch):
        chunk = ids[i:i + batch]
        try:
            frames.append(fred(chunk)); time.sleep(1)
        except Exception as e:
            for one in chunk:   # retry one at a time so one bad id does not sink the batch
                try: frames.append(fred([one])); time.sleep(0.5)
                except Exception as e2: log.append(f"FRED {one} failed: {e2}")
    if not frames: log.append(f"{name}: nothing"); return None
    df = pd.concat(frames, axis=1).sort_index()
    df.to_csv(f"{OUT}/{name}.csv")
    log.append(f"{name}: {df.shape[1]} series, {df.index.min()}..{df.index.max()}; missing: {[c for c in ids if c not in df.columns]}")
    return df

NATIONAL = {
    "PAYEMS": "total nonfarm (latest vintage)", "USPRIV": "private", "CES9091000001": "federal government",
    "TEMPHELPS": "temporary help", "ICSA": "initial claims SA (weekly)", "CCSA": "continuing claims SA (weekly)",
    "IC4WSA": "initial claims 4-wk avg", "NPPTTL": "ADP private payrolls", "JTSHIL": "JOLTS hires", "JTSLDL": "JOLTS layoffs",
    "JTSQUL": "JOLTS quits", "JTSJOL": "JOLTS openings", "IHLIDXUS": "Indeed postings (daily)", "UNRATE": "unemployment rate",
    "NOEDFSA066MSFRBPHI": "Philadelphia Fed employees index", "NEDFSA066MSFRBNY": "Empire State employees index",
    "CES0500000003": "avg hourly earnings", "AWHAETP": "avg weekly hours",
}
fred_many(list(NATIONAL), "national")
fred_many([f"{s}ICLAIMS" for s in STATES], "state_iclaims")
fred_many([f"{s}CCLAIMS" for s in STATES], "state_cclaims")
fred_many([f"{s}NA" for s in STATES], "state_payrolls")

# ---------------- real-time payroll vintages
ok = False
try:   # ALFRED: one column per vintage date
    url = "https://alfred.stlouisfed.org/graph/alfredgraph.csv?" + urllib.parse.urlencode({"id": "PAYEMS", "cosd": "2009-01-01", "vintage_date": "2024-12-06"})
    t = get(url); log.append("ALFRED probe: " + t[:200].replace("\n", " | "))
except Exception as e:
    log.append(f"ALFRED probe failed: {e}")
for url in ["https://www.philadelphiafed.org/-/media/FRBP/Assets/Surveys-And-Data/real-time-data/data-files/xlsx/employMvMonthly.xlsx",
            "https://www.philadelphiafed.org/-/media/frbp/assets/surveys-and-data/real-time-data/data-files/xlsx/employmvmonthly.xlsx"]:
    try:
        b = get(url, binary=True)
        df = pd.read_excel(io.BytesIO(b))
        df.to_csv(f"{OUT}/payems_vintages.csv", index=False)
        log.append(f"Philadelphia Fed vintages: {df.shape}, first cols {list(df.columns[:3])}, last {list(df.columns[-3:])}")
        ok = True; break
    except Exception as e:
        log.append(f"Philadelphia Fed {url[-30:]} failed: {e}")

# BLS public API (no key): official first-release style check of latest prints + national hires context
try:
    j = json.loads(get("https://api.bls.gov/publicAPI/v2/timeseries/data/CES0000000001"))
    rows = [(f"{d['year']}-{d['period'][1:]}-01", d["value"], d.get("footnotes")) for d in j["Results"]["series"][0]["data"]]
    pd.DataFrame(rows, columns=["date", "value", "notes"]).to_csv(f"{OUT}/bls_ces.csv", index=False)
    log.append(f"BLS CES: {len(rows)} rows, latest {rows[0][:2]}")
except Exception as e:
    log.append(f"BLS CES failed: {e}")

print("\n".join(log)); open(f"{OUT}/fetch_log.txt", "w").write("\n".join(log) + "\n")
