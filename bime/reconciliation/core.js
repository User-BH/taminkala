/* موتور مغایرت‌گیری، بدون شبکه و بدون ذخیره اطلاعات */
const Reconciliation = (function makeCore(){
const norm=v=>String(v??"").replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/[\u200c\u200f\u200e]/g," ").replace(/\s+/g," ").trim();
const num=v=>{let n=Number(norm(v).replace(/[,٬،\s]/g,"").replace(/بد|بس/g,""));if(!Number.isSafeInteger(n))throw Error("مبلغ نامعتبر: "+v);return n;};
const bal=v=>num(v)*(/بس/.test(norm(v))?-1:1);
const date=v=>{let m=norm(v).match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);return m?m[1]+"/"+m[2].padStart(2,"0")+"/"+m[3].padStart(2,"0"):"";};
const digits=v=>norm(v).replace(/\D/g,"");
const id=v=>digits(v).replace(/^0+(?=\d)/,"");
const sum=(a,f=x=>x.amount)=>a.reduce((n,x)=>n+f(x),0);
const group=(a,f)=>{let m=new Map;for(let x of a){let k=f(x);if(!m.has(k))m.set(k,[]);m.get(k).push(x)}return m;};
function table(rows,keys){let i=rows.findIndex(r=>keys.every(k=>r.some(v=>norm(v)===k)));if(i<0)throw Error("ستون‌های مورد انتظار یافت نشد: "+keys.join("، "));let names=rows[i].map(norm);return rows.slice(i+1).map((r,j)=>({row:i+j+2,get:k=>r[names.indexOf(k)]??""}));}
function parse(pr,br,ar){
let p=table(pr,["کد ترمینال","مبلغ","تاریخ تسویه","شماره پیگیری"]).filter(r=>norm(r.get("کد ترمینال"))).map(r=>({row:r.row,date:date(r.get("تاریخ تسویه")),terminal:id(r.get("کد ترمینال")),ref:digits(r.get("شماره پیگیری")),amount:num(r.get("مبلغ"))}));
let b=table(br,["RRN","شرح تراکنش","واریز","برداشت","تاریخ","موجودی حساب"]).filter(r=>norm(r.get("تاریخ"))).map(r=>({row:r.row,date:date(r.get("تاریخ")),ref:digits(r.get("RRN")),trace:digits(r.get("کد رهگیری")),desc:norm(r.get("شرح تراکنش")),account:id(r.get("شماره حساب")),amount:num(r.get("واریز"))-num(r.get("برداشت"))}));
let at=table(ar,["تاریخ","قبض","بدهکار","بستانکار","مانده","شرح","نوع"]), opening=at.find(r=>norm(r.get("شرح")).includes("نقل از قبل"));
if(!opening)throw Error("ردیف نقل از قبل در کارآمد یافت نشد.");
let a=at.filter(r=>norm(r.get("تاریخ"))&&r!==opening).map(r=>({row:r.row,date:date(r.get("تاریخ")),ref:digits(r.get("قبض")),doc:norm(r.get("شماره سند")),receipt:norm(r.get("شناسه قبض")),out:norm(r.get("خروجی")),desc:norm(r.get("شرح")),type:norm(r.get("نوع")),amount:num(r.get("بدهکار"))-num(r.get("بستانکار")),balance:bal(r.get("مانده"))}));
let bt=table(br,["مانده ابتدایی دوره","مانده انتهایی دوره","بستانکار","بدهکار","شماره حساب"])[0], bo=num(bt.get("مانده ابتدایی دوره")),bc=num(bt.get("مانده انتهایی دوره")),ao=bal(opening.get("مانده")),ac=a.at(-1)?.balance??ao;
if(!p.length||!b.length||!a.length||[...p,...b,...a].some(x=>!x.date)||p.some(x=>!x.ref||!x.terminal||x.amount<=0))throw Error("ردیف تراکنش ناقص یا تاریخ نامعتبر است.");
let days=[...new Set(b.map(x=>x.date))].sort(), accounts=new Set(b.map(x=>x.account));
if(accounts.size!==1||!accounts.has(id(bt.get("شماره حساب"))))throw Error("گزارش بانک باید متعلق به یک حساب باشد.");
let pi=pr.findIndex(r=>r.some(v=>norm(v)==="شماره حساب")&&r.some(v=>norm(v)==="از تاریخ"));if(pi>=0){let col=pr[pi].findIndex(v=>norm(v)==="شماره حساب");if(id(pr[pi+1]?.[col])!==id(bt.get("شماره حساب")))throw Error("شماره حساب گزارش پایانه با بانک یکسان نیست.");}
if([...p,...a].some(x=>x.date<days[0]||x.date>days.at(-1)))throw Error("بازه تاریخ فایل‌ها یکسان نیست.");
let warnings=[];if(bo+sum(b)!==bc||num(bt.get("بستانکار"))!==sum(b.filter(x=>x.amount>0))||num(bt.get("بدهکار"))!==-sum(b.filter(x=>x.amount<0)))warnings.push("خلاصه گردش بانک با جزئیات تطبیق ندارد.");
if(ao+sum(a)!==ac)warnings.push("مانده کارآمد با ریز گردش تطبیق ندارد.");
return {p,b,a,bo,bc,ao,ac,warnings};
}
function reconcile({p,b,a,bo,bc,ao,ac,warnings=[]}){
let issues=[],matches=[],pu=new Set,bu=new Set,au=new Set,blocked=new Set;
const issue=(type,level,ps=[],bs=[],as=[],note="")=>issues.push({type,level,p:ps,b:bs,a:as,note});
const match=(type,ps=[],bs=[],as=[],note="")=>matches.push({type,p:ps,b:bs,a:as,note});
const suffix=(x,y)=>y.length>=4&&x.endsWith(y);
for(let rs of group(p,x=>id(x.ref)).values())if(rs.length>1){issue("شماره پیگیری تکراری پایانه","warning",rs);rs.forEach(x=>blocked.add(x));}
for(let rs of group(a.filter(x=>x.receipt&&x.receipt!=="0"),x=>x.receipt).values())if(rs.length>1)issue("شناسه قبض تکراری کارآمد","warning",[],[],rs);
let sb=b.filter(x=>x.amount>0&&x.desc.includes("شاپرک"));
for(let x of sb.filter(x=>!x.desc.includes("تجمیعی"))){
let c=p.filter(y=>!pu.has(y)&&!blocked.has(y)&&id(y.ref)===id(x.ref)&&y.date===x.date);
if(c.length===1&&c[0].amount===x.amount){pu.add(c[0]);bu.add(x);match("تسویه تکی پایانه",[c[0]],[x]);}
else issue("تسویه تکی نامنطبق","error",c,[x]);
}
for(let x of sb.filter(x=>x.desc.includes("تجمیعی"))){
let c=p.filter(y=>!pu.has(y)&&!blocked.has(y)&&y.date===x.date&&id(x.ref.slice(1,9))===y.terminal);
let same=sb.filter(y=>y.desc.includes("تجمیعی")&&y.date===x.date&&y.ref.slice(1,9)===x.ref.slice(1,9));
if(same.length===1&&c.length&&sum(c)===x.amount){c.forEach(y=>pu.add(y));bu.add(x);match("تسویه تجمیعی پایانه",c,[x]);}
else issue("تسویه تجمیعی نامنطبق","error",c,[x],"کد ترمینال از ساختار RRN بانک تجارت استخراج شده است؛ گروه چندتسویه نیازمند بررسی است.");
}
for(let x of p.filter(x=>!pu.has(x)&&!blocked.has(x)))issue("پوز بدون تسویه تأییدشده","warning",[x]);
let pa=new Set;
let non=b.filter(x=>!sb.includes(x));
// Direct non-POS credits and principal withdrawals before POS matching.
const bankClass=x=>x.amount<0?"pay":/وصول چک|وجه چک/.test(x.desc)?"cheque":/واریز کننده/.test(x.desc)?"cash":"other";
const acctClass=x=>x.desc.includes("کارمزد")?"fee":x.amount<0?"pay":x.desc.includes("وصول چک")||x.type==="سند دریافتی"?"cheque":x.desc.includes("واریز نقدی")||x.type==="وجه پرداختی"?"cash":x.type==="حواله دریافتی"?"receipt":"other";
let fees=non.filter(x=>x.amount<0&&x.desc.includes("کارمزد"));
function direct(x,c,label){if(c.length!==1)return false;let y=c[0];bu.add(x);au.add(y);match(label,[],[x],[y],"تطبیق مبلغ و تاریخ؛ هویت دریافت‌کننده نیازمند کنترل رسید است.");return true;}
for(let x of non.filter(x=>!fees.includes(x))){
let k=bankClass(x), c=a.filter(y=>!au.has(y)&&y.amount===x.amount&&y.date===x.date&&acctClass(y)===k);
if(k==="cash"&&x.trace){let z=c.filter(y=>id(y.ref)===id(x.trace));if(z.length)c=z;}
if(k!=="other"&&direct(x,c,"بانک و کارآمد: "+({pay:"پرداخت",cheque:"وصول چک",cash:"واریز نقدی"}[k])))continue;
}
for(let y of a.filter(x=>acctClass(x)==="fee")){
let c=non.filter(x=>!bu.has(x)&&x.date===y.date&&x.amount<0&&x.desc.includes("کارمزد"));
if(c.length&&sum(c)===y.amount){c.forEach(x=>bu.add(x));au.add(y);match("کارمزد تجمیعی",[],c,[y]);}
else {let d=non.filter(x=>!bu.has(x)&&x.date===y.date&&x.amount<0);if(d.length&&sum(d)===y.amount){d.forEach(x=>bu.add(x));au.add(y);issue("کارمزد با شرح ناقص بانک","warning",[],d,[y],"جمع مبلغ برابر است؛ ماهیت برداشت بدون شرح کارمزد باید تأیید شود.");}}
}
let candidates=a.filter(x=>!au.has(x)&&acctClass(x)==="receipt"&&x.amount>0);
function link(x,y,mode){pa.add(x);au.add(y);let flags=[];if(x.date!==y.date)flags.push("اختلاف تاریخ");if(!suffix(x.ref,y.ref))flags.push("اختلاف شماره قبض");if(x.amount!==y.amount)flags.push("اختلاف مبلغ");if(mode==="amount")flags.push("تطبیق احتمالی بر اساس مبلغ");if(flags.length)issue(flags.join(" / "),x.amount!==y.amount?"error":"warning",[x],[],[y]);else match("پوز و کارآمد",[x],[],[y]);}
function pairs(rule,mode){let changed=true;while(changed){changed=false;for(let x of p.filter(x=>!pa.has(x)&&!blocked.has(x))){if(pa.has(x))continue;let ys=candidates.filter(y=>!au.has(y)&&rule(x,y));if(ys.length!==1)continue;let y=ys[0];let xs=p.filter(z=>!pa.has(z)&&!blocked.has(z)&&rule(z,y));if(xs.length===1){link(x,y,mode);changed=true;}}}}
pairs((x,y)=>x.amount===y.amount&&suffix(x.ref,y.ref)&&x.date===y.date,"ref");
pairs((x,y)=>x.amount===y.amount&&suffix(x.ref,y.ref),"ref");
// Non-POS receipts (e.g. cheque entered as receipt), before amount-only POS matching.
for(let x of non.filter(x=>!bu.has(x)&&x.amount>0)){let c=candidates.filter(y=>!au.has(y)&&y.date===x.date&&y.amount===x.amount);if(c.length===1&&!p.some(z=>!pa.has(z)&&z.amount===x.amount)){bu.add(x);au.add(c[0]);issue("ثبت دریافت بانکی با نوع متفاوت","warning",[],[x],c,"مبلغ و تاریخ برابر؛ نوع ثبت نیازمند تأیید است.");}}
pairs((x,y)=>x.amount===y.amount&&x.date===y.date,"amount");
pairs((x,y)=>x.amount===y.amount,"amount");
// A longer unique receipt suffix with same date is evidence of a possible amount discrepancy, not an exact match.
pairs((x,y)=>y.ref.length>=6&&suffix(x.ref,y.ref)&&x.date===y.date,"ref");
for(let x of p.filter(x=>!pa.has(x)&&!blocked.has(x)))issue("پوز بدون ثبت متناظر کارآمد","error",[x]);
for(let x of a.filter(x=>!au.has(x)))issue("ثبت کارآمد بدون تراکنش متناظر","error",[],[],[x]);
for(let x of non.filter(x=>!bu.has(x)))issue("گردش بانک بدون ثبت متناظر","error",[],[x]);
for(let w of warnings)issue("کنترل صحت فایل","warning",[],[],[],w);
if(ao!==bo)issue("مغایرت مانده ابتدای دوره","warning",[],[],[],"اختلاف کارآمد منهای بانک: "+(ao-bo));
const daily=[...group([...p,...b,...a],x=>x.date).keys()].sort().map(d=>({date:d,pos:sum(p.filter(x=>x.date===d)),bankPos:sum(sb.filter(x=>x.date===d)),bankNet:sum(b.filter(x=>x.date===d)),acctNet:sum(a.filter(x=>x.date===d))}));
return {issues,matches,daily,summary:{pos:sum(p),posCount:p.length,bankPos:sum(sb),bankPosCount:sb.length,settled:pu.size,bankMatched:sb.filter(x=>bu.has(x)).length,accountMatched:au.size,accountCount:a.length,bo,bc,ao,ac,opening:ao-bo,period:sum(a)-sum(b),closing:ac-bc}};
}
return {parse,reconcile,sum};
})();
if(typeof module!=='undefined')module.exports=Reconciliation;
