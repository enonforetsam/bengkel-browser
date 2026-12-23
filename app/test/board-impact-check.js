#!/usr/bin/env node
'use strict';
// node app/build.js && node app/test/board-impact-check.js
// Every project and task lives in a fresh, offline-routed browser profile.
const {chromium,webkit}=require(process.env.PLAYWRIGHT||'playwright');
const path=require('node:path');
const assert=require('node:assert/strict');
const base='https://board.test/app/';
const folder=path.resolve(__dirname,'../dist');
async function run(browser,width){
  const mobile=width<700;
  const page=await browser.newPage({viewport:{width,height:850},isMobile:mobile,hasTouch:mobile,
    timezoneId:'Asia/Kuala_Lumpur',serviceWorkers:'block',reducedMotion:'reduce',colorScheme:mobile?'light':'dark'});
  const errors=[];
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/Content Security Policy/i.test(m.text()))errors.push(m.text())});
  await page.route('**/*',r=>{
    const url=r.request().url();
    if(!url.startsWith(base)){errors.push(url);return r.abort()}
    const asset=path.resolve(folder,new URL(url).pathname.slice(5)||'index.html');
    if(!asset.startsWith(folder+path.sep))return r.abort();
    return r.fulfill({path:asset});
  });
  const tap=el=>mobile?el.tap():el.click();
  const button=(name,area=page)=>area.getByRole('button',{name,exact:true});
  const hit=(name,area)=>tap(button(name,area));
  const on=(name,area=page)=>area.getByLabel(name,{exact:true});
  const modal=page.locator('dialog[open]').last(),guard=page.locator('.bd-guard[open]');
  const board=page.locator('.ws-board'),card=id=>board.locator('[data-task-id="'+id+'"]');
  const mode=name=>tap(page.locator('.ex-tabs [data-mode="'+name+'"]'));
  const state=()=>page.evaluate(()=>BKWorkspace.read('press'));
  const task=async id=>(await state()).cards.find(c=>c.id===id);
  const wait=(id,key,value)=>page.waitForFunction(([id,key,value])=>BKWorkspace.read('press').cards.find(c=>c.id===id)?.[key]===value,[id,key,value]);
  const fit=async step=>{
    const issues=await page.evaluate(()=>[document.scrollingElement,...document.querySelectorAll('dialog[open] .ws-body,.bd-stack,.bd-batch,.bd-dialog .ws-actions')]
      .filter(x=>x.clientWidth&&x.scrollWidth>x.clientWidth+2).map(x=>[x.className,x.clientWidth,x.scrollWidth]));
    assert.deepEqual(issues,[],step+' overflow '+width);
  };
  const cancel=async()=>{
    await guard.getByText(/Waiting for Approve drawing/).waitFor();
    await fit('blocking dialog');await hit('Cancel',guard);await guard.waitFor({state:'detached'});
    assert.equal((await task('print')).status,'running');assert(!(await task('print')).nextOccurrence);
    assert.equal((await state()).cards.length,4);
  };
  try{
    await page.clock.setFixedTime(new Date('2032-01-29T10:00:00+08:00'));
    await page.goto(base);await page.evaluate(()=>BKWorkspace.ready);
    await page.evaluate(async()=>{
      const t=(id,title,minutes,extra={})=>({id,title,status:'upcoming',minutes,...extra});
      const columns=[['upcoming','To do'],['running','Doing'],['review','Review','running'],['built','Done']]
        .map(([id,name,status])=>({id,name,status:status||id}));
      await BKWorkspace.createFromDraft('Press',{brief:'Poster\n\n{{tasks:all}}',cards:[
        t('ok','Approve drawing',40),t('print','Print poster',35,{status:'running',canvasPin:true,x:0,y:0,
          dependsOn:['ok'],due:'2032-01-31',dueTime:'15:00',repeat:'monthly'}),
        t('booked','Booked work',15,{workDate:'2032-01-29'}),
        t('large','Large task',80,{due:'2032-02-01'})
      ],canvas:{dailyMinutes:60,pack:{cutoff:'2032-01-31 15:00 local time'},boardConfig:{columns,fields:[
        {name:'Sheets',id:'sheets',type:'number'},{name:'Colour',id:'colour',type:'checkbox'}]}}});
      localStorage.setItem('bengkel.protect.project.press','10');
      location.hash='#/p/press';
    });
    await card('print').waitFor();
    await hit('Board settings',board);
    for(const name of ['Request proof in','Set priority to Must in'])await modal.getByRole('combobox',{name,exact:true}).selectOption('review');
    await hit('Save board',modal);await modal.waitFor({state:'hidden'});
    await tap(card('print').locator('.ws-advance'));await cancel();
    await hit('Table',board);
    await on('Column for Print poster').selectOption('built');await cancel();
    await mode('today');
    const waiting=page.locator('.ex-rows').filter({has:page.getByRole('heading',{name:/^Waiting/})});
    await waiting.getByText('Print poster',{exact:false}).first().waitFor();
    assert.equal(await button('Complete Print poster',waiting).count(),1);
    assert.equal(await page.locator('.ex-rows').filter({hasText:'Ready to start'}).getByText('Print poster').count(),0);
    await hit('Complete Print poster',waiting);await cancel();
    await mode('wiki');await tap(on('Complete Print poster',page.locator('.wk-live')));await cancel();
    await mode('canvas');await tap(page.locator('.bki-free [data-idea-id="print"] .bki-advance'));await cancel();
    await mode('graph');
    await on('Find a graph item').fill('Print poster');
    await hit('Open card',page.locator('.co-inspector'));
    await modal.getByRole('combobox',{name:'Stage',exact:true}).selectOption('built');
    await hit('Save',modal);await cancel();await hit('Cancel',modal);
    await mode('board');await hit('Table',board);
    const inline=async(name,value)=>{
      const el=on(name,board);await el.fill(value);await el.blur();
      await el.waitFor();
    };
    await inline('Assignee for Approve drawing','Nia');await wait('ok','assignee','Nia');
    await on('Priority for Approve drawing').selectOption('should');await wait('ok','priority','should');
    await inline('Sheets for Approve drawing','18');
    await page.waitForFunction(()=>BKWorkspace.read('press').cards.find(c=>c.id==='ok').properties?.sheets==='18');
    await on('Colour for Approve drawing').check();
    await page.waitForFunction(()=>BKWorkspace.read('press').cards.find(c=>c.id==='ok').properties?.colour===true);
    await inline('Work date for Approve drawing','2032-01-29');await wait('ok','workDate','2032-01-29');
    await fit('table');
    for(const name of ['Approve drawing','Print poster','Large task'])await tap(on('Select '+name,board));
    await hit('Edit selected',board);
    await modal.getByRole('combobox',{name:'Scheduling'}).selectOption('auto');
    await on('Assignee',modal).fill('Jo');
    await on('Sheets',modal).fill('52');
    await fit('batch fields');await hit('Preview changes',modal);await fit('batch preview');
    assert.match(await modal.innerText(),/50 min available per day/);
    assert.match(await modal.innerText(),/30 min short/);
    assert.match(await modal.innerText(),/2032-01-30/);
    assert.match(await modal.innerText(),/2032-01-31/);
    assert.equal((await task('ok')).assignee,'Nia');
    await hit('Apply changes',modal);await wait('ok','assignee','Jo');
    assert.equal((await task('ok')).workDate,'2032-01-30');
    assert.equal((await task('print')).workDate,'2032-01-31');
    assert.equal((await task('print')).dueTime,'15:00');
    assert.equal((await task('print')).properties.sheets,'52');
    assert.equal((await task('ok')).properties.colour,true);
    assert.equal((await state()).canvas.pack.cutoff,'2032-01-31 15:00 local time');
    if(await page.locator('.ws-undo').isVisible())await tap(page.locator('.ws-undo'));
    else{await hit('More options');await hit('Undo',modal)}
    await wait('ok','assignee','Nia');
    assert.equal((await task('ok')).properties.sheets,'18');
    assert.equal((await task('ok')).workDate,'2032-01-29');
    assert(!(await task('print')).workDate);
    await on('Column for Approve drawing').selectOption('built');
    await hit('Move anyway',guard);
    await wait('ok','status','built');
    await mode('wiki');
    await tap(on('Complete Print poster',page.locator('.wk-live')));
    await hit('Move to Review',guard);
    await wait('print','boardColumn','review');
    const reviewed=await task('print');
    assert.equal(reviewed.status,'running');assert.equal(reviewed.required,true);assert.equal(reviewed.priority,'must');
    assert(!reviewed.nextOccurrence);assert(!reviewed.checkedAt);
    assert.equal(reviewed.events.filter(e=>e.text.startsWith('Rule ·')).length,1);
    await mode('board');await hit('Table',board);
    await inline('Assignee for Print poster','Ali');await wait('print','assignee','Ali');
    assert.equal((await task('print')).events.filter(e=>e.text.startsWith('Rule ·')).length,1);
    await on('Column for Print poster').selectOption('built');await wait('print','status','built');
    assert.equal((await state()).cards.length,5);
    await hit('Columns',board);
    for(const choice of ['Restore next occurrence','Stop series']){
      const id=(await task('print')).nextOccurrence;
      assert.equal((await task(id)).due,'2032-02-29');
      await tap(card(id).locator('.ws-title'));await hit('Remove',modal);
      await modal.waitFor({state:'hidden'});await page.reload();
      await tap(card('print').locator('.ws-title'));await hit(choice,modal);await fit('repeat');
      await hit('Save',modal);await modal.waitFor({state:'hidden'});
      if(choice==='Restore next occurrence')assert.notEqual((await task('print')).nextOccurrence,id);
    }
    await page.reload();
    await card('print').waitFor();
    assert(!(await task('print')).repeat);assert(!(await task('print')).nextOccurrence);
    assert.equal((await state()).cards.length,4);
    assert.deepEqual(errors,[]);
    console.log(browser.browserType().name(),width,'shared transitions, Today, recurrence recovery, rule, inline edits, planning and batch undo passed');
  }catch(e){
    console.error(width,errors,(await page.locator('body').innerText()).slice(-1200));throw e;
  }finally{await page.close()}
}
(async()=>{
  for(const [engine,widths] of [[chromium,[1320,320]],[webkit,[390]]]){
    const browser=await engine.launch({headless:true,executablePath:engine===chromium?process.env.CHROMIUM:undefined});
    try{for(const width of widths)await run(browser,width)}
    finally{await browser.close()}
  }
})().catch(e=>{console.error(e);process.exitCode=1});
