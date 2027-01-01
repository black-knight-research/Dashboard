import {optionChain} from "./equity/scripts/options-source.mjs";
import {readFileSync} from "node:fs";
const UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const r=await fetch("https://fc.yahoo.com/",{headers:{"User-Agent":UA}});const ck=r.headers.getSetCookie().map(x=>x.split(";")[0]).join("; ");
const cr=await(await fetch("https://query1.finance.yahoo.com/v1/test/getcrumb",{headers:{"User-Agent":UA,Cookie:ck}})).text();
const Y=async(s,d)=>(await(await fetch(`https://query1.finance.yahoo.com/v7/finance/options/${s}?crumb=${encodeURIComponent(cr)}${d?"&date="+d:""}`,{headers:{"User-Agent":UA,Cookie:ck}})).json()).optionChain.result[0];
for(const s of ["MU","TSLA","GOOGL","BRK-B","ANT","SPY","QQQ","SMH"]){const h=s=="BRK-B"?JSON.parse(readFileSync("equity/brk/data/history.json")):null;const c=await optionChain(s,h&&{px:h.c.at(-1),date:h.d.at(-1)});
 const y=await Y(s),out=[];const M=new Map(c.options.map(o=>[o.option,o]));
 for(const e of y.expirationDates.filter(e=>{const d=(e*1e3-Date.now())/864e5;return d>12&&d<100}).slice(0,3)){const q=(await Y(s,e)).options[0];const df=[],qd=[];
  for(const x of [...q.calls.filter(x=>x.strike>=c.current_price),...q.puts.filter(x=>x.strike<c.current_price)])if(Math.abs(x.strike/c.current_price-1)<.1&&x.bid>0){const o=M.get(x.contractSymbol);if(o){if(o.iv)df.push(o.iv-x.impliedVolatility*100);qd.push(Math.abs(o.bid-x.bid)<.011&&Math.abs(o.ask-x.ask)<.011)}}
  df.sort((a,b)=>a-b);out.push(`${new Date(e*1e3).toISOString().slice(0,10)} n${df.length} med ${df[df.length>>1]?.toFixed(1)} range ${df[0]?.toFixed(1)}..${df.at(-1)?.toFixed(1)} samequote ${qd.filter(Boolean).length}/${qd.length}`)}
 console.log("CMP",s,c.current_price,c.last_trade_time,"iv30",c.iv30?.toFixed(1),"atm",c.atm.slice(0,7).map(a=>a.t.toFixed(0)+"d:"+(a.v*100).toFixed(1)).join(" "),"|",out.join(" | "))}
// 2
// 3
// 4
