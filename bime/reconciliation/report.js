/* Report-only DOM; financial values always inserted as text, never HTML. */
(function(root){
"use strict";
const fmt=n=>Number(n).toLocaleString("en-US"), sum=xs=>xs.reduce((n,x)=>n+x.amount,0);
function buildData(result,items,scope,evidence,files,generated){
 const s=result.summary;
 const days=result.daily.map(d=>d.date);
 return {period:days.length?days[0]+" تا "+days[days.length-1]:"—",generated,scope,evidence,files,
  total:result.issues.length,errors:result.issues.filter(x=>x.level==="error").length,warnings:result.issues.filter(x=>x.level==="warning").length,matches:result.matches.length,
  overview:[["مغایرت مانده نهایی",fmt(s.closing)],["مغایرت ایجادشده طی دوره",fmt(s.period)],["پوز تسویه تأییدشده",s.settled+" از "+s.posCount],["جمع پوز / تسویه شاپرک",fmt(s.pos)+" / "+fmt(s.bankPos)]],
  balance:[["ابتدای دوره",s.bo,s.ao,s.opening],["خالص گردش دوره",s.bc-s.bo,s.ac-s.ao,s.period],["انتهای دوره",s.bc,s.ac,s.closing]],
  daily:result.daily.map(d=>[d.date,d.pos,d.bankPos,d.bankNet,d.acctNet,d.acctNet-d.bankNet]),
  items:items.map((x,i)=>({number:i+1,type:x.type,level:x.level==="error"?"مغایرت مالی":x.level==="warning"?"نیازمند بررسی":"تطبیق",note:x.note||"",amounts:[x.p,x.b,x.a].map(a=>a.length?fmt(sum(a)):"—"),sources:[["پوز",x.p],["بانک",x.b],["کارآمد",x.a]]}))
 };
}
function render(target,data,refs){
 const doc=target.ownerDocument;
 const el=(tag,text,cls)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
 function table(headers,rows,widths){let t=el("table",undefined,"pr-table"),cg=el("colgroup");widths.forEach(w=>{let c=el("col");c.style.width=w+"%";cg.append(c)});t.append(cg);let head=el("thead"),hr=el("tr");headers.forEach(h=>hr.append(el("th",h)));head.append(hr);let body=el("tbody");rows.forEach(r=>{let tr=el("tr");r.forEach((v,i)=>tr.append(el("td",typeof v==="number"?fmt(v):v,i&&typeof v==="number"?"number":undefined)));body.append(tr)});t.append(head,body);return t}
 const h=el("header",undefined,"pr-header"),logo=el("img"),brand=el("div");logo.src="/assets/img/logo-192.webp";logo.alt="تأمین کالا باختر";brand.append(el("h1","گزارش مغایرت‌گیری بانکی"),el("p","شرکت تأمین کالا باختر | امور مالی و حسابداری"));h.append(logo,brand);
 const meta=el("div",undefined,"pr-meta");["بازه گزارش: "+data.period,"تاریخ تهیه: "+data.generated,"واحد: ریال","دامنه: "+data.scope].forEach(x=>meta.append(el("span",x)));
 const src=el("div","منابع: "+data.files.join(" | "),"pr-sources"),summary=el("div",undefined,"pr-summary");data.overview.forEach(([k,v])=>{let d=el("div");d.append(el("span",k),el("strong",v));summary.append(d)});
 const title=t=>el("h3",t,"pr-title");
 target.replaceChildren(h,meta,src,title("خلاصه وضعیت"),summary,el("p","کل موارد نیازمند بررسی: "+data.total+" | مغایرت مالی: "+data.errors+" | هشدار: "+data.warnings+" | تطبیق‌ها: "+data.matches,"pr-note"),title("کنترل مانده حساب"),table(["شرح","بانک","کارآمد","اختلاف"],data.balance,[25,25,25,25]),el("p","اختلاف به صورت کارآمد منهای بانک محاسبه شده است.","pr-note"),title("کنترل روزانه"),table(["تاریخ","پوز","تسویه شاپرک","خالص بانک","خالص کارآمد","اختلاف گردش"],data.daily,[14,17,17,17,17,18]));
 if(data.scope!=="فقط خلاصه"){
  target.append(title("ریز نتایج — "+data.items.length+" مورد"));
  if(!data.items.length)target.append(el("p","در دامنه انتخابی موردی وجود ندارد.","pr-note"));
  if(!data.evidence){target.append(table(["ردیف / وضعیت","پایانه","بانک","کارآمد"],data.items.map(x=>[x.number+". "+x.type+" — "+x.level+(x.note?"؛ "+x.note:""),...x.amounts]),[43,19,19,19]));}
  else {let list=el("div",undefined,"pr-list");data.items.forEach(x=>{let box=el("article",undefined,"pr-case"),head=el("div",undefined,"pr-case-head");head.append(el("h4",x.number+". "+x.type),el("span",x.level));box.append(head,el("p","پایانه: "+x.amounts[0]+" | بانک: "+x.amounts[1]+" | کارآمد: "+x.amounts[2],"pr-amounts"));if(x.note)box.append(el("p",x.note,"pr-note"));let ul=el("ul",undefined,"pr-evidence");x.sources.forEach(([k,arr])=>refs(arr).forEach(v=>ul.append(el("li",k+" — "+v))));box.append(ul);list.append(box)});target.append(list);}
 }
 const sign=el("div",undefined,"pr-sign");sign.append(el("div","تهیه‌کننده / حسابدار: نام، تاریخ و امضا"),el("div","بررسی و تأیید مسئول مالی: نام، تاریخ و امضا"));
 target.append(el("p","موارد احتمالی، مغایرت تاریخ و اختلاف شماره قبض باید با مستند اصلی بررسی شوند. این گزارش به‌تنهایی مجوز اصلاح سند حسابداری نیست.","pr-note"),sign,el("div","گزارش داخلی شرکت تأمین کالا باختر — محرمانه","pr-footer"));target.hidden=false;
}
const api={buildData,render};if(typeof module!=="undefined")module.exports=api;else root.ReconciliationReport=api;
})(typeof window!=="undefined"?window:globalThis);