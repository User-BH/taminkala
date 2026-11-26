const assert=require("node:assert/strict");
const R=require("../bime/reconciliation/report.js");
const C=require("../bime/reconciliation/core.js");
const p={row:1,date:"1405/01/01",terminal:"12345678",ref:"000012345678",amount:50},b={row:1,date:p.date,ref:"112345678001",desc:"واریز تجمیعی شاپرک",amount:50};
const result=C.reconcile({p:[p],b:[b],a:[],bo:0,bc:50,ao:0,ac:0});
const d=R.buildData(result,result.issues,"همه مغایرت‌ها",true,["test.xlsx"],"1405/01/01");
assert.equal(d.period,"1405/01/01 تا 1405/01/01");assert.equal(d.balance[2][3],-50);assert.equal(d.items.length,result.issues.length);assert.equal(d.items[0].sources[0][1][0].row,1);assert.equal(d.evidence,true);assert.equal(R.buildData(result,[],"فقط خلاصه",false,[],"").items.length,0);assert.equal(d.total,result.issues.length);assert.equal(d.errors,1);console.log("report data tests passed");