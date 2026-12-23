#!/usr/bin/env node
'use strict';
// Build first with node app/build.js, or set BENGKEL_APP_URL to an existing app root.
// The browser profile is temporary. Local draft data never goes to a provider.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT||'playwright');
const dist=path.resolve(__dirname,'../dist');
const remote=process.env.BENGKEL_APP_URL;
const app=new URL(remote||'https://finish.test/app/');
if(!app.pathname.endsWith('/'))app.pathname+='/';
const originTime=Date.parse('2030-05-01T02:00:00Z');

async function check(browser,width){
  const page=await browser.newPage({viewport:{width,height:860},timezoneId:'Asia/Kuala_Lumpur',
    colorScheme:width>500?'dark':'light',acceptDownloads:true,serviceWorkers:'block'});
  const errors=[];
  page.setDefaultTimeout(remote?15000:5000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin===app.origin&&route.request().method()==='GET'){
      if(remote)return route.continue();
      if(url.pathname.startsWith(app.pathname)){
        const file=path.resolve(dist,url.pathname.slice(app.pathname.length)||'index.html');
        if(file.startsWith(dist+path.sep)&&fs.existsSync(file))return route.fulfill({path:file});
      }
    }
    errors.push(route.request().method()+' '+url.href);
    return route.abort();
  });
  await page.clock.setFixedTime(new Date(originTime));
  const modal=page.locator('dialog[open]'),tools=page.locator('.fn-tools');
  const button=(name,inScope=page)=>inScope.getByRole('button',{name,exact:true});
  const click=(name,inScope)=>button(name,inScope).click();
  const label=(name,inScope=modal)=>inScope.getByLabel(name,{exact:true});
  const read=id=>page.evaluate(id=>BKWorkspace.read(id),id);
  const project=title=>page.locator('.ws-project-name').getByText(title,{exact:true}).waitFor();
  const menu=async name=>{await click('More options');await click(name,modal)};
  const save=async()=>{await click('Save',modal);await modal.waitFor({state:'hidden'})};
  const backToChecks=async()=>{await click('Save',modal);await page.locator('.fn-review[open]').waitFor()};
  const review=async()=>{await tools.locator('button').first().click();await page.locator('.fn-review[open]').waitFor()};
  const shot=async step=>{
    const fit=await page.evaluate(()=>{
      const views=[document.scrollingElement,...document.querySelectorAll('dialog[open] .ws-body,.ex-alt:not([hidden]),.fn-half')];
      return views.filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.scrollWidth,el.clientWidth]);
    });
    assert.deepEqual(fit,[],step+' '+width+' layout '+JSON.stringify(fit));
    if(process.argv[2])await page.screenshot({path:path.resolve(process.argv[2],'finish-'+step+'-'+width+'.png'),animations:'disabled'});
  };
  const expectText=async(scope,pattern)=>scope.getByText(pattern).first().waitFor();
  const allProjects=()=>page.evaluate(()=>BengkelBrowser.benches().map(({id,name})=>({id,name})));
  const waitCard=(id,title,key,value)=>page.waitForFunction(({id,title,key,value})=>
    BKWorkspace.read(id).cards.find(c=>c.title===title)?.[key]===value,{id,title,key,value});
  try{
    await page.goto(app.href+'#/board');
    await click('Start planning');
    await page.locator('.pl-prompt').fill('Project: Demo day\nSketch flow\nPublish proposal\nTest icons');
    await click('Preview plan');
    assert.equal(await modal.locator('.pl-card').count(),3);
    for(const [i,mins,time] of [[1,50,''],[2,25,'17:30'],[3,15,'20:15']]){
      await click('Edit details '+i);
      await label('Minutes '+i).fill(String(mins));
      await label('Work date '+i).fill('2030-05-01');
      if(time){
        await label('Due date '+i).fill('2030-05-01');
        await label('Due time '+i).fill(time);
      }
      if(i===2){
        await label('Owner 2').fill('Rina');
        await label('Required 2').check();
        await label('Notes 2').fill('Private planning notes');
        await modal.getByText('Add prerequisites',{exact:true}).first().click();
        await label('1. Sketch flow').check();
      }
      await click('Edit details '+i);
    }
    await click('Create project',modal);
    await project('Demo day');
    const [{id}]=await allProjects();
    let saved=await read(id);
    const find=(state,title)=>state.cards.find(c=>c.title===title);
    const proposal=state=>find(state,'Publish proposal');
    assert.deepEqual(proposal(saved).dependsOn,[find(saved,'Sketch flow').id]);
    assert.equal(proposal(saved).dueTime,'17:30');
    assert.equal(proposal(saved).required,true);
    assert.equal(proposal(saved).minutes,25);

    // The shorter task fits a short session. A longer session unlocks the earlier deadline.
    await click('Today');
    await click('15 min');
    const action=page.locator('.fn-focus h3');
    assert.equal(await action.innerText(),'Test icons');
    await expectText(page.locator('.ex-alt'),/Waiting for Sketch flow/);
    assert.equal(await button('Focus on Publish proposal').count(),0);
    await click('Focus on Sketch flow');
    assert.equal(await action.innerText(),'Sketch flow');
    await click('Use suggested step');
    assert.equal(await action.innerText(),'Test icons');
    await click('60 min');
    assert.equal(await action.innerText(),'Sketch flow');
    await expectText(page.locator('.fn-focus'),/Unblocks Publish proposal/);
    await shot('today');
    assert.doesNotMatch(await page.locator('.fn-focus').innerText(),/\b(?:undefined|null)\b/);
    await click('Handoff',page.locator('.fn-focus'));
    assert.equal(await modal.locator('.st-list input:checked').count(),1);
    await expectText(modal.locator('.st-list label:has(input:checked)'),/Sketch flow/);
    assert(await button('Review draft',modal).isEnabled());
    await click('Close',modal);
    await click('Open card');
    if(!await modal.locator('.fn-fields').evaluate(el=>el.open))await modal.locator('.fn-fields>summary').click();
    assert(await label('Next time').isVisible());
    await label('Next time').fill('Bring sketches');
    await modal.locator('.fn-deps>summary').click();
    await label('Publish proposal').check();
    await click('Save',modal);
    await expectText(modal,/dependencies form a loop/);
    assert.deepEqual(find(await read(id),'Sketch flow').dependsOn,[]);
    await label('Publish proposal').uncheck();
    await save();
    await page.reload();
    await page.locator('.fn-focus').waitFor();
    assert.equal((await page.locator('.ex-alt').innerText()).split('Bring sketches').length,2);
    await click('Resume');
    assert.equal(await label('Title').inputValue(),'Sketch flow');
    await label('Due date').fill('2030-04-30');
    await save();
    await click('Timeline');
    await click('Scheduled after the deadline · Sketch flow');
    await label('Due date').fill('');
    await save();
    assert.equal(await button('Scheduled after the deadline · Sketch flow').count(),0);
    const capacity=label('Minutes available each day',page);
    await capacity.fill('60');
    await capacity.press('Tab');
    await expectText(page.locator('.fn-load'),/90 min planned/);
    assert.equal(await page.locator('.fn-load button').count(),1);
    await shot('timeline');
    await page.reload();
    await capacity.waitFor();
    assert.equal(await capacity.inputValue(),'60');
    const [calendar]=await Promise.all([page.waitForEvent('download'),click('Export calendar (.ics)')]);
    const ics=fs.readFileSync(await calendar.path(),'utf8');
    assert.match(ics,/^BEGIN:VCALENDAR\r\n/);
    assert.match(ics,/DTSTART:20300501T173000/);
    assert.match(ics,/DTSTART;VALUE=DATE:20300501/);
    assert.equal(new Set(ics.match(/^UID:.+$/gm)).size,5);
    assert(ics.split('\r\n').every(line=>Buffer.byteLength(line)<=75));
    await click('Defer Test icons');
    await waitCard(id,'Test icons','priority','later');
    saved=await read(id);
    assert.equal(find(saved,'Test icons').workDate,'');
    assert.equal(find(saved,'Test icons').due,'2030-05-01');
    assert.equal(find(saved,'Test icons').dueTime,'20:15');
    await expectText(page.locator('.fn-load'),/75 min planned/);

    // Explicit evidence, unfinished prerequisites, checklist and a named reviewer all matter.
    await click('Board');
    await review();
    assert(await button('Mark checked',modal).isDisabled());
    assert(await button('Mark submitted',modal).isDisabled());
    await expectText(modal,/Add evidence/);
    await label('Reviewed by').fill('HK');
    await click('Add evidence',modal);
    assert(await label('Evidence').evaluate(el=>el===document.activeElement));
    await click('Cancel',modal);
    await page.locator('.fn-review[open]').waitFor();
    assert.equal(await label('Reviewed by').inputValue(),'HK');
    await click('Open card',modal);
    await modal.getByLabel('Stage').selectOption('built');
    await click('Checklist item',modal);
    await label('Checklist item').fill('Verify links');
    assert(await modal.locator('.fn-fields').evaluate(el=>el.open),'review opens evidence fields');
    await modal.getByLabel('Evidence card').selectOption({label:'Test icons'});
    await click('Save',modal);
    const override=page.locator('.bd-guard[open]');
    await expectText(override,/Waiting for Sketch flow/);
    await click('Move anyway',override);
    await page.locator('.fn-review[open]').waitFor();
    assert.equal(await label('Reviewed by').inputValue(),'HK');
    await expectText(modal,/Waiting for Sketch flow/);
    await expectText(modal,/checklist items left/);
    assert(await button('Mark checked',modal).isDisabled());
    await click('Close',modal);
    await click('Today');
    await click('Complete Sketch flow');
    await waitCard(id,'Sketch flow','status','built');
    await click('Board');
    await review();
    assert(await button('Mark checked',modal).isDisabled());
    await click('Open card',modal);
    await label('Complete item').check();
    await backToChecks();
    await click('Mark checked',modal);
    await expectText(modal,/Enter who reviewed/);
    await label('Reviewed by').fill('HK');
    await click('Mark checked',modal);
    await expectText(modal,/1 of 1 reviewed/);
    assert.equal(await modal.locator('.ws-error').innerText(),'');
    await shot('review');
    await click('Mark submitted',modal);
    await expectText(modal,/Recorded locally/);
    await page.reload();
    await project('Demo day');
    saved=await read(id);
    assert(saved.canvas.submittedAt && proposal(saved).checkedAt);
    assert.equal(proposal(saved).checkedBy,'HK');
    assert.equal(proposal(saved).evidenceId,find(saved,'Test icons').id);

    // Import the actual downloaded ZIP beside its original and verify both references remap.
    const [download]=await Promise.all([page.waitForEvent('download'),menu('Download backup')]);
    await menu('Import backup');
    await modal.locator('input[type=file][accept*=zip]').setInputFiles({name:'demo.zip',mimeType:'application/zip',buffer:fs.readFileSync(await download.path())});
  await page.getByRole('button',{name:'Restore as new',exact:true}).click();
    await expectText(modal,/Imported 1 project/);
    await page.keyboard.press('Escape');
    await modal.waitFor({state:'hidden'});
    const copyId=(await allProjects()).find(p=>p.id!==id).id;
    const copy=await read(copyId);
    assert(copy.cards.every(c=>!saved.cards.some(t=>c.id===t.id)));
    assert.deepEqual(proposal(copy).dependsOn,[find(copy,'Sketch flow').id]);
    assert.equal(proposal(copy).evidenceId,find(copy,'Test icons').id);
    assert.equal(copy.canvas.submittedAt,saved.canvas.submittedAt);
    await page.goto(app.href+'#/p/'+id);
    await project('Demo day');
    await review();
    await click('Inspect Test icons',modal);
    await label('Title').fill('Replacement proof');
    await backToChecks();
    await click('Close',modal);
    saved=await read(id);
    assert(!saved.canvas.submittedAt && !proposal(saved).checkedAt && !proposal(saved).checkedBy);
    assert(proposal(await read(copyId)).checkedAt,'import is independent');

    // Rehearse on a controlled clock. Advancing slides must not reset the countdown.
    await menu('Present cards');
    const length=label('Rehearsal length');
    await length.selectOption('1');
    await click('Rehearse',modal);
    assert(await length.isDisabled());
    await expectText(modal,/^1:00$/);
    await click('Next slide',modal);
    await expectText(modal,/2 \/ 3/);
    await page.clock.setFixedTime(new Date(originTime+62000));
    await expectText(modal,/^\+0:02$/);
    await shot('rehearsal');
    await click('Stop',modal);
    assert(await length.isEnabled());
    await click('End presentation',modal);

    await menu('Clean template');
    await label('New project name').fill('Fresh start');
    await click('Create clean copy',modal);
    await project('Fresh start');
    const cleanId=(await allProjects()).find(p=>p.name==='Fresh start').id;
    const fresh=await read(cleanId);
    assert.equal(fresh.cards.length,3);
    assert(fresh.cards.every(c=>c.status==='upcoming'&&!c.evidenceId&&!c.due&&!c.dueTime&&!c.checkedAt&&!c.assignee));
    assert.doesNotMatch(JSON.stringify(fresh),/Rina|Replacement proof|Private planning notes|Bring sketches|Publish proposal/);
    const deliverable=fresh.cards.find(c=>c.required);
    assert.equal(deliverable.dependsOn.length,1);
    assert(fresh.cards.some(c=>c.id===deliverable.dependsOn[0]));
    assert(deliverable.checklist[0]&&!deliverable.checklist[0].done);
    assert.match(deliverable.detail,/Which source or test/);
    await click('Today');
    await click('This project');
    assert.doesNotMatch(await page.locator('.ex-alt').innerText(),/Replacement proof|Demo day/);
    await click('All projects');
    await expectText(page.locator('.ex-alt'),/Replacement proof/);
    await shot('all');
    await page.locator('.ex-name').filter({hasText:'Replacement proof'}).first().click();
    await project('Demo day');
    assert.equal(await label('Title').inputValue(),'Replacement proof');
    assert.deepEqual(errors,[]);
    console.log(width,'finish OK. Priorities, capacity, ICS, dependencies, stale evidence, ZIP, rehearsal, templates, all projects.');
  }catch(e){
    console.error('Failed at',width,'px',errors,await page.locator('body').innerText().catch(()=>''));
    throw e;
  }finally{await page.close()}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try{for(const width of [1440,390])await check(browser,width)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
