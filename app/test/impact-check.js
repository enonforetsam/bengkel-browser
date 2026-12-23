#!/usr/bin/env node
'use strict';
// Real HTTPS-equivalent loopback, including the generated offline worker.
// No provider calls, user session, or public origin.
const {chromium,webkit}=require(process.env.PLAYWRIGHT||'playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const assert=require('node:assert/strict');
const dist=path.resolve(__dirname,process.env.SITE_BUILD?'../../site/dist/app':'../dist');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.wasm':'application/wasm','.woff2':'font/woff2','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  const f=path.resolve(dist,pathname.slice(5)||'index.html');
  if(!pathname.startsWith('/app/')||!f.startsWith(dist+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});
  fs.createReadStream(f).pipe(res);
});
async function check(browser,width){
  const engine=browser.browserType().name();
  const base='http://127.0.0.1:'+server.address().port+'/app/';
  const context=await browser.newContext({viewport:{width,height:855},hasTouch:width<800,isMobile:width<800,acceptDownloads:true});
  context.setDefaultTimeout(11000);
  let page;
  const errors=[];
  async function load(hash='#/board'){
    page=await context.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(base))errors.push(r.url())});
    await page.goto(base+hash);
    await page.locator(hash==='#/inbox'?'dialog.im-inbox[open]':'.ws-project').waitFor();
  }
  const act=loc=>width<800?loc.tap():loc.click();
  const click=(name,area=page)=>act(area.getByRole('button',{name,exact:true}));
  const tab=mode=>act(page.locator('.ex-tabs [data-mode="'+mode+'"]'));
  const dialog=()=>page.locator('dialog[open]').last();
  const shot=async name=>{
    const info=await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth,
      [...document.querySelectorAll('.im-host:not(:empty),dialog[open] .ws-body,.ws-top,.im-trace,.im-trail')].filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.className)]);
    assert(info[1]<=width+1&&info[2].length===0,name+' overflow '+JSON.stringify(info));
    if(process.argv[2])await page.screenshot({path:path.join(process.argv[2],engine+'-'+width+'-'+name+'.png')});
  };
  const inbox=async()=>{await click('More options');await click('Inbox',dialog());await page.locator('.im-inbox[open]').waitFor()};
  try{
    await load();
    await inbox();
    await dialog().getByLabel('Capture',{exact:true}).fill('Get another print quote');
    await dialog().getByLabel('Source (optional)').fill('Team chat');
    await click('Save to inbox',dialog());
    await dialog().locator('.im-capture').waitFor();
    assert.equal(await page.evaluate(()=>BengkelBrowser.benches().length),0);
    await shot('inbox');
    await click('Enable offline access',dialog());
    await dialog().getByText(/Offline access ready/).waitFor();
    // Home can file an offline capture into a saved project without materialising the sample.
    await page.evaluate(()=>BKWorkspace.createFromDraft('Inbox demo',{cards:[],canvas:{}}));
    await page.close();
    await context.setOffline(true);
    await load('#/inbox');
    await dialog().locator('.im-capture').waitFor();
    await click('File item',dialog());
    await page.locator('.ws-task').filter({hasText:'Get another print quote'}).waitFor();
    await inbox();
    await dialog().getByText(/No items waiting/).waitFor();
    await click('Close',dialog());
    assert.deepEqual(await page.evaluate(()=>BKWorkspace.read('inbox-demo').cards.filter(c=>c.capture).map(c=>c.capture.source)),['Team chat']);
    await context.setOffline(false);
    console.log(engine,width,'offline reopen & file once OK');
    await page.evaluate(async()=>{
      await BKWorkspace.createFromDraft('Press',{cards:[],canvas:{}});
      const cards=[
        {id:'decision',title:'Choose paper',tag:'Decision',status:'idea',notePaths:['run-sheet.md']},
        {id:'print',title:'Print poster',status:'upcoming',assignee:'Amira',due:'2030-07-09'},
        {id:'proof',title:'Check proof',status:'built',required:true,evidenceId:'print',assignee:'Wei'},
        {id:'side',title:'Separate work',status:'built'}];
      await BKWorkspace.createFromDraft('Launch',{brief:'[[Run Sheet]] and [[press/context#Intro|Supplier]] and [[try-again|Typo]]',cards,
        canvas:{links:[{from:'decision',to:'print',kind:'supports'},{from:'print',to:'side'}]}});
      await BKStore.io.put('launch/run-sheet.md','---\naliases: [Delivery sheet]\n---\n# Run Sheet\n\nIndigoFern print stock\n');
      await BKStore.io.put('launch/pitch.md','# Pitch\n\nRead the Run Sheet before printing.');
      location.hash='#/p/launch/wiki';
    });
    const wiki=page.locator('.wk-shell'),side=page.locator('.co-inspector');
    await click('Run Sheet',wiki.locator('.wk-prose'));
    await click('Show impact',wiki);
    const trail=page.locator('.im-trail');
    await trail.getByText('Check proof',{exact:true}).waitFor();
    assert.match(await trail.innerText(),/Amira/);assert.match(await trail.innerText(),/Wei/);
    assert.doesNotMatch(await trail.innerText(),/Separate work/);
    assert.equal(await page.locator('.bk-node.is-outside').count(),0);
    await shot('impact');
    await page.getByLabel('Depth',{exact:true}).selectOption('1');
    assert.equal(await trail.getByText('Check proof').count(),0);
    await page.getByLabel('Explore',{exact:true}).selectOption('path');
    await page.getByLabel('Path to').selectOption('c:["launch","proof"]');
    assert.equal(await trail.locator('li').count(),4);
    await act(trail.getByText('Check proof'));
    await click('Show impact',side);
    await page.getByLabel('Explore',{exact:true}).selectOption('up');
    await trail.getByText('Run Sheet',{exact:true}).waitFor();
    await click('Close impact');
    await page.getByLabel('Nearby depth').selectOption('3');
    await click('Filters');
    await page.getByLabel('Item type').selectOption('note');
    await page.locator('.bk-node[data-id="n:launch/run-sheet.md"]').waitFor();
    assert.equal(await page.locator('.bk-node.is-decision').count(),1,'keep the path through a hidden type');
    await click('Clear filters');
    await click('Filters');
    await page.getByLabel('Graph scope').selectOption('Project');
    await page.getByLabel('Find a graph item').fill('IndigoFern');
    await side.getByRole('heading',{name:'Run Sheet',exact:true}).waitFor();
    await click('Unlinked mentions',side);
    await click('Link mention',dialog());
    await page.waitForFunction(()=>BKStore.io.get('launch/pitch.md').includes('[[run-sheet|Run Sheet]]'));
    await page.getByLabel('Find a graph item').fill('');
    await click('Filters');
    await page.getByLabel('Link issues').selectOption('missing');
    await click('Repair link',side);
    await dialog().getByLabel('Use page').selectOption('run-sheet.md');
    await click('Repair link',dialog());
    await page.waitForFunction(()=>BKStore.io.get('launch/context.md').includes('[[run-sheet|Typo]]'));
    await tab('board');
    const board=page.locator('.ws-board');
    await click('Table',board);await click('Filter',board);
    await dialog().getByLabel('Search tasks').fill('Print poster');
    await click('Apply filter',dialog());
    await click('Print poster',board);
    await act(dialog().locator('.co-fields summary'));
    await click('Show me why',dialog());
    await click('Zoom graph in');
    const before=await page.locator('.bk-map-svg').getAttribute('viewBox');
    await click('Locate on canvas',side);
    await page.locator('.bki-free [data-idea-id="print"]').waitFor();
    await page.locator('.im-preview').waitFor();
    await shot('locate');
    await act(page.locator('.im-back'));
    await side.getByRole('heading',{name:'Print poster',exact:true}).waitFor();
    assert.equal(await page.locator('.bk-map-svg').getAttribute('viewBox'),before);
    await click('View on board',side);
    assert.equal(await board.locator('tr[data-item]').count(),1);
    assert.equal(await page.evaluate(()=>BKWorkspace.read('launch').cards.find(c=>c.id==='print').canvasPin),undefined);
    await click('Print poster',board);
    await act(dialog().locator('.co-fields summary'));
    await click('Show impact',dialog());
    await trail.getByText('Check proof',{exact:true}).waitFor();
    await click('Locate on canvas',side);
    await click('Pin to canvas',page.locator('.im-preview'));
    await page.waitForFunction(()=>BKWorkspace.read('launch').cards.find(c=>c.id==='print').canvasPin);
    await tab('wiki');
    await wiki.locator('.wk-prose').getByText('IndigoFern',{exact:false}).waitFor();
    console.log(engine,width,'impact paths, search, mentions, repair, navigation & preview OK');
    await page.evaluate(()=>BKWorkspace.settings('export'));
    const [zip]=await Promise.all([page.waitForEvent('download'),click('Export all projects (zip)')]);
    await page.locator('input[accept*=zip]').setInputFiles({name:'projects.zip',mimeType:'application/zip',buffer:fs.readFileSync(await zip.path())});
    await page.getByText('press/context → press-2/context').waitFor();
    await click('Restore as new');
    await page.locator('.bk-status').filter({hasText:/Imported .*launch-2/}).waitFor();
    const refs=await page.evaluate(()=>['launch','launch-2'].map(p=>BKStore.io.get(p+'/context.md')));
    assert(refs[0].includes('[[press/context#Intro|Supplier]]')&&refs[1].includes('[[press-2/context#Intro|Supplier]]'));
    await page.close();await load('#/p/launch-2/wiki');
    await click('Supplier',page.locator('.wk-prose'));
    await page.waitForURL(/press-2\/wiki/);
    await act(page.locator('.im-back'));
    await page.waitForURL(/launch-2\/wiki/);
    await inbox();
    await dialog().getByLabel('Capture',{exact:true}).fill('Check the delivery date');
    await dialog().getByLabel('Screenshot (optional)').setInputFiles({name:'capture.png',mimeType:'image/png',buffer:await page.screenshot()});
    await dialog().locator('img.im-thumb:visible').waitFor();
    await click('Save to inbox',dialog());
    await dialog().getByLabel('Create',{exact:true}).selectOption('page');
    await click('File item',dialog());
    await page.locator('.wk-prose img').first().waitFor();
    await inbox();
    await dialog().getByLabel('Capture',{exact:true}).fill('New signage');
    await click('Save to inbox',dialog());
    await dialog().getByLabel('Create',{exact:true}).selectOption('idea');
    await click('File item',dialog());
    await page.locator('.bki-label').filter({hasText:'New signage'}).first().waitFor();
    assert.deepEqual(errors,[]);
    console.log(engine,width,'restored copies, screenshot to Wiki and Canvas capture OK');
  }catch(e){
    console.error(engine,width,errors,page.url(),await page.locator('body').innerText().then(x=>x.slice(-720)).catch(()=>''));throw e;
  }finally{await context.close()}
}
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  try{
    for(const engine of [chromium,webkit]){
      const b=await engine.launch({headless:true,executablePath:engine===chromium?process.env.CHROMIUM:undefined});
      try{for(const width of engine===chromium?[1440,375]:[390])await check(b,width)}finally{await b.close()}
    }
  }finally{server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
