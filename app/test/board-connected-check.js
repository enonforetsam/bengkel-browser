#!/usr/bin/env node
'use strict';
// node app/build.js && node app/test/board-connected-check.js
const {chromium}=require(process.env.PLAYWRIGHT||'playwright');
const path=require('node:path');
const assert=require('node:assert/strict');
const origin='https://board.test/app/';
async function check(browser,width){
  const errors=[];
  const page=await browser.newPage({viewport:{width,height:875}});
  page.setDefaultTimeout(5000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/Content Security Policy/i.test(m.text()))errors.push(m.text())});
  await page.route('**/*',r=>{
    const url=new URL(r.request().url());
    if(url.hostname!=='board.test'||!url.pathname.startsWith('/app/')){errors.push(url.href);return r.abort()}
    return r.fulfill({path:path.join(__dirname,'../dist',url.pathname.slice(5)||'index.html')});
  });
  const board=page.locator('.ws-board'),dialog=page.locator('dialog[open]');
  const btn=(area,name)=>area.getByRole('button',{name,exact:true});
  const hit=name=>btn(board,name).click();
  const button=name=>btn(dialog,name).click();
  const label=name=>['Availability','Repeat','Saved filter','Workflow column','Property type'].includes(name)?
    dialog.getByRole('combobox',{name,exact:true}):dialog.getByLabel(name,{exact:true});
  const state=()=>page.evaluate(()=>BKWorkspace.read('kopi-club'));
  const fit=async label=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&
    [...document.querySelectorAll('dialog[open] .ws-body')].every(n=>n.scrollWidth<=n.clientWidth+2)),label+' width '+width);
  const card='Print the counter menu';
  const close=()=>dialog.waitFor({state:'detached'});
  try{
    await page.goto(origin+'#/board');
    await hit('Board settings');
    await button('Add column');
    await label('Column name').fill('Review');
    await button('Add property');
    await label('Property name').fill('Points');
    await label('Property type').selectOption('number');
    await fit('Settings');
    await button('Save board');await close();
    const data=await state();
    const review=data.canvas.boardConfig.columns.find(c=>c.name==='Review');
    assert.equal(review.status,'running');
    const prop=data.canvas.boardConfig.fields[0].id;
    const id=data.cards.find(c=>c.title===card).id;
    assert.equal(await board.locator('[data-lane]').count(),4);
    if(width>1000){
      const sign='Draw the window sign';
      const task=board.locator('.ws-task').filter({hasText:sign});
      const target=board.locator('[data-column="'+review.id+'"]');
      await task.locator('.ws-title').dragTo(target.locator('h2'));
      await target.locator('.ws-title').filter({hasText:sign}).waitFor();
      assert.equal((await state()).cards.find(t=>t.title===sign).status,'running');
      await page.locator('.ws-undo').click();
      await target.locator('.ws-title').filter({hasText:sign}).waitFor({state:'detached'});
    }
    await hit(card);
    await label('Workflow column').selectOption(review.id);
    await label('Assignee').fill('Aina');
    await label('Due date').fill('2032-01-31');
    await label('Points').fill('3');
    await label('Repeat').selectOption('monthly');
    await label('Blocked reason').fill('Confirm price');
    await dialog.locator('.fn-fields>summary').click();
    await dialog.locator('.fn-deps summary').click();
    await dialog.locator('.fn-deps').getByText('Draw the window sign').click();
    const exception=page.locator('.bd-guard[open]');
    await fit('Card');await button('Save');
    await exception.getByText(/Waiting for Draw/).waitFor();
    await btn(exception,'Move anyway').click();await close();
    const c=(await state()).cards.find(t=>t.id===id);
    assert.equal(c.status,'running');assert.equal(c.boardColumn,review.id);
    assert.equal(c.properties[prop],'3');assert.equal(c.dependsOn.length,1);
    await board.getByLabel('Group tasks by').selectOption('assignee');
    await board.locator('.bd-group').filter({hasText:'Aina'}).first().waitFor();
    await board.getByLabel('Group tasks by').selectOption('tag');
    await board.locator('.bd-group').first().waitFor();
    await hit('Filter');
    await label('Availability').selectOption('blocked');
    await dialog.getByRole('combobox',{name:'Assignee',exact:true}).selectOption('Aina');
    await label('Filter name').fill('Aina waiting');
    await button('Apply filter');await close();
    assert.equal(await board.locator('.ws-task').count(),1);
    assert.match(await board.locator('.ws-task').innerText(),/Waiting for Draw/);
    await board.locator('.ws-advance').click();
    await exception.getByText(/Waiting for Draw/).waitFor();
    await btn(exception,'Cancel').click();await close();
    assert.equal((await state()).cards.find(t=>t.id===id).boardColumn,review.id);
    await page.reload();await hit('Filter');
    await label('Saved filter').selectOption({label:'Aina waiting'});
    await button('Apply filter');await close();
    assert.equal(await board.locator('.ws-task').count(),1);
    await hit('Table');
    await fit('Filtered table');
    assert.equal(await board.locator('tbody tr').count(),1);
    assert.match(await board.locator('tbody').innerText(),/Confirm price/);
    await page.locator('[data-mode=canvas]').click();
    assert.equal(await page.locator('[data-canvas-board] [data-lane]').count(),3);
    assert.equal(await page.locator('[data-canvas-board] .ws-task').count(),5);
    await page.locator('[data-mode=board]').click();
    await hit('Filter');await button('Clear filter');await close();
    await hit('Points');
    assert.equal(await board.locator('tbody tr').count(),5);
    await hit(card);
    await label('Blocked reason').fill('');
    await dialog.locator('.fn-fields>summary').click();
    await dialog.locator('.fn-deps summary').click();
    await dialog.locator('.fn-deps').getByText('Draw the window sign').click();
    await button('Save');await close();
    const lane=board.getByLabel('Column for '+card,{exact:true}).first();
    await lane.selectOption('built');
    await page.waitForFunction(id=>!!BKWorkspace.read('kopi-club').cards.find(t=>t.id===id).nextOccurrence,id);
    const records=(await state()).cards;
    const first=records.find(t=>t.id===id);
    const next=records.find(t=>t.id===first.nextOccurrence);
    assert.equal(next.due,'2032-02-29');assert.equal(next.status,'upcoming');assert(!next.required);
    assert.ok(!next.replyRecords&&!next.checkedAt&&!next.evidence&&!next.dependsOn);
    await lane.selectOption('upcoming');
    await page.waitForFunction(id=>BKWorkspace.read('kopi-club').cards.find(t=>t.id===id).status==='upcoming',id);
    await lane.selectOption('built');
    await btn(exception,'Move anyway').click();
    await page.waitForFunction(id=>BKWorkspace.read('kopi-club').cards.find(t=>t.id===id).status==='built',id);
    assert.equal((await state()).cards.length,records.length);
    await hit('Calendar');
    await board.locator('.bd-date').first().waitFor();
    await fit('Calendar');
    const key=await page.evaluate(()=>BKExtras.dateKey());
    const cell=board.locator('[data-date="'+key+'"]');
    await cell.locator('.bd-day').click();
    await hit('Add task');
    assert.equal(await label('Due date').inputValue(),key);
    await label('Title').fill('Meet supplier');
    await button('Add task');await close();
    await board.locator('.bd-calendar>.bd-row .bd-entry').filter({hasText:'Meet supplier'}).first().waitFor();
    await hit('Next month');await hit('Previous month');
    await hit('Columns');await fit('Columns');
    assert.equal(await board.locator('.ws-task').count(),7);
    await hit('Filter');
    await label('Search tasks').fill('not-a-task');
    await button('Apply filter');await close();
    assert.equal(await board.locator('.ws-task').count(),0);
    assert(await page.evaluate(id=>BKBoard.locate(BKWorkspace.read('kopi-club'),id),id));
    assert.equal(await page.evaluate(()=>document.activeElement.closest('[data-task-id]')?.dataset.taskId),id);
    assert.deepEqual(errors,[]);
    console.log(width+'px board, workflow, filters, properties, blockers, table, recurrence, canvas and calendar passed');
  }catch(e){
    console.error(errors,(await dialog.allInnerTexts()).join(' ').slice(-1200));throw e;
  }finally{await page.close()}
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM});
  try{for(const width of [1280,375])await check(browser,width)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
