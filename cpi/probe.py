import urllib.request, json, time
UA={"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36","Accept":"*/*"}
def t(name,url,data=None,hdr=None):
    t0=time.time()
    try:
        req=urllib.request.Request(url,data=data,headers={**UA,**(hdr or {})})
        b=urllib.request.urlopen(req,timeout=25).read()
        print(name,"OK",len(b),round(time.time()-t0,1),b[:300])
    except Exception as e: print(name,"ERR",e,round(time.time()-t0,1))
t("fred","https://fred.stlouisfed.org/graph/fredgraph.csv?id=GASREGW")
t("fred-api-nokey","https://api.stlouisfed.org/fred/series/observations?series_id=GASREGW&file_type=json")
t("bls-api", "https://api.bls.gov/publicAPI/v2/timeseries/data/", json.dumps({"seriesid":["CUSR0000SA0","CUUR0000SETB01"],"startyear":"2024","endyear":"2026"}).encode(), {"Content-Type":"application/json"})
t("bls-flat","https://download.bls.gov/pub/time.series/cu/cu.series",hdr={"User-Agent":"research rex@example.com"})
t("eia-gas-xls","https://www.eia.gov/dnav/pet/hist_xls/EMM_EPMR_PTE_NUS_DPGw.xls")
t("eia-gas-html","https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=PET&s=EMM_EPMR_PTE_NUS_DPG&f=W")
t("eia-hh","https://www.eia.gov/dnav/ng/hist/rngwhhdW.htm")
t("eia-wti","https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=PET&s=RWTC&f=W")
t("zillow","https://files.zillowstatic.com/research/public_csvs/zori/Metro_zori_uc_sfrcondomfr_sm_month.csv")
