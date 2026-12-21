'use strict';
// Run on the isolated HTML build or use PICKER_URL to verify a local site build.
const {chromium,webkit}=require(process.env.PLAYWRIGHT||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const base=process.argv[2]||'docs';
const url=process.env.PICKER_URL||pathToFileURL(path.resolve(base,'workshop-architecture.html')).href;
(async()=>{
  const phone=process.env.WK==='1',engine=phone?webkit:chromium;
  const browser=await engine.launch({executablePath:phone?process.env.WEBKIT:process.env.CHROME});
  try{
    const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1366,height:910},
      reducedMotion:'reduce',hasTouch:phone,offline:!process.env.PICKER_URL});
    page.setDefaultTimeout(10000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(!process.env.PICKER_URL&&/^https?:/.test(r.url()))errors.push(r.url())});
    const q=s=>page.locator(s).first(),click=s=>q(s).click();
    const opener='[data-choose-emoji]';
    const tiles='.pc-picker [data-glyph]';
    const find='.pc-picker input';
    const open=()=>click(opener);
    const style=name=>click('[data-emoji-set="'+name+'"]');
    const pick=key=>click('[data-glyph="'+key+'"]');
    const settle=async()=>{
      await q('.pc-picker').waitFor({state:'detached'});
      await page.waitForFunction(()=>!document.querySelector('footer').textContent.includes('Saving'));
    };
    const badge=async style=>{
      const selector='img.pc-glyph[data-ink="'+style+'"]';
      await q(opener+' '+selector).waitFor();
      await q('#cc-persona '+selector).waitFor({state:'attached'});
      assert.equal(await q(opener+' img').getAttribute('src'),await q('#cc-persona img').getAttribute('src'));
    };
    const fits=async()=>{
      assert.deepEqual(await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('dialog[open],.pc-sets,.pc-results,.pc-pack,.pc-picker-foot,.bk-identity')]
          .filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.className||el.nodeName)),[]);
      const box=await q('.pc-picker').boundingBox(),view=page.viewportSize();
      assert.ok(box.x>=-1&&box.y>=-1&&box.x+box.width<=view.width+1&&box.y+box.height<=view.height+1);
    };
    await page.goto(url+'#centre-student');
    await open();await page.evaluate(()=>document.fonts.ready);
    assert.equal(await page.locator('[data-emoji-set]').count(),4);
    for(const [name,count] of [['professional',45],['fun',45],['pixel',45],['plain',81]]){
      await style(name);await fits();
      assert.equal(await page.locator(tiles).count(),count);
      const decoded=await page.locator(tiles+' img').evaluateAll(async imgs=>{
        await Promise.all(imgs.map(i=>i.decode()));
        return new Set(imgs.filter(i=>i.naturalWidth===192).map(i=>i.src)).size;
      });
      assert.equal(decoded,count);
    }
    for(const width of [320,390,444,520,768,1024]){
      await page.setViewportSize({width,height:width===520?320:820});
      await page.waitForFunction(()=>Math.abs(document.querySelector('.pc-picker').getBoundingClientRect().width-(innerWidth<520?innerWidth:444))<2);
      await fits();
    }
    await page.setViewportSize(phone?{width:390,height:844}:{width:1366,height:910});
    await style('fun');await page.fill(find,'does not exist');await click('[data-emoji-clear]');
    await page.fill(find,'airplane');await click('.pc-no-emoji button');
    await pick('plain:airplane');await settle();await badge('plain');
    await page.reload();await badge('plain');
    await open();
    assert.equal(await q(tiles+'[aria-pressed=true]').getAttribute('data-glyph'),'plain:airplane');
    await style('professional');await page.fill(find,'kopi');
    await page.press(find,'Enter');await settle();await badge('professional');
    await open();await style('pixel');await page.fill(find,'graduate');
    await page.press(find,'ArrowDown');await page.keyboard.press('Enter');await settle();await badge('pixel');
    await open();await style('fun');await page.keyboard.press('Escape');await settle();await badge('pixel');
    await open();await page.mouse.click(2,2);await settle();await badge('pixel');

    await click('[data-personalise]');await page.fill('[name=centreName]','Study break');
    await click('.pc-preview-badge');await style('fun');await pick('fun:harimau');
    await q('.pc-preview-badge [data-ink=fun]').waitFor();
    assert.equal(await q('[name=centreName]').inputValue(),'Study break');
    await click('#cc-dialog [data-close]');await badge('pixel');
    await click('[data-personalise]');await click('.pc-label [data-browse-emoji]');
    await style('fun');await pick('fun:harimau');await click('[data-save-centre]');await settle();
    await page.reload();await badge('fun');
    const person=q('#cc-person');
    await person.selectOption('entrepreneur');await q(opener).waitFor();
    assert.equal(await page.locator(opener+' .pc-glyph').count(),0);
    await open();await style('plain');await pick('plain:liftoff');await settle();await badge('plain');
    await person.selectOption('student');await badge('fun');

    const data=async()=>{
      if(!await q('#cc-modules').isVisible())await click('#toggle');
      await click('#cc-modules [data-life-data]');
    };
    const restore=async backup=>{
      await q('#life-file').setInputFiles({name:'copy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
      await click('[data-life-restore]');await settle();
    };
    await data();
    const download=page.waitForEvent('download');await click('[data-life-backup]');
    const backup=JSON.parse(fs.readFileSync(await(await download).path(),'utf8'));
    assert.equal(backup.config.appearance.glyph,'fun:harimau');
    assert.equal(backup.config.appearance.logo,'');
    await restore(backup);await badge('fun');
    await open();await click('[data-emoji-reset]');await settle();await page.reload();
    await q(opener).waitFor();assert.equal(await page.locator(opener+' img').count(),0);
    await data();backup.config.appearance.glyph='fun:harimau"><img src=x>';
    await restore(backup);
    assert.equal(await page.locator(opener+' img').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS',engine.name(),'216 icons, responsive chooser, search, keyboard, cancel, preview, save, restore, reset and isolation');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
