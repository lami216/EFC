// Profile-only course-end notice using the real shared reminder preview/PDF.
// Synthetic local storage and a disposable browser context only.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const moduleName=process.env.EFC_PLAYWRIGHT_MODULE||'playwright';
const {chromium}=await import(path.isAbsolute(moduleName)?pathToFileURL(moduleName).href:moduleName);
const root=path.resolve('dist'),output=process.env.EFC_QA_OUTPUT;if(output)fs.mkdirSync(output,{recursive:true});
const server=http.createServer((req,res)=>{const requested=decodeURIComponent((req.url||'/').split('?')[0]),file=path.resolve(root,'.'+(requested==='/'?'/index.html':requested));if(!file.startsWith(root+path.sep))return res.writeHead(403).end();try{res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':'text/html');res.end(fs.readFileSync(file));}catch{res.writeHead(404).end();}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,...(process.env.EFC_BROWSER_PATH?{executablePath:process.env.EFC_BROWSER_PATH}:{})}),errors=[],alerts=[];
try{
  const context=await browser.newContext({viewport:{width:1440,height:1000},timezoneId:'UTC',acceptDownloads:true}),page=await context.newPage();
  page.on('pageerror',error=>errors.push(String(error)));page.on('dialog',async dialog=>{alerts.push(dialog.message());await dialog.dismiss();});
  await page.clock.setFixedTime(new Date('2026-11-15T12:00:00Z'));
  await page.addInitScript(()=>{
    localStorage.setItem('efc-branches-v13',JSON.stringify([{id:'a',name:'المركز الأول'}]));
    localStorage.setItem('efc-specialties-v1',JSON.stringify([{id:'q',name:'الفرنسية',courseType:'quick',billing:'one_time',durationValue:30,durationUnit:'day'},{id:'m',name:'دورة شهرية',courseType:'normal',billing:'monthly',durationValue:1,durationUnit:'month'}]));
    const quick=(id,end,extra={})=>{const reg=id==='ended-paid'?41:id==='ended-debt'?42:id==='legacy-ended'?43:({'ends-today':44,active:45,stopped:46,monthly:47,'no-end':48})[id],paid=id==='ended-debt'?200:500;return{id,recordCode:'ended-notice-'+id,name:id==='ended-debt'?'أمين <الأمين> & محمد':'طالب '+id,phone:'22223333',branch:'a',specialty:'q',reg,start:'2026-10-15',end,active:true,status:'active',required:500,paid,registrationPaymentCode:'ended-payment-'+id,registrationReceiptNo:reg,debtDueDates:id==='ended-debt'?{course:'2026-11-10'}:{},payments:[['2026-10-15',paid,'نقداً','12:00',reg,'دفعة تسجيل','ended-payment-'+id,null,reg,id==='ended-debt'?'2026-11-10':null,[],reg]],snapshot:{centerOpsV13:true,courseType:'quick',billing:'one_time',fee:500,durationValue:30,durationUnit:'day'},...extra};};
    const legacy=quick('legacy-ended','2026-11-14');delete legacy.snapshot;
    const monthly=quick('monthly','2026-11-14',{specialty:'m',start:'2026-11-01',snapshot:{centerOpsV13:true,centerOpsMonthlyV13:true,dynamicMonthly:true,courseType:'normal',billing:'monthly',fee:500,durationValue:1,durationUnit:'month'},payments:[['2026-11-01',500,'نقداً','12:00',80,'دفعة تسجيل','ended-monthly-payment',1,80,null,[{monthNumber:1,amount:500}],80]],registrationPaymentCode:'ended-monthly-payment'});
    localStorage.setItem('efc-students-v1',JSON.stringify([quick('ended-paid','2026-11-14'),quick('ended-debt','2026-11-14'),legacy,quick('ends-today','2026-11-15'),quick('active','2026-12-15'),quick('stopped','2026-11-14',{active:false,status:'inactive',stoppedAt:'2026-11-14',stopEndBasis:'effective-date'}),monthly,quick('no-end','')]));
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/#students`);await page.waitForFunction(()=>window.EFC_SECURITY_UI_V13?.ready&&window.EFC_ACCOUNTING_INTEGRITY_V21?.ready&&typeof window.EFC_ENDED_COURSE_NOTICE_V74==='function');await page.evaluate(()=>allPayments());
  const bellCount=()=>page.locator('.efc-bell-v13[data-branch-id="a"] b').textContent();
  const open=async(id,mode='profile')=>{await page.evaluate(({id,mode})=>openStudent(id,mode),{id,mode});await page.locator('.student-file-tabs-v3').waitFor();};
  const close=()=>page.locator('.modal:has(.student-file-tabs-v3)').last().locator('.modal-head>.x').click();
  const courseBadgeSize=()=>page.locator('.student-profile-field-v3').filter({has:page.locator('small',{hasText:'حالة الدورة'})}).locator('.badge').evaluate(node=>parseFloat(getComputedStyle(node).fontSize));
  const recordsBefore=await page.evaluate(()=>JSON.stringify(students)),visibilityBefore=await page.evaluate(()=>JSON.stringify(EFC_REMINDER_STATE_V67.snapshot())),bellBefore=await bellCount();
  await open('active');const normalBadge=await courseBadgeSize();assert.equal(await page.locator('.student-ended-notice-v74').count(),0);await close();
  for(const id of['ended-paid','ended-debt','legacy-ended']){
    await open(id);const notice=page.locator('.student-ended-notice-v74');await notice.waitFor({state:'visible'});
    const expected=await page.evaluate(id=>{const s=students.find(s=>s.id===id);return`${s.name}، لقد انتهت دورتك في الفرنسية بتاريخ ${EFC_DOMAIN_V13.showDate('2026-11-14')}. يرجى إعادة الدورة.`;},id);
    assert.equal(await notice.locator('p').innerText(),expected);assert(await courseBadgeSize()>normalBadge,'only the ended profile badge is slightly larger');assert.equal(await bellCount(),bellBefore,'opening an ended profile never creates a bell notification');
    await notice.locator('.student-ended-view-v74').click();const frame=page.frameLocator('.reminder-viewer-frame-v13');await frame.locator('.reminder-paper-v13').waitFor();
    assert.equal(await frame.locator('.reminder-title12 h2').innerText(),'انتهاء الدورة');assert.match(await frame.locator('.reminder-title12 p').innerText(),/إشعار بانتهاء الدورة/);assert.equal(await frame.locator('.reminder-message12').innerText(),expected);assert.equal(await frame.locator('.reminder-facts12 .finance').count(),0,'ended notice does not silently add the student’s debt');assert.match(await frame.locator('.reminder-facts12').innerText(),/تاريخ انتهاء الدورة/);assert.match(await frame.locator('.head12').innerText(),/Centre EFC/);assert.equal(await frame.locator('.reminder-print12').isVisible(),true);assert.equal(await frame.locator('.reminder-save12').isVisible(),true);assert.doesNotMatch(await frame.locator('.reminder-note12').innerText(),/الرصيد|السداد/);
    const model=await frame.locator('body').evaluate(()=>REMINDER);assert.equal(model.kind,'course-ended-profile');assert.equal(model.amount,0);assert.equal(model.dueDate,'');assert.equal(model.courseEndDate,'2026-11-14');
    if(id==='ended-debt'&&output)await page.screenshot({path:path.join(output,'ended-course-shared-preview-v75.png')});
    await page.locator('.reminder-viewer-close-v13').click();assert.equal(await page.evaluate(()=>JSON.stringify(EFC_REMINDER_STATE_V67.snapshot())),visibilityBefore,'printing/viewing a profile-only notice does not create reminder visibility records');
    if(id==='ended-debt'){
      const pending=page.waitForEvent('download');await notice.locator('.student-ended-pdf-v74').click();const download=await pending,bytes=fs.readFileSync(await download.path());assert.equal(bytes.subarray(0,5).toString(),'%PDF-');assert.match(download.suggestedFilename(),/^انتهاء الدورة-/);assert(download.suggestedFilename().includes('تسجيل 42'));assert(!/[<>:"/\\|?*]/.test(download.suggestedFilename()));if(output)fs.writeFileSync(path.join(output,'ended-course-v75.pdf'),bytes);
      for(const width of[840,1024,1440]){await page.setViewportSize({width,height:1000});const fit=await notice.evaluate(node=>{const r=node.getBoundingClientRect();return{left:r.left,right:r.right,width:innerWidth,fit:node.scrollWidth<=node.clientWidth+1};});assert(fit.left>=0&&fit.right<=fit.width+1&&fit.fit,'ended notice and actions fit '+width);if(output)await page.screenshot({path:path.join(output,`ended-course-profile-${width}-v75.png`)});}
    }
    await close();await open(id,'finance');assert.equal(await page.locator('.student-ended-notice-v74').count(),0,'notice remains exclusive to profile tab');assert.equal(await page.locator('.student-profile-ended-status-v74').count(),0,'larger badge does not affect finance');await close();
  }
  for(const id of['ends-today','stopped','monthly','no-end']){await open(id);assert.equal(await page.locator('.student-ended-notice-v74').count(),0,id+' follows canonical course status');assert.equal(await page.locator('.student-profile-ended-status-v74').count(),0);await close();}
  assert.equal(await page.evaluate(()=>JSON.stringify(students)),recordsBefore,'notices, previews and PDFs never change registrations, payments or fees');assert.equal(await page.evaluate(()=>EFC_DOMAIN_V13.currentNotifications().some(note=>note.kind==='course-ended-profile')),false);assert.equal(await bellCount(),bellBefore);
  await page.locator('.efc-bell-v13[data-branch-id="a"]').click();assert.equal(await page.locator('.efc-notification-panel-v13[data-branch-id="a"]:not([hidden]) .notification-item-v13').filter({hasText:'انتهاء الدورة'}).count(),0);assert.equal(await page.locator('.efc-notification-panel-v13[data-branch-id="a"]:not([hidden]) .notification-open-v67[data-id="ended-debt"]').count(),1,'the independent legitimate debt notice remains available');await page.locator('.efc-notification-panel-v13[data-branch-id="a"]:not([hidden]) .notification-head-v13 .x').click();
  // Reusing the template must preserve ordinary financial reminder behavior.
  await open('ended-debt');await page.locator('.student-reminders-v13 .reminder-view-v13').click();const ordinary=page.frameLocator('.reminder-viewer-frame-v13');await ordinary.locator('.reminder-paper-v13').waitFor();assert.match(await ordinary.locator('.reminder-title12 p').innerText(),/إشعار مالي/);assert.equal(await ordinary.locator('.reminder-facts12 .finance').count(),2);assert.match(await ordinary.locator('.reminder-facts12').innerText(),/300/);await page.locator('.reminder-viewer-close-v13').click();await close();
  await page.clock.setFixedTime(new Date('2026-11-16T12:00:00Z'));await page.evaluate(()=>renderCurrentV13());await open('ends-today');await page.locator('.student-ended-notice-v74').waitFor({state:'visible'});assert.match(await page.locator('.student-ended-notice-v74').innerText(),/15\/11\/2026/,'end-date boundary becomes ended only on the following day');await close();
  assert.deepEqual(errors,[]);assert.deepEqual(alerts,[]);await context.close();console.log('Ended course notice v75 passed: canonical profile-only eligibility, no bell/visibility side effects, localized larger badge, escaped student text, shared branded preview/print/PDF, nonfinancial facts, real download, responsive layout and preserved debt reminders.');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
