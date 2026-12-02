// Exercise the packaged UI with synthetic registrations only; no client database.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const moduleName=process.env.EFC_PLAYWRIGHT_MODULE||'playwright';
const {chromium}=await import(path.isAbsolute(moduleName)?pathToFileURL(moduleName).href:moduleName);
const root=path.resolve('dist'),output=process.env.EFC_QA_OUTPUT;
if(output)fs.mkdirSync(output,{recursive:true});
const server=http.createServer((req,res)=>{const url=decodeURIComponent((req.url||'/').split('?')[0]),file=path.resolve(root,'.'+(url==='/'?'/index.html':url));if(!file.startsWith(root+path.sep))return res.writeHead(403).end();try{res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':'text/html');res.end(fs.readFileSync(file));}catch{res.writeHead(404).end();}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,...(process.env.EFC_BROWSER_PATH?{executablePath:process.env.EFC_BROWSER_PATH}:{})}),errors=[];
async function boot(){
  const context=await browser.newContext({viewport:{width:1440,height:1000},timezoneId:'UTC'}),page=await context.newPage();page.alerts=[];
  page.on('pageerror',error=>errors.push(String(error)));
  page.on('dialog',async dialog=>{if(dialog.type()==='confirm'&&dialog.message().includes('سيتم إقفال السنة المالية'))await dialog.accept();else if(dialog.type()==='confirm')await dialog.dismiss();else{page.alerts.push(dialog.message());await dialog.accept();}});
  await page.clock.setFixedTime(new Date('2026-11-15T12:00:00Z'));
  await page.addInitScript(()=>{
    if(localStorage.getItem('resumption-fixture-v71'))return;localStorage.setItem('resumption-fixture-v71','1');
    localStorage.setItem('efc-branches-v13',JSON.stringify([{id:'a',name:'المركز التجريبي'}]));
    localStorage.setItem('efc-specialties-v1',JSON.stringify([{id:'m',name:'الفرنسية',courseType:'normal',billing:'monthly',durationValue:1,durationUnit:'month'}]));
    const make=(id,stopped,reg)=>({id,recordCode:`${id}-record`,sourceCenterId:'resumption-qa',name:id==='active-qa'?'طالب الاستئناف':'طالب موقوف سابقًا',phone:'22223333',branch:'a',specialty:'m',reg,registrationReceiptNo:reg+100,registrationPaymentCode:`${id}-payment`,start:'2026-10-01',end:'2026-10-31',...(stopped?{stoppedAt:'2026-10-31',stopReason:'انقطاع سابق',stopEndBasis:'effective-date',frozenMonths:1,active:false,status:'inactive'}:{active:true,status:'active'}),required:500,paid:200,debtDueDates:{'1':'2026-10-10'},snapshot:{centerOpsV13:true,centerOpsMonthlyV13:true,dynamicMonthly:true,billing:'monthly',courseType:'normal',fee:500,durationValue:1,durationUnit:'month'},payments:[['2026-10-01',200,'نقداً','12:00',reg,'دفعة تسجيل',`${id}-payment`,1,reg+100,'2026-10-10',[{monthNumber:1,amount:200}],10]],updatedAt:100,lifecycleStateUpdatedAt:100});
    localStorage.setItem('efc-students-v1',JSON.stringify([make('active-qa',false,17),make('old-qa',true,18)]));
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/#students`);
  await page.waitForFunction(()=>window.EFC_SECURITY_UI_V13?.ready&&typeof window.EFC_DOMAIN_V13?.resumeStudentV71==='function'&&window.EFC_ACCOUNTING_INTEGRITY_V21?.ready);
  // Canonical snapshot stamping must settle before comparing payment bytes.
  await page.evaluate(()=>allPayments());
  return{context,page};
}
const student=page=>page.evaluate(()=>JSON.stringify(students.find(s=>s.id==='active-qa')));
const open=async(page,id='active-qa',mode='profile')=>{await page.evaluate(({id,mode})=>openStudent(id,mode),{id,mode});await page.locator('.modal:has(.student-file-tabs-v3)').last().waitFor();};
const closeProfile=page=>page.locator('.modal:has(.student-file-tabs-v3)').last().locator('.modal-head>.x').click();
const stopDialog=page=>page.locator('.modal:has(.student-stop-dialog-v64)');
const dialog=page=>page.locator('.student-lifecycle-dialog-v71');
const finances=page=>page.evaluate(()=>({rows:allPayments().map(row=>({...row,student:row.student?{id:row.student.id,branch:row.student.branch,specialty:row.student.specialty,reg:row.student.reg}:null})),payments:students.map(s=>({id:s.id,payments:JSON.stringify(s.payments),reg:s.reg,recordCode:s.recordCode,registrationPaymentCode:s.registrationPaymentCode,registrationReceiptNo:s.registrationReceiptNo}))}));
async function rejectNextSave(page){await page.evaluate(()=>{window.qaOriginalForceV71=EFC_FORCE_PERSIST;window.EFC_FORCE_PERSIST=async()=>{throw Error('اختبار فشل الحفظ');};});}
async function restoreSave(page){await page.evaluate(()=>window.EFC_FORCE_PERSIST=window.qaOriginalForceV71);}
async function readyForm(page){await dialog(page).locator('.confirm-lifecycle-v71').waitFor();}
const studentSearchView=page=>page.evaluate(()=>({
  controls:Object.fromEntries(['studentSearchV13','studentBranchV13','studentSpecV13','studentStateV69'].map(id=>[id,document.getElementById(id).value])),
  rows:[...document.querySelectorAll('#studentsTableV13 tbody tr[data-id]')].map(row=>({id:row.dataset.id,status:row.lastElementChild.textContent}))
}));
const periodView=page=>page.evaluate(()=>({
  controls:Object.fromEntries(['periodSearchV13','periodBranchV13','periodSpecV13','periodStateV13','periodFromV13','periodToV13','periodEndingFromV13','periodEndingToV13'].map(id=>[id,document.getElementById(id).value])),
  tab:document.querySelector('.period-tabs-prod button.active')?.dataset.tab,
  sort:[...document.querySelectorAll('#periodResultV13 th[data-sort]')].filter(th=>th.querySelector('.sort-arrow-prod')).map(th=>({key:th.dataset.sort,arrow:th.querySelector('.sort-arrow-prod').textContent})),
  badge:{count:document.querySelector('.efc-period-count-v33')?.dataset.count,tab:document.querySelector('.efc-period-count-v33')?.dataset.tab},
  rows:[...document.querySelectorAll('#periodResultV13 tbody tr[data-id]')].map(row=>({id:row.dataset.id,cells:[...row.children].map(cell=>cell.textContent.trim())}))
}));
const waitPeriodCount=(page,count)=>page.waitForFunction(count=>document.querySelector('.efc-period-count-v33')?.dataset.count===String(count),count);
async function selectStudentScope(page,status,query){
  await page.locator('#studentStateV69').selectOption(status);await page.locator('#studentBranchV13').selectOption('a');await page.locator('#studentSpecV13').selectOption('m');await page.locator('#studentSearchV13').fill(query);
}
async function selectPeriodScope(page,{tab='registrations',query='طالب الاستئناف',status='دين'}={}){
  // Use the real route, wrappers, tab and controls rather than rendering the
  // base page directly: its separate result-count badge must refresh too.
  await page.locator('a[href="#period"]').first().click();await page.locator('#periodSearchV13').waitFor();
  await page.locator(`.period-tabs-prod button[data-tab="${tab}"]`).click();
  await page.locator('#periodFromV13').fill('2026-10-01');await page.locator('#periodToV13').fill('2026-11-15');
  await page.locator('#periodBranchV13').selectOption('a');await page.locator('#periodSpecV13').selectOption('m');await page.locator('#periodStateV13').selectOption(status);await page.locator('#periodSearchV13').fill(query);
}
function assertPeriodScopePreserved(before,after,label){
  assert.deepEqual(after.controls,before.controls,label+' preserves text, branch, course, financial status and both date ranges');
  assert.equal(after.tab,before.tab,label+' preserves the selected tab');assert.deepEqual(after.sort,before.sort,label+' preserves the selected sort direction');
}
async function verifyFilteredLifecycleRefresh(){
  // A successful stop must remove a row from the active filter, while cancel
  // and failed persistence must leave the same filtered result untouched.
  for(const waive of[false,true]){
    const {page,context}=await boot();await selectStudentScope(page,'active','طالب الاستئناف');
    const before=await studentSearchView(page),paymentsBefore=await finances(page);assert.deepEqual(before.rows,[{id:'active-qa',status:'نشطة'}]);
    await page.locator('#studentsTableV13 tr[data-id="active-qa"]').click();await page.locator('.stop-student-v13').click();await stopDialog(page).locator('[name=stopDate]').fill('2026-10-31');if(waive)await stopDialog(page).locator('[name=waiveDebt]').check();
    assert.deepEqual(await studentSearchView(page),before,'a stop preview leaves the active search unchanged');await stopDialog(page).locator('.cancel').click();assert.deepEqual(await studentSearchView(page),before,'cancelling leaves the active search unchanged');
    await page.locator('.stop-student-v13').click();await stopDialog(page).locator('[name=stopDate]').fill('2026-10-31');if(waive)await stopDialog(page).locator('[name=waiveDebt]').check();
    await rejectNextSave(page);await stopDialog(page).locator('.confirm-stop-v64').click();await stopDialog(page).locator('.stop-date-error-v64').waitFor({state:'visible'});assert.deepEqual(await studentSearchView(page),before,'failed stop preserves active filter and row');await restoreSave(page);
    await stopDialog(page).locator('.confirm-stop-v64').click();await page.waitForFunction(()=>students.find(s=>s.id==='active-qa').active===false&&!document.querySelector('.student-stop-dialog-v64'));
    if(waive)await closeProfile(page);else await page.locator('.modal:has(.student-file-tabs-v3)').last().locator('.close').click();
    const after=await studentSearchView(page);assert.deepEqual(after.controls,before.controls,'committed stop preserves all active-search controls');assert.deepEqual(after.rows,[],'committed stop is absent from active results immediately after closing');
    assert.equal(await page.evaluate(()=>EFC_DOMAIN_V13.remainingAmount(students.find(s=>s.id==='active-qa'))),waive?0:300,'ordinary stop keeps old debt; waiver settles only its net amount');assert.deepEqual(await finances(page),paymentsBefore);
    await page.locator('#studentStateV69').selectOption('stopped');assert.deepEqual((await studentSearchView(page)).rows,[{id:'active-qa',status:'موقوف'}],'the same scope finds the stopped student regardless of waiver');await context.close();
  }
  // The two period tabs have different visibility policies: registrations can
  // still show a stopped debtor, whereas the debt tab remains active-only.
  for(const tab of['registrations','debts'])for(const waive of[false,true]){
    const {page,context}=await boot();await selectPeriodScope(page,{tab});await waitPeriodCount(page,1);
    await page.locator('#periodResultV13 th[data-sort="remaining"]').click();await page.locator('#periodResultV13 th[data-sort="remaining"]').click();await waitPeriodCount(page,1);
    const before=await periodView(page),paymentsBefore=await finances(page),formatted=await page.evaluate(()=>({before:EFC_DOMAIN_V13.cash(800),after:EFC_DOMAIN_V13.cash(300)}));assert.equal(before.rows[0]?.id,'active-qa');assert.equal(before.rows[0]?.cells[8],formatted.before);assert.equal(before.sort.length,1);
    await page.locator('#periodResultV13 tr[data-id="active-qa"]').click();await page.locator('.stop-student-v13').click();await stopDialog(page).locator('[name=stopDate]').fill('2026-10-31');if(waive)await stopDialog(page).locator('[name=waiveDebt]').check();
    assert.deepEqual(await periodView(page),before,'preview does not change filtered period results');await stopDialog(page).locator('.cancel').click();assert.deepEqual(await periodView(page),before,'cancel leaves rows, sort and count unchanged');
    await page.locator('.stop-student-v13').click();await stopDialog(page).locator('[name=stopDate]').fill('2026-10-31');if(waive)await stopDialog(page).locator('[name=waiveDebt]').check();
    await rejectNextSave(page);await stopDialog(page).locator('.confirm-stop-v64').click();await stopDialog(page).locator('.stop-date-error-v64').waitFor({state:'visible'});assert.deepEqual(await periodView(page),before,'failed stop cannot remove a debt result or change its count');await restoreSave(page);
    await stopDialog(page).locator('.confirm-stop-v64').click();await page.waitForFunction(()=>students.find(s=>s.id==='active-qa').active===false&&!document.querySelector('.student-stop-dialog-v64'));
    if(waive)await closeProfile(page);else await page.locator('.modal:has(.student-file-tabs-v3)').last().locator('.close').click();
    const expectedCount=tab==='registrations'&&!waive?1:0;await waitPeriodCount(page,expectedCount);const after=await periodView(page);assertPeriodScopePreserved(before,after,'stop '+tab+' waiver='+waive);assert.equal(after.badge.tab,tab);assert.equal(after.rows.length,expectedCount);
    if(expectedCount){assert.equal(after.rows[0].id,'active-qa');assert.equal(after.rows[0].cells[8],formatted.after,'backdated ordinary stop redraws the remaining debt instead of leaving 800 on screen');}
    assert.equal(await page.evaluate(()=>EFC_DOMAIN_V13.remainingAmount(students.find(s=>s.id==='active-qa'))),waive?0:300);assert.deepEqual(await finances(page),paymentsBefore,'filtered UI transitions preserve cash and receipt bytes');await context.close();
  }
  // An existing stopped debtor can be waived from a filtered registration
  // result. Its callback must not reset the search controls or financial tab.
  {
    const {page,context}=await boot();await selectPeriodScope(page,{query:'طالب موقوف سابقًا'});await waitPeriodCount(page,1);await page.locator('#periodResultV13 th[data-sort="student"]').click();
    const before=await periodView(page),paymentsBefore=await finances(page);await page.locator('#periodResultV13 tr[data-id="old-qa"]').click();await page.locator('.student-waive-v71').click();await readyForm(page);await dialog(page).locator('.cancel').click();assert.deepEqual(await periodView(page),before);
    await page.locator('.student-waive-v71').click();await readyForm(page);await rejectNextSave(page);await dialog(page).locator('.confirm-lifecycle-v71').click();await dialog(page).locator('.lifecycle-error-v71').waitFor({state:'visible'});assert.deepEqual(await periodView(page),before,'failed standalone waiver preserves the debt-filtered result');await restoreSave(page);
    await dialog(page).locator('.confirm-lifecycle-v71').click();await page.waitForFunction(()=>!document.querySelector('.student-lifecycle-dialog-v71'));await closeProfile(page);await waitPeriodCount(page,0);const after=await periodView(page);assertPeriodScopePreserved(before,after,'standalone waiver');assert.deepEqual(after.rows,[]);assert.deepEqual(await finances(page),paymentsBefore);await context.close();
  }
  {
    const {page,context}=await boot();await selectStudentScope(page,'stopped','طالب موقوف سابقًا');const before=await studentSearchView(page);await page.locator('#studentsTableV13 tr[data-id="old-qa"]').click();await page.locator('.student-resume-v71').click();await readyForm(page);await dialog(page).locator('.cancel').click();assert.deepEqual(await studentSearchView(page),before);
    await page.locator('.student-resume-v71').click();await readyForm(page);await rejectNextSave(page);await dialog(page).locator('.confirm-lifecycle-v71').click();await dialog(page).locator('.lifecycle-error-v71').waitFor({state:'visible'});assert.deepEqual(await studentSearchView(page),before,'failed return cannot remove a stopped result');await restoreSave(page);
    await dialog(page).locator('.confirm-lifecycle-v71').click();await page.waitForFunction(()=>students.find(s=>s.id==='old-qa').active===true&&!document.querySelector('.student-lifecycle-dialog-v71'));await closeProfile(page);const after=await studentSearchView(page);assert.deepEqual(after.controls,before.controls,'return preserves the stopped search scope');assert.deepEqual(after.rows,[],'committed return removes the student from stopped results');await context.close();
  }
  // Returning inside an already charged cycle can leave an active student
  // with zero net debt until renewal. A waived balance is not an unpaid one.
  {
    const {page,context}=await boot(),paymentsBefore=await finances(page);await page.locator('#studentsTableV13 tr[data-id="active-qa"]').click();await page.locator('.stop-student-v13').click();await stopDialog(page).locator('[name=waiveDebt]').check();await stopDialog(page).locator('.confirm-stop-v64').click();await page.waitForFunction(()=>students.find(s=>s.id==='active-qa').active===false&&!document.querySelector('.student-stop-dialog-v64'));
    await page.locator('.student-resume-v71').click();await readyForm(page);await dialog(page).locator('.confirm-lifecycle-v71').click();await page.waitForFunction(()=>students.find(s=>s.id==='active-qa').active===true&&!document.querySelector('.student-lifecycle-dialog-v71'));await closeProfile(page);
    assert.deepEqual(await page.evaluate(()=>{const s=students.find(s=>s.id==='active-qa');return{active:s.active,remaining:EFC_DOMAIN_V13.remainingAmount(s),status:financialStatus(s)};}),{active:true,remaining:0,status:'مسوّى بإعفاء'});
    await selectPeriodScope(page,{tab:'debts',status:''});await waitPeriodCount(page,0);assert.deepEqual((await periodView(page)).rows,[],'debt tab excludes active waived-zero and stopped debtors');assert.deepEqual(await finances(page),paymentsBefore);await context.close();
  }
  {
    const {page,context}=await boot();
    await page.locator('a[href="#finance"]').first().click();
    await page.locator('#financeModeV13 [data-mode="daily"]').click();
    await page.locator('#dayV13').fill('2026-11-10');
    await page.locator('#branchV13').selectOption('a');
    await page.locator('#specV13').selectOption('m');
    const amount=page.locator('#financeBodyV13 .finance-kpi-line-v13').filter({has:page.getByText('الدين',{exact:true})}).locator('b');
    assert.equal(await amount.innerText(),await page.evaluate(()=>EFC_DOMAIN_V13.cash(1100)));
    await open(page);
    await page.locator('.stop-student-v13').click();
    await stopDialog(page).locator('[name=stopDate]').fill('2026-10-31');
    await stopDialog(page).locator('[name=waiveDebt]').check();
    await stopDialog(page).locator('.confirm-stop-v64').click();
    await page.waitForFunction(()=>!document.querySelector('.student-stop-dialog-v64'));
    await closeProfile(page);
    assert.equal(await amount.innerText(),await page.evaluate(()=>EFC_DOMAIN_V13.cash(300)),'finance removes only the waived student balance');
    assert.equal(await page.locator('#financeModeV13 .active').getAttribute('data-mode'),'daily');
    assert.equal(await page.locator('#dayV13').inputValue(),'2026-11-10');
    assert.equal(await page.locator('#branchV13').inputValue(),'a');
    assert.equal(await page.locator('#specV13').inputValue(),'m');
    await context.close();
  }
}
try{
  const first=await boot(),page=first.page,cashBefore=await finances(page);
  await open(page);const initial=await student(page);
  await page.locator('.stop-student-v13').click();await stopDialog(page).locator('[name=stopDate]').fill('2026-10-31');await stopDialog(page).locator('[name=waiveDebt]').check();
  assert.equal(await stopDialog(page).locator('[name=stopReason]').getAttribute('required'),null,'reason stays optional when granting a waiver');
  await stopDialog(page).locator('[name=stopReason]').fill('إعفاء إداري عند الإيقاف');
  if(output)await page.screenshot({path:path.join(output,'student-stop-waiver-preview-v71.png')});
  assert.equal(await student(page),initial,'opening/changing the stop preview does not mutate the registration');
  await stopDialog(page).locator('.cancel').click();assert.equal(await student(page),initial,'cancelling stop/waiver preserves source');
  await page.locator('.stop-student-v13').click();await stopDialog(page).locator('[name=stopDate]').fill('2026-10-31');await stopDialog(page).locator('[name=waiveDebt]').check();await stopDialog(page).locator('[name=stopReason]').fill('إعفاء إداري عند الإيقاف');
  const beforeFailure=await student(page),cacheBefore=await page.evaluate(()=>localStorage.getItem('efc-students-v1'));
  await rejectNextSave(page);await stopDialog(page).locator('.confirm-stop-v64').click();await stopDialog(page).locator('.stop-date-error-v64').waitFor({state:'visible'});
  assert.match(await stopDialog(page).locator('.stop-date-error-v64').innerText(),/فشل الحفظ/);assert.equal(await stopDialog(page).locator('.confirm-stop-v64').isEnabled(),true);assert.equal(await student(page),beforeFailure);assert.equal(await page.evaluate(()=>localStorage.getItem('efc-students-v1')),cacheBefore,'failed stop restores cache too');await restoreSave(page);
  await stopDialog(page).locator('.confirm-stop-v64').click();await page.waitForFunction(()=>students.find(s=>s.id==='active-qa').active===false&&!document.querySelector('.student-stop-dialog-v64'));
  assert.equal(await page.evaluate(()=>EFC_DOMAIN_V13.remainingAmount(students.find(s=>s.id==='active-qa'))),0);assert.equal(await page.evaluate(()=>EFC_DOMAIN_V13.studentDebtWaiverSummaryV71(students.find(s=>s.id==='active-qa')).activeAmount),300);assert.deepEqual(await finances(page),cashBefore,'stop waiver never adds paid income, payment rows, receipts or identity changes');
  assert.equal(await page.locator('.student-resume-v71').count(),1);assert.equal(await page.locator('.student-reactivate-v69').count(),1,'mistake correction remains a distinct action');assert.equal(await page.locator('.student-waive-v71').count(),0,'nothing more can be waived when net debt is zero');
  await closeProfile(page);await page.evaluate(()=>EFC_RENDER_PERIOD_BASE_V13());await page.locator('#periodStateV13').selectOption({label:'مسوّى بإعفاء'});assert.equal(await page.locator('#periodResultV13 tr[data-id=active-qa]').count(),1,'period filter recognizes a waiver without labeling it paid');assert.equal(await page.locator('#periodResultV13 tr[data-id=old-qa]').count(),0);await open(page,'active-qa','finance');assert.match(await page.locator('.student-waiver-state-v71').innerText(),/الإعفاء ليس دفعة/);assert.equal(await page.locator('.monthly-table-mm th').allTextContents().then(labels=>labels.includes('الإعفاء')),true);
  await page.locator('.all-months-receipt-v13').click();const frame=page.frameLocator('.receipt-viewer-frame-v13');await frame.locator('.tot12').waitFor();assert.match(await frame.locator('.tot12').innerText(),/إجمالي الإعفاء:\s*300/);assert.match(await frame.locator('.tot12').innerText(),/إجمالي المدفوع:\s*200/,'statement cash excludes waived debt');assert.match(await frame.locator('.mt12').innerText(),/مسوّى بإعفاء/);await page.locator('.receipt-viewer-close-v13').click();
  await page.locator('.student-resume-v71').click();await readyForm(page);const stoppedBefore=await student(page);await dialog(page).locator('[name=effectiveDate]').fill('2026-11-15');assert.equal(await dialog(page).locator('[name=waiverChoice]').count(),2);await dialog(page).locator('[name=waiverChoice][value=restore]').check();assert.equal(await student(page),stoppedBefore,'resumption preview and restore choice are nonmutating');await dialog(page).locator('.cancel').click();assert.equal(await student(page),stoppedBefore);
  await page.locator('.student-resume-v71').click();await readyForm(page);await dialog(page).locator('[name=effectiveDate]').fill('2026-11-15');await dialog(page).locator('[name=waiverChoice][value=restore]').check();const restorePreview=await page.evaluate(()=>EFC_DOMAIN_V13.previewStudentResumptionV71(students.find(s=>s.id==='active-qa'),{date:'2026-11-15',restoreWaivedDebt:true}));
  assert.equal(restorePreview.restoredDebt,300);await rejectNextSave(page);await dialog(page).locator('.confirm-lifecycle-v71').click();await dialog(page).locator('.lifecycle-error-v71').waitFor({state:'visible'});assert.equal(await student(page),stoppedBefore,'failed resume restores prior stop and waiver');assert.equal(await dialog(page).locator('.confirm-lifecycle-v71').isEnabled(),true);await restoreSave(page);
  await dialog(page).locator('.confirm-lifecycle-v71').click();await page.waitForFunction(()=>students.find(s=>s.id==='active-qa').active===true&&!document.querySelector('.student-lifecycle-dialog-v71'));
  assert.equal(await page.evaluate(()=>EFC_DOMAIN_V13.remainingAmount(students.find(s=>s.id==='active-qa'))),restorePreview.afterRemaining);assert.equal(await page.evaluate(()=>EFC_DOMAIN_V13.studentDebtWaiverSummaryV71(students.find(s=>s.id==='active-qa')).activeAmount),0);assert.deepEqual(await finances(page),cashBefore,'return and debt restoration never fabricate cash');
  assert.equal(await page.evaluate(()=>EFC_DOMAIN_V13.billingCycleEndV71(students.find(s=>s.id==='active-qa'),2)),'2026-12-14','resumed ordinal follows the actual return date and omits the paused gap');if(output)await page.screenshot({path:path.join(output,'student-resumed-restored-debt-v71.png')});await page.reload();await page.waitForFunction(()=>window.EFC_SECURITY_UI_V13?.ready);assert.equal(await page.evaluate(()=>students.find(s=>s.id==='active-qa').active),true);assert.equal(await page.evaluate(()=>EFC_DOMAIN_V13.remainingAmount(students.find(s=>s.id==='active-qa'))),restorePreview.afterRemaining,'resumed schedule and restored debt survive restart');
  // A previously stopped registration can be waived independently, and return
  // can explicitly keep that waiver instead of restoring it.
  await open(page,'old-qa','finance');await page.locator('.student-waive-v71').click();await readyForm(page);await dialog(page).locator('[name=waiverReason]').fill('إعفاء طالب موقوف سابقًا');const oldBefore=await page.evaluate(()=>JSON.stringify(students.find(s=>s.id==='old-qa')));await rejectNextSave(page);await dialog(page).locator('.confirm-lifecycle-v71').click();await dialog(page).locator('.lifecycle-error-v71').waitFor({state:'visible'});assert.equal(await page.evaluate(()=>JSON.stringify(students.find(s=>s.id==='old-qa'))),oldBefore,'standalone waiver rolls back on save failure');await restoreSave(page);await dialog(page).locator('[name=waiverReason]').fill('');await dialog(page).locator('.confirm-lifecycle-v71').click();await page.waitForFunction(()=>EFC_DOMAIN_V13.studentDebtWaiverSummaryV71(students.find(s=>s.id==='old-qa')).activeAmount===300&&!document.querySelector('.student-lifecycle-dialog-v71'));
  await page.locator('.student-resume-v71').click();await readyForm(page);assert.equal(await dialog(page).locator('[name=waiverChoice][value=keep]').isChecked(),true);const keepPreview=await page.evaluate(()=>EFC_DOMAIN_V13.previewStudentResumptionV71(students.find(s=>s.id==='old-qa'),{date:'2026-11-15',restoreWaivedDebt:false}));assert.equal(keepPreview.restoredDebt,0);
  for(const width of[840,1024,1440]){await page.setViewportSize({width,height:1000});const layout=await dialog(page).locator('.modal-card').evaluate(node=>{const rect=node.getBoundingClientRect(),button=node.querySelector('.confirm-lifecycle-v71').getBoundingClientRect();return{left:rect.left,right:rect.right,width:innerWidth,scroll:node.scrollWidth,client:node.clientWidth,button:button.width};});assert(layout.left>=-1&&layout.right<=layout.width+1&&layout.scroll<=layout.client+1&&layout.button>0,`dialog fits ${width}px`);if(output)await page.screenshot({path:path.join(output,`student-resume-keep-waiver-${width}-v71.png`)});}
  await dialog(page).locator('.confirm-lifecycle-v71').click();await page.waitForFunction(()=>students.find(s=>s.id==='old-qa').active===true&&!document.querySelector('.student-lifecycle-dialog-v71'));assert.equal(await page.evaluate(()=>EFC_DOMAIN_V13.studentDebtWaiverSummaryV71(students.find(s=>s.id==='old-qa')).activeAmount),300);assert.equal(await page.evaluate(()=>EFC_DOMAIN_V13.remainingAmount(students.find(s=>s.id==='old-qa'))),keepPreview.afterRemaining);assert.deepEqual(await finances(page),cashBefore);assert.deepEqual(page.alerts,[]);await first.context.close();
  const staff=await boot();await staff.page.evaluate(()=>{const auth=EFC_AUTH_BOOTSTRAP_V13,security={users:[{id:'qa-staff',username:'qa-staff',role:'user',permissions:auth.defaultPerms()}]};EFC_DOMAIN_V13.saveSecurity(security);auth.replaceSecurityState(security);auth.setSessionUser('qa-staff');renderCurrentV13();openStudent('old-qa','profile');});assert.equal(await staff.page.locator('.student-resume-v71,.student-waive-v71').count(),0);await closeProfile(staff.page);await open(staff.page);await staff.page.locator('.stop-student-v13').click();assert.equal(await stopDialog(staff.page).locator('[name=waiveDebt]').count(),0,'staff can stop without a waiver but cannot grant one');assert.equal(await stopDialog(staff.page).locator('[name=stopDate]').getAttribute('readonly'),'');await stopDialog(staff.page).locator('.confirm-stop-v64').click();await staff.page.waitForFunction(()=>students.find(s=>s.id==='active-qa').active===false&&!document.querySelector('.student-stop-dialog-v64'));assert.equal(await staff.page.evaluate(()=>EFC_DOMAIN_V13.studentDebtWaiverSummaryV71(students.find(s=>s.id==='active-qa')).activeAmount),0);await staff.context.close();
  const archived=await boot();await open(archived.page,'old-qa');await archived.page.locator('.student-waive-v71').click();await readyForm(archived.page);assert.equal(await dialog(archived.page).locator('[name=effectiveDate]').getAttribute('readonly'),'');assert.equal(await dialog(archived.page).locator('[name=effectiveDate]').inputValue(),'2026-11-15');await dialog(archived.page).locator('[name=waiverReason]').fill('إعفاء قبل الإقفال');await dialog(archived.page).locator('.confirm-lifecycle-v71').click();await archived.page.waitForFunction(()=>!document.querySelector('.student-lifecycle-dialog-v71'));await closeProfile(archived.page);
  const archivedPayments=await archived.page.evaluate(()=>JSON.stringify(students.find(s=>s.id==='old-qa').payments));await archived.page.evaluate(async()=>{await EFC_FISCAL_V14.configure('2025-11-01');await EFC_FISCAL_V14.closeCurrentYear();});assert.equal(await archived.page.evaluate(()=>Boolean(students.find(s=>s.id==='old-qa'))),true,'year close retains a settled stopped file eligible for a later return');assert.equal(await archived.page.evaluate(()=>JSON.stringify(students.find(s=>s.id==='old-qa').payments)),archivedPayments,'archive preserves original stopped payment evidence');
  await open(archived.page,'old-qa');await archived.page.locator('.student-resume-v71').click();await readyForm(archived.page);await dialog(archived.page).locator('[name=waiverChoice][value=restore]').check();await dialog(archived.page).locator('.confirm-lifecycle-v71').click();await archived.page.waitForFunction(()=>students.find(s=>s.id==='old-qa').active===true&&!document.querySelector('.student-lifecycle-dialog-v71'));assert.equal(await archived.page.evaluate(()=>JSON.stringify(students.find(s=>s.id==='old-qa').payments)),archivedPayments,'open-year return leaves closed cash records untouched');await archived.context.close();
  await verifyFilteredLifecycleRefresh();
  assert.deepEqual(errors,[]);console.log('PASS student resumption UI v71: optional stop waiver, existing stop waiver, independent return date and retain/restore decision, true cash/statement invariants, failed-save rollback, restart, permissions, fiscal-close retention, responsive dialogs and filtered student/period commit-only refresh preserving scope/sort/count.');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
