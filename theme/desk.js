/* Shared desk behaviour for the FX, Macro and US Rates tabs. Load it after the page markup and before the page script. */
/* A long headline is split: its first statement is the title, the rest reads as a standfirst. */
window.Desk={headline:function(title,sub,text){text=String(text||"").trim();var h=text,r="";if(text.length>210){var m=text.match(/^(.{18,150}?)(?:([.!?])|:)\s+(.+)$/);if(m){h=m[1]+(m[2]||"");r=m[3].charAt(0).toUpperCase()+m[3].slice(1)}}title.textContent=h;if(sub){sub.textContent=r;sub.hidden=!r}},
/* long sections in two reading columns of similar length; the trades section is highlighted */
columns:function(el,secs,html){var w=secs.map(function(s){return (s.p||[]).concat(s.list||[]).join(" ").length}),tot=w.reduce(function(a,b){return a+b},0),a=0,best=1,gap=1/0;for(var k=1;k<secs.length;k++){a+=w[k-1];var d=Math.abs(tot-2*a);if(d<gap){gap=d;best=k}}var f=function(s){return '<section'+(/position|trade/i.test(s.h||"")?' class="view"':"")+'>'+html(s)+"</section>"};el.className="cols";el.innerHTML="<div>"+secs.slice(0,best).map(f).join("")+"</div><div>"+secs.slice(best).map(f).join("")+"</div>"}};
/* keep the current tab visible in the scrolling phone nav */
(function(){var a=document.querySelector('.mast nav a[aria-current]');if(!a)return;var n=a.parentElement;if(n.scrollWidth>n.clientWidth)n.scrollLeft=a.offsetLeft-n.offsetLeft-(n.clientWidth-a.offsetWidth)/2;})();
/* engraved line work, as on a banknote: families of phase-shifted waves under a slow envelope */
(function(){var s=document.getElementById('eng'),W=1400,H=640,o='<defs><linearGradient id="iris" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1400" y2="0"><stop offset="0" stop-color="#3fae9d"/><stop offset=".45" stop-color="#e3b75a"/><stop offset=".75" stop-color="#e58a9b"/><stop offset="1" stop-color="#7fb6e8"/></linearGradient></defs>';
function fam(n,cy,amp,f,g,op){for(var k=0;k<n;k++){var d='',p=k/n*Math.PI*2;for(var x=-10;x<=W+10;x+=10){var e=Math.sin(x/W*Math.PI*g+.4),y=cy+amp*e*Math.sin(x/W*Math.PI*f+p)+amp*.28*Math.cos(x/W*Math.PI*(f*.5)+p*2);d+=(d?'L':'M')+x+' '+y.toFixed(1)}o+='<path d="'+d+'" fill="none" stroke="url(#iris)" stroke-width=".8" vector-effect="non-scaling-stroke" opacity="'+op+'"/>'}}
fam(34,400,210,5,2.5,.17);fam(16,120,80,7,3.5,.13);s.setAttribute('viewBox','0 0 '+W+' '+H);s.innerHTML=o})();
/* mark the section in view */
(function(){var L=[].slice.call(document.querySelectorAll('.jump a')),box=L[0].parentElement,cur=null;if(!window.IntersectionObserver)return;
var io=new IntersectionObserver(function(es){es.forEach(function(e){if(!e.isIntersecting)return;var a=L.find(function(x){return x.hash==='#'+e.target.id});if(!a||a===cur)return;if(cur)cur.removeAttribute('aria-current');a.setAttribute('aria-current','true');cur=a;box.scrollLeft=a.offsetLeft-(box.clientWidth-a.offsetWidth)/2})},{rootMargin:'-20% 0px -75% 0px'});
L.forEach(function(a){var t=document.querySelector(a.hash);if(t)io.observe(t)})})();
