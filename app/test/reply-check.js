#!/usr/bin/env node
'use strict';
// Two browser profiles. The host page is closed while the guest prepares a reply.
const {chromium}=require(process.env.PLAYWRIGHT || 'playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const origin='https://workspace.test/app/';
const errors=[];
async function tab(context) {
  const p=await context.newPage();
  p.setDefaultTimeout(4500);
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{
    const {hostname,pathname}=new URL(r.request().url());
    if(hostname!=='workspace.test'||!pathname.startsWith('/app/')) {errors.push(r.request().url());return r.abort();}
    return r.fulfill({path:path.join(__dirname,'../dist',pathname.slice(5)||'index.html')});
  });
  return p;
}
async function check(browser) {
  const host=await browser.newContext({timezoneId:'UTC',viewport:{width:375,height:790}});
  const guest=await browser.newContext({viewport:{width:360,height:760}});
  let p=await tab(host);
  const dialog=()=>p.locator('dialog[open]');
  const button=(where,name)=>where.getByRole('button',{name,exact:true});
  const click=async name=>button(dialog(),name).click();
  const text=name=>dialog().getByRole('textbox',{name,exact:true});
  const read=()=>p.evaluate(()=>BKWorkspace.read('kopi-club').cards[0]);
  const open=async()=>{
    await button(p,'Share').click();
    await click('Task replies');
  };
  const request=async(kind,shareDate=false)=>{
    await open();
    await click('Prepare request');
    await dialog().getByLabel('Type of work').selectOption(kind);
    await text('Request for teammate or agent').fill('Review this. password=example1234');
    await dialog().getByLabel('Try mobile').check();
    if(shareDate)await dialog().getByLabel(/Include cutoff/).check();
    await click('Preview request');
    await click('Create request');
    const message=await text('Copy message').inputValue();
    await dialog().getByText('Agent brief with result template').click();
    const json=await text('Copy agent brief').inputValue();
    const url=message.split('\n').pop();
    const q=JSON.parse(Buffer.from(url.split('#/request/1.')[1],'base64url').toString());
    assert.deepEqual(q.criteria,['Try mobile']);
    assert.doesNotMatch(JSON.stringify(q)+json,/example1234|Private|private\.invalid|Make a stamp|kopi-club/);
    if(shareDate)assert.equal(q.due,'2029-07-11 15:30 Asia/Kuala_Lumpur');
    else assert.doesNotMatch(JSON.stringify(q)+json,/2029-07-11|Asia\/Kuala_Lumpur/);
    await click('Close');
    return {url,template:JSON.parse(json.split('\n').pop())};
  };
  const receive=async raw=>{
    await p.locator('[data-studio=handoff]').click();
    await click('Paste a reply');
    await text('Reply code or agent result').fill(typeof raw==='string'?raw:JSON.stringify(raw));
    await click('Review reply');
  };
  const apply=async raw=>{
    await receive(raw);
    await click('Apply reply');
    await dialog().waitFor({state:'detached'});
  };
  const rejected=async(raw,why)=>{
    await receive(raw);
    const err=dialog().locator('.ws-error');
    await err.waitFor({state:'visible'});
    assert.match(await err.textContent(),why);
    assert.equal(await button(dialog(),'Apply reply').count(),0);
    await click('Close');
  };
  try{
    await p.goto(origin+'#/board');
    await p.locator('[data-studio=handoff]').waitFor();
    await p.evaluate(async()=>{
      const s=await BKWorkspace.previewSample();
      Object.assign(s.cards[0],{detail:'Private notes',assignee:'Private owner',due:'2029-07-11',url:'https://private.invalid',
        // This fresh task has no review fields and an unfinished prerequisite.
        dependsOn:[s.cards[3].id],dueTime:'15:30',cutoff:{localZone:'Asia/Kuala_Lumpur'},
        checklist:[{text:'Try mobile',done:false},{text:'Private item',done:false}]});
      await BKWorkspace.sample(s);
    });
    await p.reload();
    await p.locator('[data-studio=handoff]').waitFor();
    assert.equal((await read()).checkedAt,undefined);
    const {url,template}=await request('build');
    await p.close();
    const g=await tab(guest);
    await g.goto(url);
    await g.getByLabel('Build or pull request').fill('PR 35');
    await g.getByLabel('Tests run and results').fill('Phone layout passed');
    await g.getByLabel('Demo link').fill('https://example.org/demo');
    await button(g,'Preview reply').click();
    const reply=await g.getByLabel('Copy reply code').inputValue();
    assert.ok(await g.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && !BengkelBrowser.benches().length));
    await g.close();
    p=await tab(host);
    await p.goto(origin+'#/board');
    await receive(reply);
    await button(dialog(),'Apply reply').waitFor();
    assert.match(await dialog().innerText(),/Unverified sender/);
    assert.equal((await read()).replyRecords,undefined);
    await click('Discard');
    await apply(reply);
    const c=await read();
    assert.equal(c.replyRef,template.task);
    assert.equal(c.replyRecords.length,1);
    assert.equal(c.replyRecords[0].result.build,'PR 35');
    assert.equal(c.replyRecords[0].result.tests,'Phone layout passed');
    assert.equal(c.checklist[0].done,false);
    assert.ok(!c.checkedAt);
    await rejected(reply,/already applied/i);
    await open();
    await click('PR reopened');
    await text('Review note').fill('Rollback');
    await click('Reopen review');
    await button(dialog(),'Resolve after rechecking').waitFor();
    assert.match((await read()).replyHold,/PR reopened/);
    await click('Resolve after rechecking');
    await text('Review note').fill('Rechecked PR 35');
    await click('Resolve and recheck');
    await button(dialog(),'PR reopened').waitFor();
    assert.equal((await read()).replyHold,'');
    await click('Close');

    assert.match(c.evidence,/PR 35/);
    const v2=(await request('build',true)).template;
    await apply({...v2,build:'PR 36',tests:'Retested on mobile'});
    const updated=await read();
    assert.match(updated.evidence,/PR 36/);
    assert.doesNotMatch(updated.evidence,/PR 35/);
    assert.equal(updated.evidence,updated.replySummary);
    assert.equal(updated.replyRecords[0].result.build,'PR 35');
    await p.evaluate(async()=>{
      const data=BKWorkspace.read('kopi-club');
      data.cards[0].evidence='Independent review by Jo';
      await BKWorkspace.save('kopi-club',data);
    });
    await p.reload();
    const interview=(await request('interview')).template;
    assert.equal(interview.task,c.replyRef);
    await apply({...interview,count:'3',decision:'Change size',quote:'Too small',followUp:'Try again'});
    const manual=await read();
    assert.equal(manual.evidence,'Independent review by Jo');
    assert.match(manual.replySummary,/Too small/);
    await open();
    await click('Finding contradicted');
    await text('Review note').fill('New evidence');
    await click('Reopen review');
    await button(dialog(),'Resolve after rechecking').waitFor();
    assert.match((await read()).replyHold,/Finding contradicted/);
    await click('Close');
    const usability=(await request('usability')).template;
    await apply({...usability,count:'5',decision:'Keep size',observation:'Everyone finished',followUp:'Publish summary'});
    assert.deepEqual((await read()).replyRecords.slice(-2).map(r=>[r.request.kind,r.result.count]),[['interview','3'],['usability','5']]);
    const accepted=(await request('task')).template;
    await rejected({...accepted,link:'javascript:alert(1)'},/HTTPS/);
    await p.evaluate(async()=>{
      const data=BKWorkspace.read('kopi-club');
      Object.assign(data.cards[0],{canvasPin:true,canvasVotes:2,canvasGroup:'team',canvasLocked:true,x:320});
      await BKWorkspace.save('kopi-club',data);
    });
    await p.reload();
    await apply({...accepted,answer:'accept',note:'Will do'});
    const declined=(await request('task')).template;
    await apply({...declined,answer:'decline',note:'Too busy'});
    assert.match((await read()).replyHold,/declined/);
    const stale=(await request('task')).template;
    await p.evaluate(async()=>{
      const data=BKWorkspace.read('kopi-club');
      data.cards[0].title+=' (changed)';
      await BKWorkspace.save('kopi-club',data);
    });
    await p.reload();
    await rejected({...stale,answer:'accept'},/Task changed/);
    await rejected('BK1.??',/damaged/);
    assert.deepEqual(errors,[]);
    console.log('Account-free requests, private fields, result types, revision and replay checks passed.');
  }catch(e){
    console.error(await dialog().allInnerTexts(),errors);throw e;
  }finally{await host.close();await guest.close();}
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM});
  try{await check(browser);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
