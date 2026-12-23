#!/usr/bin/env node
'use strict';
// Run after node app/build.js. All projects, guest replies and images are synthetic.
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {chromium,webkit}=require(process.env.PLAYWRIGHT||'playwright');
const dist=path.resolve(__dirname,'../dist');
const server=http.createServer((req,res)=>{
  const file=path.resolve(dist,new URL(req.url,'http://localhost').pathname.slice(5)||'index.html');
  if(!file.startsWith(dist+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return}
  const mime={html:'text/html',js:'text/javascript',css:'text/css',woff2:'font/woff2',svg:'image/svg+xml',wasm:'application/wasm'};
  res.writeHead(200,{'Content-Type':mime[path.extname(file).slice(1)]||'application/octet-stream'});
  fs.createReadStream(file).pipe(res);
});
async function check(browser,width){
  const engine=browser.browserType().name(),phone=width<760,errors=[];
  const base='http://127.0.0.1:'+server.address().port+'/app/';
  const open=async()=>{
    const p=await browser.newPage({viewport:{width,height:phone?780:920},hasTouch:phone,reducedMotion:'reduce'});
    p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));
    p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(base))errors.push(r.url())});
    return p;
  };
  const host=await open(),guest=await open();
  const tap=el=>phone?el.tap():el.click();
  const click=(name,scope=host)=>tap(scope.getByRole('button',{name,exact:true}));
  const dialog=host.locator('dialog[open]').last();
  const field=(name,scope=dialog)=>scope.getByLabel(name,{exact:true});
  const action=async key=>{
    await tap(host.locator('[data-tool=tools]'));
    await tap(host.locator('[data-canvas-action="'+key+'"]'));
  };
  const read=()=>host.evaluate(()=>BKWorkspace.read('private-client'));
  const shot=async(label,page=host)=>{
    const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('dialog[open] .ws-body,dialog[open] .ws-actions,.fr-guest')].filter(el=>el.scrollWidth>el.clientWidth+1).map(e=>[e.className,e.scrollWidth,e.clientWidth]));
    assert.deepEqual(overflow,[],label+' overflow');
    if(process.argv[2])await page.screenshot({path:path.join(process.argv[2],engine+'-'+width+'-'+label+'.png')});
  };
  const data=()=>host.evaluate(async()=>{
    await BKWorkspace.ready;
    const pic=document.createElement('canvas');pic.width=80;pic.height=50;
    const ctx=pic.getContext('2d');ctx.fillStyle='#bfcebb';ctx.fillRect(0,0,80,50);
    const card=(id,title,x,y,other={})=>({id,title,status:'idea',x,y,detail:'Private text',...other});
    const frame=(id,title,x,w=320)=>({id,title,x,y:0,w,h:480});
    await BKWorkspace.createFromDraft('Private client',{brief:'Secret Wiki passage',
      cards:[card('north','North',20,60),card('south','South',320,60,{status:'upcoming',dependsOn:['north'],canvasPin:true}),
        card('logo','Artwork',330,210,{image:pic.toDataURL()}),card('notes','Notes',18,220,{notePath:'context.md'}),
        card('other','Other frame',800,150),card('internal','Private title',1200,150),
        card('out','Out of scope',800,610),card('topic','Testing',80,710),card('idea','Explore',330,730),
        card('why','Validate',680,750),card('avoid','Avoid',60,980)],
      canvas:{frames:[frame('a','Pitch',0,650),frame('b','Proof',750),frame('c','Conclusion',1140)],
        strokes:[[[30,187],[100,197],[180,199]],[[742,340],[775,300]]],
        links:[{from:'north',to:'south',kind:'blocks'},{from:'north',to:'internal',kind:'references'},
          {from:'topic',to:'idea'},{from:'idea',to:'why'},{from:'topic',to:'avoid'}]}});
    location.hash='#/p/private-client/canvas';
  });
  try{
    await host.goto(base);await data();await host.locator('.bki-free').waitFor();
    await action('frames');await click('Move Pitch later',dialog);
    await host.waitForFunction(()=>BKWorkspace.read('private-client').canvas.frames[0].title==='Proof');
    await shot('order');await click('Close',dialog);
    await host.reload();await host.locator('.bki-free').waitFor();
    assert.deepEqual((await read()).canvas.frames.map(f=>f.title),['Proof','Pitch','Conclusion']);
    await action('frames');await click('Start presentation');
    await dialog.getByRole('heading',{name:'Proof'}).waitFor();
    await click('Next frame',dialog);await dialog.getByRole('heading',{name:'Pitch'}).waitFor();
    assert.equal(await dialog.locator('.bki-note').count(),4);
    assert.equal(await dialog.locator('.bki-link').count(),1);
    assert.equal(await dialog.locator('.fr-sketch path').count(),2);
    assert.match(await dialog.innerText(),/Secret Wiki passage/);assert.match(await dialog.innerText(),/To do/);
    assert.doesNotMatch(await dialog.innerText(),/Private title|Other frame/);
    await click('Zoom frame',dialog);
    assert(await dialog.locator('.ws-body').evaluate(el=>el.scrollWidth>el.clientWidth||el.scrollHeight>el.clientHeight));
    await click('Zoom frame',dialog);
    await click('Rehearse',dialog);await shot('present');
    await click('Cards',dialog);await click('South',dialog);await click('Open North',dialog);
    const clock=host.locator('.fr-present output');
    const left=await clock.innerText();await host.waitForTimeout(1050);assert.equal(await clock.innerText(),left);
    await click('Back to frame',dialog);await dialog.getByRole('heading',{name:'Pitch'}).waitFor();
    await host.waitForFunction(left=>document.querySelector('.fr-present output').textContent!==left,left);
    await click('Next frame',dialog);await dialog.getByRole('heading',{name:'Conclusion'}).waitFor();await click('End',dialog);
    await action('guest');await field('Frame to review').selectOption({label:'Pitch'});
    await tap(field('Notes'));await tap(field('Include thumbnail of Artwork'));
    await click('Preview invitation',dialog);await shot('preview');await click('Create invitation',dialog);
    const link=await dialog.locator('textarea[readonly]').inputValue();
    const payload=JSON.parse(Buffer.from(link.split('#/frame/1.')[1],'base64url').toString());
    assert.deepEqual(payload.cards.map(c=>c.title),['North','South','Artwork']);
    assert.match(payload.cards[2].image,/^data:image\/jpeg/);
    assert.doesNotMatch(JSON.stringify(payload),/Private title|Secret Wiki|Other frame|Notes|private-client|Out of scope|Private text|image\/png/);
    assert.deepEqual(payload.links,[{from:0,to:1}]);
    await guest.goto(link);await guest.locator('.fr-guest .fr-entry').first().waitFor();await shot('guest',guest);
    await click('Preview reply',guest);await guest.getByText('Vote for one card.').waitFor();
    await tap(field('Vote for South',guest));await field('Comment on North',guest).fill('Smaller logo [[drop]]');
    await field('Comment on South',guest).fill('Clearer headline');await click('Preview reply',guest);
    const reply=await guest.locator('textarea[readonly]').inputValue();
    await host.reload();await host.locator('.bki-free').waitFor();await action('guest');
    await field('Reply code').fill('BFR1.bad-data');await click('Review reply',dialog);
    await dialog.getByText(/damaged code/).waitFor();
    await field('Reply code').fill(reply);await click('Review reply',dialog);
    await field('Decision rationale').fill('The headline is clear on phones');
    await field('Follow-up task').fill('Prepare artwork');await field('Owner').fill('Sam');
    await field('Due date').fill('2030-12-15');await click('Accept decision',dialog);
    await dialog.getByText('Decision saved').waitFor();
    const after=await read(),task=after.cards.find(c=>c.title==='Prepare artwork');
    assert(task?.canvasPin);assert.equal(task.assignee,'Sam');assert.equal(task.due,'2030-12-15');
    assert(!after.canvas.frameReview);assert(after.canvas.links.some(l=>l.from===task.id&&l.to==='south'));
    const note=await host.evaluate(path=>BengkelBrowser.store.io.get('private-client/'+path),task.notePaths[0]);
    for(const t of ['Chosen · South','The headline is clear on phones','Smaller logo','Clearer headline','Prepare artwork','Sam','{{tasks:linked}}'])assert(note.includes(t));
    assert(!note.includes('[[drop]]'));
    await click('Open decision',dialog);
    await host.locator('.wk-shell').getByText('Prepare artwork',{exact:true}).first().waitFor();
    await tap(host.locator('[data-mode=graph].ws-btn'));await host.locator('.co-graph').waitFor();
    await host.locator('[data-id="n:private-client/'+task.notePaths[0]+'"]').waitFor();
    await tap(host.locator('[data-mode=board].ws-btn'));await host.locator('[data-task-id="'+task.id+'"]').waitFor();
    await tap(host.locator('[data-mode=canvas].ws-btn'));await host.locator('[data-idea-id="'+task.id+'"]').waitFor();
    await action('guest');assert.equal(await field('Reply code').count(),0);await click('Close',dialog);
    await action('layout');await host.locator('[data-idea-id="topic"] .bki-label').press('Enter');
    await host.waitForFunction(()=>BKWorkspace.read('private-client').cards.find(c=>c.id==='idea').x!==330);
    await action('fold');await host.locator('[data-idea-id="topic"] .bki-label').press('Enter');
    await host.locator('[data-idea-id="why"]').waitFor({state:'detached'});
    assert((await read()).cards.some(c=>c.id==='why'));
    await click('Show branches of Testing');await host.locator('[data-idea-id="why"]').waitFor();
    await shot('tree');
    if(!phone){
      await click('Present cards',host.locator('.ex-tabs'));
      await click('Present frames',dialog);await click('Guest review',dialog);
      await field('Frame to review').selectOption({label:'Pitch'});
      await click('Preview invitation',dialog);await click('Create invitation',dialog);
      await field('Reply code').fill(reply);await click('Review reply',dialog);
      await dialog.getByText(/does not match/).waitFor();
      const fresh=await dialog.locator('textarea[readonly]').inputValue();
      await guest.goto(fresh);await guest.reload();
      await tap(field('Vote for North',guest));await click('Preview reply',guest);
      const stale=await guest.locator('textarea[readonly]').inputValue();
      await click('Close',dialog);
      await host.evaluate(async()=>{
        const old=BKWorkspace.read('private-client');
        await BKWorkspace.save('private-client',{...old,cards:old.cards.map(c=>c.id==='north'?{...c,title:'Renamed'}:c)},old.cards);
      });
      await host.reload();await host.locator('.bki-free').waitFor();
      await action('guest');await field('Reply code').fill(stale);await click('Review reply',dialog);
      await dialog.getByText(/frame changed/).waitFor();
      assert.equal((await read()).cards.filter(c=>c.tag==='Decision').length,1);
    }
    assert.deepEqual(errors,[]);
    console.log(engine,width,'PASS frame order, diagrams, timer resume, guest privacy, replies, Wiki + Board + Graph + Canvas, tree layout and fold');
  }catch(e){
    console.error(errors,(await host.locator('body').innerText().catch(()=>'')).slice(-900),(await guest.locator('body').innerText().catch(()=>'')).slice(-450));
    await shot('failure').catch(()=>{});throw e;
  }finally{await host.close();await guest.close()}
}
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  try{
    for(const engine of [chromium,webkit]){
      const b=await engine.launch({headless:true,executablePath:engine===chromium?process.env.CHROMIUM:undefined});
      try{for(const w of engine===chromium?[1440,320]:[390])await check(b,w)}finally{await b.close()}
    }
  }finally{server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
