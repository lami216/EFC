// Actual packaged UI with an isolated browser profile and synthetic students.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const moduleName=process.env.EFC_PLAYWRIGHT_MODULE||'playwright';
const {chromium}=await import(path.isAbsolute(moduleName)?pathToFileURL(moduleName).href:moduleName);
const root=path.resolve('dist'),output=process.env.EFC_QA_OUTPUT;if(output)fs.mkdirSync(output,{recursive:true});
const server=http.createServer((req,res)=>{const url=decodeURIComponent((req.url||'/').split('?')[0]),file=path.resolve(root,'.'+(url==='/'?'/index.html':url));if(!file.startsWith(root+path.sep))return res.writeHead(403).end();try{res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':'text/html');res.end(fs.readFileSync(file));}catch{res.writeHead(404).end();}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,...(process.env.EFC_BROWSER_PATH?{executablePath:process.env.EFC_BROWSER_PATH}:{})});
try{
  const context=await browser.newContext({viewport:{width:1440,height:1000},timezoneId:'UTC'}),page=await context.newPage(),errors=[],dialogs=[];
  page.on('pageerror',error=>errors.push(String(error)));page.on('dialog',dialog=>{dialogs.push(dialog.message());return dialog.dismiss();});await page.clock.setFixedTime(new Date('2026-11-24T12:00:00Z'));
  await page.addInitScript(()=>{
    if(localStorage.getItem('student-status-test-v75'))return;
    localStorage.setItem('student-status-test-v75','1');
    localStorage.setItem('efc-branches-v13',JSON.stringify([{id:'a',name:'المركز الأول'},{id:'b',name:'المركز الثاني'}]));
    localStorage.setItem('efc-specialties-v1',JSON.stringify([{id:'q',name:'الفرنسية',courseType:'quick',billing:'one_time',durationValue:60,durationUnit:'day'},{id:'r',name:'المعلوماتية',courseType:'quick',billing:'one_time',durationValue:60,durationUnit:'day'},{id:'m',name:'شهري',courseType:'normal',billing:'monthly',durationValue:1,durationUnit:'month'}]));
    const quick=(id,reg,end,extra={})=>({id,recordCode:'status-record-'+id,name:'طالب '+id,phone:'2222000'+reg,branch:'a',specialty:'q',reg,start:'2026-10-24',end,required:500,paid:0,active:true,status:'active',payments:[],debtDueDates:{},snapshot:{centerOpsV13:true,billing:'one_time',courseType:'quick',fee:500,durationValue:60,durationUnit:'day'},...extra});
    const monthly=quick('monthly',8,'2026-11-23',{specialty:'m',paid:500,snapshot:{centerOpsV13:true,centerOpsMonthlyV13:true,dynamicMonthly:true,billing:'monthly',courseType:'normal',fee:500,durationValue:1,durationUnit:'month'},payments:[['2026-10-24',500,'نقداً','12:00',1,'دفعة تسجيل','status-monthly-tx',1,1,null,[{monthNumber:1,amount:500}],1]]});
    const stopped=(id,reg,{paid=200,waived=0,date='2026-11-01',reversedDate='',branch='a',specialty='q'}={})=>{
      const revision=100+reg;
      return quick(id,reg,'2026-10-31',{branch,specialty,active:false,status:'inactive',stoppedAt:'2026-10-31',stopEndBasis:'effective-date',scheduledEndBeforeStop:'2026-12-22',paid,
        payments:paid?[['2026-10-24',paid,'نقداً','12:00',reg,'دفعة تسجيل','status-'+id+'-tx',1,reg,null,[],1]]:[],
        ...(waived?{lifecycleStateUpdatedAt:revision,billingLifecycleV71:{version:1,revision,pauses:[{id:'pause-'+id,stoppedAt:'2026-10-31',afterMonthNumber:null,coveredThrough:'2026-12-22'}],waivers:[{id:'waiver-'+id,at:revision,date,parts:[{monthNumber:null,amount:waived}],...(reversedDate?{reversedAt:revision+1,reversedDate}:{})}]}}:{})});
    };
    // Interleave both stopped groups to prove grouping preserves source order,
    // rather than hiding an unstable sort behind alphabetical membership checks.
    localStorage.setItem('efc-students-v1',JSON.stringify([
      quick('active-eight',1,'2026-12-02'),stopped('stopped-waived-first',10,{waived:300}),quick('near-today',2,'2026-11-24'),
      quick('stopped-near',5,'2026-12-01',{active:false,status:'inactive'}),stopped('stopped-paid',11,{paid:500}),
      quick('near-seven',3,'2026-12-01',{branch:'b',specialty:'r'}),stopped('stopped-waived-partial',12,{waived:100,branch:'b',specialty:'r'}),quick('ended',4,'2026-11-23',{paid:250,payments:[['2026-10-24',250,'نقداً','12:00',4,'دفعة تسجيل','original-ended-payment',null,41,null,[],4]]}),
      quick('stopped-ended',6,'2026-11-20',{branch:'b',specialty:'r',active:false,status:'inactive'}),stopped('stopped-future',13,{waived:300,date:'2026-11-26'}),
      stopped('stopped-reversed',14,{waived:300,reversedDate:'2026-11-23',branch:'b'}),quick('stopped-state',7,'2026-12-20',{branch:'b',active:true,status:'inactive'}),
      stopped('stopped-paid-waiver-history',15,{paid:500,waived:300}),stopped('stopped-future-reversal',16,{waived:300,reversedDate:'2026-11-26',branch:'b',specialty:'r'}),monthly,quick('no-end',9,'',{snapshot:{}})
    ]));
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/#students`);await page.waitForFunction(()=>window.EFC_SECURITY_UI_V13?.ready&&window.EFC_STUDENT_SEARCH_REDESIGN_V31?.ready&&window.EFC_ACCOUNTING_INTEGRITY_V21?.ready);await page.locator('#studentStateV69').waitFor();
  await page.evaluate(()=>allPayments());
  const orderedIds=()=>page.locator('#studentsTableV13 tbody tr[data-id]').evaluateAll(rows=>rows.map(row=>row.dataset.id));
  const ids=async()=>(await orderedIds()).sort();
  const setStatus=async value=>{await page.locator('#studentStateV69').selectOption(value);return ids();};
  const all=await ids(),before=await page.evaluate(()=>JSON.stringify(students)),sourceIds=await page.evaluate(()=>students.map(student=>student.id).sort());
  assert.deepEqual(all,['active-eight','monthly','near-seven','near-today','no-end'],'default all-cases view excludes stopped and ended registrations');assert.equal(sourceIds.length,16);
  assert.equal(await page.locator('#studentStateV69 option[value="stopped"]').textContent(),'الموقوفون','one explicit stopped filter contains both groups');
  const stoppedWithDebt=['stopped-near','stopped-waived-partial','stopped-ended','stopped-future','stopped-reversed','stopped-state'];
  const settledStopped=['stopped-waived-first','stopped-paid','stopped-paid-waiver-history','stopped-future-reversal'];
  const expected={active:['active-eight','monthly','no-end'],'near-end':['near-seven','near-today'],ended:['ended'],stopped:[...stoppedWithDebt,...settledStopped].sort()},labels={active:'نشطة','near-end':'ستنتهي قريباً',ended:'انتهت',stopped:'موقوف'},partitions=[];
  for(const [status,wanted] of Object.entries(expected)){
    const found=await setStatus(status);assert.deepEqual(found,wanted.sort(),status+' matches the canonical displayed course state');partitions.push(...found);assert((await page.locator('#studentsTableV13 tbody tr[data-id] td:last-child').allTextContents()).every(label=>label===labels[status]));
  }
  assert.equal(new Set(partitions).size,sourceIds.length,'explicit status groups are disjoint');assert.deepEqual(partitions.sort(),sourceIds,'explicit status groups cover the source');
  assert.deepEqual(await orderedIds(),[...stoppedWithDebt,...settledStopped],'stopped students with debt precede settled stopped students, preserving insertion order within each group');
  const badges=await page.locator('#studentsTableV13 tbody tr[data-id]').evaluateAll(rows=>rows.map(row=>{const badge=row.querySelector('td:last-child .badge');return{id:row.dataset.id,text:badge?.textContent,classes:[...badge.classList],title:badge.title};}));
  for(const badge of badges){assert.equal(badge.text,'موقوف');assert.equal(badge.classes.includes('neutral'),settledStopped.includes(badge.id),badge.id+' is neutral exactly when the net debt is zero');assert.equal(badge.classes.includes('student-stopped-debt-badge-v75'),stoppedWithDebt.includes(badge.id));}
  const waiverStates=await page.evaluate(()=>Object.fromEntries(students.filter(student=>student.id.startsWith('stopped-')).map(student=>[student.id,{activeWaiver:EFC_DOMAIN_V13.studentDebtWaiverSummaryV71(student).activeAmount,remaining:EFC_DOMAIN_V13.remainingAmount(student)}])));
  assert.deepEqual(waiverStates['stopped-waived-first'],{activeWaiver:300,remaining:0},'fully waived debt is grey despite zero remaining');
  assert.deepEqual(waiverStates['stopped-waived-partial'],{activeWaiver:100,remaining:200},'partial effective waiver still has debt');
  assert.deepEqual(waiverStates['stopped-paid'],{activeWaiver:0,remaining:0},'fully paid stopped registration is settled');
  assert.deepEqual(waiverStates['stopped-paid-waiver-history'],{activeWaiver:0,remaining:0},'ineffective waiver history alone does not change the badge');
  for(const id of ['stopped-future','stopped-reversed'])assert.deepEqual(waiverStates[id],{activeWaiver:0,remaining:300},id+' does not count as an effective waiver');
  assert.deepEqual(waiverStates['stopped-future-reversal'],{activeWaiver:300,remaining:0},'future reversal does not prematurely undo an effective waiver');
  await page.locator('#studentBranchV13').selectOption('b');await page.locator('#studentSpecV13').selectOption('r');
  assert.deepEqual(await orderedIds(),['stopped-waived-partial','stopped-ended','stopped-future-reversal'],'branch/course filters retain red-before-grey order inside their intersection');
  await page.locator('#studentSearchV13').fill('طالب stopped-waived-partial');assert.deepEqual(await ids(),['stopped-waived-partial']);
  await setStatus('');assert.deepEqual(await ids(),[],'a stopped name does not leak through default all while branch/course/query remain selected');
  assert.equal(await page.locator('#studentBranchV13').inputValue(),'b');assert.equal(await page.locator('#studentSpecV13').inputValue(),'r');assert.equal(await page.locator('#studentSearchV13').inputValue(),'طالب stopped-waived-partial');
  await setStatus('stopped');assert.deepEqual(await ids(),['stopped-waived-partial']);
  await page.locator('#studentSearchV13').fill('٠٠١٢');assert.deepEqual(await ids(),['stopped-waived-partial'],'Arabic registration search intersects the grey stopped group');
  await page.locator('#studentBranchV13').selectOption('a');assert.deepEqual(await ids(),[],'branch mismatch never bypasses the grey stopped group filter');
  await page.locator('#studentBranchV13').selectOption('');await page.locator('#studentSpecV13').selectOption('');await page.locator('#studentSearchV13').fill('');
  if(output)await page.screenshot({path:path.join(output,'student-stopped-waiver-groups-v74.png'),fullPage:true});
  await setStatus('near-end');await page.locator('#studentBranchV13').selectOption('b');assert.deepEqual(await ids(),['near-seven']);await page.locator('#studentSpecV13').selectOption('r');await page.locator('#studentSearchV13').fill('٠٠٠٣');assert.deepEqual(await ids(),['near-seven'],'Arabic registration digits intersect branch/course/status');await page.locator('#studentSearchV13').fill('طالب near-seven');assert.deepEqual(await ids(),['near-seven'],'name intersects all three filters');await page.locator('#studentSearchV13').fill('not-present');assert.deepEqual(await ids(),[]);
  await page.locator('#studentSearchV13').fill('');await page.locator('#studentSpecV13').selectOption('q');assert.deepEqual(await ids(),[],'incompatible course yields no results');await setStatus('stopped');assert.deepEqual(await ids(),['stopped-reversed','stopped-state'],'stopped status wins even if active flag is true and respects the existing branch/course scope');await page.locator('#studentBranchV13').selectOption('');await page.locator('#studentSpecV13').selectOption('');await page.locator('#studentSearchV13').fill('٢٢٢٢٠٠٠٦');assert.deepEqual(await ids(),['stopped-ended'],'Arabic phone search intersects stopped status');
  await page.locator('#studentSearchV13').fill('');await setStatus('');assert.deepEqual(await ids(),all);assert.equal(await page.evaluate(()=>JSON.stringify(students)),before,'search filtering never changes registrations, payments, stop flags or finances');
  await setStatus('near-end');await page.locator('#studentsTableV13 tr[data-id="near-today"]').click();await page.locator('.student-profile-v3').waitFor();assert((await page.locator('.modal-head h2').textContent()).includes('near-today'),'filtered rows retain profile navigation');await page.locator('.modal .modal-head>.x').click();assert.equal(await page.locator('#studentStateV69').inputValue(),'near-end');
  for(const width of [1440,1024,840]){
    await page.setViewportSize({width,height:1000});const geometry=await page.locator('.student-search-filters-v13').evaluate(element=>{const r=element.getBoundingClientRect();return{left:r.left,right:r.right,fit:element.scrollWidth<=element.clientWidth+1,controls:[...element.querySelectorAll('input,select')].map(control=>{const b=control.getBoundingClientRect();return{left:b.left,right:b.right,width:b.width};})};});assert(geometry.left>=0&&geometry.right<=width+1&&geometry.fit,'all status/search controls fit at '+width);assert.equal(geometry.controls.length,4);assert(geometry.controls.every(r=>r.left>=geometry.left&&r.right<=geometry.right+1&&r.width>=100),'each filter remains usable at '+width);if(output)await page.screenshot({path:path.join(output,`student-status-search-${width}-v69.png`)});
  }
  await page.clock.setFixedTime(new Date('2026-11-25T12:00:00Z'));await page.evaluate(()=>window.renderCurrentV13());assert.deepEqual(await setStatus('near-end'),['active-eight','near-seven'],'canonical seven-day threshold advances with the date');assert.deepEqual(await setStatus('ended'),['ended','near-today'],'yesterday endpoint becomes ended');assert.deepEqual(await setStatus('stopped'),expected.stopped,'date changes cannot relabel stopped students');
  await page.clock.setFixedTime(new Date('2026-11-26T12:00:00Z'));await page.evaluate(()=>window.renderCurrentV13());assert.deepEqual(await setStatus('stopped'),expected.stopped,'grant/reversal dates change grouping without changing stopped membership');
  assert.deepEqual(await orderedIds(),['stopped-near','stopped-waived-partial','stopped-ended','stopped-reversed','stopped-state','stopped-future-reversal','stopped-waived-first','stopped-paid','stopped-future','stopped-paid-waiver-history'],'grant and reversal dates update the displayed net balance groups');
  assert.equal(await page.locator('#studentsTableV13 tr[data-id="stopped-future"] td:last-child .badge.neutral').count(),1);assert.equal(await page.locator('#studentsTableV13 tr[data-id="stopped-future-reversal"] td:last-child .badge.bad').count(),1);
  const registerSort=page.locator('#studentsTableV13 th[data-sort="reg"]');
  const registerNumbers=()=>page.locator('#studentsTableV13 tbody tr[data-id] td:first-child').allTextContents().then(items=>items.map(Number));
  assert.equal(await registerSort.locator('.sort-indicators-prod').textContent(),'↑↓');
  await registerSort.getByRole('button').click();
  assert.equal(await registerSort.getAttribute('aria-sort'),'descending');
  assert.deepEqual(await registerNumbers(),[16,14,12,7,6,5,15,13,11,10]);
  await registerSort.getByRole('button').press('Enter');
  assert.equal(await registerSort.getAttribute('aria-sort'),'ascending');
  assert.deepEqual(await registerNumbers(),[5,6,7,12,14,16,10,11,13,15]);
  assert.equal(await registerSort.getByRole('button').evaluate(button=>button===document.activeElement),true);
  await page.locator('nav a[href="#period"]').click();
  for(const [tab,key] of [['registrations','start'],['payments','date'],['debts','remaining'],['ending','end']]){
    await page.locator(`.period-tabs-prod [data-tab="${tab}"]`).click();
    const header=page.locator(`#periodResultV13 th[data-sort="${key}"]`);
    assert.equal(await header.locator('.sort-indicators-prod').textContent(),'↑↓');
    await header.getByRole('button').click();assert.equal(await header.getAttribute('aria-sort'),'descending');
    await header.getByRole('button').click();assert.equal(await header.getAttribute('aria-sort'),'ascending');
  }
  assert.equal(await page.evaluate(()=>JSON.stringify(students)),before,'filtering and sorting leave lifecycle history, receipts and cash untouched');
  await page.locator('nav a[href="#students"]').click();await setStatus('ended');
  await page.locator('#studentsTableV13 tr[data-id="ended"]').click();
  const originalProfile=page.locator('.modal[data-efc-student-id-v21="ended"]');
  const renewal=page.locator('.course-renewal-modal-v75');
  const oldPayments=await page.evaluate(()=>JSON.stringify(students.find(row=>row.id==='ended').payments));
  const nextNumber=()=>page.evaluate(()=>EFC_RECEIPT_SEQUENCES_V10.previewRegistrationNumber('a','q'));
  const originalNextNumber=await nextNumber();
  await originalProfile.locator('.renew-course-v75').click();
  assert.equal(await renewal.count(),1,`renewal form opens: ${JSON.stringify({errors,dialogs})}`);
  await renewal.getByRole('button',{name:'إلغاء'}).click();
  assert.equal(await page.evaluate(()=>students.length),16,'cancelling a renewal creates no enrollment or cash');
  await originalProfile.locator('.renew-course-v75').click();
  await renewal.locator('[name="fee"]').fill('650');await renewal.locator('[name="paid"]').fill('300');await renewal.locator('[name="debtDate"]').fill('2026-11-30');
  await page.evaluate(()=>{window.restorePersistForTest=EFC_FORCE_PERSIST;window.EFC_FORCE_PERSIST=async()=>{throw Error('فشل حفظ تجريبي');};});
  await renewal.locator('.course-renewal-submit-v75').click();await renewal.locator('[role="alert"]').filter({hasText:'فشل حفظ تجريبي'}).waitFor();
  assert.equal(await page.evaluate(()=>students.length),16,'save failure removes the drafted enrollment');
  assert.equal(await nextNumber(),originalNextNumber,'failed renewal does not reserve a student number');
  assert.equal(await page.evaluate(()=>JSON.stringify(students.find(row=>row.id==='ended').payments)),oldPayments);
  await page.evaluate(()=>window.EFC_FORCE_PERSIST=window.restorePersistForTest);
  await renewal.locator('.course-renewal-submit-v75').click();await renewal.waitFor({state:'detached'});
  const renewed=await page.evaluate(()=>{
    const newer=students.find(row=>row.courseRenewalV75?.previousStudentId==='ended'),older=students.find(row=>row.id==='ended'),D=EFC_DOMAIN_V13;
    const settledOld={...older,paid:500,payments:older.payments.map(payment=>payment.map((value,index)=>index===1?500:value))};
    const plan={periodEnd:'2027-12-31'};
    const transactions=allPayments().filter(row=>row.student.id===older.id||row.student.id===newer.id).map(row=>({amount:row.amount,receipt:row.receipt}));
    return{id:newer.id,oldReg:older.reg,newReg:newer.reg,oldPayment:JSON.stringify(older.payments),newRequired:newer.required,newPaid:newer.paid,newRemaining:D.remainingAmount(newer),oldRemaining:D.remainingAmount(older),renewal:newer.courseRenewalV75,
      newRecordCode:newer.recordCode,oldRecordCode:older.recordCode,newReceiptReg:receiptModelV4(newer,0).reg,
      oldIsPrunable:EFC_FISCAL_V14.eligibleStudent(settledOld,plan),unlinkedIsPrunable:EFC_FISCAL_V14.eligibleStudent({...settledOld,courseRenewalHistoryV75:false},plan),transactions};
  });
  assert.equal(renewed.oldPayment,oldPayments,'successful renewal preserves every byte of the prior receipt');
  assert.equal(renewed.oldReg,renewed.newReg,'renewal keeps the original registration number');
  assert.equal(renewed.newReceiptReg,'0004','the renewed payment receipt uses the original student number');
  assert.notEqual(renewed.oldRecordCode,renewed.newRecordCode,'separate course records keep independent accounting identities');
  assert.deepEqual(renewed.renewal,{previousStudentId:'ended',originalStudentId:'ended',originalRecordCode:'status-record-ended',registration:{branch:'a',specialty:'q',number:4}});
  assert.equal(await nextNumber(),originalNextNumber,'successful renewal does not reserve a student number');
  assert.equal(renewed.newRequired,650);assert.equal(renewed.newPaid,300);assert.equal(renewed.newRemaining,350);assert.equal(renewed.oldRemaining,250);
  assert.deepEqual(renewed.transactions.map(row=>row.amount).sort((a,b)=>a-b),[250,300]);
  assert.equal(new Set(renewed.transactions.map(row=>row.receipt)).size,2,'both enrollments have separate, valid receipt identities in the finance ledger');
  assert.equal(renewed.unlinkedIsPrunable,true);assert.equal(renewed.oldIsPrunable,false,'fiscal close keeps the linked enrollment even once it is fully settled');
  const renewedProfile=page.locator(`.modal[data-efc-student-id-v21="${renewed.id}"]`);
  await renewedProfile.locator('.previous-course-v75').click();
  assert.equal(await originalProfile.locator('.renew-course-v75').count(),0,'one prior enrollment cannot accidentally be renewed twice');
  await originalProfile.locator('.next-course-v75').click();await renewedProfile.locator('.modal-head>.x').click();
  assert.equal((await orderedIds()).includes('ended'),false,'already renewed enrollment is not listed as a pending ended student');
  await setStatus('');assert((await orderedIds()).includes(renewed.id));
  await page.reload();await page.waitForFunction(()=>window.EFC_ACCOUNTING_INTEGRITY_V21?.ready&&document.querySelector('#studentsTableV13'));
  assert((await orderedIds()).includes(renewed.id),'linked enrollment and its active profile persist on reload');
  assert.equal(await page.evaluate(()=>students.filter(row=>row.courseRenewalV75?.previousStudentId==='ended').length),1);
  await page.locator('#studentSearchV13').fill('٠٠٠٤');
  assert.deepEqual(await orderedIds(),[renewed.id],'lookup by the original number opens exactly one current student');
  assert.equal(await page.locator('#studentsTableV13 tr[data-id] td').first().textContent(),'0004');
  await page.locator('nav a[href="#period"]').click();
  await page.locator('#periodSearchV13').fill('طالب ended');
  assert.deepEqual(await page.locator('#periodResultV13 tbody tr[data-id]').evaluateAll(rows=>rows.map(row=>row.dataset.id)),['ended'],'the registrations tab only shows the original enrollment');
  await page.locator('.period-tabs-prod [data-tab="payments"]').click();
  assert.deepEqual((await page.locator('#periodResultV13 tbody tr[data-id]').evaluateAll(rows=>rows.map(row=>row.dataset.id))).sort(),[renewed.id,'ended'].sort(),'the payment tab keeps both historical receipts');

  // Upgrade an existing 642 repeat with a separately issued number.
  await page.evaluate(async id=>{
    const live=students.find(row=>row.id===id);
    delete live.courseRenewalV75.registration;
    live.reg=77;
    live.payments[0][12].reg=77;
    EFC_DOMAIN_V13.saveStudents();
    await EFC_FORCE_PERSIST();
  },renewed.id);
  await page.locator('nav a[href="#students"]').click();await page.reload();
  await page.waitForFunction(()=>window.EFC_ACCOUNTING_INTEGRITY_V21?.ready&&document.querySelector('#studentsTableV13'));
  await page.locator('#studentSearchV13').fill('٠٠٠٤');
  assert.deepEqual(await orderedIds(),[renewed.id],'a renewal from build 642 is visible under its original registration after upgrade');
  await page.locator('#studentSearchV13').fill('٠٠٧٧');
  assert.deepEqual(await orderedIds(),[renewed.id],'a previously issued number remains a search alias');
  assert.equal(await page.locator('#studentsTableV13 tr[data-id] td').first().textContent(),'0004');
  const legacyReceipts=await page.evaluate(id=>{
    const live=students.find(row=>row.id===id);
    const previous=receiptModelV4(live,0);
    const newIndex=EFC_DOMAIN_V13.appendPayment(live,{amount:350,method:'نقداً',date:'2026-11-26',description:'استكمال رسوم الدورة'});
    allPayments();
    const newest=receiptModelV4(live,newIndex);
    return{previousReg:previous.reg,newReg:newest.reg,previousReceipt:previous.receipt,newReceipt:newest.receipt};
  },renewed.id);
  assert.equal(legacyReceipts.previousReg,'0077','previously issued receipts keep their recorded number');
  assert.equal(legacyReceipts.newReg,'0004','fresh payment receipts on migrated profiles use the original student number');
  assert.notEqual(legacyReceipts.previousReceipt,legacyReceipts.newReceipt);
  assert.deepEqual(errors,[]);
  await context.close();console.log('PASS student search: default exclusions, debt badges, stable sorting for both search pages, and course renewal with cancellation, failed-save rollback, preserved receipts, archived history and restart.');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
