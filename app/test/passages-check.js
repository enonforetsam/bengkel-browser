#!/usr/bin/env node
'use strict';
// Run after node app/build.js. All notes, receipts and replies are synthetic.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require(process.env.PLAYWRIGHT||'playwright');
const dist=path.resolve(__dirname,'../dist'),base='https://passages.test/app/';
async function run(browser,width){
  const phone=width<600;
  const page=await browser.newPage({viewport:{width,height:854},isMobile:phone,hasTouch:phone,
    colorScheme:phone?'light':'dark',serviceWorkers:'block',acceptDownloads:true});
  const errors=[];
  page.setDefaultTimeout(9000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.href.startsWith(base)){
      const file=path.resolve(dist,url.pathname.slice(5)||'index.html');
      if(file.startsWith(dist+path.sep)&&fs.existsSync(file))return route.fulfill({path:file});
    }
    errors.push(url.href);return route.abort();
  });
  const wiki=page.locator('.wk-shell'),m=page.locator('dialog[open]').last();
  const el=(name,root=wiki)=>root.getByRole('button',{name,exact:true});
  const press=control=>phone?control.tap():control.click();
  const click=(name,root)=>press(el(name,root));
  const mode=key=>press(page.locator('.ex-tabs [data-mode="'+key+'"]'));
  const sidebar=async()=>{if(!await wiki.locator('.wk-rail').isVisible())await click('Show pages')};
  const visit=async path=>{await sidebar();await press(wiki.locator('.wk-tree [data-path="'+path+'"]'))};
  const editor=wiki.getByLabel('Page Markdown');
  const save=async()=>{await click('Save page');await wiki.locator('.wk-message').filter({hasText:/^Saved/}).waitFor()};
  const read=(id='launch')=>page.evaluate(id=>BKWorkspace.read(id),id);
  const review=async()=>{await mode('board');await press(page.locator('.fn-tools button').first());await m.locator('.fn-intro').waitFor()};
  const fit=async()=>{
    const issues=await page.evaluate(()=>[document.scrollingElement,...document.querySelectorAll('.wk-paper,.wk-rail,.wk-prose,.wk-side,dialog[open] .ws-body')]
      .filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.clientWidth,e.scrollWidth]));
    assert.deepEqual(issues,[]);
  };
  try{
    await page.goto(base);await page.evaluate(()=>BKWorkspace.ready);
    await page.evaluate(async()=>{
      await BKWorkspace.createFromDraft('Remote',{brief:'CrossProjectToken',cards:[],canvas:{}});
      await BKWorkspace.createFromDraft('Launch',{brief:'[[Run Sheet]] · [[Vendor|Vendor alias]] · [[Choices]]',
        cards:[{id:'sheet',title:'Paper sample',status:'idea',notePath:'run-sheet.md'},
          {id:'stock',title:'Stock',status:'idea',notePath:'stock.md'},
          {id:'approve',title:'Approve drawing',status:'built',assignee:'Mina',required:true,evidenceId:'sheet'},
          {id:'order',title:'Send order',status:'built',assignee:'Mina',required:true,evidenceId:'stock'},
          {id:'todo',title:'Book van',status:'upcoming',assignee:'Mina'}],
        canvas:{boardConfig:{filters:[{name:'Dispatch',assignee:'Mina',id:'mine'}]}}});
      for(const [file,body] of Object.entries({'run-sheet':'# Run Sheet\n\n## Press\n\nIndigoFern passed.\n',
          stock:'---\naliases: [Vendor]\n---\n# Stock\n\nEnough stock.\n',one:'# Choices\n\nFirst',two:'# Choices\n\nSecond'}))
        await BKStore.io.put('launch/'+file+'.md',body);
      location.hash='#/p/launch/wiki';
    });
    await wiki.waitFor();
    const prose=wiki.locator('.wk-prose');
    await click('Choices',prose);assert.equal(await m.locator('.ws-body .wk-wikilink').count(),2);
    await click('Close',m);await click('Vendor alias',prose);await prose.getByText('Enough stock.').waitFor();
    await sidebar();
    await wiki.getByLabel('Find a page').fill('IndigoFern');
    await press(wiki.locator('.pg-hit[data-path="run-sheet.md"]'));
    await prose.locator('.pg-match').filter({hasText:'IndigoFern'}).waitFor();
    await click('Edit');
    await editor.evaluate(e=>{const n=e.value.indexOf('IndigoFern');e.focus();e.setSelectionRange(n,n+10)});
    await click('Make task');
    await click('IndigoFern',wiki.locator('.wk-task'));
    await m.getByPlaceholder('What needs doing?').fill('Confirm supplier');
    await click('Save',m);
    await page.waitForFunction(()=>BKWorkspace.read('launch').cards.some(c=>c.title==='Confirm supplier'));
    const created=(await read()).cards.find(c=>c.title==='Confirm supplier');
    assert.equal(created.passage.quote,'IndigoFern');assert.equal(created.passage.heading,'Press');
    assert.equal(created.passage.path,'run-sheet.md');assert(created.canvasPin);
    await editor.evaluate(e=>{const n=e.value.indexOf('IndigoFern');e.focus();e.setSelectionRange(n,n)});
    await click('Mark passage');await save();await click('Preview');
    await visit('context.md');await click('Edit');
    await editor.fill((await editor.inputValue())+'\nUnfinished field notes');
    page.once('dialog',d=>d.accept());await mode('board');await mode('wiki');
    await click('Recover draft');await m.locator('.pg-changes').waitFor();
    await click('Restore to editor',m);assert.match(await editor.inputValue(),/Unfinished field notes/);
    await editor.evaluate(e=>{e.focus();e.setSelectionRange(e.value.length,e.value.length)});
    await click('Reuse passage');await m.getByLabel('Source page').selectOption('run-sheet.md');
    await m.getByLabel('Passage or heading').selectOption({label:'IndigoFern passed.'});
    await click('Insert live passage',m);await click('Board filter');await click('Dispatch',m);
    await save();await click('Preview');
    await wiki.locator('.pg-include').getByText('IndigoFern passed.').waitFor();
    await wiki.getByText('0 blocked · 2 completed · 0 reviewed').waitFor();await fit();
    await press(wiki.locator('.wk-live-task').filter({hasText:'Book van'}).locator('input'));
    await wiki.getByText('0 blocked · 3 completed · 0 reviewed').waitFor();
    await review();
    await m.getByLabel('Reviewed by').fill('Pat');
    for(const id of ['approve','order']){
      const item=m.locator('[data-requirement="'+id+'"]');
      await click('Mark checked',item);await el('Undo review',item).waitFor();
    }
    await m.getByLabel('Receipt or reference (optional)').fill('Example receipt');
    if(!phone){
      // Simulate another tab saving a page while this tab's Final checks
      // dialog is open. The cache still contains the approved text.
      const change=restore=>page.evaluate(async restore=>{
        const path='launch/stock.md',original=BKStore.io.get(path),other='# Changed elsewhere';
        await BKStore.backend.put(path,restore?original:other,new Map([[path,restore?other:original]]));
      },restore);
      await change(false);await click('Mark submitted',m);
      await m.locator('.ws-error').filter({hasText:'changed elsewhere'}).waitFor();
      assert.equal((await read()).canvas.submissions,undefined);
      await change(true);
    }
    await click('Mark submitted',m);await el('Reopen submission',m).waitFor();await click('Close',m);
    await mode('wiki');
    await wiki.getByText('0 blocked · 3 completed · 2 reviewed').waitFor();
    await visit('run-sheet.md');
    if(phone){
      const line=wiki.locator('.wk-block').filter({hasText:'IndigoFern passed.'});
      await press(line.locator('.ws-tool'));
      const editor=wiki.getByLabel('Edit passage');
      await editor.fill((await editor.inputValue()).replace('passed.','FAILED. Do not print.'));
      await click('Apply edit');await save();
    }else{
      await click('Edit');await editor.fill((await editor.inputValue()).replace('passed.','FAILED. Do not print.'));
      await save();await click('Preview');
    }
    await click('History');await m.locator('.pg-changes').filter({hasText:'FAILED'}).waitFor();await fit();await click('Close',m);
    await page.reload();await wiki.waitFor();
    await visit('context.md');
    await wiki.locator('.pg-include').filter({hasText:'FAILED'}).waitFor();
    await wiki.getByText('0 blocked · 3 completed · 1 reviewed').waitFor();
    function verify(data){
      const {cards,canvas}=data,approve=cards.find(c=>c.title==='Approve drawing');
      assert.equal(approve.checkedAt,'');assert(approve.reviewStale);
      assert(cards.find(c=>c.title==='Send order').checkedAt);
      assert.equal(canvas.submittedAt,'');
      const receipt=canvas.submissions[0];
      assert.equal(receipt.receipt,'Example receipt');
      assert.match(receipt.reviewed[0].reviewPages[0].text,/passed/);
      assert.match(receipt.reviewed[0].reviewPages[0].fingerprint,/^[a-f0-9]{64}$/);
    }
    verify(await read());
    await review();await m.getByText('1 of 2 reviewed').waitFor();
    await press(m.locator('[data-requirement=approve] .pg-source summary'));
    await m.locator('.pg-changes').filter({hasText:'FAILED'}).waitFor();
    assert(await el('Mark submitted',m).isDisabled());await fit();
    await click('Show impact',m.locator('[data-requirement=approve] .pg-source'));
    const impact=page.locator('.im-trail');
    await impact.getByText('Approve drawing',{exact:true}).waitFor();
    assert.match(await impact.innerText(),/Review again/);
    assert.doesNotMatch(await impact.innerText(),/Send order/);
    await mode('board');
    const [zip]=await Promise.all([page.waitForEvent('download'),page.evaluate(()=>BKWorkspace.exportProject('launch'))]);
    await page.evaluate(()=>{BKWorkspace.settings('import')});
    await page.locator('input[type=file][accept*=zip]').setInputFiles({name:'backup.zip',mimeType:'application/zip',buffer:fs.readFileSync(await zip.path())});
    await click('Restore as new',page);
    await page.locator('.bk-status').filter({hasText:/Imported .*launch-2/}).waitFor();
    verify(await read('launch-2'));
    await page.evaluate(()=>BKStore.io.del('launch/stock.md'));
    await page.goto(base+'#/p/launch');await page.reload();
    await review();
    await m.getByText('0 of 2 reviewed').waitFor();
    assert(await el('Mark checked',m.locator('[data-requirement=order]')).isDisabled());
    assert.deepEqual(errors,[]);
    console.log(browser.browserType().name(),width,'Wiki passages, aliases, live filters, drafts, revision checks, receipts and restore OK');
  }catch(e){
    console.error(errors,(await page.locator('body').innerText()).slice(-1250));throw e;
  }finally{await page.close()}
}
(async()=>{
  for(const [engine,widths] of [[chromium,[1360,320]],[webkit,[390]]]){
    const browser=await engine.launch({headless:true,...(engine===chromium&&{executablePath:process.env.CHROMIUM})});
    try{for(const width of widths)await run(browser,width)}
    finally{await browser.close()}
  }
})().catch(e=>{console.error(e);process.exitCode=1});
