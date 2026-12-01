const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36";
import { execSync } from "node:child_process";
const sh = (c) => { try { return execSync(c, { encoding: "utf8", timeout: 40000, stdio: ["ignore", "pipe", "pipe"] }); } catch (e) { return "FAIL " + (e.stderr || e.message).slice(0, 600); } };
for (const h of ["www.kofiabond.or.kr", "kofiabond.or.kr"]) {
  console.log("\n### DNS", h, sh(`getent hosts ${h}`));
  for (const s of ["https", "http"]) console.log(`### ${s}://${h}/`, sh(`curl -sS -m 25 -o /dev/null -w "%{http_code} %{remote_ip} %{ssl_verify_result}" ${s}://${h}/websquare/websquare.html 2>&1`));
  console.log("### insecure", sh(`curl -sSk -m 25 -o /dev/null -w "%{http_code}" https://${h}/websquare/websquare.html 2>&1`));
  console.log("### cert", sh(`echo | timeout 20 openssl s_client -connect ${h}:443 -servername ${h} 2>&1 | grep -E "verify|subject|issuer" | head -6`));
}
try { await fetch("https://www.kofiabond.or.kr/websquare/websquare.html"); } catch (e) { console.log("node cause:", e.cause?.code, e.cause?.message); }
