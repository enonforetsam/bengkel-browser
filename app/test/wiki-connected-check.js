#!/usr/bin/env node
'use strict';
// After node site/build.js, run with PLAYWRIGHT=/path/to/playwright. All pages
// and projects are disposable and requests never reach the network.
const {chromium}=require(process.env.PLAYWRIGHT||'playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const root=path.resolve(__dirname,'../dist');
async function check(browser,width){
  const page=await browser.newPage({viewport:{width,height:840},colorScheme:width>600?'dark':'light'});
  page.setDefaultTimeout(7000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/Content Security Policy/.test(m.text()))errors.push(m.text());});
  await page.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.hostname==='wiki.test'&&u.pathname.startsWith('/app/')){
      const file=path.resolve(root,u.pathname.slice(5)||'index.html');
      if(file.startsWith(root+path.sep)&&fs.existsSync(file))return r.fulfill({path:file});
    }
    errors.push(u.href);
    return r.abort();
  });
  const wiki=page.locator('.wk-shell');
  const modal=page.locator('dialog[open]');
  const click=(name,scope=wiki)=>scope.getByRole('button',{name,exact:true}).click();
  const editor=wiki.getByLabel('Page Markdown');
  const get=p=>page.evaluate(p=>BKStore.io.get('kopi-club/'+p),p);
  const fit=async label=>{
    const issues=await page.evaluate(()=>[document.scrollingElement,...document.querySelectorAll('.wk-shell,.wk-paper,.wk-side,.wk-rail,.wk-prose,dialog[open] .ws-body')]
      .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.scrollWidth,el.clientWidth]));
    assert.deepEqual(issues,[],label+' layout at '+width+'px');
  };
  async function openPages(){
    if(!await wiki.locator('.wk-rail').isVisible())await click('Show pages');
  }
  async function addSubpage(title,template){
    await click('New subpage');
    await modal.getByLabel('Page title').fill(title);
    if(template)await modal.getByLabel('Template').selectOption({label:template});
    await click('Create page',modal);
    await editor.waitFor();
  }
  async function command(name,pattern){
    await editor.press('Control+End');
    await editor.press('Enter');
    await editor.pressSequentially('/'+name);
    await editor.press('Enter');
    assert.match(await editor.inputValue(),pattern);
  }
  try{
    await page.goto('https://wiki.test/app/#/board');
    await click('Wiki',page);
    await wiki.waitFor();
    assert.equal(await get('context.md'),undefined,'opening Wiki must not save the sample');
    await fit('Reading');
    await addSubpage('Demo notes','Meeting notes');
    assert.match(await editor.inputValue(),/parent: "context\.md"/);
    assert.match(await editor.inputValue(),/## Agenda/);
    await command('tab',/\| Item \| Owner/);
    await command('cal',/\[!NOTE\] Note/);
    await command('tog',/\[!NOTE\]- Details/);
    await command('live',/\{\{tasks:open\}\}/);
    await editor.press('Control+End');
    await editor.press('Enter');
    await editor.pressSequentially('[[me');
    await wiki.locator('.wk-picker .wk-page').first().waitFor();
    await editor.press('Enter');
    assert.match(await editor.inputValue(),/\[\[menu\]\]/);
    const first=await editor.inputValue();
    await editor.fill(first+'\n## Deliverable\n\nPrint the poster\n\n<img src="https://remote.invalid/tracker">\n![bad](https://remote.invalid/file)\n\n- [ ] Check the ink\n');
    await editor.press('Control+s');
    await wiki.getByText('Saved',{exact:true}).waitFor();
    await fit('Writing');
    await click('Preview');
    assert.equal(await wiki.locator('.wk-prose table').count(),2);
    assert.equal(await wiki.locator('.wk-prose img').count(),0);
    await wiki.locator('.wk-toggle summary').click();
    await wiki.locator('.wk-toggle p').waitFor();
    await wiki.locator('.wk-outline').getByText('Deliverable',{exact:true}).click();
    await wiki.locator('.wk-tick input').check();
    await click('Save page');
    await wiki.getByText('Saved',{exact:true}).waitFor();
    assert.match(await get('demo-notes.md'),/- \[x\] Check the ink/);
    const live=wiki.locator('.wk-live[data-scope=open] .wk-live-task');
    const count=await live.count();
    assert(count>0);
    await live.first().locator('input').click();
    await page.waitForFunction(n=>document.querySelectorAll('.wk-live[data-scope=open] .wk-live-task').length===n-1,count);
    await click('Edit');
    const before=await editor.inputValue();
    await editor.fill(before+'\nSave my draft');
    await click('Link existing task');
    await click('Link task',modal);
    await modal.waitFor({state:'hidden'});
    assert.match(await editor.inputValue(),/Save my draft/,'board redraw kept the draft');
    page.once('dialog',d=>d.dismiss());
    await click('Board',page);
    assert.match(await editor.inputValue(),/Save my draft/);
    await editor.press('Control+End');
    await editor.press('Enter');
    await click('Embed media');
    const image=Buffer.from(await page.evaluate(()=>document.createElement('canvas').toDataURL().split(',')[1]),'base64');
    await modal.locator('input[type=file]').setInputFiles({name:'cover.png',mimeType:'image/png',buffer:image});
    await modal.getByLabel('Caption').fill('Presentation cover');
    await click('Embed',modal);
    await modal.waitFor({state:'hidden'});
    assert.match(await editor.inputValue(),/bengkel-media:/);
    await click('Save page');
    await wiki.getByText('Saved',{exact:true}).waitFor();
    await click('Preview');
    await wiki.getByAltText('Presentation cover').waitFor();
    await addSubpage('Detailed agenda');
    await click('Preview');
    await openPages();
    await wiki.locator('.wk-tree .wk-children .wk-children [data-path="detailed-agenda.md"]').waitFor();
    await wiki.locator('.wk-tree [data-path="demo-notes.md"]').click();
    await wiki.locator('.wk-related').filter({hasText:'Backlinks'}).getByText('Detailed agenda').waitFor();
    await wiki.locator('.wk-prose .wk-wikilink').filter({hasText:'menu'}).first().click();
    await wiki.locator('.wk-related').filter({hasText:'Backlinks'}).getByText('Demo notes').click();
    await fit('Linked pages');
    const other=await page.evaluate(async()=>{
      const {id}=await BKWorkspace.createProject('Field notes');
      await BKStore.io.put(id+'/release.md','# Release\n\n## Checklist\n\nPrivate preparation.');
      await BKStore.io.put(id+'/menu.md','# Away menu');
      await BKStore.io.put('kopi-club/'+id+'/menu.md','# Local menu');
      return id;
    });
    await click('Edit');
    const linked=await editor.inputValue()+'\n[['+other+'/release#Checklist|See release]]\n[['+other+'/menu|Local]]';
    await editor.fill(linked);
    await click('Save page');
    await wiki.getByText('Saved',{exact:true}).waitFor();
    await click('Preview');
    assert.equal(await wiki.locator('.wk-prose .wk-cross').count(),1,'local file wins over a project with the same name');
    assert.equal(await wiki.getByText('Private preparation.').count(),0);
    const outgoing=wiki.locator('.wk-related .wk-cross[data-path="release.md"]');
    await outgoing.click();
    await wiki.locator('.wk-prose').getByText('Private preparation.').waitFor();
    const back=wiki.locator('.wk-related .wk-cross[data-path="demo-notes.md"]');
    await back.click();
    await wiki.locator('.wk-prose .wk-cross').waitFor();
    await click('Edit');
    await editor.fill(linked+'\nAn unpublished edit');
    await click('Preview');
    const dialogs=[];
    const prompt=async d=>{dialogs.push(d.message());if(dialogs.length===2)await d.accept();else await d.dismiss();};
    page.on('dialog',prompt);
    await click('See release');
    await wiki.getByText('An unpublished edit').waitFor();
    await click('See release');
    await wiki.locator('.wk-prose').getByText('Private preparation.').waitFor();
    page.off('dialog',prompt);
    assert.equal(dialogs.length,2,'only one discard prompt per switch');
    await back.click();
    assert.equal(await get('demo-notes.md'),linked);
    await click('Edit');
    await editor.evaluate(el=>{
      const from=el.value.indexOf('Print the poster');
      el.focus();el.setSelectionRange(from,from+'Print the poster'.length);
    });
    await click('Make task');
    await page.waitForFunction(()=>BengkelBrowser.benches().find(p=>p.id==='kopi-club').tasks.some(c=>c.title==='Print the poster'&&
      (c.notePaths?.includes('demo-notes.md')||c.notePath==='demo-notes.md')));
    assert.deepEqual(errors,[]);
    console.log(width,'Wiki OK. Nested pages, blocks, local and cross-project links, media, live tasks and drafts.');
  }catch(e){
    console.error('Errors',errors,await page.locator('body').innerText().then(s=>s.slice(-1200)));
    throw e;
  }finally{await page.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try{for(const width of [1440,390,320])await check(browser,width);}
  finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
