// Real canonical domain and monthly allocator; synthetic in-memory data only.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';

let current='2026-11-15';
const store=new Map(),context={console,Date,Intl,Map,Set,structuredClone,setTimeout,clearTimeout,crypto:webcrypto,location:{hash:'#finance'},document:{getElementById:()=>null,querySelectorAll:()=>[],createElement:()=>({}),head:{appendChild(){}}},localStorage:{getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,String(value)),removeItem:key=>store.delete(key)},EFC_CORE_STORAGE_V13:{ready:true},EFC_RECEIPTS_V13:{ready:true},EFC_FORCE_PERSIST:async()=>({}),EFC_APPLY_RESTORED_STATE:async()=>({}),EFC_AUTH_V13:{currentUser:()=>({role:'admin',username:'Manager'}),canEdit:()=>true},EFC_FISCAL_V14:{assertDateOpen(){}}};
context.window=context;vm.createContext(context);
vm.runInContext(fs.readFileSync('assets/production-foundation-v13.js','utf8'),context);
context.deviceTodayV3=()=>current;context.receiptModelV4=()=>({});
vm.runInContext(fs.readFileSync('assets/production-domain-v13.js','utf8'),context);await context.EFC_DOMAIN_V13_READY;
vm.runInContext(fs.readFileSync('assets/production-monthly-prepayment-domain-v14.js','utf8'),context);
const D=context.EFC_DOMAIN_V13;
assert.equal(typeof D.debtAmountV75,'function','canonical read-only helper survives the monthly domain override');
const pay=(date,amount,month=1)=>[date,amount,'cash','12:00',1,'source','tx-'+date+'-'+amount,month,null,null,[{monthNumber:month,amount}],1];
let sequence=0;
function make({monthly=true,legacy=false,...changes}={}){
  const student={id:'s-'+(++sequence),name:'Student',branch:'a',specialty:monthly?'monthly':'fixed',reg:sequence,start:'2026-11-01',end:monthly?'':'2026-12-01',active:true,status:'active',required:monthly?500:1000,paid:0,payments:[],debtDueDates:{},snapshot:{...(!legacy?{centerOpsV13:true}:{}),...(monthly&&!legacy?{dynamicMonthly:true}:{}),billing:monthly?'monthly':'one_time',fee:monthly?500:1000,durationValue:monthly?3:30,durationUnit:monthly?'month':'day'},...changes};
  context.students.push(student);return student;
}
function debt(student,amount,asOf=current){const before=JSON.stringify(student);assert.equal(D.debtAmountV75(student,asOf),amount);assert.equal(JSON.stringify(student),before,'selection does not reconcile, mutate or rewrite source records');}
const unpaid=make();debt(unpaid,0);debt(unpaid,0,'2026-11-28');
const paidFirst=make({paid:500,payments:[pay('2026-11-01',500)]});debt(paidFirst,0,'2026-11-28');debt(paidFirst,500,'2026-12-01');
const partial=make({paid:200,payments:[pay('2026-11-01',200)]});debt(partial,300);debt(partial,300,'2026-11-28');
assert.equal(D.debtSummaryV75(partial,'2026-11-28').status,'دفع جزئي','due-stage partial cash has a debt-specific partial label');
current='2026-11-28';const laterPartial=make();D.appendPayment(laterPartial,{amount:200,date:current,method:'cash',targetMonth:2,persist:false});assert.equal(context.financialStatus(laterPartial),'مستحق');assert.deepEqual(JSON.parse(JSON.stringify(D.debtSummaryV75(laterPartial))),{amount:300,status:'دفع جزئي',paid:200},'selected later-cycle payment is classified by its real partial balance, not the unpaid first focus');current='2026-11-15';
const arrears=make({start:'2026-10-01',paid:200,payments:[pay('2026-10-01',200)]});assert.equal(D.remainingAmount(arrears,'2026-11-28'),1300);debt(arrears,800,'2026-11-28');
const future=make({paid:700,payments:[pay('2026-11-01',500),pay('2026-11-16',200,2)]});debt(future,0);debt(future,300,'2026-11-16');
assert.equal(D.installmentPlan(future,'2026-11-16')[1].partialPrepaid,true,'a real partial prepayment remains eligible independently of an unpaid due warning');
const waived=make({paid:200,payments:[pay('2026-11-01',200)]});await D.stopStudentWithOptionsV71(waived,{date:current,waiveDebt:true});debt(waived,0);debt(waived,300,'2026-11-14');
const partialWaiver=structuredClone(waived);partialWaiver.billingLifecycleV71.waivers[0].parts[0].amount=100;debt(partialWaiver,200);
current='2026-12-01';await D.resumeStudentV71(waived,{date:current,restoreWaivedDebt:true});debt(waived,800);current='2026-11-15';
const stopped=make({active:false,status:'inactive',frozenMonths:1,stoppedAt:'2026-11-10',end:'2026-11-10'});debt(stopped,0);debt(stopped,500,'2026-12-01');

const fixed=make({monthly:false});debt(fixed,0);debt(fixed,0,'2026-12-01');debt(fixed,1000,'2026-12-02');
const fixedPartial=make({monthly:false,paid:200,payments:[pay('2026-11-01',200)]});debt(fixedPartial,800);
const fixedFuture=make({monthly:false,end:'2026-11-14',paid:1000,payments:[pay('2026-11-16',1000)]});debt(fixedFuture,1000);debt(fixedFuture,0,'2026-11-16');assert.equal(context.financialStatus(fixedFuture),'مدفوع كامل','the ordinary global financial-status contract is untouched');assert.deepEqual(JSON.parse(JSON.stringify(D.debtSummaryV75(fixedFuture))),{amount:1000,status:'دين',paid:0},'future full receipt cannot label today’s overdue debt paid or inflate its as-of paid column');
const fixedFutureNotLate=make({monthly:false,paid:200,payments:[pay('2026-11-16',200)]});debt(fixedFutureNotLate,0);debt(fixedFutureNotLate,800,'2026-11-16');
fixedPartial.debtDueDates.course='2026-12-15';debt(fixedPartial,800,'2026-11-15');
const fixedWaived=make({monthly:false,paid:200,payments:[pay('2026-11-01',200)]});await D.stopStudentWithOptionsV71(fixedWaived,{date:current,waiveDebt:true});debt(fixedWaived,0);
const legacy=make({monthly:false,legacy:true,paid:200,payments:[]});debt(legacy,800);legacy.paid=0;debt(legacy,0);debt(legacy,1000,'2026-12-02');
const legacyFuture=make({monthly:false,legacy:true,paid:300,payments:[pay('2026-11-16',200)]});debt(legacyFuture,900);debt(legacyFuture,700,'2026-11-16');
const legacyMonthly=make({legacy:true,start:'2026-11-20',required:1500});debt(legacyMonthly,0);debt(legacyMonthly,500,'2026-11-21');legacyMonthly.payments=[pay('2026-11-20',200)];legacyMonthly.paid=200;debt(legacyMonthly,300,'2026-11-20');
assert.equal(D.debtAmountV75(null),0);

const finance=fs.readFileSync('assets/production-finance-ui-v13.js','utf8'),studentUi=fs.readFileSync('assets/production-student-ui-v13.js','utf8');
assert(finance.includes('sum+D.debtAmountV75(student,asOf)'));
assert(studentUi.includes('!isInactive(student)&&debtSummary(student).amount>0&&inRange(debtDate,activeFrom,activeTo)'),'period scope and stopped exclusion stay in place');
assert(studentUi.includes('remaining:debts?debtSummary(student).amount:remainingAmount(student)'),'only debt-tab amounts use the selected debt balance');
assert(studentUi.includes("tab==='debts'?debtSummary(student).status:financialStatus(student)"),'debt state filter uses the same classification as the row');
assert(studentUi.includes('paid:debts?debtSummary(student).paid:paymentTotal(student)'),'other tabs retain their source paid columns');
assert(finance.includes('data-student-part="total"><small>الإجمالي</small><b>${p.newCount+p.earlierCount}</b>'));
console.log('PASS debt selection v75: true per-cycle overdue and actual partial balances, due/upcoming exclusion, prior arrears, partial prepayment, future cash, stopped obligations, effective/partial/reversed waivers, fixed/legacy boundaries, and no source mutation.');
