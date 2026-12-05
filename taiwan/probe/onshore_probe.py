"""One-off probe: which onshore USD/TWD forward/swap sources answer from a GitHub runner."""
import re, urllib.request, ssl
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
urls = {
    "investing": "https://www.investing.com/currencies/usd-twd-forward-rates",
    "investing_uk": "https://uk.investing.com/currencies/usd-twd-forward-rates",
    "bot_forward": "https://rate.bot.com.tw/xrt/forward/USD",
    "fxempire": "https://www.fxempire.com/currencies/usd-twd/forward-rates",
}
out = []
for k, u in urls.items():
    try:
        r = urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": UA, "Accept-Language": "en-US,en;q=0.9", "Accept": "text/html"}), timeout=40)
        h = r.read().decode("utf-8", "ignore"); open(f"taiwan/probe/onshore_{k}.html", "w").write(h)
        rows = re.findall(r"USDTWD\s+(ON|TN|SW|\dM|\dY)\s+FWD", h)
        out.append(f"{k}: HTTP {r.status} len={len(h)} title={re.search(r'<title>(.*?)</title>', h, re.S).group(1)[:80] if '<title>' in h else '-'} fwdrows={rows[:12]}")
    except Exception as e:
        out.append(f"{k}: ERROR {e}")
open("taiwan/probe/onshore_probe.txt", "w").write("\n".join(out) + "\n"); print("\n".join(out))
