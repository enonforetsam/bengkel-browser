#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT||'playwright');
const root='https://canvas.test/app/';
// Minimal public BKIdeas.mount contract for canvas-only testing, including a
// round trip through structured JSON. No saved projects or network services.
async function setup(page,initial){
  await page.route('**/*',r=>{
    if(r.request().url()!==root)return r.abort();
    return r.fulfill({contentType:'text/html',body:'<!doctype html><html><body><div id="app" class="bk"><header class="ws-top">Project Atlas <button id="clear">Clear selection</button></header><main class="ws-work"><section class="ws-ideas"></section><div class="ws-board"></div></main></div></body></html>'});
  });
  await page.goto(root);
  for(const file of ['../../web/appearance.css','../../web/app.css','workspace.css','ideas.css'])await page.addStyleTag({path:path.join(__dirname,'../src',file)});
  for(const file of ['icons.js','ideas.js'])await page.addScriptTag({path:path.join(__dirname,'../src',file)});
  await page.evaluate(initial=>{
    const card=(id,title,x,y,attrs={})=>({id,title,x,y,status:'idea',...attrs});
    window.model=initial||{cards:[
      card('a','Questions',0,0),
      card('b','Interviews',360,0),
      card('c','Findings',720,0,{status:'upcoming',canvasPin:true,dependsOn:['b'],evidenceId:'a'}),
      card('d','Project page',0,250,{notePath:'context.md'}),
      card('e','Results',390,250,{attachment:{name:'results.md',data:btoa('Interview number one')}}),
      card('f','Other task',740,250,{status:'upcoming'})
    ],canvas:{board:{x:0,y:620},links:[{from:'a',to:'b'},{from:'b',to:'c',kind:'blocks'}]}};
    let selected=[];
    const h=(tag,cls,...nodes)=>{
      const node=document.createElement(tag);
      node.className=cls||'';node.append(...nodes);return node;
    };
    const icon=name=>{
      const n=document.createElementNS('http://www.w3.org/2000/svg','svg');
      n.setAttribute('viewBox','0 0 24 24');n.classList.add('bk-ic');
      for(const [tag,attrs] of BKIcons[name]){
        const g=document.createElementNS(n.namespaceURI,tag);
        for(const [key,val] of Object.entries(attrs))g.setAttribute(key,val);
        n.append(g);
      }
      return n;
    };
    const btn=(label,glyph,fn)=>{
      const b=h('button','ws-btn',label);b.onclick=fn;return b;
    };
    const modal=(title,cls='')=>{
      const body=h('div','ws-body'),footer=h('div','ws-actions');
      const d=h('dialog','ws-modal '+cls,h('h2','',title),body,footer);
      document.body.append(d);
      d.onclose=()=>d.remove();
      return {body,d,footer,show:()=>d.showModal(),close:()=>d.close()};
    };
    const update=()=>canvas.update({...model,selected});
    const commit=async next=>{
      window.model={cards:next.cards,canvas:next.canvas};
      update();
    };
    const patch=(id,props)=>commit({...model,cards:model.cards.map(c=>c.id===id?{...c,...props}:c)});
    const widget={h,button:btn,icon,commit,patch,modal,
      get cards(){return model.cards},get canvas(){return model.canvas},
      field:(text,control)=>h('label','ws-label',text,control),
      tool:btn,input:value=>Object.assign(h('input','ws-input'),{value}),
      submit:(m,text,fn)=>m.footer.append(btn(text,null,fn))};
    const canvas=BKIdeas.mount(document.querySelector('.ws-ideas'),{
      icon,workspace:()=>widget,commit,
      select:ids=>{selected=ids},
      move:(id,status)=>patch(id,{status,canvasPin:true}),
      link:(from,to)=>commit({...model,canvas:{...model.canvas,links:[...model.canvas.links,{from,to,kind:'supports'}]}}),
      noteText:path=>path==='context.md'?'Interview the campus team.':null,
      openNote:path=>{if(path==='context.md')modal('Project page','ws-notes').show()},
      pinNote:()=>{},unlink:()=>{}
    });
    document.querySelector('#clear').onclick=()=>canvas.select([],true);
    canvas.setFree(true);
    update();
  },initial);
}

async function check(browser,width) {
  const phone=width<700;
  const page=await browser.newPage({viewport:{width,height:phone?844:960},hasTouch:phone,
    reducedMotion:'reduce',colorScheme:phone?'light':'dark'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(6000);
  const tap=el=>phone?el.tap():el.click();
  const named=name=>page.getByRole('button',{name,exact:true});
  const tool=name=>tap(page.locator('[data-tool="'+name+'"]'));
  const action=async key=>{
    if(await page.locator('.bki-panel').isHidden())await tool('tools');
    await tap(page.locator('[data-canvas-action="'+key+'"]').first());
  };
  const card=id=>page.locator('[data-idea-id="'+id+'"]');
  const label=id=>card(id).locator('.bki-label');
  const record=()=>page.evaluate(()=>model);
  const saved=(id,key,value)=>page.waitForFunction(([id,key,value])=>model.cards.find(c=>c.id===id)?.[key]===value,[id,key,value]);
  const click=async name=>tap(named(name));
  const fit=async step=>{
    const overflow=await page.evaluate(()=>[document.scrollingElement,...document.querySelectorAll('.bki-panel:not([hidden]),.bki-tools,.bki-camera,.bki-frame-top')]
      .filter(n=>n.clientWidth>0&&n.scrollWidth>n.clientWidth+2).map(n=>n.className));
    assert.deepEqual(overflow,[],step+' overflow '+overflow);
    if(process.env.CANVAS_SHOTS)await page.screenshot({path:path.join(process.env.CANVAS_SHOTS,step+'-'+width+'.jpg'),quality:75});
  };
  try{
    await setup(page);
    await page.locator('.bki-free').waitFor();
    await tool('fit');
    await label('a').waitFor();
    assert.equal(await page.locator('.bki-link').count(),3);
    assert.equal(await page.locator('.bki-link.inferred').count(),1);
    assert.match(await card('d').innerText(),/Interview the campus team/);
    assert.match(await card('e').innerText(),/Interview number one/);
    await tool('overview');
    await page.locator('.bki-map .camera').waitFor({state:'attached'});
    await fit('overview');
    await tool('overview');
    await tool('multi');
    await tap(label('a'));await tap(label('b'));
    await tool('tools');
    await fit('tools');
    await action('focus');
    if(!phone){
      await action('group');
      await page.waitForFunction(()=>!!model.cards[0].canvasGroup);
      await click('Clear selection');
      await label('b').press('ArrowRight');
      await saved('b','x',364);
      assert.equal((await record()).cards[0].x,4);
      await tool('multi');await tap(label('b'));
      await action('lock');
      await saved('b','canvasLocked',true);
      await label('b').press('ArrowLeft');
      assert.equal((await record()).cards[1].x,364);
      await action('lock');
      await saved('a','canvasLocked',false);
      await action('ungroup');
      await saved('a','canvasGroup','');
      await action('row');
      await saved('a','y',0);
      await action('frame');
      await page.getByLabel('Frame name',{exact:true}).fill('Discover');
      await click('Create frame');
      const frame=named('Select frame Discover');
      await frame.waitFor();
      await frame.press('ArrowRight');
      await saved('a','x',8);
      await named('Resize frame Discover').press('ArrowDown');
      await page.waitForFunction(()=>model.canvas.frames[0].h===222);
      await click('Clear selection');
    }else await click('Clear selection');
    await action('vote');
    await tap(label('a'));await saved('a','canvasVotes',1);
    await action('minus');
    await tap(label('a'));await saved('a','canvasVotes',0);
    await tool('select');
    if(!phone){
      const prev=(await record()).cards[1];
      await card('b').hover();await tap(card('b').locator('[data-promote]'));
      await saved('b','status','upcoming');
      await card('b').locator('.bki-advance').waitFor();
      assert.equal((await record()).cards.find(c=>c.id==='b').x,prev.x);
      assert.equal(await page.locator('.bki-link').count(),3);
      await tap(card('b').locator('.bki-advance'));
      await saved('b','status','running');
      assert.equal(await card('b').getAttribute('data-pin'),'running');
      await action('task');await click('Pin Other task');
      await saved('f','canvasPin',true);
      await tool('fit');
      await click('Open page Project page');
      await page.locator('.ws-notes[open]').waitFor();
      await page.keyboard.press('Escape');
    }
    await action('linked');
    await tap(label('a'));
    await page.getByLabel('Task title',{exact:true}).fill('Read transcript');
    await click('Create linked task');
    await page.locator('[data-pin] .bki-label').filter({hasText:'Read transcript'}).waitFor();
    assert.ok((await record()).canvas.links.some(l=>l.kind==='references'&&l.to==='a'));
    await action('mind');
    const topic=page.locator('.bki-label').filter({hasText:'Main idea'});
    await topic.waitFor();
    await fit('mind');
    await action('branch');
    await tap(topic);
    const branch=page.locator('.bki-rename');
    await branch.fill('New audience');await branch.press('Enter');
    await page.locator('.bki-label').filter({hasText:'New audience'}).waitFor();
    await action('story');
    await named('Select frame Opening').waitFor();
    await fit('story');
    await setup(page,await record());
    await page.locator('.bki-free').waitFor();
    await named('Select frame Opening').waitFor({state:'attached'});
    assert.ok((await record()).cards.some(c=>c.title==='New audience'));
    assert.deepEqual(errors,[]);
    console.log(width,'OK · page excerpts, typed relationships, pinned tasks, branches, templates, voting and layout');
  }catch(e){
    console.error(width,errors,await page.locator('body').innerText().catch(()=>''));
    if(process.env.CANVAS_SHOTS)await page.screenshot({path:path.join(process.env.CANVAS_SHOTS,'failed-'+width+'.jpg'),quality:75});
    throw e;
  }finally{await page.close()}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try{for(const width of [1440,390,320])await check(browser,width)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
