#!/usr/bin/env python3
"""Writes specs/ant.json and ant/mgmt.json for Anthropic, PBC (ANT), listed Nov 19, 2026.
Figures from the IPO prospectus as reported (quarterly revenue, Q2/Q3 2026 operating result,
nine-month cash flow, compute commitments). Price snapshot: US close, Nov 27, 2026.
Disclosure: written with Claude, an AI model made by Anthropic."""
import json, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
E = lambda en, zh: {"en": en, "zh": zh}
cell = lambda k, v, s: {"k": k, "v": v, "s": s}
item = lambda kind, h, p: {"kind": kind, "h": h, "p": p}
DISC = E("Disclosure: this page was written with Claude, an AI model made by Anthropic. It sticks to reported figures and sourced facts.",
         "披露：本页由 Anthropic 开发的 AI 模型 Claude 协助撰写，仅采用已披露数据与有出处的事实。")

S = {
 "dir": "ant", "ticker": "ANT", "exchange": "NASDAQ", "name": "Anthropic", "shares": 13435000000, "beta": "n/a",
 "snapshot": {"price": "$91.41", "date": "Nov 27, 2026", "mcap": "$1.23T", "range": "$73.85–115.10"},
 "eyebrow": E("Anthropic, PBC · Class A common stock · San Francisco, California · listed Nov 19, 2026", "Anthropic（公益公司）· A 类普通股 · 加州旧金山 · 2026年11月19日上市"),
 "title": E("The maker of Claude, <em>eight days into public life</em>.", "Claude 的开发商，<em>上市刚满八天</em>。"),
 "lede": E("Anthropic builds the Claude models and sells them through its API, subscriptions and agent products such as Claude Code. It priced the largest IPO on record at $83 on Nov 18 and opened at $111.50. Q3 2026 revenue was $16.96B, against $1.38B a year earlier, with a GAAP operating loss of $567M as compute costs ran at 58% of revenue.",
           "Anthropic 开发 Claude 模型，并通过 API、订阅及 Claude Code 等智能体产品销售。11月18日以 83 美元定价完成史上最大规模 IPO，开盘价 111.50 美元。2026 年第三季营收 169.6 亿美元（上年同期 13.8 亿），因算力成本占营收 58%，GAAP 营业亏损 5.67 亿美元。"),
 "valuation": cell(E("P/E (forward)", "市盈率（预期）"), "~179×", E("consensus next-year EPS · no trailing profit", "一致预期下年每股收益 · 无历史盈利")),
 "analysts": cell(E("Run-rate revenue", "年化营收"), "~$81B", E("Oct 31, 2026 · company definition", "2026年10月31日 · 公司口径")),
 "earnings": {"v": "TBA", "s": E("first report as a public company · date not yet announced", "上市后首份财报 · 日期未公布")},
 "sub_price": E("Daily closes since the Nov 19 listing with the 50-day average once it exists. The IPO was priced at $83.", "11月19日上市以来的每日收盘价；满 50 日后显示 50 日均线。IPO 定价为 83 美元。"),
 "sub_rev": E("Revenue in US$ millions from the prospectus. Gross margin is shown only where the filing gives it (Q3 2026, from compute and infrastructure costs at 58% of revenue). Anthropic has not issued guidance.",
              "营收单位为百万美元，来自招股书。毛利率仅在招股书有披露时显示（2026 年第三季，算力与基础设施成本占营收 58%）。公司未提供指引。"),
 "rev_cells": [
   cell(E("Q3 2026", "2026 Q3"), "$16.96B", E("vs $1.38B a year earlier", "上年同期 13.8 亿")),
   cell(E("Q2 2026", "2026 Q2"), "$11.56B", E("operating income $974M", "营业利润 9.74 亿")),
   cell(E("Q3 operating result", "Q3 营业利润"), "−$567M", E("GAAP · compute 58% of revenue", "GAAP · 算力占营收 58%")),
   cell(E("Run-rate revenue", "年化营收"), "~$81B", E("Oct 31, 2026", "2026年10月31日")),
   cell(E("2025 revenue", "2025 营收"), "$4.59B", E("12× 2024", "为 2024 年的 12 倍")),
   cell(E("Cash + short-term inv.", "现金与短期投资"), "$131.9B", E("Sep 30, before IPO proceeds", "9月30日，未计 IPO 募资"))],
 "watch": [
   item("plus", E("Growth", "增长"), E("Quarterly revenue went from $1.38B to $16.96B in a year, led by enterprise and coding use.", "季度营收一年内由 13.8 亿增至 169.6 亿美元，主要由企业与编程需求带动。")),
   item("watch", E("Index inclusion", "纳入指数"), E("Reported to join the Nasdaq 100 on Dec 21, which brings index-fund buying.", "据报道将于12月21日纳入纳斯达克 100 指数，带来指数基金买盘。")),
   item("risk", E("Compute commitments", "算力承诺"), E("About $901B of purchase commitments and leases, $70.7B due within 12 months, mostly compute.", "约 9,010 亿美元采购承诺与租约，其中 707 亿在 12 个月内到期，主要为算力。")),
   item("risk", E("Customer concentration", "客户集中"), E("Two customers made up nearly a quarter of 2025 revenue, and many large clients are not on long-term contracts.", "2025 年两名客户贡献近四分之一营收，许多大客户未签长期合约。")),
   item("risk", E("Lock-up and valuation", "禁售期与估值"), E("Insider lock-ups end after the first-quarter report or 180 days; at ~179× forward earnings, expectations are high.", "内部人禁售期于首季财报后或 180 天后结束；约 179 倍预期市盈率意味着预期很高。")),
   item("watch", E("Disclosure", "披露"), DISC)],
 "calendar": [{"date": "Dec 21, 2026", "h": E("Nasdaq 100 inclusion (reported)", "纳入纳斯达克 100（据报道）"), "p": E("Index funds buy shares at the close on the effective date.", "指数基金在生效日收盘买入。")},
              {"date": "Early 2027", "h": E("First earnings report as a public company", "上市后首份财报"), "p": E("Q4 2026 results; date not yet announced.", "2026 年第四季业绩；日期未公布。")},
              {"date": "By May 2027", "h": E("Insider lock-up expiry", "内部人禁售期届满"), "p": E("Earlier of the second trading day after the first-quarter report or 180 days after the prospectus.", "首季财报后第二个交易日与招股书日后 180 天两者较早者。")}],
 "sources": [["IPO pricing and debut (Stock Analysis)", "https://stockanalysis.com/news/anthropic-opens-34-percent-above-ipo-price/"],
             ["Q3 2026 figures from the prospectus", "https://guptadeepak.com/earnings/anthropic-q3-2026/"],
             ["Quarterly revenue from the S-1 (PPC Land)", "https://ppc.land/anthropic-files-for-nasdaq-ipo-with-16-3bn-in-first-half-revenue/"],
             ["Customer concentration and commitments (Reuters via The Star)", "https://www.thestar.com.my/tech/tech-news/2026/09/29/exclusive-anthropic039s-ipo-prospectus-shows-sweeping-ai-vision-surging-costs"],
             ["Debut coverage (Fox Business)", "https://www.foxbusiness.com/markets/anthropic-begins-trading-nasdaq-record-breaking-ipo?rand=203790"],
             ["Price and market data: Stocklake, Nov 27, 2026", "https://www.anthropic.com"]],
 "foot": E("Fundamentals as of Nov 27, 2026, from the IPO prospectus. For research and education only, not investment advice. Written with Claude, an AI model made by Anthropic.",
           "基本面数据截至 2026年11月27日，来自招股书。仅供研究与学习，不构成投资建议。由 Anthropic 开发的 AI 模型 Claude 协助撰写。"),
 "quarters": [["Q4 2024", "Dec 2024", 197, None, None, None], ["Q1 2025", "Mar 2025", 376, None, None, None], ["Q2 2025", "Jun 2025", 787, None, None, None],
              ["Q3 2025", "Sep 2025", 1382, None, None, None], ["Q4 2025", "Dec 2025", 2040, None, None, None], ["Q1 2026", "Mar 2026", 4730, None, None, None],
              ["Q2 2026", "Jun 2026", 11555, None, 8.4, None], ["Q3 2026", "Sep 2026", 16956, 42.0, -3.3, None]],
 "guide": None,
 "fcf": {
  "sub": E("Anthropic has only reported cash flow for the first nine months of 2026, shown as one bar. Shaded bars and italic rows are rough estimates that assume the nine-month pace continues; the company gives no cash flow guidance.",
           "Anthropic 仅披露 2026 年前九个月现金流，以一根柱显示。浅色柱与斜体行为粗略估算，假设维持前九个月节奏；公司未提供现金流指引。"),
  "hist": [["Jan–Sep 2026", "Sep 2026", 6600, 925, 5675]],
  "est": [["Q4 2026", "Dec 2026", 2600, 400, 2200], ["Q1 2027", "Mar 2027", 2600, 400, 2200], ["Q2 2027", "Jun 2027", 2600, 400, 2200], ["Q3 2027", "Sep 2027", 2600, 400, 2200]],
  "cash": cell(E("Cash + short-term inv.", "现金与短期投资"), "$131.9B", E("Sep 30, 2026 · plus ~$81B IPO and $26B placement", "2026年9月30日 · 另有约 810 亿 IPO 与 260 亿定向增发")),
  "read": [E("Operating cash flow was $6.6B in the first nine months of 2026 against $925M of capital spending, because most compute is rented from cloud partners rather than owned.",
             "2026 年前九个月经营现金流 66 亿美元，资本开支 9.25 亿，因为大部分算力向云伙伴租用而非自建。"),
           E("The bigger cash question is the $70.7B of commitments due within 12 months, which the IPO and private placement proceeds are largely there to fund. The estimates simply hold the nine-month pace and are not a forecast.",
             "更大的现金问题是 12 个月内到期的 707 亿美元承诺，IPO 与定向增发募资主要用于支付这部分。估算仅维持前九个月节奏，并非预测。")],
  "out": [{"h": E("Compute", "算力"), "p": E("Compute and infrastructure ran at 58% of Q3 revenue.", "Q3 算力与基础设施成本占营收 58%。")}, {"h": E("Commitments", "承诺"), "p": E("$70.7B due in the next 12 months.", "未来 12 个月到期 707 亿美元。")}],
  "in": [{"h": E("Revenue", "营收"), "p": E("$16.96B in Q3 2026.", "2026 年第三季 169.6 亿美元。")}, {"h": E("Equity raised", "股权融资"), "p": E("About $81B IPO plus a $26B private placement.", "约 810 亿美元 IPO 加 260 亿定向增发。")}],
  "bridge": [[E("Cash + short-term inv., Sep 2026", "2026年9月现金与短期投资"), 131900], [E("IPO and private placement (approx.)", "IPO 与定向增发（约）"), 107000], [E("Free cash flow, 4 quarters (est.)", "4季自由现金流（估）"), 8800]],
  "bridgeEnd": E("Cash before commitments, Sep 2027 (est.)", "2027年9月未计承诺支出的现金（估）"),
  "bridgeNote": E("Commitments of $70.7B due within 12 months are not deducted; gross proceeds before fees.", "未扣除 12 个月内到期的 707 亿美元承诺；募资为扣费前总额。"),
  "src": [["Q3 2026 figures from the prospectus", "https://guptadeepak.com/earnings/anthropic-q3-2026/"]]}
}
M = {
 "ticker": "ANT", "asof": "2026-11-27", "quarter": E("Q3 2026 (September quarter, from the prospectus)", "2026 年第三季（9 月季度，来自招股书）"), "reported": "2026-11-19", "timing": "bmo",
 "review": {"en": ["Anthropic's first public numbers came in its final prospectus rather than an earnings release. Q3 2026 revenue was $16.96B, up from $11.56B in Q2 and $1.38B a year earlier, and run-rate revenue reached about $81B by Oct 31. The quarter swung to a $567M GAAP operating loss from $974M of operating income in Q2, as compute and infrastructure costs ran at 58% of revenue; a $21.9B non-cash charge on convertible notes and SAFEs drove a large net loss.",
                   "The IPO priced at $83, above the $70–78 range, raising about $81.3B, the largest on record. The shares opened at $111.50 on Nov 19, then gave back much of the jump as AI stocks sold off, before rebounding 10.4% on Friday to $91.41. The stock is reported to join the Nasdaq 100 on Dec 21."],
            "zh": ["Anthropic 首次公开的数据来自最终招股书而非财报。2026 年第三季营收 169.6 亿美元，第二季为 115.6 亿、上年同期为 13.8 亿；截至10月31日年化营收约 810 亿美元。由于算力与基础设施成本占营收 58%，该季由第二季的 9.74 亿美元营业利润转为 5.67 亿 GAAP 营业亏损；可转换票据与 SAFE 的 219 亿美元非现金费用导致大额净亏损。",
                   "IPO 以 83 美元定价，高于 70–78 美元区间，募资约 813 亿美元，为史上最大。股价于11月19日以 111.50 美元开盘，随后在 AI 股抛售中回吐大部分涨幅，周五反弹 10.4% 至 91.41 美元。据报道将于12月21日纳入纳斯达克 100 指数。"]},
 "ceo": {"name": E("Dario Amodei", "Dario Amodei"), "since": "2021", "bio": E("Co-founder, CEO and director. Previously led research at OpenAI before co-founding Anthropic in 2021.", "联合创始人、CEO 兼董事。2021 年联合创办 Anthropic 前曾在 OpenAI 领导研究。")},
 "cfo": {"name": E("Krishna Rao", "Krishna Rao"), "since": "", "bio": E("Chief Financial Officer, responsible for finance and investor relations.", "首席财务官，负责财务与投资者关系。")},
 "sources": [{"t": "Q3 2026 figures from the prospectus", "u": "https://guptadeepak.com/earnings/anthropic-q3-2026/"}, {"t": "IPO pricing and debut (Stock Analysis)", "u": "https://stockanalysis.com/news/anthropic-opens-34-percent-above-ipo-price/"}]}
(ROOT / "specs" / "ant.json").write_text(json.dumps(S, ensure_ascii=False, indent=1) + "\n")
(ROOT / "ant").mkdir(exist_ok=True)
(ROOT / "ant" / "mgmt.json").write_text(json.dumps(M, ensure_ascii=False, indent=1) + "\n")
print("wrote ant")
