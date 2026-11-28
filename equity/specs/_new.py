#!/usr/bin/env python3
"""Writes specs/<dir>.json and <dir>/mgmt.json for the seven stocks added in Nov 2026.
Figures: quarterly income and cash flow from Stock Analysis; latest quarter and guidance from
company releases (cited in each spec). Price snapshot: US close, Nov 27, 2026."""
import json, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
E = lambda en, zh: {"en": en, "zh": zh}

def cell(k, v, s): return {"k": k, "v": v, "s": s}
def item(kind, h, p): return {"kind": kind, "h": h, "p": p}
def cal(date, h, p): return {"date": date, "h": h, "p": p}

def quarters(rows, months):
    """rows newest first as (label, rev, gm, om, eps); months oldest-first list aligned after reversal."""
    rows = list(reversed(rows))
    return [[r[0], months[i], r[1], r[2], r[3], r[4]] for i, r in enumerate(rows)]

def fcfrows(rows, months):
    rows = list(reversed(rows))
    return [[r[0], months[i], round(r[1]), round(r[2]), round(r[1] - r[2])] for i, r in enumerate(rows)]

MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
def months(start_y, start_m, n=20):
    out, y, m = [], start_y, start_m
    for _ in range(n):
        out.append(f"{MON[m-1]} {y}"); m += 3
        if m > 12: m -= 12; y += 1
    return out
def fy_labels(first_q, first_fy, n=20):
    out, q, fy = [], first_q, first_fy
    for _ in range(n):
        out.append(f"Q{q} FY{fy % 100:02d}"); q += 1
        if q > 4: q = 1; fy += 1
    return out
def cy_labels(first_q, first_y, n=20):
    out, q, y = [], first_q, first_y
    for _ in range(n):
        out.append(f"Q{q} {y}"); q += 1
        if q > 4: q = 1; y += 1
    return out

def relabel(rows, labels):
    """rows newest first; labels oldest first."""
    L = list(reversed(labels))
    return [(L[i],) + tuple(r) for i, r in enumerate(rows)]

def fcf_block(sub, hist, est, cash, read, out_, in_, bridge, bend, bnote, src):
    return {"sub": sub, "hist": hist, "est": est, "cash": cash, "read": read, "out": out_, "in": in_,
            "bridge": bridge, "bridgeEnd": bend, "bridgeNote": bnote, "src": src}

FOOT = lambda name: E(f"Fundamentals as of Nov 27, 2026. For research and education only, not investment advice. Not affiliated with {name}.",
                      f"基本面数据截至 2026年11月27日。仅供研究与学习，不构成投资建议。与 {name} 无关联。")
SA = lambda t, path: [f"{path} (Stock Analysis)", f"https://stockanalysis.com/stocks/{t}/financials/{'' if path.startswith('Quarterly income') else 'cash-flow-statement/'}?p=quarterly"]

SPECS, MGMT = [], []

# ---------------------------------------------------------------- Marvell
lab = fy_labels(3, 2022)  # Q3 FY22 .. Q2 FY27
mo = months(2021, 10)      # Oct 2021 .. Jul 2026 (fiscal quarters end ~late Oct/Jan/Apr/Jul)
mo = [m.replace("Oct", "Oct").replace("Jan", "Jan") for m in mo]
inc = [(2739,53.14,16.68,0.33),(2418,52.15,14.48,0.04),(2219,51.74,18.66,0.47),(2075,51.59,17.73,2.20),(2006,50.38,14.89,0.22),(1895,50.25,13.63,0.20),
       (1817,50.54,12.31,0.23),(1516,46.58,0.81,-0.78),(1273,46.16,-7.57,-0.22),(1161,45.47,-12.77,-0.25),(1427,46.55,-0.53,-0.45),(1419,38.86,-10.07,-0.19),
       (1341,38.86,-12.21,-0.24),(1322,42.16,-9.27,-0.20),(1419,48.36,2.79,-0.02),(1537,50.56,7.90,0.02),(1517,51.82,8.26,0.01),(1447,52.54,5.56,-0.20),
       (1343,51.29,2.86,0.01),(1211,48.53,-1.29,-0.08)]
cf = [(605.5,126.7),(638.8,155.7),(373.7,114.3),(582.3,73.5),(461.6,47.5),(332.9,118.8),(514,69.9),(536.3,75),(306.4,48.2),(324.5,91.5),(546.6,71),(503,54.4),
      (112.5,111.1),(208.4,99.8),(351.5,54),(411,42.7),(331.5,72.6),(194.8,36.9),(346.2,38.8),(264.7,76.8)]
SPECS.append({
 "dir": "mrvl", "ticker": "MRVL", "exchange": "NASDAQ", "name": "Marvell", "shares": 903752775, "beta": "2.33",
 "snapshot": {"price": "$139.92", "date": "Nov 27, 2026", "mcap": "$126B", "range": "$70.69–329.88"},
 "eyebrow": E("Marvell Technology, Inc. · Common stock · Santa Clara, California", "迈威尔科技 · 普通股 · 加州圣克拉拉"),
 "title": E("Custom AI chips and optics for the hyperscalers, <em>priced for doubt</em>.", "为云巨头打造定制 AI 芯片与光通信，<em>股价却写满怀疑</em>。"),
 "lede": E("Marvell designs custom accelerators and the optical and switching chips that link AI clusters. Data center is now 79% of revenue, Q2 FY27 revenue rose 37% to a record $2.74B, and management lifted its FY27 and FY28 outlooks to about $12B and $18B. The stock still fell after the report, as the big Google program pays out mainly from fiscal 2029.",
           "迈威尔设计定制加速器，以及连接 AI 集群的光通信与交换芯片。数据中心已占营收 79%，FY27 第二季营收增长 37% 至创纪录的 27.4 亿美元，管理层将 FY27 与 FY28 展望上调至约 120 亿与 180 亿美元。但财报后股价仍下跌，因谷歌大单主要在 2029 财年才贡献营收。"),
 "valuation": cell(E("P/E (forward)", "市盈率（预期）"), "~19×", E("consensus next-year EPS · GAAP results include large one-offs", "一致预期下年每股收益 · GAAP 含大额一次性项目")),
 "analysts": cell(E("Q3 FY27 guide", "FY27 Q3 指引"), "$3.15B", E("±5% · non-GAAP GM 57.5–58.5% · EPS $1.05–1.15", "±5% · 非 GAAP 毛利率 57.5–58.5% · 每股 $1.05–1.15")),
 "earnings": {"v": "Dec 1", "s": E("Q3 FY27 · after the close", "FY27 第三季 · 盘后")},
 "sub_price": E("Daily closes with the 50-day average. The shares fell after the August report despite a raised outlook, and are about 58% below their 52-week high.",
                "每日收盘价与50日均线。尽管 8 月财报上调展望，股价仍下跌，目前较 52 周高点低约 58%。"),
 "sub_rev": E("Revenue in US$ millions, with GAAP gross margin on the right axis. Marvell's fiscal year ends around January 31. The last bar is company guidance at the midpoint.",
              "营收单位为百万美元，右轴为 GAAP 毛利率。迈威尔财年约在1月31日结束。最后一根柱为公司指引中值。"),
 "rev_cells": [
   cell(E("Q2 FY27", "FY27 Q2"), "$2.74B", E("+37% YoY · record", "同比 +37% · 创纪录")),
   cell(E("Data center", "数据中心"), "$2.17B", E("+46% YoY · 79% of sales", "同比 +46% · 占营收 79%")),
   cell(E("Comms & other", "通信及其他"), "$568M", E("+10% YoY", "同比 +10%")),
   cell(E("Non-GAAP EPS", "非 GAAP 每股收益"), "$0.94", E("GAAP $0.33", "GAAP $0.33")),
   cell(E("FY27 outlook", "FY27 展望"), "~$12B", E("+45% · raised $0.5B", "+45% · 上调 5 亿")),
   cell(E("FY28 outlook", "FY28 展望"), "~$18B", E("+50% · raised $1.5B", "+50% · 上调 15 亿"))],
 "watch": [
   item("plus", E("Custom ramp", "定制芯片放量"), E("Management expects the custom business to accelerate sharply in the second half of FY27 and to more than double in FY28.", "管理层预计定制业务在 FY27 下半年大幅加速，并在 FY28 增长超过一倍。")),
   item("plus", E("Optics and switching", "光通信与交换"), E("800G optical DSPs remain strong, 1.6T is ramping, and scale-out switching is on track to more than double in FY27.", "800G 光 DSP 需求强劲，1.6T 正在放量，横向扩展交换芯片 FY27 有望增长超过一倍。")),
   item("watch", E("Google timing", "谷歌订单时点"), E("The large Google custom program brings material revenue only from fiscal 2029, which is what unsettled the stock after Q2.", "谷歌大型定制项目要到 2029 财年才带来实质营收，这正是 Q2 后股价承压的原因。")),
   item("risk", E("Margin mix", "毛利结构"), E("Custom silicon carries lower gross margin; Q3 non-GAAP gross margin is guided down to 57.5–58.5%.", "定制芯片毛利率较低；Q3 非 GAAP 毛利率指引降至 57.5–58.5%。")),
   item("risk", E("Supplier prepayments", "供应商预付款"), E("About $1B of capacity prepayments this year to secure supply weighs on operating cash flow.", "今年约 10 亿美元产能预付款以确保供应，压低经营现金流。"))],
 "calendar": [cal("Dec 1, 2026", E("Q3 FY27 earnings", "FY27 第三季财报"), E("Guide: $3.15B revenue ±5%, non-GAAP EPS $1.05–1.15.", "指引：营收 31.5 亿美元 ±5%，非 GAAP 每股 $1.05–1.15。")),
              cal("Early Mar 2027", E("Q4 FY27 earnings", "FY27 第四季财报"), E("First look at the FY28 plan of about $18B.", "首次检视约 180 亿美元的 FY28 计划。"))],
 "sources": [["Q2 FY27 results (Marvell)", "https://investor.marvell.com/news-events/press-releases/detail/1031/mar"],
             ["Q2 FY27 outlook (TelecomTV)", "https://www.telecomtv.com/content/digital-platforms-services/marvell-technology-inc-reports-second-quarter-of-fiscal-year-2027-financial-results-56145/amp/"],
             ["Q2 FY27 earnings summary (Quartr)", "https://quartr.com/events/marvell-technology-mrvl-q2-2027_3YyakcN3"],
             ["Post-results share move (Barchart)", "https://www.barchart.com/story/news/4359334/marvell-stock-set-several-new-records-in-q2-what-it-will-take-for-mrvl-to-hit-new-highs"],
             SA("mrvl", "Quarterly income statement"), ["Price and market data: Stocklake, Nov 27, 2026", "https://www.marvell.com"]],
 "foot": FOOT("Marvell Technology, Inc."),
 "quarters": quarters(relabel(inc, lab), mo),
 "guide": ["Q3 FY27e", 3150, "Oct 2026 · company guidance", "2026年10月 · 公司指引"],
 "fcf": fcf_block(
   E("Free cash flow is operating cash flow minus capital spending, in US$ millions, for the 20 quarters from Q3 FY22 to Q2 FY27. Marvell's fiscal year ends around January 31. Shaded bars and italic rows are estimates.",
     "自由现金流 = 经营现金流 − 资本开支，单位百万美元，涵盖 FY22 第三季至 FY27 第二季共 20 个季度。迈威尔财年约在1月31日结束。浅色柱与斜体行为估算。"),
   fcfrows(relabel(cf, lab), mo),
   [["Q3 FY27", "Oct 2026", 650, 140, 510], ["Q4 FY27", "Jan 2027", 760, 150, 610], ["Q1 FY28", "Apr 2027", 800, 160, 640], ["Q2 FY28", "Jul 2027", 880, 170, 710]],
   cell(E("Total debt", "总债务"), "$4.96B", E("Aug 2026 · net debt/EBITDA 0.27×", "2026年8月 · 净债务/EBITDA 0.27 倍")),
   [E("Free cash flow has stepped up with revenue, from about $230M a quarter in early FY25 to roughly $480M in each of the last two quarters, even after capacity prepayments to suppliers.",
      "自由现金流随营收提升，由 FY25 初每季约 2.3 亿美元增至最近两季约 4.8 亿美元，且已扣除对供应商的产能预付款。"),
    E("My base case keeps free cash flow near 17–18% of revenue while the custom ramp and prepayments absorb cash, giving about $2.5B over the next four quarters. Upside comes if prepayments ease in FY28 as guided revenue reaches about $18B.",
      "我的基准情形假设在定制放量与预付款占用现金期间，自由现金流约为营收的 17–18%，未来四季合计约 25 亿美元。若 FY28 营收按指引达到约 180 亿、预付款回落，则有上行空间。")],
   [{"h": E("Buybacks", "回购"), "p": E("$200M repurchased in Q2.", "Q2 回购 2 亿美元。")},
    {"h": E("Dividends", "股息"), "p": E("About $54M a quarter.", "每季约 5,400 万美元。")},
    {"h": E("Supplier prepayments", "供应商预付款"), "p": E("About $1B planned in FY27 to lock in capacity.", "FY27 计划约 10 亿美元以锁定产能。")}],
   [{"h": E("Data center", "数据中心"), "p": E("$2.17B in Q2, up 46% year over year.", "Q2 为 21.7 亿美元，同比增长 46%。")},
    {"h": E("Custom silicon", "定制芯片"), "p": E("Expected to more than double in FY28.", "预计 FY28 增长超过一倍。")},
    {"h": E("Light capex", "资本开支低"), "p": E("Capex is about 5% of revenue as a fabless designer.", "作为无晶圆厂设计公司，资本开支约占营收 5%。")}],
   [[E("Free cash flow, 4 quarters (est.)", "4季自由现金流（估）"), 2470], [E("Dividends (est.)", "股息（估）"), -216], [E("Buybacks at Q2 pace (est.)", "按 Q2 节奏回购（估）"), -800]],
   E("Cash left for debt or more buybacks, Jul 2027 (est.)", "2027年7月可用于偿债或加大回购的现金（估）"),
   E("Starts from zero to show the next year's cash generation only.", "由零起算，仅显示未来一年的现金创造。"),
   [SA("mrvl", "Quarterly cash flow statement"), ["Q2 FY27 earnings summary (Quartr)", "https://quartr.com/events/marvell-technology-mrvl-q2-2027_3YyakcN3"]])
})
MGMT.append(("mrvl", {
 "ticker": "MRVL", "asof": "2026-11-27", "quarter": E("Q2 FY2027 (July quarter)", "2027 财年第二季（7 月季度）"), "reported": "2026-08-27", "timing": "amc",
 "review": {"en": ["Revenue rose 37% to a record $2.739B, $39M above the guidance midpoint, with data center up 46% to $2.17B (79% of sales). Non-GAAP EPS was $0.94. CEO Matt Murphy said AI bookings remain exceptionally robust and raised the FY27 outlook to about $12B and FY28 to about $18B. The Q3 guide of $3.15B implies 15% sequential growth, with non-GAAP gross margin guided down to 57.5–58.5% as custom products ramp.",
                   "The shares fell sharply after the report even though both revenue and earnings beat. Investors focused on timing: material revenue from the large Google custom program starts only in fiscal 2029, and the guided margin dip showed the cost of the custom mix. The stock then sold off further with the rest of AI hardware into November."],
            "zh": ["营收增长 37% 至创纪录的 27.39 亿美元，较指引中值高 3,900 万；数据中心增长 46% 至 21.7 亿（占营收 79%）。非 GAAP 每股收益 0.94 美元。CEO Matt Murphy 表示 AI 订单依然异常强劲，并将 FY27 展望上调至约 120 亿、FY28 至约 180 亿美元。Q3 指引 31.5 亿美元意味着环比增长 15%，但随着定制产品放量，非 GAAP 毛利率指引降至 57.5–58.5%。",
                   "尽管营收与盈利双双超预期，财报后股价大跌。投资者关注时点：谷歌大型定制项目要到 2029 财年才带来实质营收，而毛利率下调也显示定制业务的代价。其后股价随整个 AI 硬件板块在 11 月进一步下挫。"]},
 "ceo": {"name": E("Matt Murphy", "Matt Murphy"), "since": "2016", "bio": E("Chairman and CEO. Joined from Maxim Integrated in 2016 and refocused Marvell on data infrastructure through acquisitions including Cavium, Inphi and Innovium, building today's custom silicon and optics business.", "董事长兼 CEO。2016 年自 Maxim Integrated 加盟，通过收购 Cavium、Inphi、Innovium 等将迈威尔转型为数据基础设施公司，打造了如今的定制芯片与光通信业务。")},
 "cfo": {"name": E("Dan Durn", "Dan Durn"), "since": "", "bio": E("Executive VP and CFO. Previously CFO of Adobe and of Applied Materials, bringing large-cap finance experience from both software and semiconductor equipment.", "执行副总裁兼 CFO。曾任 Adobe 与应用材料 CFO，具备软件与半导体设备两大领域的大型公司财务经验。")},
 "sources": [{"t": "Q2 FY27 results (Marvell)", "u": "https://investor.marvell.com/news-events/press-releases/detail/1031/mar"}, {"t": "Share reaction (Barchart)", "u": "https://www.barchart.com/story/news/4359334/marvell-stock-set-several-new-records-in-q2-what-it-will-take-for-mrvl-to-hit-new-highs"}]}))

# ---------------------------------------------------------------- Rockwell
lab = fy_labels(1, 2022); mo = months(2021, 12)
inc = [(2332,47.64,15.82,3.10),(2313,49.46,20.97,3.65),(2239,50.25,20.72,3.10),(2105,48.27,17.53,2.69),(2316,48.36,19.73,1.23),(2144,48.79,17.63,2.60),(2001,48.58,17.04,2.22),(1881,46.68,13.08,1.61),
       (2035,None,15.63,2.09),(2051,39.88,17.94,2.02),(2126,39.18,15.85,2.31),(2052,38.74,13.94,1.86),(2563,41.18,19.85,2.61),(2239,40.89,18.74,3.45),(2275,40.98,14.31,2.59),(1981,41.07,18.01,3.31),
       (2126,41.69,20.62,2.92),(1969,40.76,18.93,2.55),(1808,36.73,11.85,0.46),(1857,40.33,16.48,2.05)]
cf = [(680,78),(724,70),(320,45),(234,64),(454,49),(527,38),(199,28),(364,71),(432,65),(279,41),(120,51),(33,68),(839.5,63.2),(281.7,41.6),(187.1,31.5),(66.3,24.2),(399.4,40.8),(344.9,18.3),(90.8,44.9),(-12,37.1)]
SPECS.append({
 "dir": "rok", "ticker": "ROK", "exchange": "NYSE", "name": "Rockwell Automation", "shares": 109320556, "beta": "1.52",
 "snapshot": {"price": "$395.83", "date": "Nov 27, 2026", "mcap": "$43B", "range": "$347.53–497.36"},
 "eyebrow": E("Rockwell Automation, Inc. · Common stock · Milwaukee, Wisconsin", "罗克韦尔自动化 · 普通股 · 威斯康星州密尔沃基"),
 "title": E("Factory automation with a <em>new AI and semiconductor tailwind</em>.", "工厂自动化，迎来 <em>AI 与半导体的新顺风</em>。"),
 "lede": E("Rockwell sells the controllers, drives, software and services that run factories. Fiscal 2026 sales rose 8% to $8.99B and adjusted EPS 27% to $13.42, with semiconductor and data center projects among the fastest growers. Fiscal 2027 guidance calls for 6–9% organic growth and adjusted EPS of $14.50–15.50.",
           "罗克韦尔销售驱动工厂运转的控制器、驱动器、软件与服务。2026 财年销售增长 8% 至 89.9 亿美元，调整后每股收益增长 27% 至 13.42 美元，半导体与数据中心项目增长最快。2027 财年指引为内生增长 6–9%、调整后每股收益 14.50–15.50 美元。"),
 "valuation": cell(E("P/E (forward)", "市盈率（预期）"), "~24×", E("FY27 adj. EPS guide $14.50–15.50 midpoint ~26×", "FY27 调整后每股指引中值约 26 倍")),
 "analysts": cell(E("FY27 guide", "FY27 指引"), "~$9.5B", E("organic +6–9% · adj. EPS $14.50–15.50", "内生 +6–9% · 调整后每股 $14.50–15.50")),
 "earnings": {"v": "Feb 4", "s": E("Q1 FY27 · before the open", "FY27 第一季 · 盘前")},
 "sub_price": E("Daily closes with the 50-day average. The stock has held up better than most of this list, about 20% below its 52-week high.", "每日收盘价与50日均线。股价表现优于本列表大多数个股，较 52 周高点低约 20%。"),
 "sub_rev": E("Revenue in US$ millions, with GAAP gross margin on the right axis. Rockwell's fiscal year ends September 30. Margins are as reported by the data source. The last bar is the FY27 guide spread over four quarters.",
              "营收单位为百万美元，右轴为 GAAP 毛利率。罗克韦尔财年于9月30日结束。利润率依数据源所报。最后一根柱为 FY27 指引平均至每季。"),
 "rev_cells": [
   cell(E("Q4 FY26", "FY26 Q4"), "$2.33B", E("+1% · organic +3%", "+1% · 内生 +3%")),
   cell(E("Software & Control", "软件与控制"), "$754M", E("+15% · 34.0% margin", "+15% · 利润率 34.0%")),
   cell(E("Adj. EPS", "调整后每股收益"), "$3.88", E("+16% YoY", "同比 +16%")),
   cell(E("FY26 sales", "FY26 销售"), "$8.99B", E("+8% · core +9%", "+8% · 核心 +9%")),
   cell(E("FY26 free cash flow", "FY26 自由现金流"), "$1.70B", E("+25% YoY", "同比 +25%")),
   cell(E("FY27 adj. EPS guide", "FY27 调整后每股指引"), "$14.50–15.50", E("diluted $13.78–14.78", "摊薄 $13.78–14.78"))],
 "watch": [
   item("plus", E("Semis and data centers", "半导体与数据中心"), E("Semiconductor sales rose about 50% in Q4 and data centers anchor the FY27 guide.", "Q4 半导体相关销售增长约 50%，数据中心是 FY27 指引的支柱。")),
   item("plus", E("Logix and discrete", "Logix 与离散制造"), E("Logix controllers grew 25% and discrete 20% in Q4; automotive had its best quarter in two years.", "Q4 Logix 控制器增长 25%、离散制造 20%，汽车业务为两年来最佳。")),
   item("watch", E("Recurring revenue", "经常性收入"), E("Organic ARR growth slowed every quarter in FY26, to 5%, short of the high-single-digit goal.", "FY26 内生 ARR 增速逐季放缓至 5%，未达高个位数目标。")),
   item("risk", E("Lifecycle Services", "生命周期服务"), E("The services segment shrank 9% in Q4, as longer-cycle projects stay uneven.", "Q4 服务板块下滑 9%，长周期项目仍不平稳。"))],
 "calendar": [cal("Feb 4, 2027", E("Q1 FY27 earnings", "FY27 第一季财报"), E("First quarter of the FY27 plan: 6–9% organic growth.", "FY27 计划首季：内生增长 6–9%。"))],
 "sources": [["Q4 FY26 results and FY27 guidance (Rockwell)", "https://www.rockwellautomation.com/en-au/company/news/press-releases/Rockwell-Automation-Reports-Fourth-Quarter-and-Full-Year-2026-Results-Introduces-Fiscal-2027-Guidance.html"],
             ["FY26 8-K exhibit (SEC)", "https://www.sec.gov/Archives/edgar/data/0001024478/000102447826000045/fy2026ex99.htm"],
             ["Segment detail (Earnings Whispers via Finviz)", "https://finviz.com/news/417287/rockwell-automation-beats-on-eps-and-sets-a-steady-fy27-guide-but-slowing-arr-and-a-tariff-distorted-revenue-miss-complicate-the-picture"],
             SA("rok", "Quarterly income statement"), ["Price and market data: Stocklake, Nov 27, 2026", "https://www.rockwellautomation.com"]],
 "foot": FOOT("Rockwell Automation, Inc."),
 "quarters": quarters(relabel(inc, lab), mo),
 "guide": ["Q1 FY27e", 2250, "Dec 2026 · FY27 guide ÷ 4, seasonally light", "2026年12月 · FY27 指引平均，季节性偏淡"],
 "fcf": fcf_block(
   E("Free cash flow is operating cash flow minus capital spending, in US$ millions, for the 20 quarters from Q1 FY22 to Q4 FY26. Rockwell's fiscal year ends September 30, and cash flow is heavily weighted to the second half. Shaded bars and italic rows are estimates.",
     "自由现金流 = 经营现金流 − 资本开支，单位百万美元，涵盖 FY22 第一季至 FY26 第四季共 20 个季度。罗克韦尔财年于9月30日结束，现金流集中在下半年。浅色柱与斜体行为估算。"),
   fcfrows(relabel(cf, lab), mo),
   [["Q1 FY27", "Dec 2026", 300, 60, 240], ["Q2 FY27", "Mar 2027", 380, 55, 325], ["Q3 FY27", "Jun 2027", 650, 65, 585], ["Q4 FY27", "Sep 2027", 720, 80, 640]],
   cell(E("FY26 operating cash", "FY26 经营现金流"), "$1.96B", E("incl. $108M tariff refunds", "含 1.08 亿美元关税退款")),
   [E("Fiscal 2026 free cash flow rose 25% to $1.70B, helped by $108M of tariff refunds. The pattern is strongly seasonal: the first fiscal quarter is usually the weakest and the fourth the strongest.",
      "2026 财年自由现金流增长 25% 至 17.0 亿美元，其中含 1.08 亿美元关税退款。现金流季节性明显：第一财季通常最弱、第四财季最强。"),
    E("My base case has about $1.8B of free cash flow in fiscal 2027, in line with sales growth near the guided midpoint and without the one-time refunds.", "我的基准情形假设 2027 财年自由现金流约 18 亿美元，与指引中值附近的销售增长一致，且不含一次性退款。")],
   [{"h": E("Dividends", "股息"), "p": E("About $600M a year.", "每年约 6 亿美元。")}, {"h": E("Buybacks", "回购"), "p": E("Opportunistic repurchases alongside bolt-on deals.", "视时机回购，并配合小型并购。")}],
   [{"h": E("Software & Control", "软件与控制"), "p": E("Highest-margin segment, 34% in Q4.", "利润率最高的板块，Q4 为 34%。")}, {"h": E("Intelligent Devices", "智能设备"), "p": E("Up 5% with margin at 21.6%.", "增长 5%，利润率 21.6%。")}],
   [[E("Free cash flow, FY27 (est.)", "FY27 自由现金流（估）"), 1790], [E("Dividends (est.)", "股息（估）"), -600]],
   E("Cash left for buybacks, deals and debt, Sep 2027 (est.)", "2027年9月可用于回购、并购与偿债的现金（估）"),
   E("Starts from zero to show the year's cash generation only.", "由零起算，仅显示该年的现金创造。"),
   [SA("rok", "Quarterly cash flow statement"), ["FY26 8-K exhibit (SEC)", "https://www.sec.gov/Archives/edgar/data/0001024478/000102447826000045/fy2026ex99.htm"]])
})
MGMT.append(("rok", {
 "ticker": "ROK", "asof": "2026-11-27", "quarter": E("Q4 FY2026 (September quarter)", "2026 财年第四季（9 月季度）"), "reported": "2026-11-05", "timing": "bmo",
 "review": {"en": ["Sales rose 1% to $2.33B (organic +3%, both cut about 4 points by a customer tariff refund program) and adjusted EPS rose 16% to $3.88, beating estimates. Software & Control grew 15% at a 34% margin, Logix controllers grew 25% and semiconductor demand about 50%. Management guided fiscal 2027 to 6–9% organic growth and adjusted EPS of $14.50–15.50, built on semiconductor and data center demand.",
                   "The headline revenue miss was largely an accounting artefact of the tariff refunds, but slowing recurring-revenue growth (organic ARR down to 5%) and a 9% drop in Lifecycle Services tempered the beat. The stock has since held up better than the AI chip names, trading about 20% below its high."],
            "zh": ["销售增长 1% 至 23.3 亿美元（内生 +3%，两者均因客户关税退款计划被拉低约 4 个百分点），调整后每股收益增长 16% 至 3.88 美元，高于预期。软件与控制增长 15%、利润率 34%，Logix 控制器增长 25%，半导体需求增长约 50%。管理层给出 2027 财年内生增长 6–9%、调整后每股收益 14.50–15.50 美元的指引，主要依托半导体与数据中心需求。",
                   "营收不及预期主要是关税退款的会计处理所致，但经常性收入增速放缓（内生 ARR 降至 5%）与生命周期服务下滑 9% 冲淡了业绩亮点。此后股价表现优于 AI 芯片股，较高点低约 20%。"]},
 "ceo": {"name": E("Blake Moret", "Blake Moret"), "since": "2016", "bio": E("Chairman and CEO. A Rockwell veteran who joined in 1985 and ran its control products and solutions businesses before taking over; has pushed the company toward software, recurring revenue and lifecycle services.", "董事长兼 CEO。1985 年加入罗克韦尔，曾执掌控制产品与解决方案业务；任内推动公司向软件、经常性收入与生命周期服务转型。")},
 "cfo": {"name": E("Christian Rothe", "Christian Rothe"), "since": "2024", "bio": E("Senior VP and CFO. Previously CFO of Gentherm; leads Rockwell's margin-expansion and productivity programme.", "高级副总裁兼 CFO。此前任 Gentherm CFO，负责罗克韦尔的利润率提升与生产力计划。")},
 "sources": [{"t": "Q4 FY26 results (Rockwell)", "u": "https://www.rockwellautomation.com/en-au/company/news/press-releases/Rockwell-Automation-Reports-Fourth-Quarter-and-Full-Year-2026-Results-Introduces-Fiscal-2027-Guidance.html"}, {"t": "Q4 analysis (24/7 Wall St.)", "u": "https://247wallst.com/cards/rockwell-automation-q4-2026-earnings-rok-01m6nv2j00rbdzmcdky88609ty"}]}))

# ---------------------------------------------------------------- Applied Materials
lab = fy_labels(1, 2022); mo = months(2022, 1)
inc = [(10409,50.45,35.10,3.40),(9115,50.31,33.74,3.17),(7910,49.90,31.90,3.51),(7012,48.99,29.89,2.54),(6800,48.02,28.44,2.38),(7302,48.78,30.58,2.22),(7100,49.09,30.55,2.63),(7166,48.79,30.35,1.45),
       (7045,47.34,29.04,2.10),(6778,47.28,28.65,2.05),(6646,47.44,28.77,2.06),(6707,47.77,29.33,2.41),(6723,47.14,29.32,2.38),(6425,46.32,28.05,1.85),(6630,46.67,28.82,1.86),(6739,46.67,29.23,2.02),
       (6749,45.95,29.54,1.85),(6520,46.10,29.51,1.85),(6245,46.87,30.33,1.74),(6271,47.19,31.45,2.00)]
cf = [(3300,684),(3037,707),(845,635),(1686,646),(2828,785),(2634,584),(1571,510),(925,381),(2575,407),(2385,297),(1392,257),(2325,229),(1555,309),(2583,255),(2292,255),(2270,287),(857,223),(1469,210),(415,210),(2658,144)]
SPECS.append({
 "dir": "amat", "ticker": "AMAT", "exchange": "NASDAQ", "name": "Applied Materials", "shares": 800532915, "beta": "1.67",
 "snapshot": {"price": "$319.25", "date": "Nov 27, 2026", "mcap": "$256B", "range": "$246.92–739.67"},
 "eyebrow": E("Applied Materials, Inc. · Common stock · Santa Clara, California", "应用材料 · 普通股 · 加州圣克拉拉"),
 "title": E("The biggest toolmaker for chip fabs, <em>at record sales and half its peak price</em>.", "全球最大的晶圆厂设备商，<em>营收创新高、股价却腰斩</em>。"),
 "lede": E("Applied supplies deposition, etch, inspection and packaging tools to every major chipmaker. Q4 FY26 revenue rose 53% to a record $10.41B, non-GAAP EPS 92% to $4.16, and the Q1 FY27 guide of $11.1B beat expectations. Customers now give rolling eight-quarter forecasts, yet the shares are 57% below their high as AI hardware sold off.",
           "应用材料为所有主要芯片制造商提供沉积、刻蚀、检测与封装设备。FY26 第四季营收增长 53% 至创纪录的 104.1 亿美元，非 GAAP 每股收益增长 92% 至 4.16 美元，FY27 第一季指引 111 亿美元高于预期。客户已提供滚动八季预测，但随 AI 硬件抛售，股价较高点低 57%。"),
 "valuation": cell(E("P/E (forward)", "市盈率（预期）"), "~13×", E("consensus next-year EPS · trailing GAAP ~25×", "一致预期下年每股收益 · GAAP 历史约 25 倍")),
 "analysts": cell(E("Q1 FY27 guide", "FY27 Q1 指引"), "$11.1B", E("±$0.5B · non-GAAP EPS $4.15–4.55 · 14-week quarter", "±5 亿 · 非 GAAP 每股 $4.15–4.55 · 14 周季度")),
 "earnings": {"v": "Feb 11", "s": E("Q1 FY27 · after the close", "FY27 第一季 · 盘后")},
 "sub_price": E("Daily closes with the 50-day average. The shares are 57% below their 52-week high and under both the 50- and 200-day averages.", "每日收盘价与50日均线。股价较 52 周高点低 57%，且低于 50 日与 200 日均线。"),
 "sub_rev": E("Revenue in US$ millions, with GAAP gross margin on the right axis. Applied's fiscal year ends in late October. The last bar is company guidance at the midpoint.", "营收单位为百万美元，右轴为 GAAP 毛利率。应用材料财年于10月底结束。最后一根柱为公司指引中值。"),
 "rev_cells": [
   cell(E("Q4 FY26", "FY26 Q4"), "$10.41B", E("+53% YoY · record", "同比 +53% · 创纪录")),
   cell(E("Semiconductor Systems", "半导体系统"), "$8.0B", E("+64% YoY", "同比 +64%")),
   cell(E("Applied Global Services", "应用全球服务"), "$1.90B", E("+26% · record", "+26% · 创纪录")),
   cell(E("Non-GAAP EPS", "非 GAAP 每股收益"), "$4.16", E("+92% YoY", "同比 +92%")),
   cell(E("FY26 revenue", "FY26 营收"), "$34.4B", E("+21% YoY", "同比 +21%")),
   cell(E("Q4 free cash flow", "Q4 自由现金流"), "$2.6B", E("record", "创纪录"))],
 "watch": [
   item("plus", E("Visibility", "能见度"), E("Major customers give rolling eight-quarter forecasts and order earlier, improving visibility into 2027.", "主要客户提供滚动八季预测并提前下单，2027 年能见度提升。")),
   item("plus", E("Advanced packaging", "先进封装"), E("Packaging revenue is expected to grow about 90% in 2026, tied to AI chips and HBM.", "受 AI 芯片与 HBM 带动，2026 年封装营收预计增长约 90%。")),
   item("watch", E("Capacity build", "扩产"), E("Applied is investing to double capacity, lifting capex to about $700M a quarter.", "公司正投资将产能翻倍，资本开支升至每季约 7 亿美元。")),
   item("risk", E("China and export rules", "中国与出口管制"), E("China has been a large share of sales; tighter US export rules remain the main policy risk.", "中国一直占较大销售比重，美国出口管制收紧仍是主要政策风险。"))],
 "calendar": [cal("Feb 11, 2027", E("Q1 FY27 earnings", "FY27 第一季财报"), E("Guide: $11.1B ±$0.5B revenue in a 14-week quarter.", "指引：14 周季度营收 111 亿 ±5 亿美元。"))],
 "sources": [["Q4 FY26 results (Applied Materials)", "https://ir.appliedmaterials.com/news-releases/news-release-details/applied-materials-announces-fourth-quarter-and-fiscal-year-2026"],
             ["Q1 FY27 outlook (Benzinga)", "https://www.benzinga.com/node/63224703"], ["Segment detail (Zacks)", "https://www.zacks.com/stock/news/3029568/{https:/www.zackstrade.com/2019-1-dollar}"],
             SA("amat", "Quarterly income statement"), ["Price and market data: Stocklake, Nov 27, 2026", "https://www.appliedmaterials.com"]],
 "foot": FOOT("Applied Materials, Inc."),
 "quarters": quarters(relabel(inc, lab), mo),
 "guide": ["Q1 FY27e", 11100, "Jan 2027 · company guidance", "2027年1月 · 公司指引"],
 "fcf": fcf_block(
   E("Free cash flow is operating cash flow minus capital spending, in US$ millions, for the 20 quarters from Q1 FY22 to Q4 FY26. Applied's fiscal year ends in late October. Shaded bars and italic rows are estimates.",
     "自由现金流 = 经营现金流 − 资本开支，单位百万美元，涵盖 FY22 第一季至 FY26 第四季共 20 个季度。应用材料财年于10月底结束。浅色柱与斜体行为估算。"),
   fcfrows(relabel(cf, lab), mo),
   [["Q1 FY27", "Jan 2027", 2600, 700, 1900], ["Q2 FY27", "Apr 2027", 2900, 750, 2150], ["Q3 FY27", "Jul 2027", 3100, 750, 2350], ["Q4 FY27", "Oct 2027", 3300, 800, 2500]],
   cell(E("Cash and investments", "现金与投资"), "$14.1B", E("Oct 2026 · debt $6.53B", "2026年10月 · 债务 65.3 亿")),
   [E("Free cash flow hit a record $2.6B in Q4 FY26 even as capex rose to about $700M a quarter, triple its FY22 level, to double capacity.", "尽管为产能翻倍资本开支升至每季约 7 亿美元（为 FY22 的三倍），FY26 第四季自由现金流仍创下 26 亿美元新高。"),
    E("My base case has about $8.9B of free cash flow over the next four quarters, with revenue near the guided $11B a quarter and capex staying elevated.", "我的基准情形假设未来四季自由现金流约 89 亿美元，季度营收在指引的约 110 亿附近，资本开支维持高位。")],
   [{"h": E("Buybacks", "回购"), "p": E("$2.0B in Q4 FY26.", "FY26 第四季回购 20 亿美元。")}, {"h": E("Dividends", "股息"), "p": E("$421M in Q4 FY26.", "FY26 第四季派息 4.21 亿美元。")}],
   [{"h": E("Semiconductor Systems", "半导体系统"), "p": E("$8.0B in Q4, up 64%.", "Q4 为 80 亿美元，增长 64%。")}, {"h": E("Services", "服务"), "p": E("About $2B a quarter of recurring services and parts.", "每季约 20 亿美元的经常性服务与备件。")}],
   [[E("Cash and investments, Oct 2026", "2026年10月现金与投资"), 14100], [E("Free cash flow, 4 quarters (est.)", "4季自由现金流（估）"), 8900], [E("Dividends (est.)", "股息（估）"), -1700], [E("Buybacks at Q4 pace (est.)", "按 Q4 节奏回购（估）"), -8000]],
   E("Cash and investments, Oct 2027 (est.)", "2027年10月现金与投资（估）"),
   E("Buybacks are discretionary; the estimate assumes the Q4 pace holds.", "回购属酌情行为；估算假设维持 Q4 节奏。"),
   [SA("amat", "Quarterly cash flow statement"), ["Q4 FY26 results (Applied Materials)", "https://ir.appliedmaterials.com/news-releases/news-release-details/applied-materials-announces-fourth-quarter-and-fiscal-year-2026"]])
})
MGMT.append(("amat", {
 "ticker": "AMAT", "asof": "2026-11-27", "quarter": E("Q4 FY2026 (October quarter)", "2026 财年第四季（10 月季度）"), "reported": "2026-11-12", "timing": "amc",
 "review": {"en": ["Revenue rose 53% to a record $10.41B and non-GAAP EPS 92% to $4.16, both above estimates; Semiconductor Systems grew 64% to $8.0B and services hit a record $1.90B. CEO Gary Dickerson said Semiconductor Systems is on track to grow more than 40% in calendar 2026, and customers now share rolling eight-quarter forecasts. The Q1 FY27 guide of $11.1B ±$0.5B was above consensus.",
                   "Results and guidance beat, but the low end of both guidance ranges sat below consensus and the quarter includes a 14th week. With AI hardware selling off broadly, the shares stayed far below their highs, about 57% off the 52-week peak by late November."],
            "zh": ["营收增长 53% 至创纪录的 104.1 亿美元，非 GAAP 每股收益增长 92% 至 4.16 美元，均高于预期；半导体系统增长 64% 至 80 亿美元，服务收入创纪录达 19.0 亿。CEO Gary Dickerson 表示半导体系统 2026 日历年有望增长逾 40%，客户已提供滚动八季预测。FY27 第一季指引 111 亿 ±5 亿美元，高于市场共识。",
                   "业绩与指引均超预期，但两项指引区间下限低于共识，且该季含第 14 周。在 AI 硬件全面抛售下，股价仍远低于高点，至 11 月底较 52 周高点低约 57%。"]},
 "ceo": {"name": E("Gary Dickerson", "Gary Dickerson"), "since": "2013", "bio": E("President and CEO. Former CEO of Varian Semiconductor, which Applied acquired in 2011; has steered Applied toward materials engineering for AI-era chips and advanced packaging.", "总裁兼 CEO。曾任 Varian Semiconductor CEO（2011 年被应用材料收购）；带领公司聚焦 AI 时代芯片所需的材料工程与先进封装。")},
 "cfo": {"name": E("Brice Hill", "Brice Hill"), "since": "2022", "bio": E("Senior VP and CFO, also overseeing global information services. Spent most of his career at Intel in senior finance roles.", "高级副总裁兼 CFO，并负责全球信息服务。职业生涯大部分时间在英特尔担任财务高管。")},
 "sources": [{"t": "Q4 FY26 results (Applied Materials)", "u": "https://ir.appliedmaterials.com/news-releases/news-release-details/applied-materials-announces-fourth-quarter-and-fiscal-year-2026"}, {"t": "Guidance detail (investingLive)", "u": "https://investinglive.com/stocks/applied-materials-beats-on-q4-and-guides-above-forecasts-as-chip-equipment-demand-holds/"}]}))

# ---------------------------------------------------------------- ASML (EUR)
lab = cy_labels(4, 2021); mo = months(2021, 12)
inc = [(11662,57.45,44.36,12.93),(9327,53.99,37.06,7.58),(8767,52.98,36.02,7.15),(9718,52.15,35.30,7.34),(7516,51.63,32.84,5.48),(7692,53.69,34.64,5.90),(7742,53.99,35.37,6.00),(9263,51.71,36.22,6.85),
       (7467,50.80,32.69,5.28),(6243,51.45,29.39,4.01),(5290,50.98,26.30,3.11),(7237,51.37,33.05,5.20),(6673,51.88,32.70,4.81),(6902,51.34,32.79,4.93),(6746,50.59,32.68,4.95),(6430,51.49,33.03,4.60),
       (5778,51.81,33.55,4.29),(5431,49.06,30.45,3.51),(3534,48.98,22.20,1.73),(4986,54.17,36.45,4.38)]
cf = [(11798,413.3),(1703,299.4),(-2186,402.4),(11410,447.9),(559.1,295.9),(747.7,414.8),(-58.6,415),(9545,704),(949.9,414.9),(923.4,531),(-251.9,417.3),(3197,584),(1128,501.8),(384.7,537.8),(733.6,532),(5351,453.6),(1170,356.6),(2553,231.5),(-586.1,240.1),(6417,273.2)]
SPECS.append({
 "dir": "asml", "ticker": "ASML", "exchange": "NASDAQ", "name": "ASML", "shares": 386478780, "beta": "1.33", "cur_sym": "€",
 "snapshot": {"price": "$1,322.18", "date": "Nov 27, 2026", "mcap": "$511B", "range": "$1,010–2,000"},
 "eyebrow": E("ASML Holding N.V. · New York registry shares · Veldhoven, Netherlands", "阿斯麦控股 · 纽约注册股 · 荷兰费尔德霍芬"),
 "title": E("The only maker of EUV machines, <em>sold out into 2028</em>.", "全球唯一 EUV 光刻机制造商，<em>产能已售罄至 2028 年</em>。"),
 "lede": E("ASML builds the lithography systems every leading-edge chip depends on. Q3 2026 sales were a record €11.7B at a 57.5% gross margin, Q4 is guided to €14.2–15.2B, and management says planned supply for 2027 and 2028 will fall short of customer demand. The risk is China, where demand is expected to drop significantly next year.",
           "阿斯麦生产所有先进芯片所依赖的光刻系统。2026 年第三季销售创纪录达 117 亿欧元、毛利率 57.5%，第四季指引 142–152 亿欧元，管理层表示 2027 与 2028 年的计划供应将低于客户需求。风险在中国，预计明年需求将大幅下降。"),
 "valuation": cell(E("P/E (forward)", "市盈率（预期）"), "~21×", E("consensus next-year EPS · trailing ~33×", "一致预期下年每股收益 · 历史约 33 倍")),
 "analysts": cell(E("Q4 2026 guide", "2026 Q4 指引"), "€14.2–15.2B", E("gross margin ~57% · FY26 €44–45B", "毛利率约 57% · 全年 440–450 亿欧元")),
 "earnings": {"v": "Jan 27", "s": E("Q4 2026 · before the open", "2026 第四季 · 盘前")},
 "sub_price": E("Daily closes of the US-listed shares (US$) with the 50-day average. The shares are 34% below their 52-week high, with RSI near oversold.", "美股上市股份（美元）每日收盘价与50日均线。股价较 52 周高点低 34%，RSI 接近超卖。"),
 "sub_rev": E("Revenue in € millions as reported, with gross margin on the right axis. ASML reports in euros on a calendar year; the share price above is in US$. The last bar is the Q4 guidance midpoint.", "营收为公司以欧元申报的百万欧元，右轴为毛利率。阿斯麦按日历年以欧元申报；上方股价为美元。最后一根柱为 Q4 指引中值。"),
 "rev_cells": [
   cell(E("Q3 2026", "2026 Q3"), "€11.7B", E("+55% YoY · record", "同比 +55% · 创纪录")),
   cell(E("Gross margin", "毛利率"), "57.5%", E("above guidance", "高于指引")),
   cell(E("Installed Base", "装机服务"), "€3.3B", E("above guidance", "高于指引")),
   cell(E("Net income", "净利润"), "€5.0B", E("EPS €12.95", "每股 €12.95")),
   cell(E("FY26 sales guide", "FY26 销售指引"), "€44–45B", E("GM ~56%", "毛利率约 56%")),
   cell(E("Cash + short-term inv.", "现金与短期投资"), "€12.7B", E("end of Q3", "Q3 末"))],
 "watch": [
   item("plus", E("Demand above supply", "需求超过供应"), E("Management expects planned supply for 2027 and 2028 to fall short of demand; some customers want to order for 2029–30.", "管理层预计 2027 与 2028 年计划供应低于需求；部分客户希望为 2029–30 年下单。")),
   item("plus", E("Installed base", "装机服务"), E("Upgrades on systems in the field brought €3.3B in Q3 and lift margins.", "现有设备升级在 Q3 带来 33 亿欧元并推升毛利率。")),
   item("risk", E("China", "中国"), E("ASML warned Chinese demand will drop significantly next year.", "阿斯麦警告中国需求明年将大幅下降。")),
   item("watch", E("Lumpy cash", "现金流波动"), E("Customer down payments swing operating cash flow by billions from quarter to quarter.", "客户预付款使季度经营现金流波动数十亿欧元。"))],
 "calendar": [cal("Jan 27, 2027", E("Q4 2026 results and 2027 outlook", "2026 第四季业绩与 2027 展望"), E("Guide: €14.2–15.2B sales at ~57% gross margin.", "指引：销售 142–152 亿欧元，毛利率约 57%。"))],
 "sources": [["Q3 2026 results (ASML 6-K, SEC)", "https://www.sec.gov/Archives/edgar/data/0000937966/000162828026065813/pressreleasefinancialresul.htm"],
             ["Supply vs demand comments (investingLive)", "https://investinglive.com/stocks/asml-says-2027-and-2028-supply-will-fall-short-of-demand-as-q3-sales-hit-a-record/"],
             ["China outlook (Reuters via Yahoo)", "https://finance.yahoo.com/news/asmls-third-quarter-bookings-above-051227435.html"],
             SA("asml", "Quarterly income statement"), ["Price and market data: Stocklake, Nov 27, 2026", "https://www.asml.com"]],
 "foot": FOOT("ASML Holding N.V."),
 "quarters": quarters(relabel(inc, lab), mo),
 "guide": ["Q4 2026e", 14700, "Dec 2026 · company guidance", "2026年12月 · 公司指引"],
 "fcf": fcf_block(
   E("Free cash flow is operating cash flow minus capital spending, in € millions as reported, for the 20 quarters from Q4 2021 to Q3 2026. Customer down payments make individual quarters very lumpy, so the 4-quarter total is the better guide. Shaded bars and italic rows are estimates.",
     "自由现金流 = 经营现金流 − 资本开支，单位为百万欧元，涵盖 2021 第四季至 2026 第三季共 20 个季度。客户预付款使单季波动很大，因此 4 季合计更具参考性。浅色柱与斜体行为估算。"),
   fcfrows(relabel(cf, lab), mo),
   [["Q4 2026", "Dec 2026", 8000, 450, 7550], ["Q1 2027", "Mar 2027", 1500, 420, 1080], ["Q2 2027", "Jun 2027", 2500, 420, 2080], ["Q3 2027", "Sep 2027", 4000, 450, 3550]],
   cell(E("Cash + short-term inv.", "现金与短期投资"), "€12.7B", E("Sep 2026", "2026年9月")),
   [E("ASML's cash flow tracks orders more than sales: Q3 2026 brought €11.4B of free cash flow on large down payments, after a negative Q1. Over the last four quarters free cash flow totalled about €21B.", "阿斯麦的现金流更多跟随订单而非销售：2026 第三季因大额预付款带来 114 亿欧元自由现金流，此前第一季为负。过去四季自由现金流合计约 210 亿欧元。"),
    E("My base case has about €14B over the next four quarters, with a strong Q4 as usual, but the timing of down payments can move billions between quarters.", "我的基准情形假设未来四季约 140 亿欧元，第四季照例强劲，但预付款时点可能使数十亿欧元在季度间转移。")],
   [{"h": E("Dividends and buybacks", "股息与回购"), "p": E("ASML returns cash through a rising dividend and a multi-year buyback programme.", "通过逐年上调股息与多年期回购计划回馈股东。")}, {"h": E("Capex", "资本开支"), "p": E("About €300–450M a quarter as capacity expands.", "随扩产每季约 3–4.5 亿欧元。")}],
   [{"h": E("System sales", "系统销售"), "p": E("Low-NA EUV output up about 50% this year.", "今年低 NA EUV 产量增长约 50%。")}, {"h": E("Down payments", "预付款"), "p": E("Customers prepay for future systems, front-loading cash.", "客户为未来设备预付款，现金提前流入。")}],
   [[E("Cash + short-term inv., Sep 2026", "2026年9月现金与短期投资"), 12735], [E("Free cash flow, 4 quarters (est.)", "4季自由现金流（估）"), 14260], [E("Dividends and buybacks (est.)", "股息与回购（估）"), -9000]],
   E("Cash + short-term investments, Sep 2027 (est.)", "2027年9月现金与短期投资（估）"),
   E("Euro figures; shareholder returns are an estimate based on recent years.", "以欧元计；股东回报为基于近年水平的估算。"),
   [SA("asml", "Quarterly cash flow statement"), ["Q3 2026 results (ASML 6-K, SEC)", "https://www.sec.gov/Archives/edgar/data/0000937966/000162828026065813/pressreleasefinancialresul.htm"]])
})
MGMT.append(("asml", {
 "ticker": "ASML", "asof": "2026-11-27", "quarter": E("Q3 2026 (September quarter)", "2026 年第三季（9 月季度）"), "reported": "2026-10-14", "timing": "bmo",
 "review": {"en": ["Sales were a record €11.7B, toward the top of the €11–12B guide, with a 57.5% gross margin and €5.0B of net income; Installed Base Management beat at €3.3B. CEO Christophe Fouquet said customers' demand visibility is increasing, some want to order for 2029 and 2030, and planned supply for 2027 and 2028 will fall short of demand. Q4 is guided to €14.2–15.2B and full-year 2026 to €44–45B at about a 56% margin.",
                   "The US-listed shares slipped after the report: investors wanted a firm commitment on 2028 capacity, and ASML warned Chinese demand would drop significantly next year. The shares then fell with the wider semiconductor sell-off and sit about a third below their 52-week high."],
            "zh": ["销售创纪录达 117 亿欧元，接近 110–120 亿指引上限，毛利率 57.5%，净利润 50 亿欧元；装机服务以 33 亿欧元超预期。CEO Christophe Fouquet 表示客户需求能见度提升，部分客户希望为 2029 与 2030 年下单，2027 与 2028 年计划供应将低于需求。Q4 指引 142–152 亿欧元，2026 全年 440–450 亿欧元、毛利率约 56%。",
                   "财报后美股股价走低：投资者希望公司对 2028 年产能作出明确承诺，且阿斯麦警告明年中国需求将大幅下降。其后股价随半导体板块整体下跌，目前较 52 周高点低约三分之一。"]},
 "ceo": {"name": E("Christophe Fouquet", "Christophe Fouquet"), "since": "2024", "bio": E("President and CEO. Joined ASML in 2008 and led its EUV business before succeeding Peter Wennink in April 2024.", "总裁兼 CEO。2008 年加入阿斯麦，曾领导 EUV 业务，2024 年 4 月接替 Peter Wennink。")},
 "cfo": {"name": E("Roger Dassen", "Roger Dassen"), "since": "2018", "bio": E("Executive VP and CFO, member of the Board of Management. Previously a senior partner at Deloitte.", "执行副总裁兼 CFO，管理委员会成员。此前为德勤高级合伙人。")},
 "sources": [{"t": "Q3 2026 results (ASML 6-K, SEC)", "u": "https://www.sec.gov/Archives/edgar/data/0000937966/000162828026065813/pressreleasefinancialresul.htm"}, {"t": "Market reaction (investingLive)", "u": "https://investinglive.com/stocks/asml-says-2027-and-2028-supply-will-fall-short-of-demand-as-q3-sales-hit-a-record/"}]}))

# ---------------------------------------------------------------- Teradyne
lab = cy_labels(4, 2021); mo = months(2021, 12)
inc = [(1306,59.06,30.87,2.17),(1329,59.79,33.16,2.38),(1282,60.89,37.61,2.53),(1083,57.20,30.20,1.63),(769.21,58.41,19.51,0.75),(651.8,57.23,14.27,0.49),(685.68,60.57,19.73,0.61),(752.88,59.41,21.25,0.90),
       (737.3,59.20,20.80,0.89),(729.88,58.34,21.22,1.14),(599.82,56.56,13.67,0.40),(670.6,56.60,19.43,0.72),(703.73,56.60,21.02,0.78),(684.44,58.81,21.19,0.73),(617.53,57.72,15.37,0.50),(731.84,57.45,29.44,1.05),
       (827.07,58.69,28.14,1.10),(840.77,60.23,29.50,1.16),(755.37,60.23,26.55,0.92),(885.05,59.55,30.60,1.27)]
cf = [(313.61,86.32),(469.14,90.71),(265.12,64.73),(281.64,62.89),(49.05,46.69),(182.09,50.41),(161.64,64.02),(282.56,57.39),(166.27,51.84),(216.07,44.85),(7.28,44.02),(248.78,44.34),(174.35,34.6),(142.77,39.26),(19.34,41.44),(183.4,34.58),(271.6,38.93),(115.46,45.74),(7.46,44),(331.28,29.31)]
SPECS.append({
 "dir": "ter", "ticker": "TER", "exchange": "NASDAQ", "name": "Teradyne", "shares": 157359873, "beta": "1.75",
 "snapshot": {"price": "$221.21", "date": "Nov 27, 2026", "mcap": "$35B", "range": "$178.04–487.91"},
 "eyebrow": E("Teradyne, Inc. · Common stock · North Reading, Massachusetts", "泰瑞达 · 普通股 · 马萨诸塞州北雷丁"),
 "title": E("Every AI chip has to be tested, <em>and Teradyne's sales have doubled</em>.", "每颗 AI 芯片都要测试，<em>泰瑞达的销售因此翻倍</em>。"),
 "lede": E("Teradyne makes the automated test equipment that checks chips and memory before they ship, plus collaborative robots. Q3 2026 revenue rose 70% to $1.31B, with AI-related demand above 60% of sales, and the Q4 guide is $1.25–1.35B. Management expects every quarter of 2027 to beat its 2026 equivalent.",
           "泰瑞达生产芯片与存储器出货前所需的自动化测试设备，并经营协作机器人。2026 年第三季营收增长 70% 至 13.1 亿美元，AI 相关需求占销售六成以上，第四季指引 12.5–13.5 亿美元。管理层预计 2027 年每季都将高于 2026 年同期。"),
 "valuation": cell(E("P/E (forward)", "市盈率（预期）"), "~18×", E("consensus next-year EPS · trailing GAAP ~26×", "一致预期下年每股收益 · GAAP 历史约 26 倍")),
 "analysts": cell(E("Q4 2026 guide", "2026 Q4 指引"), "$1.25–1.35B", E("non-GAAP EPS $1.95–2.25 · GM 57.5–58.5%", "非 GAAP 每股 $1.95–2.25 · 毛利率 57.5–58.5%")),
 "earnings": {"v": "Jan 27", "s": E("Q4 2026 · after the close", "2026 第四季 · 盘后")},
 "sub_price": E("Daily closes with the 50-day average. The shares are 55% below their 52-week high; MACD has just turned up.", "每日收盘价与50日均线。股价较 52 周高点低 55%；MACD 刚刚转正。"),
 "sub_rev": E("Revenue in US$ millions, with GAAP gross margin on the right axis. Teradyne reports on a calendar year. The last bar is company guidance at the midpoint.", "营收单位为百万美元，右轴为 GAAP 毛利率。泰瑞达按日历年申报。最后一根柱为公司指引中值。"),
 "rev_cells": [
   cell(E("Q3 2026", "2026 Q3"), "$1.31B", E("+70% YoY", "同比 +70%")),
   cell(E("Semiconductor Test", "半导体测试"), "$1.07B", E("82% of sales", "占营收 82%")),
   cell(E("Product Test", "产品测试"), "$138M", E("", "")),
   cell(E("Robotics", "机器人"), "$96M", E("profitable", "已盈利")),
   cell(E("Non-GAAP EPS", "非 GAAP 每股收益"), "$2.29", E("+169% YoY", "同比 +169%")),
   cell(E("FY26 guide midpoint", "FY26 指引中值"), "$5.2B", E("+60%+ YoY", "同比增逾 60%"))],
 "watch": [
   item("plus", E("AI test intensity", "AI 测试强度"), E("AI-related revenue is above 60% of sales, from memory and HDD test to high-speed interconnect.", "AI 相关营收占销售六成以上，覆盖存储与硬盘测试至高速互连。")),
   item("plus", E("2027 outlook", "2027 展望"), E("Management expects each quarter of 2027 to exceed the same quarter of 2026.", "管理层预计 2027 年每季均高于 2026 年同期。")),
   item("watch", E("Flat guide", "指引持平"), E("The Q4 range brackets Q3's level, which the market read as a plateau.", "Q4 指引区间与 Q3 持平，市场解读为增长见顶。")),
   item("risk", E("Customer concentration", "客户集中"), E("A few memory and compute customers drive most of the growth.", "少数存储与计算客户贡献大部分增长。"))],
 "calendar": [cal("Jan 27, 2027", E("Q4 2026 earnings", "2026 第四季财报"), E("Guide: $1.25–1.35B revenue, non-GAAP EPS $1.95–2.25.", "指引：营收 12.5–13.5 亿美元，非 GAAP 每股 $1.95–2.25。"))],
 "sources": [["Q3 2026 results (Teradyne 8-K, SEC)", "https://www.sec.gov/Archives/edgar/data/0000097210/000119312526434981/ter-ex99_1.htm"],
             ["Q3 2026 earnings summary (Quartr)", "https://quartr.com/events/teradyne-ter-q3-2026_3sxG0RzK"], ["Market reaction (24/7 Wall St.)", "https://247wallst.com/cards/teradyne-q3-2026-earnings-ter-01m60ztabhwe15pys2j1erv5ns"],
             SA("ter", "Quarterly income statement"), ["Price and market data: Stocklake, Nov 27, 2026", "https://www.teradyne.com"]],
 "foot": FOOT("Teradyne, Inc."),
 "quarters": quarters(relabel(inc, lab), mo),
 "guide": ["Q4 2026e", 1300, "Dec 2026 · company guidance", "2026年12月 · 公司指引"],
 "fcf": fcf_block(
   E("Free cash flow is operating cash flow minus capital spending, in US$ millions, for the 20 quarters from Q4 2021 to Q3 2026. Shaded bars and italic rows are estimates.", "自由现金流 = 经营现金流 − 资本开支，单位百万美元，涵盖 2021 第四季至 2026 第三季共 20 个季度。浅色柱与斜体行为估算。"),
   fcfrows(relabel(cf, lab), mo),
   [["Q4 2026", "Dec 2026", 340, 90, 250], ["Q1 2027", "Mar 2027", 300, 90, 210], ["Q2 2027", "Jun 2027", 380, 90, 290], ["Q3 2027", "Sep 2027", 400, 95, 305]],
   cell(E("9M operating cash", "前三季经营现金流"), "$1.05B", E("vs $393M a year earlier", "上年同期 3.93 亿")),
   [E("Operating cash flow reached $1.05B in the first nine months of 2026, versus $393M a year earlier, as revenue doubled. Working capital swings make single quarters uneven.", "2026 年前九个月经营现金流达 10.5 亿美元，上年同期为 3.93 亿，营收翻倍。营运资金波动使单季不均。"),
    E("My base case has about $1.05B of free cash flow over the next four quarters, consistent with revenue holding near $1.3B a quarter and modest growth in 2027.", "我的基准情形假设未来四季自由现金流约 10.5 亿美元，对应季度营收维持约 13 亿美元及 2027 年温和增长。")],
   [{"h": E("Buybacks", "回购"), "p": E("$99M in Q3.", "Q3 回购 9,900 万美元。")}, {"h": E("Dividends", "股息"), "p": E("About $20M a quarter.", "每季约 2,000 万美元。")}],
   [{"h": E("Semiconductor Test", "半导体测试"), "p": E("$1.07B in Q3, led by memory and compute.", "Q3 为 10.7 亿美元，由存储与计算带动。")}, {"h": E("Robotics", "机器人"), "p": E("Turned profitable in Q3.", "Q3 实现盈利。")}],
   [[E("Free cash flow, 4 quarters (est.)", "4季自由现金流（估）"), 1055], [E("Dividends (est.)", "股息（估）"), -80], [E("Buybacks at Q3 pace (est.)", "按 Q3 节奏回购（估）"), -400]],
   E("Cash added after shareholder returns, Sep 2027 (est.)", "扣除股东回报后新增现金，2027年9月（估）"),
   E("Starts from zero to show the next year's cash generation only.", "由零起算，仅显示未来一年的现金创造。"),
   [SA("ter", "Quarterly cash flow statement"), ["Q3 2026 earnings summary (Quartr)", "https://quartr.com/events/teradyne-ter-q3-2026_3sxG0RzK"]])
})
MGMT.append(("ter", {
 "ticker": "TER", "asof": "2026-11-27", "quarter": E("Q3 2026 (September quarter)", "2026 年第三季（9 月季度）"), "reported": "2026-10-27", "timing": "amc",
 "review": {"en": ["Revenue rose 70% to $1.31B, above the top of guidance, and non-GAAP EPS 169% to $2.29, a sixth straight beat. Memory and Integrated Systems Test set records on AI demand, Semiconductor Test brought $1.07B, and Robotics turned profitable. CEO Greg Smith said demand extended across the AI value chain; Q4 is guided to $1.25–1.35B and management expects each 2027 quarter to beat its 2026 equivalent.",
                   "Traders focused on the Q4 range, which brackets Q3's level and read as a plateau after a year of rapid growth. The shares then fell with the broader AI hardware sell-off and are about 55% below their 52-week high, although MACD has just turned positive."],
            "zh": ["营收增长 70% 至 13.1 亿美元，超过指引上限；非 GAAP 每股收益增长 169% 至 2.29 美元，连续第六季超预期。受 AI 需求带动，存储与集成系统测试创纪录，半导体测试贡献 10.7 亿美元，机器人业务实现盈利。CEO Greg Smith 表示需求遍及 AI 价值链；Q4 指引 12.5–13.5 亿美元，管理层预计 2027 年每季均高于 2026 年同期。",
                   "交易员关注 Q4 指引区间与 Q3 持平，在一年高速增长后被解读为见顶。其后股价随 AI 硬件抛售下跌，较 52 周高点低约 55%，但 MACD 刚刚转正。"]},
 "ceo": {"name": E("Greg Smith", "Greg Smith"), "since": "2023", "bio": E("President and CEO since February 2023. Previously ran Teradyne's semiconductor test business, its largest division.", "2023 年 2 月起任总裁兼 CEO。此前执掌公司最大的半导体测试业务。")},
 "cfo": {"name": E("Michelle Turner", "Michelle Turner"), "since": "", "bio": E("Vice president, CFO and treasurer, also principal accounting officer; succeeded Sanjay Mehta, who remains an executive adviser.", "副总裁、CFO 兼司库，并任首席会计官；接替转任执行顾问的 Sanjay Mehta。")},
 "sources": [{"t": "Q3 2026 results (Teradyne 8-K, SEC)", "u": "https://www.sec.gov/Archives/edgar/data/0000097210/000119312526434981/ter-ex99_1.htm"}, {"t": "Market reaction (24/7 Wall St.)", "u": "https://247wallst.com/cards/teradyne-q3-2026-earnings-ter-01m60ztabhwe15pys2j1erv5ns"}]}))

# ---------------------------------------------------------------- Corning
lab = cy_labels(4, 2021); mo = months(2021, 12)
inc = [(4855,37.28,18.95,0.78),(4505,36.14,15.65,0.64),(4144,36.87,15.66,0.43),(4215,35.54,16.56,0.62),(4100,37.07,14.56,0.50),(3862,36.04,14.97,0.54),(3452,35.17,13.06,0.18),(3501,34.02,10.68,0.35),
       (3391,34.92,11.32,-0.14),(3251,33.53,10.18,0.12),(2975,33.38,8.64,0.24),(2994,33.33,5.31,-0.05),(3173,33.63,9.08,0.19),(3243,31.24,8.57,0.33),(3178,31.56,9.31,0.20),(3406,36.76,14.71,-0.04),
       (3488,30.45,9.15,0.24),(3615,34.47,13.58,0.66),(3680,34.86,16.14,0.68),(3676,36.75,16.00,0.56)]
cf = [(1061,545),(1717,422),(362,332),(1052,432),(784,334),(708,308),(151,208),(623,254),(699,217),(521,242),(96,252),(713,279),(722,341),(619,388),(-49,382),(617,403),(706,465),(758,353),(534,383),(1023,623)]
SPECS.append({
 "dir": "glw", "ticker": "GLW", "exchange": "NYSE", "name": "Corning", "shares": 863373039, "beta": "1.23",
 "snapshot": {"price": "$104.84", "date": "Nov 27, 2026", "mcap": "$91B", "range": "$81.67–271.78"},
 "eyebrow": E("Corning Incorporated · Common stock · Corning, New York", "康宁 · 普通股 · 纽约州康宁"),
 "title": E("Glass and fibre for AI data centers, <em>growing at its fastest pace in years</em>.", "为 AI 数据中心提供玻璃与光纤，<em>增速创多年新高</em>。"),
 "lede": E("Corning makes optical fibre and connectivity, display and specialty glass, and solar materials. Q3 2026 core sales grew 19% to $5.08B, Optical Communications rose 44% to $2.38B with Gen AI products more than doubling, and four multibillion-dollar customer agreements were signed, including Verizon and AT&T. Q4 is guided to $5.2–5.3B of core sales.",
           "康宁生产光纤与连接产品、显示与特种玻璃以及太阳能材料。2026 年第三季核心销售增长 19% 至 50.8 亿美元，光通信增长 44% 至 23.8 亿，生成式 AI 产品翻倍以上，并签下包括 Verizon 与 AT&T 在内的四份数十亿美元长期协议。第四季核心销售指引 52–53 亿美元。"),
 "valuation": cell(E("P/E (forward)", "市盈率（预期）"), "~23×", E("consensus next-year EPS · Q4 core EPS guide $0.96–1.00", "一致预期下年每股收益 · Q4 核心每股指引 $0.96–1.00")),
 "analysts": cell(E("Q4 2026 guide", "2026 Q4 指引"), "$5.2–5.3B", E("core sales +19% · core EPS $0.96–1.00", "核心销售 +19% · 核心每股 $0.96–1.00")),
 "earnings": {"v": "Jan 26", "s": E("Q4 2026 · before the open", "2026 第四季 · 盘前")},
 "sub_price": E("Daily closes with the 50-day average. Despite accelerating sales, the shares are about 61% below their 52-week high.", "每日收盘价与50日均线。尽管销售加速，股价仍较 52 周高点低约 61%。"),
 "sub_rev": E("GAAP revenue in US$ millions, with GAAP gross margin on the right axis. Corning also reports core sales at constant currency, which run slightly higher. The last bar is the core sales guide midpoint.", "GAAP 营收单位为百万美元，右轴为 GAAP 毛利率。康宁另报按固定汇率计的核心销售，数值略高。最后一根柱为核心销售指引中值。"),
 "rev_cells": [
   cell(E("Q3 2026 core sales", "2026 Q3 核心销售"), "$5.08B", E("+19% YoY · GAAP $4.86B", "同比 +19% · GAAP 48.6 亿")),
   cell(E("Optical Communications", "光通信"), "$2.38B", E("+44% YoY", "同比 +44%")),
   cell(E("Enterprise Networks", "企业网络"), "+84%", E("Gen AI sales >2×", "生成式 AI 销售翻倍以上")),
   cell(E("Core EPS", "核心每股收益"), "$0.91", E("+36% · GAAP $0.78", "+36% · GAAP $0.78")),
   cell(E("Core operating margin", "核心营业利润率"), "22.7%", E("+310 bp YoY", "同比 +310 基点")),
   cell(E("Adj. free cash flow", "调整后自由现金流"), "$661M", E("Q3", "Q3"))],
 "watch": [
   item("plus", E("AI fibre", "AI 光纤"), E("Gen AI optical sales more than doubled year over year, outpacing GPU unit growth.", "生成式 AI 光通信销售同比翻倍以上，增速超过 GPU 出货。")),
   item("plus", E("Long-term deals", "长期协议"), E("Four multibillion-dollar agreements in Q3, including Verizon and AT&T, underpin the Springboard plan.", "Q3 签下四份数十亿美元协议（含 Verizon 与 AT&T），支撑 Springboard 计划。")),
   item("watch", E("Capex step-up", "资本开支上升"), E("Capex rose to $545M in Q3 as Corning adds fibre capacity.", "随光纤扩产，Q3 资本开支升至 5.45 亿美元。")),
   item("risk", E("Display glass", "显示玻璃"), E("Glass Innovations sales slipped to $1.51B from $1.56B a year ago.", "玻璃创新销售由上年的 15.6 亿降至 15.1 亿美元。"))],
 "calendar": [cal("Jan 26, 2027", E("Q4 2026 earnings", "2026 第四季财报"), E("Guide: core sales $5.2–5.3B, core EPS $0.96–1.00.", "指引：核心销售 52–53 亿美元，核心每股 $0.96–1.00。"))],
 "sources": [["Q3 2026 results (Corning 8-K, SEC)", "https://www.sec.gov/Archives/edgar/data/0000024741/000002474126000273/glw-20261027xex99xq32026.htm"],
             ["Segment sales (FourWeekMBA)", "https://fourweekmba.com/ai-corning-optical-sales-jump-44-as-its-gen-ai-sales-double/"], ["Q4 outlook (Earnings Whispers)", "https://www.earningswhispers.com/epsdetails/GLW/202609"],
             SA("glw", "Quarterly income statement"), ["Price and market data: Stocklake, Nov 27, 2026", "https://www.corning.com"]],
 "foot": FOOT("Corning Incorporated"),
 "quarters": quarters(relabel(inc, lab), mo),
 "guide": ["Q4 2026e", 5250, "Dec 2026 · core sales guide midpoint", "2026年12月 · 核心销售指引中值"],
 "fcf": fcf_block(
   E("Free cash flow is operating cash flow minus capital spending, in US$ millions, for the 20 quarters from Q4 2021 to Q3 2026. The first quarter is seasonally weak. Shaded bars and italic rows are estimates.", "自由现金流 = 经营现金流 − 资本开支，单位百万美元，涵盖 2021 第四季至 2026 第三季共 20 个季度。第一季季节性偏弱。浅色柱与斜体行为估算。"),
   fcfrows(relabel(cf, lab), mo),
   [["Q4 2026", "Dec 2026", 1250, 550, 700], ["Q1 2027", "Mar 2027", 500, 450, 50], ["Q2 2027", "Jun 2027", 1200, 480, 720], ["Q3 2027", "Sep 2027", 1250, 520, 730]],
   cell(E("Q3 operating cash", "Q3 经营现金流"), "$1.06B", E("adj. FCF $661M", "调整后自由现金流 6.61 亿")),
   [E("Operating cash flow has doubled in two years as optical sales accelerated, but rising capex for fibre capacity keeps free cash flow more modest; Q1 is usually close to break-even.", "随光通信销售加速，经营现金流两年内翻倍，但光纤扩产推高资本开支，自由现金流较为温和；第一季通常接近收支平衡。"),
    E("My base case has about $2.2B of free cash flow over the next four quarters, with capex near $500M a quarter.", "我的基准情形假设未来四季自由现金流约 22 亿美元，资本开支每季约 5 亿美元。")],
   [{"h": E("Capex", "资本开支"), "p": E("Stepping up to about $500M a quarter for fibre and solar capacity.", "为光纤与太阳能扩产，升至每季约 5 亿美元。")}, {"h": E("Dividends", "股息"), "p": E("About $250M a quarter.", "每季约 2.5 亿美元。")}],
   [{"h": E("Optical Communications", "光通信"), "p": E("$2.38B in Q3, up 44%.", "Q3 为 23.8 亿美元，增长 44%。")}, {"h": E("Solar", "太阳能"), "p": E("Up 37% to $436M in Q3.", "Q3 增长 37% 至 4.36 亿美元。")}],
   [[E("Free cash flow, 4 quarters (est.)", "4季自由现金流（估）"), 2200], [E("Dividends (est.)", "股息（估）"), -1000]],
   E("Cash left after dividends, Sep 2027 (est.)", "扣除股息后的现金，2027年9月（估）"),
   E("Starts from zero to show the next year's cash generation only.", "由零起算，仅显示未来一年的现金创造。"),
   [SA("glw", "Quarterly cash flow statement"), ["Q3 2026 results (Corning 8-K, SEC)", "https://www.sec.gov/Archives/edgar/data/0000024741/000002474126000273/glw-20261027xex99xq32026.htm"]])
})
MGMT.append(("glw", {
 "ticker": "GLW", "asof": "2026-11-27", "quarter": E("Q3 2026 (September quarter)", "2026 年第三季（9 月季度）"), "reported": "2026-10-27", "timing": "bmo",
 "review": {"en": ["Core sales grew 19% to $5.08B, the strongest since Corning launched its Springboard plan, and core EPS rose 36% to $0.91; GAAP sales were $4.86B. Optical Communications rose 44% to $2.38B, Enterprise Networks 84%, and Gen AI product sales more than doubled. CEO Wendell Weeks pointed to four new multibillion-dollar customer agreements, including Verizon and AT&T, and guided Q4 core sales to $5.2–5.3B.",
                   "Earnings beat but GAAP revenue fell short of estimates. The shares later fell with the AI hardware sell-off and are about 61% below their 52-week high, one of the deepest drawdowns among these 20 stocks despite accelerating sales."],
            "zh": ["核心销售增长 19% 至 50.8 亿美元，为康宁推出 Springboard 计划以来最强，核心每股收益增长 36% 至 0.91 美元；GAAP 销售为 48.6 亿。光通信增长 44% 至 23.8 亿，企业网络增长 84%，生成式 AI 产品销售翻倍以上。CEO Wendell Weeks 提到四份新的数十亿美元客户协议（含 Verizon 与 AT&T），并给出 Q4 核心销售 52–53 亿美元的指引。",
                   "盈利超预期，但 GAAP 营收低于预期。其后股价随 AI 硬件抛售下跌，较 52 周高点低约 61%，尽管销售加速，跌幅仍居这 20 只股票前列。"]},
 "ceo": {"name": E("Wendell Weeks", "Wendell Weeks"), "since": "2005", "bio": E("Chairman, CEO and president. A Corning lifer who has led the company for two decades, steering it into optical fibre, Gorilla Glass and the Springboard growth plan.", "董事长、CEO 兼总裁。在康宁任职逾数十年、领导公司二十年，推动光纤、大猩猩玻璃及 Springboard 增长计划。")},
 "cfo": {"name": E("Ed Schlesinger", "Ed Schlesinger"), "since": "2021", "bio": E("Executive VP and CFO. A long-time Corning finance executive who previously served as corporate controller and principal accounting officer.", "执行副总裁兼 CFO。长期任职于康宁财务部门，曾任公司财务总监兼首席会计官。")},
 "sources": [{"t": "Q3 2026 results (Corning 8-K, SEC)", "u": "https://www.sec.gov/Archives/edgar/data/0000024741/000002474126000273/glw-20261027xex99xq32026.htm"}, {"t": "Q3 analysis (24/7 Wall St.)", "u": "https://247wallst.com/cards/corning-q3-2026-earnings-glw-01m5ygjxkpmss5xt8bhdwb8b4d"}]}))

# ---------------------------------------------------------------- Berkshire Hathaway (class B)
lab = cy_labels(4, 2021); mo = months(2021, 12)
inc = [(105647,26.05,26.05,10.33),(101808,32.56,32.56,11.91),(93675,14.35,14.35,4.68),(94232,32.96,32.96,8.90),(94972,41.10,41.10,14.28),(92515,22.43,22.43,5.73),(89725,7.00,7.00,2.13),(94916,25.91,25.91,9.13),
       (92995,36.02,36.02,12.18),(93653,41.77,41.77,14.08),(89869,18.39,18.39,5.88),(93376,51.09,51.09,17.36),(93210,-17.12,-17.12,-5.88),(92503,49.91,49.91,16.52),(85393,53.03,53.03,16.25),(78072,28.62,28.62,8.24),
       (76904,-4.66,-4.66,-1.27),(76201,-71.42,-71.42,-19.78),(70843,10.80,10.80,2.52),(71907,69.30,69.30,17.80)]
inc = [(r, None, m, e) for (r, g, m, e) in inc]
cf = [(12261,5506),(11215,5645),(10438,4986),(11192,6202),(13789,5586),(10085,4858),(10903,4281),(4621,5347),(1803,4701),(13602,4535),(10566,4393),(14400,5708),(13669,5303),(12434,4685),(8693,3713),(10311,4557),(11682,4074),(8531,3743),(6826,3090),(7795,4032)]
SPECS.append({
 "dir": "brk", "ticker": "BRK-B", "exchange": "NYSE", "name": "Berkshire Hathaway", "shares": 2116828765, "beta": "0.57",
 "snapshot": {"price": "$582.90", "date": "Nov 27, 2026", "mcap": "$1.23T", "range": "$464.01–596.92"},
 "eyebrow": E("Berkshire Hathaway Inc. · Class B common stock · Omaha, Nebraska", "伯克希尔·哈撒韦 · B 类普通股 · 内布拉斯加州奥马哈"),
 "title": E("The ballast in this list: <em>$377B of cash and a new CEO who buys back stock</em>.", "这份名单里的压舱石：<em>3,770 亿美元现金与一位愿意回购的新 CEO</em>。"),
 "lede": E("Berkshire owns insurers including Geico, the BNSF railroad, utilities, manufacturers and a large stock portfolio. Under Greg Abel, CEO since January, it repurchased $9.6B of stock in Q3, more than double the prior quarter. Q3 operating earnings fell 6% to $12.71B on weaker insurance, but revenue rose 11% and BNSF earnings rose 19%.",
           "伯克希尔旗下拥有 Geico 等保险公司、BNSF 铁路、公用事业、制造企业及大型股票组合。自 1 月起任 CEO 的 Greg Abel 在第三季回购 96 亿美元股票，为上季的两倍多。受保险业务走弱影响，第三季营运利润下降 6% 至 127.1 亿美元，但营收增长 11%，BNSF 利润增长 19%。"),
 "valuation": cell(E("P/E (trailing)", "市盈率（历史）"), "~16×", E("GAAP earnings swing with stock-market gains", "GAAP 利润随股市损益波动")),
 "analysts": cell(E("Cash and equivalents", "现金及等价物"), "$377.4B", E("Sep 2026 · ~$357B after pending T-bill buys", "2026年9月 · 扣除待交割国债约 3,570 亿")),
 "earnings": {"v": "Late Feb", "s": E("Q4 2026 and annual letter · date not yet announced", "2026 第四季与年度股东信 · 日期未公布")},
 "sub_price": E("Daily closes of the class B shares with the 50-day average. Berkshire is within about 2% of its 52-week high, the strongest chart in this group.", "B 类股每日收盘价与50日均线。伯克希尔距 52 周高点约 2%，是本组走势最强的个股。"),
 "sub_rev": E("Total revenue in US$ millions. The right axis shows pre-tax margin, which swings with gains and losses on the stock portfolio; operating earnings are the steadier measure. The last bar is Q3 carried forward as a placeholder, as Berkshire gives no guidance.",
              "总营收单位为百万美元。右轴为税前利润率，随股票组合损益大幅波动；营运利润更为稳定。由于伯克希尔不提供指引，最后一根柱为沿用 Q3 的占位值。"),
 "rev_cells": [
   cell(E("Q3 2026 revenue", "2026 Q3 营收"), "$105.6B", E("+11% YoY", "同比 +11%")),
   cell(E("Operating earnings", "营运利润"), "$12.71B", E("−6% YoY", "同比 −6%")),
   cell(E("Insurance underwriting", "保险承保"), "$1.35B", E("−43% · Geico weaker", "−43% · Geico 走弱")),
   cell(E("BNSF", "BNSF 铁路"), "$1.73B", E("+19% YoY", "同比 +19%")),
   cell(E("Q3 buybacks", "Q3 回购"), "$9.6B", E("+ ~$2B in October", "10 月另约 20 亿")),
   cell(E("Net earnings", "净利润"), "$22.1B", E("−28% · smaller stock gains", "−28% · 股票收益减少"))],
 "watch": [
   item("plus", E("Capital deployment", "资本运用"), E("Abel has stepped up buybacks and deals, including Taylor Morrison ($6.8B) and OxyChem ($9.4B).", "Abel 加大回购与并购，包括 Taylor Morrison（68 亿美元）与 OxyChem（94 亿美元）。")),
   item("plus", E("Railroad and industrials", "铁路与工业"), E("BNSF earnings rose 19% and the non-insurance businesses are holding up well.", "BNSF 利润增长 19%，非保险业务表现稳健。")),
   item("risk", E("Geico", "Geico"), E("Underwriting profit fell 43%, with Geico's pre-tax profit down 45% on higher losses and ad spending.", "承保利润下降 43%，Geico 税前利润因损失与广告开支增加下降 45%。")),
   item("watch", E("Buyback price discipline", "回购价格纪律"), E("Buybacks likely slowed as the shares rallied toward their highs.", "随股价逼近高点，回购可能放缓。"))],
 "calendar": [cal("Late Feb 2027", E("Q4 2026 results and annual letter", "2026 第四季业绩与年度股东信"), E("Greg Abel's first full-year letter as CEO.", "Greg Abel 出任 CEO 后的首封全年股东信。")),
              cal("May 2027", E("Annual meeting", "年度股东大会"), E("Omaha, Nebraska.", "内布拉斯加州奥马哈。"))],
 "sources": [["Q3 2026 results (Reuters via BDNews24)", "https://bdnews24.com/business/9qii1cvrv3"], ["Q3 operating detail (Stock Analysis)", "https://stockanalysis.com/news/berkshire-q3-operating-earnings-fall-buybacks/"],
             ["Cash pile (AP via NY1)", "https://ny1.com/nyc/all-boroughs/ap-top-news/2026/11/07/berkshire-hathaway-buys-back-96-billion-of-its-own-stock-but-its-profits-declined"],
             ["Revenue and deals (Business Insurance)", "https://www.businessinsurance.com/berkshire-hathaway-speeds-up-stock-buybacks-though-profit-falls/"],
             SA("brk.b", "Quarterly income statement"), ["Price and market data: Stocklake, Nov 27, 2026", "https://www.berkshirehathaway.com"]],
 "foot": FOOT("Berkshire Hathaway Inc."),
 "quarters": [[q[0], q[1], q[2], q[4], q[4], q[5]] for q in quarters(relabel(inc, lab), mo)],
 "guide": ["Q4 2026e", 105600, "Dec 2026 · Q3 carried forward, no guidance", "2026年12月 · 沿用 Q3，无指引"],
 "fcf": fcf_block(
   E("Free cash flow is operating cash flow minus capital spending, in US$ millions, for the 20 quarters from Q4 2021 to Q3 2026. Capex is mostly BNSF and the utilities. Shaded bars and italic rows are estimates.", "自由现金流 = 经营现金流 − 资本开支，单位百万美元，涵盖 2021 第四季至 2026 第三季共 20 个季度。资本开支主要来自 BNSF 与公用事业。浅色柱与斜体行为估算。"),
   fcfrows(relabel(cf, lab), mo),
   [["Q4 2026", "Dec 2026", 11500, 6000, 5500], ["Q1 2027", "Mar 2027", 10800, 5200, 5600], ["Q2 2027", "Jun 2027", 11500, 5600, 5900], ["Q3 2027", "Sep 2027", 12500, 5700, 6800]],
   cell(E("Cash and equivalents", "现金及等价物"), "$377.4B", E("Sep 2026", "2026年9月")),
   [E("Berkshire generates about $5–8B of free cash flow a quarter after heavy railroad and utility investment, small next to its $377B cash pile.", "在铁路与公用事业大量投资后，伯克希尔每季自由现金流约 50–80 亿美元，相较 3,770 亿美元现金储备只是小数目。"),
    E("My base case has about $24B of free cash flow over the next four quarters. The bigger swing factor is how much of the cash pile Abel deploys into buybacks and acquisitions.", "我的基准情形假设未来四季自由现金流约 240 亿美元。更大的变数在于 Abel 将多少现金投入回购与收购。")],
   [{"h": E("Buybacks", "回购"), "p": E("$9.6B in Q3 and about $2B in October.", "Q3 回购 96 亿美元，10 月约 20 亿。")}, {"h": E("Acquisitions", "收购"), "p": E("Taylor Morrison and OxyChem this year.", "今年收购 Taylor Morrison 与 OxyChem。")}],
   [{"h": E("Insurance float", "保险浮存金"), "p": E("Underwriting profit was $1.35B in Q3.", "Q3 承保利润 13.5 亿美元。")}, {"h": E("BNSF and energy", "BNSF 与能源"), "p": E("BNSF earned $1.73B in Q3, up 19%.", "Q3 BNSF 盈利 17.3 亿美元，增长 19%。")}],
   [[E("Cash and equivalents, Sep 2026", "2026年9月现金及等价物"), 377400], [E("Free cash flow, 4 quarters (est.)", "4季自由现金流（估）"), 23800], [E("Buybacks at recent pace (est.)", "按近期节奏回购（估）"), -20000]],
   E("Cash before new acquisitions, Sep 2027 (est.)", "2027年9月未计新收购的现金（估）"),
   E("Buybacks depend on price; the estimate assumes about $5B a quarter.", "回购取决于股价；估算假设每季约 50 亿美元。"),
   [SA("brk.b", "Quarterly cash flow statement"), ["Q3 operating detail (Stock Analysis)", "https://stockanalysis.com/news/berkshire-q3-operating-earnings-fall-buybacks/"]])
})
MGMT.append(("brk", {
 "ticker": "BRK-B", "asof": "2026-11-27", "quarter": E("Q3 2026 (September quarter)", "2026 年第三季（9 月季度）"), "reported": "2026-11-07", "timing": "bmo",
 "review": {"en": ["Operating earnings fell 6% to $12.71B as insurance profit dropped 26% and underwriting 43%, with Geico hit by higher losses and advertising. Revenue still rose 11% to $105.6B and BNSF earnings rose 19%. In his third quarter as CEO, Greg Abel bought back $9.6B of stock, more than double the prior quarter, plus about $2B in October, while cash reached $377.4B.",
                   "Investors welcomed the faster buybacks and the steadier non-insurance businesses. The class B shares have climbed close to their 52-week high, holding up far better than the AI hardware names in this list, although buybacks likely slowed as the price rose."],
            "zh": ["营运利润下降 6% 至 127.1 亿美元，保险利润下降 26%、承保利润下降 43%，Geico 受损失与广告开支增加拖累。营收仍增长 11% 至 1,056 亿美元，BNSF 利润增长 19%。在出任 CEO 的第三个季度，Greg Abel 回购 96 亿美元股票，为上季两倍多，10 月另回购约 20 亿，现金达 3,774 亿美元。",
                   "投资者欢迎回购提速与非保险业务的稳健表现。B 类股已升至接近 52 周高点，远比本列表中的 AI 硬件股抗跌，但随股价上涨回购可能已放缓。"]},
 "ceo": {"name": E("Greg Abel", "Greg Abel"), "since": "2026", "bio": E("President and CEO since January 2026, succeeding Warren Buffett, who remains chairman emeritus. Previously ran Berkshire's non-insurance businesses, including BNSF and Berkshire Hathaway Energy.", "2026 年 1 月起任总裁兼 CEO，接替转任荣誉董事长的沃伦·巴菲特。此前负责伯克希尔非保险业务，包括 BNSF 与伯克希尔能源。")},
 "cfo": {"name": E("Charles Chang", "Charles Chang"), "since": "", "bio": E("Senior vice president and CFO, succeeding long-time CFO Marc Hamburg, who remains an executive officer.", "高级副总裁兼 CFO，接替长期担任 CFO、现仍为执行官的 Marc Hamburg。")},
 "sources": [{"t": "Q3 2026 results (Reuters via BDNews24)", "u": "https://bdnews24.com/business/9qii1cvrv3"}, {"t": "Q3 operating detail (Stock Analysis)", "u": "https://stockanalysis.com/news/berkshire-q3-operating-earnings-fall-buybacks/"}]}))

for s in SPECS:
    (ROOT / "specs" / f"{s['dir']}.json").write_text(json.dumps(s, ensure_ascii=False, indent=1) + "\n")
for d, m in MGMT:
    (ROOT / d).mkdir(exist_ok=True)
    (ROOT / d / "mgmt.json").write_text(json.dumps(m, ensure_ascii=False, indent=1) + "\n")
print("wrote", [s["dir"] for s in SPECS])
