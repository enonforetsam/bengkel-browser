'use strict';
// Use disposable browser profiles and exercise the same v3 backups as the Mac workshop.
const {chromium,webkit}=require(process.env.PLAYWRIGHT||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const base=process.env.PAGES_URL||pathToFileURL(path.resolve(process.argv[2]||'docs','workshop-architecture.html')).href;

(async()=>{
  const phone=process.env.WK==='1',engine=phone?webkit:chromium;
  const browser=await engine.launch({executablePath:phone?process.env.WEBKIT:process.env.CHROME});
  try{
    const page=await browser.newPage({offline:!process.env.PAGES_URL,hasTouch:phone,reducedMotion:'reduce',
      viewport:phone?{width:390,height:844}:{width:1440,height:930}});
    const errors=[];
    page.setDefaultTimeout(6500);
    page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
    const q=s=>page.locator(s).first(),click=s=>q(s).click(),rail='#cc-modules ';
    const openRail=async()=>{if(!await q(rail).isVisible())await click('#toggle')};
    const nav=async s=>{await openRail();await click(rail+s)};
    const wait=()=>page.waitForFunction(()=>!document.querySelector('footer').textContent.includes('Saving'));
    const snapshot=()=>page.evaluate(()=>{
      const {pages,pageIcons,panels,layout,rows}=document.querySelector('#bk-centre').centre.current;
      return {pages,pageIcons,panels,layout,rows:rows.length};
    });
    const set=async name=>{await click('[data-emoji-set="'+name+'"]');await click('[data-glyph="'+name+':liftoff"]');await wait()};
    const fits=async()=>{
      assert.deepEqual(await page.evaluate(()=>[document.documentElement,...document.querySelectorAll(
        '#cc-body,.pg-row,.pg-editor,.pg-records,.pg-links,.pg-note,.pk-strip,dialog[open],.handles')]
        .filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>(n.id||n.className||n.nodeName)+' '+n.scrollWidth+'/'+n.clientWidth)),[]);
    };
    const make=async(title,note='')=>{
      await click('.headline [data-page-new],.pk-manage [data-page-new]');
      await q('.pg-editor [name=title]').fill(title);
      await q('.pg-editor textarea').fill(note);await fits();
      await click('.pg-editor [type=submit]');await wait();
      assert.equal(await q('h1 [data-page-edit]').innerText(),title);
      return q('h1 [data-page-edit]').getAttribute('data-page-edit');
    };
    const add=async key=>{await click('[data-library]');await click('[data-pick="'+key+'"]');await click('[data-commit]');await wait()};
    const pick='[data-page-icon=assignments]';
    await page.goto(base+'#centre-student');
    await q('[data-choose-emoji]').waitFor();
    const initial=await snapshot();
    await nav(pick);await set('pixel');
    assert.equal(await q(rail+pick+' img').getAttribute('data-ink'),'pixel');
    await q('[data-choose-emoji]').waitFor({state:'attached'});
    await nav('[data-module="0"]');
    assert.equal(await q('.pg-identity img').getAttribute('data-ink'),'pixel');
    await q('.pg-records .cc-list').waitFor();
    await add('due');
    await click('[data-custom]');
    await q('[data-width=due]').selectOption('3');
    await click('[data-cancel]');
    assert.equal(await q('[data-widget=due]').getAttribute('data-span'),'2');
    await click('[data-custom]');
    if(phone)await q('[data-width=due]').selectOption('4');
    else{
      const box=await q('[data-widget=due] .wl-resize[data-edge=right]').boundingBox();
      const x=box.x+box.width/2,y=box.y+box.height/2;
      await page.mouse.move(x,y);await page.mouse.down();
      await page.mouse.move(x+(await q('.wl-tiles').boundingBox()).width/3,y,{steps:8});await page.mouse.up();
    }
    await click('[data-done]');await wait();
    assert.equal((await snapshot()).pages.assignments.layout.spans.due,4);
    await page.reload();await q('.pg-records').waitFor();
    assert.equal(await q('[data-widget=due]').getAttribute('data-span'),'4');
    await click('[data-widget=due] h3 button');
    assert.ok(await q('.pg-records').evaluate(n=>n===document.activeElement));
    await add('reading');
    await click('[data-widget=reading] [data-item]');
    await q('#cc-edit [name=note]').fill('Updated from the widget');
    await click('#cc-edit [data-apply]');await wait();
    assert.equal(await q('.pg-identity .pg-icon').getAttribute('data-page-icon'),'assignments');
    const parent=await make('Coursework','Work in pairs <3');
    const child=await make('Research & quotes');
    await click('.pg-identity .pg-icon');await set('professional');
    await add('due');await add('reading');await click('[data-custom]');
    await click('[data-earlier=reading]');
    await q('[data-width=reading]').selectOption('6');
    await click('[data-settings=due]');await q('[name=label]').fill('Check sources');await click('[data-setwidget=due]');
    await q('[data-background]').selectOption('lake');await click('[data-done]');await wait();
    const saved=await snapshot();
    assert.deepEqual(saved.panels,initial.panels);assert.deepEqual(saved.layout,initial.layout);
    assert.equal(saved.pages[child].settings.due.title,'Check sources');
    assert.equal(saved.pages.assignments.settings.due,undefined);
    assert.equal(saved.pages[child].layout.spans.reading,6);
    assert.equal(saved.pages[parent].parent,'assignments');
    await page.reload();await q('.pg-identity [data-ink=professional]').waitFor();
    assert.deepEqual(await snapshot(),saved);
    assert.equal(await q('.headline').getAttribute('data-scene'),'lake');
    await click('[data-wh-focus=due]');await click('[data-wh-back]');
    await page.goBack();await q('.pg-note').waitFor();
    assert.equal(await q('.pg-note').textContent(),'Work in pairs <3');
    await page.goForward();await q('[data-widget=reading]').waitFor();
    for(const width of [320,390,768,1024,1366]){
      await page.setViewportSize({width,height:850});await fits();
    }
    if(phone)await page.setViewportSize({width:390,height:844});
    await nav('[data-page-fold=assignments]');
    assert.equal(await page.locator(rail+'[data-page-open="'+child+'"]').count(),0);
    await nav('[data-page-fold=assignments]');
    await nav('[data-page-open="'+parent+'"]');
    await click('.pg-links [data-page-open]');await click('h1 [data-page-edit]');
    assert.equal(await q('.pg-editor select').inputValue(),parent);
    assert.equal(await page.locator('.pg-editor option[value="'+child+'"]').count(),0);
    await q('.pg-editor [name=title]').fill('References');await click('.pg-editor [type=submit]');await wait();
    await nav('[data-life-data]');
    const download=page.waitForEvent('download');await click('[data-life-backup]');
    const backup=JSON.parse(fs.readFileSync(await(await download).path(),'utf8'));
    const upload=cfg=>q('#life-file').setInputFiles({name:'pages.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(cfg))});
    const cycle=structuredClone(backup);
    cycle.config.pages[parent].parent=child;
    await upload(cycle);
    await page.waitForFunction(()=>document.getElementById('life-error').textContent.length>0);
    assert.equal(await page.locator('[data-life-restore]').count(),0);
    backup.config.pageIcons.sources='fun:liftoff"><img src=x>';
    await upload(backup);await click('[data-life-restore]');await wait();
    const restored=await snapshot();
    assert.equal(restored.pages[child].title,'References');
    assert.deepEqual(restored.pageIcons,saved.pageIcons);
    await nav('[data-page-open="'+parent+'"]');
    await click('h1 [data-page-edit]');await click('[data-page-remove]');await click('[data-page-delete]');await wait();
    const after=await snapshot();
    assert.equal(after.pages[parent],undefined);assert.equal(after.pages[child].parent,'assignments');
    assert.equal(after.rows,initial.rows);
    await nav(pick);await click('[data-emoji-reset]');await wait();
    assert.equal((await snapshot()).pageIcons.assignments,undefined);
    await q('#cc-person').selectOption('student');await q('[data-choose-emoji]').waitFor();
    assert.equal((await snapshot()).pages[parent].title,'Coursework');
    assert.equal((await snapshot()).pageIcons.assignments,'pixel:liftoff');
    await q('#cc-person').selectOption('entrepreneur');await q('[data-choose-emoji]').waitFor();
    assert.deepEqual((await snapshot()).pages,{});
    const top=await make('Launch');
    assert.equal((await snapshot()).pages[top].parent,'');
    await nav('[data-desk]');await q('.pg-links [data-page-open="'+top+'"]').waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS',engine.name(),'sidebar icons, nested pages, gestures, history, isolation, backups, invalid hierarchy and safe delete');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
