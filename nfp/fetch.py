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

def fred_many(ids, name, batch=10, start="2008-01-01"):
    frames = []
    for i in range(0, len(ids), batch):
        chunk = ids[i:i + batch]
        try:
            frames.append(fred(chunk, start)); time.sleep(1)
        except Exception as e:
            for one in chunk:   # retry one at a time so one bad id does not sink the batch
                try: frames.append(fred([one], start)); time.sleep(0.5)
                except Exception as e2: log.append(f"FRED {one} failed: {e2}")
    if not frames: log.append(f"{name}: nothing"); return None
    df = pd.concat(frames, axis=1).sort_index()
    df.to_csv(f"{OUT}/{name}.csv")
    log.append(f"{name}: {df.shape[1]} series, {df.index.min()}..{df.index.max()}; missing: {[c for c in ids if c not in df.columns]}")
    return df

NATIONAL = {
    "PAYEMS": "total nonfarm (latest vintage)", "USPRIV": "private", "CES9091000001": "federal government",
    "TEMPHELPS": "temporary help", "ICSA": "initial claims SA (weekly)", "CCSA": "continuing claims SA (weekly)",
    "IC4WSA": "initial claims 4-wk avg", "JTSHIL": "JOLTS hires", "JTSLDL": "JOLTS layoffs",
    "JTSQUL": "JOLTS quits", "JTSJOL": "JOLTS openings", "IHLIDXUS": "Indeed postings (daily)", "UNRATE": "unemployment rate",
    "ADPMNUSNERSA": "ADP private payrolls (current series)", "ADPWNUSNERSA": "ADP weekly pulse",
    "CES0500000003": "avg hourly earnings", "AWHAETP": "avg weekly hours",
}
fred_many(list(NATIONAL), "national")
# hiring strength that does not depend on layoffs: job postings by occupation (Indeed, daily) and ADP by firm size
INDEED = ["RETA", "DRIV", "LOADSTOC", "FOODPREPSERV", "CLEASANI", "CUSTSERV", "CONS", "NURS", "PERSCAREHOMEHEAL", "HOSPTOUR",
          "PRODMANU", "INSTMAIN", "SALE", "ACCO", "ADMIASSI", "BAFI", "SOFTDEVE", "MARK", "EDUCINST", "CHIL", "MEDITECH", "SECUPUBLSAFE"]
fred_many([f"IHLIDXUSTP{c}" for c in INDEED], "indeed_sectors", start="2020-01-01")
fred_many(["ADPMES1T19ENERSA", "ADPMES20T49ENERSA", "ADPMES50T249ENERSA", "ADPMES250T499ENERSA", "ADPMES500PENERSA"], "adp_size")
fred_many([f"{s}ICLAIMS" for s in STATES], "state_iclaims")
fred_many([f"{s}CCLAIMS" for s in STATES], "state_cclaims")
fred_many([f"{s}NA" for s in STATES], "state_payrolls")

# ---------------- real-time vintages from ALFRED (no key needed): the data exactly as known on a given day
def release_rule(m):
    """Employment Situation for month m: the third Friday after the week containing the 12th (Sun-Sat)."""
    d12 = pd.Timestamp(m.year, m.month, 12); sat = d12 + pd.Timedelta(days=(5 - d12.weekday()) % 7)
    return sat + pd.Timedelta(days=20)

CACHE = {}
def cached(sid):
    if sid not in CACHE:
        try:
            CACHE[sid] = pd.read_csv(f"{OUT}/vint_{sid.lower()}.csv", index_col=0); CACHE[sid].index = CACHE[sid].index.astype(str)
        except Exception: CACHE[sid] = pd.DataFrame()
        CACHE[sid].columns = [str(c) for c in CACHE[sid].columns]
    return CACHE[sid]

def alfred(sid, dates, start="2008-01-01"):
    """Vintages for the given days; past vintages never change, so ones already on disk are reused."""
    C = cached(sid); have = {d: d.replace("-", "") for d in dates if d.replace("-", "") in C.columns and d < (pd.Timestamp.today() - pd.Timedelta(days=3)).strftime("%Y-%m-%d")}
    out = {v: C[v] for v in have.values()}
    dates = [d for d in dates if d not in have]
    for i in range(0, len(dates), 1):          # ALFRED returns one vintage per request
        chunk = dates[i:i + 1]
        try:
            t = get("https://alfred.stlouisfed.org/graph/alfredgraph.csv?" + urllib.parse.urlencode(
                {"id": sid, "cosd": start, "vintage_date": ",".join(chunk)}))
            df = pd.read_csv(io.StringIO(t)); df = df.rename(columns={df.columns[0]: "date"}).set_index("date")
            for c in df.columns: out[c.split("_")[-1]] = pd.to_numeric(df[c], errors="coerce")
        except Exception as e:
            log.append(f"ALFRED {sid} {chunk[0]}: {e}")
        if i % 25 == 24: save(sid, out)          # keep progress if the job is cut short
        time.sleep(0.2)
    res = pd.concat(out, axis=1) if out else pd.DataFrame()
    save(sid, out)
    return res

def save(sid, out):
    """Merge newly fetched vintages into the on-disk cache."""
    if not out: return
    C = cached(sid); new = pd.concat(out, axis=1)
    M = pd.concat([C.drop(columns=[c for c in new.columns if c in C.columns]), new], axis=1)
    M.index = M.index.astype(str); M = M.reindex(sorted(M.columns), axis=1).sort_index()
    M.to_csv(f"{OUT}/vint_{sid.lower()}.csv"); CACHE[sid] = M

months = pd.date_range("2010-01-01", pd.Timestamp.today().normalize() - pd.offsets.MonthBegin(1), freq="MS")
rule = {m: release_rule(m) for m in months}
# payrolls: vintage on each rule date, then probe forward for months whose report slipped (2025 shutdown etc.)
dates = sorted({d.strftime("%Y-%m-%d") for d in rule.values() if d <= pd.Timestamp.today()})
V = alfred("PAYEMS", dates)
log.append(f"ALFRED PAYEMS: {V.shape[1]} vintages")
def has(day, k):
    global V
    ds = day.strftime("%Y%m%d")
    if ds not in V.columns:
        extra = alfred("PAYEMS", [day.strftime("%Y-%m-%d")])
        extra = extra[[c for c in extra.columns if c not in V.columns]]   # ALFRED answers a not-yet-published day with its latest vintage
        if len(extra.columns): V = pd.concat([V, extra], axis=1)
    return ds in V.columns and k in V.index and pd.notna(V.at[k, ds])
rel = {}
today = pd.Timestamp.today().normalize()
for m, d in rule.items():
    k = m.strftime("%Y-%m-%d")
    if d > today: continue
    if has(d, k): rel[k] = d.strftime("%Y-%m-%d"); continue
    lo, hi = d, None                       # weekly jumps to bracket the release, then day by day inside the bracket
    for w in range(1, 10):
        c = d + pd.Timedelta(days=7 * w)
        if c > today: break
        if has(c, k): hi = c; break
        lo = c
    if hi is None: log.append(f"no first print found for {k}"); continue
    c = lo + pd.Timedelta(days=1)
    while c < hi and not has(c, k): c += pd.Timedelta(days=1)
    rel[k] = c.strftime("%Y-%m-%d")
    V.reindex(sorted(V.columns), axis=1).to_csv(f"{OUT}/vint_payems.csv")
V = V.reindex(sorted(V.columns), axis=1); V.to_csv(f"{OUT}/vint_payems.csv")
json.dump(rel, open(f"{OUT}/release_dates.json", "w"), indent=0)
odd = {k: v for k, v in rel.items() if v != rule[pd.Timestamp(k)].strftime("%Y-%m-%d")}
log.append(f"release dates found {len(rel)}; off-rule: {odd}")
# ADP and JOLTS as known the day before each payroll release (ADP comes out on the Wednesday before)
day_before = sorted({(pd.Timestamp(v) - pd.Timedelta(days=1)).strftime("%Y-%m-%d") for v in rel.values() if v >= "2022-09-01"})
for sid in ["ADPMNUSNERSA"]:
    A = alfred(sid, day_before); A.to_csv(f"{OUT}/vint_{sid.lower()}.csv"); log.append(f"ALFRED {sid}: {A.shape}")

# BLS public API (no key): official first-release style check of latest prints + national hires context
try:
    j = json.loads(get("https://api.bls.gov/publicAPI/v2/timeseries/data/CES0000000001"))
    rows = [(f"{d['year']}-{d['period'][1:]}-01", d["value"], d.get("footnotes")) for d in j["Results"]["series"][0]["data"]]
    pd.DataFrame(rows, columns=["date", "value", "notes"]).to_csv(f"{OUT}/bls_ces.csv", index=False)
    log.append(f"BLS CES: {len(rows)} rows, latest {rows[0][:2]}")
except Exception as e:
    log.append(f"BLS CES failed: {e}")

print("\n".join(log)); open(f"{OUT}/fetch_log.txt", "w").write("\n".join(log) + "\n")
