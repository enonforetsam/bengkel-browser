'use strict';
// Exercise sidebar actions without using or changing an existing browser profile.
const {chromium,webkit}=require(process.env.PLAYWRIGHT||'playwright');
const assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const base=process.env.PAGES_URL||pathToFileURL(path.resolve(process.argv[2]||'docs','workshop-architecture.html')).href;

(async()=>{
  const phone=process.env.WK==='1',engine=phone?webkit:chromium;
  const browser=await engine.launch({executablePath:phone?process.env.WEBKIT:process.env.CHROME});
  try{
    const page=await browser.newPage({offline:!process.env.PAGES_URL,hasTouch:phone,reducedMotion:'reduce',
      viewport:phone?{width:390,height:844}:{width:1440,height:930}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(7500);
    const q=s=>page.locator(s).first(),row=id=>q('#cc-modules .pg-row[data-rail-id="'+id+'"]');
    const press=el=>phone?el.tap():el.click();
    const show=async id=>{
      if(!await q('#cc-modules').isVisible())await press(q('#toggle'));
      if(!phone)await row(id).hover();
      else await row(id).scrollIntoViewIfNeeded();
    };
    const snapshot=()=>page.evaluate(()=>{
      const {rows,pages,pageIcons}=document.querySelector('#bk-centre').centre.current;
      return {pages,pageIcons,records:rows.map(r=>r.id)};
    });
    const settle=async()=>{
      await page.waitForFunction(()=>!document.querySelector('footer').textContent.includes('Saving'));
      assert.equal(await q('#life-warning').innerText(),'');
    };
    const create=async(parent,title,note='')=>{
      await show(parent);
      await press(row(parent).locator('[data-rail-add]'));
      assert.equal(await q('.pg-editor [name=parent]').inputValue(),parent);
      await q('.pg-editor [name=title]').fill(title);await q('.pg-editor textarea').fill(note);
      await press(q('.pg-editor [type=submit]'));await settle();
      const id=await q('h1 [data-page-edit]').getAttribute('data-page-edit');
      assert.equal((await snapshot()).pages[id].parent,parent);
      return id;
    };
    const action=async(id,key)=>{
      await show(id);
      await press(row(id).locator('[data-rail-more]'));
      const button=q('[data-rail-action="'+key+'"]');
      await button.waitFor();
      const box=await button.boundingBox(),view=page.viewportSize();
      assert.ok(box.x>=-1&&box.y>=-1&&box.x+box.width<=view.width+1&&box.y+box.height<=view.height+1);
      await press(button);
    };

    await page.goto(base+'#centre-student');await q('.headline').waitFor();
    const parent=await create('assignments','Fieldwork','Interview team');
    await press(q('.pg-identity .pg-icon'));await press(q('[data-glyph="fun:bookworm"]'));await settle();
    const sibling=await create('assignments','Other project');
    const child=await create(parent,'Quotes','First draft');
    await action(child,'rename');
    await q('[data-rail-rename]').fill('Research notes');
    await press(q('.rail-popup [type=submit]'));
    await settle();
    assert.equal(await q('h1 [data-page-edit] span').textContent(),'Research notes');
    assert.equal(await q('#cc-place [aria-current=page]').textContent(),'Research notes');
    const url=page.url(),initial=await snapshot();
    await show(parent);
    const more=row(parent).locator('[data-rail-more]');
    await more.press('Enter');await q('[data-rail-action=rename]').waitFor();
    await page.keyboard.press('Escape');await q('[data-rail-action=rename]').waitFor({state:'hidden'});
    const input=q('[data-rail-rename]');
    await action(parent,'rename');await input.fill('Discard');await input.press('Escape');
    assert.equal((await snapshot()).pages[parent].title,'Fieldwork');
    await action(parent,'rename');await input.fill('Research');await input.press('Enter');await settle();
    assert.equal((await snapshot()).pages[parent].title,'Research');
    assert.equal(page.url(),url,'Renaming a different page should preserve the current page');
    await action(parent,'duplicate');await settle();
    assert.equal(page.url(),url,'Duplicating in the sidebar should preserve the current page');
    const saved=await snapshot();
    const added=Object.keys(saved.pages).filter(k=>!initial.pages[k]);
    assert.equal(added.length,2);
    const copy=added.find(k=>saved.pages[k].parent==='assignments');
    assert.ok(copy&&saved.pages[copy].title.includes('Research'));
    assert.equal(saved.pages[copy].note,'Interview team');
    assert.equal(saved.pageIcons[copy],'fun:bookworm');
    const nested=added.find(k=>saved.pages[k].parent===copy);
    assert.deepEqual(saved.pages[nested],{...initial.pages[child],parent:copy});
    const order=await page.locator('#cc-modules [data-rail-id]').evaluateAll(list=>list.map(el=>el.dataset.railId));
    assert.deepEqual(order.filter(id=>[parent,copy,sibling].includes(id)),[parent,copy,sibling]);
    await page.reload();await q('h1 [data-page-edit]').waitFor();assert.deepEqual(await snapshot(),saved);

    await action(copy,'delete');await press(page.getByRole('button',{name:'Cancel',exact:true}));
    assert.deepEqual(await snapshot(),saved);
    await action(copy,'delete');await press(q('[data-page-delete]'));await settle();
    const after=await snapshot();
    assert.equal(after.pages[copy],undefined);assert.equal(after.pageIcons[copy],undefined);
    assert.equal(after.pages[nested].parent,'assignments');
    assert.deepEqual(after.pages[child],initial.pages[child]);
    assert.deepEqual(after.records,initial.records);
    assert.equal(page.url(),url);
    await action(parent,'move');
    await q('.rail-options').waitFor();
    await page.keyboard.press('Escape');
    assert.deepEqual(errors,[]);
    console.log('PASS',engine.name(),'sidebar add, keyboard menu, rename, subtree duplicate, order, persistence and safe delete');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
