// Run the actual ordinary receipt model followed by the actual billing wrapper.
// All registrations and persistence are in memory; no application storage is read.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const iso=date=>date.toISOString().slice(0,10);
const addDays=(value,count)=>{const date=new Date(value+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+count);return iso(date);};
const addDuration=(value,count,unit)=>{const date=new Date(value+'T12:00:00Z');if(unit==='month'){const day=date.getUTCDate();date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()+count);date.setUTCDate(Math.min(day,new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate()));}else date.setUTCDate(date.getUTCDate()+count*(unit==='week'?7:1));return iso(date);};
const copy=value=>JSON.parse(JSON.stringify(value));
let current='2026-11-15',nextId=0;
const students=[];
const B={ready:true,today:()=>current,nowTime:()=> '12:00',cash:String,showDate:String,esc:String,addDays,uid:prefix=>prefix+'-'+(++nextId),isDynamicMonthly:student=>student.snapshot?.billing==='monthly',isNewModel:student=>Boolean(student.snapshot?.centerOpsV13),isInactive:student=>student.active===false||student.status==='inactive',paymentTotal:student=>student.payments.reduce((sum,payment)=>sum+Number(payment[1]||0),0),requiredAmount:student=>Number(student.required||0),remainingAmount:student=>Math.max(0,Number(student.required||0)-student.payments.reduce((sum,payment)=>sum+Number(payment[1]||0),0)),installmentPlan:()=>[],notificationsForStudent:()=>[],setDebtDate(){},persistExtrasSoon(){},courseTypeOf:course=>course.billing==='monthly'?'normal':'quick'};
const context={console,structuredClone,students,addDuration,EFC_DOMAIN_V13:B,EFC_AUTH_V13:{canEdit:()=>true,currentUser:()=>({role:'admin',username:'Test manager'})},EFC_FISCAL_V14:{assertDateOpen(){}},saveStudents(){},async EFC_FORCE_PERSIST(){},spec:id=>({id,name:'Course',billing:id==='monthly'?'monthly':'one_time',courseType:id==='monthly'?'normal':'quick',durationValue:30,durationUnit:'day'}),branchName:()=> 'Test branch',westernDigitsV3:String,deviceTodayV3:()=>current,remainingOf:null,installmentPlanV3:null,monthlyFocusV3:null,dueNowV3:null,suggestedPaymentV3:null,allocV4:null,financialStatus:null,monthBadgeV3:null};
context.window=context;
context.EFC_FOUNDATION_V13={ready:true};
context.document={createElement:()=>({}),head:{appendChild(){}}};
vm.createContext(context);
const receipts=fs.readFileSync('assets/production-receipts-v13.js','utf8');
vm.runInContext(receipts,context);
const ordinaryReceipt=context.receiptModelV4;
vm.runInContext(fs.readFileSync('assets/production-monthly-prepayment-domain-v14.js','utf8'),context);
const D=context.EFC_DOMAIN_V13;
function make({monthly=false,legacy=false}={}){
  const id='student-'+students.length,student={id,recordCode:id+'-record',name:'Original name',phone:'12345678',branch:'a',specialty:monthly?'monthly':'fixed',reg:41,registrationReceiptNo:31,registrationPaymentCode:id+'-registration',start:'2026-11-01',end:'2026-12-01',active:true,status:'active',required:500,paid:200,debtDueDates:{course:'2026-11-20'},payments:[['2026-11-01',125,'cash','10:00',1,'Original registration',id+'-registration',monthly?1:null,31,'2026-11-20',monthly?[{monthNumber:1,amount:125}]:null,1],['2026-11-05',75,'bank','11:00',2,'Original later payment',id+'-later',monthly?1:null,32,'2026-11-20',monthly?[{monthNumber:1,amount:75}]:null,2]],...(!legacy?{snapshot:{centerOpsV13:true,billing:monthly?'monthly':'one_time',courseType:monthly?'normal':'quick',fee:500,durationValue:30,durationUnit:'day'}}:{})};students.push(student);D.reconcileStudent(student);return student;
}
// Attendance metadata follows the course lifecycle independently of receipt balances.
const accountingModel=({attendanceRegistration,...model})=>copy(model);
const models=student=>student.payments.map((_,index)=>accountingModel(context.receiptModelV4(student,index,false)));
const identity=student=>copy({id:student.id,recordCode:student.recordCode,reg:student.reg,registrationReceiptNo:student.registrationReceiptNo,registrationPaymentCode:student.registrationPaymentCode,payments:student.payments});

const fixed=make(),ordinaryBefore=fixed.payments.map((_,index)=>accountingModel(ordinaryReceipt(fixed,index,false))),cashBefore=identity(fixed);
assert.deepEqual(models(fixed),ordinaryBefore,'ordinary no-waiver registration and payment receipts retain their existing complete models');
assert.deepEqual(ordinaryBefore.map(model=>[model.amount,model.remaining,model.receipt,model.date]),[[125,300,'31','2026-11-01'],[75,300,'32','2026-11-05']]);
await D.stopStudentWithOptionsV71(fixed,{date:current,waiveDebt:true});
assert.equal(D.remainingAmount(fixed),0);assert.equal(D.remainingAmountBeforeWaiver(fixed),300);
const stoppedBeforeRead=JSON.stringify(fixed),waivedModels=models(fixed);
for(let index=0;index<waivedModels.length;index++)assert.deepEqual(waivedModels[index],{...ordinaryBefore[index],remaining:0},'only the current net balance changes; original cash, source dates, receipt numbers and descriptions stay intact');
assert.equal(JSON.stringify(fixed),stoppedBeforeRead,'generating waived receipt models never changes the source registration');assert.deepEqual(identity(fixed),cashBefore);
const statement=copy(context.receiptModelV4(fixed,null,true));assert.deepEqual([statement.paid,statement.waived,statement.remaining],[200,300,0],'the existing statement continues to distinguish cash and waiver');
assert.equal(D.remainingAmount(fixed,'2026-11-14'),300,'today’s waiver does not alter the earlier financial balance');

current='2026-11-20';await D.resumeStudentV71(fixed,{date:current,restoreWaivedDebt:true});
assert.equal(D.remainingAmount(fixed),300);assert.deepEqual(models(fixed),ordinaryBefore,'after reversal the ordinary receipt returns to its original gross balance without changing its historical source fields');assert.deepEqual(identity(fixed),cashBefore);
assert.equal(D.remainingAmount(fixed,'2026-11-16'),0,'a later reversal does not rewrite the period when the waiver was effective');
const reversedStatement=copy(context.receiptModelV4(fixed,null,true));assert.deepEqual([reversedStatement.paid,reversedStatement.waived,reversedStatement.remaining],[200,0,300]);

// Imported approved adjustments can cover part of an obligation. The receipt
// must use the actual residual rather than treating every waiver as full payment.
const partial=make();partial.billingLifecycleV71={version:1,revision:1,pauses:[],waivers:[{id:'partial-waiver',date:current,at:1,parts:[{monthNumber:null,amount:120}]}]};
const partialBefore=identity(partial),partialModels=models(partial);assert.equal(D.remainingAmount(partial),180);assert.deepEqual(partialModels.map(model=>[model.amount,model.remaining]),[[125,180],[75,180]]);assert.deepEqual(identity(partial),partialBefore);
partial.billingLifecycleV71.waivers[0].date='2026-11-21';assert.deepEqual(models(partial),partial.payments.map((_,index)=>accountingModel(ordinaryReceipt(partial,index,false))),'a future adjustment cannot affect today’s ordinary receipts');

const legacy=make({legacy:true});assert.deepEqual(models(legacy),legacy.payments.map((_,index)=>accountingModel(ordinaryReceipt(legacy,index,false))),'legacy no-waiver receipt behavior is unchanged');
const monthly=make({monthly:true}),monthlyCash=identity(monthly);await D.stopStudentWithOptionsV71(monthly,{date:current,waiveDebt:true});assert.deepEqual(models(monthly).map(model=>[model.amount,model.remaining]),[[125,0],[75,0]],'the existing monthly allocation receipt path still uses net debt');assert.deepEqual(identity(monthly),monthlyCash);
console.log('Waived receipt balance v73 passed: real fixed/quick registration and payment models, partial/effective/reversed waivers, immutable cash/source receipts, historical balances, legacy no-waiver compatibility and unchanged statements/monthly path.');
