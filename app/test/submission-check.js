#!/usr/bin/env node
'use strict';
// Synthetic documents, no provider calls. Use FFmpeg when available for an actual timed video.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {chromium,webkit}=require(process.env.PLAYWRIGHT||'playwright');
const dist=path.resolve(__dirname,'../dist');
const base='https://handin.test/app/';
const pdf=(size,name='deck.pdf')=>{
  const buffer=Buffer.alloc(size);buffer.write('%PDF-1.4\n');buffer.write('%%EOF',size-5);
  return {name,mimeType:'application/pdf',buffer};
};
const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'bengkel-media-'));
const recording=path.join(tmp,'demo.webm');
const clip=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','color=size=32x32:rate=1:duration=121','-threads','1','-c:v','libvpx','-f','webm',recording]);
const bytes=clip.status===0?fs.readFileSync(recording):Buffer.alloc(0);
if(fs.existsSync(recording))fs.unlinkSync(recording);
fs.rmdirSync(tmp);
if(!bytes.length)console.warn('FFmpeg WebM test unavailable, using PCM only.');
// A generated PCM sample works even in browsers without WebM.
function sound(){
  const n=121*8000,buf=Buffer.alloc(44+n,128);
  buf.write('RIFF');buf.writeUInt32LE(36+n,4);buf.write('WAVEfmt ',8);buf.writeUInt32LE(16,16);
  buf.writeUInt16LE(1,20);buf.writeUInt16LE(1,22);buf.writeUInt32LE(8000,24);
  buf.writeUInt32LE(8000,28);buf.writeUInt16LE(1,32);buf.writeUInt16LE(8,34);
  buf.write('data',36);buf.writeUInt32LE(n,40);
  return {name:'demo.wav',mimeType:'audio/wav',buffer:buf};
}
async function run(browser,width,engine){
  const errors=[];
  async function tab(){
    const p=await browser.newPage({viewport:{width,height:846},acceptDownloads:true,timezoneId:'Asia/Kuala_Lumpur'});
    p.setDefaultTimeout(7500);
    p.on('pageerror',err=>errors.push(err.message));
    await p.route('**/*',route=>{
      const req=route.request(),u=new URL(req.url()),f=path.resolve(dist,u.pathname.slice(5)||'index.html');
      if(u.protocol==='blob:'&&u.origin===new URL(base).origin)return route.continue();
      if(u.origin===new URL(base).origin&&req.method()==='GET'&&f.startsWith(dist+path.sep)&&fs.existsSync(f))return route.fulfill({path:f});
      errors.push(req.method()+' '+req.url());return route.abort();
    });
    await p.goto(base);
    await p.evaluate(()=>BKWorkspace.ready);
    return p;
  }
  const page=await tab(),review=page.locator('.fn-review[open]:not(.sub-check)'),dialog=page.locator('.sub-check[open]');
  const by=(s,name)=>s.getByRole('button',{name,exact:true}), hit=(s,n)=>by(s,n).click();
  const input=(name,scope=dialog)=>scope.getByLabel(name,{exact:true});
  async function shot(name){
    const bad=await page.evaluate(()=>[document.scrollingElement,...document.querySelectorAll('dialog[open] .ws-body')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className));
    assert.deepEqual(bad,[],name+' overflows');
    if(process.argv[2])await page.screenshot({animations:'disabled',path:path.join(process.argv[2],engine+width+name+'.png')});
  }
  const id=await page.evaluate(async()=>{
    const p=await BKWorkspace.createFromDraft('Campus demo',{cards:[
      {id:'source',status:'built',title:'Sources',detail:'Research',assignee:'Afiq'},
      {id:'ref',status:'built',title:'Supporting passage',quote:{sourceId:'source',text:'example',page:2}},
      {id:'deck',status:'built',title:'Pitch deck PDF up to 10 MB',source:'Provide deck.pdf up to 10 MB',required:true,assignee:'Jo',due:'2030-11-13',dueTime:'12:00',dependsOn:['source'],evidenceId:'ref'}
    ],canvas:{links:[{from:'source',to:'deck'}]}});
    location.hash='#/p/'+p.id;return p.id;
  });
  const read=(p=page,key=id)=>p.evaluate(id=>BKWorkspace.read(id),key);
  try{
    await page.locator('.fn-tools button').first().click();
    const check=async(file,expect,change=false)=>{
      await hit(review,change?'Recheck file':'Check a file');
      await input('Final file').setInputFiles(file);
      await input('Exact filename').fill('deck.pdf');
      assert.equal(await input('Maximum MB').inputValue(),'10');
      await hit(dialog,'Run checks');
      await dialog.locator('.sub-result strong').getByText(expect,{exact:true}).waitFor();
      await shot(change?'recheck':'file');
      await hit(dialog,'Save check');await dialog.waitFor({state:'hidden'});
    };
    await check(pdf(11000000),'File does not match');
    assert(await by(review,'Mark checked').isDisabled());
    await check(pdf(9000000,'wrong.pdf'),'File does not match',true);
    await check(pdf(9000000),'File checks passed',true);
    const initial=(await read()).cards.at(-1);
    assert.equal(initial.fileCheck.sha256.length,64);assert(!initial.attachment);
    assert.equal(initial.fileCheck.size,9000000);
    const media=await page.evaluate(async data=>{
      const bytes=Uint8Array.from(atob(data.b64),c=>c.charCodeAt(0));
      const f=await BKFiles.measure(new File([bytes],data.name,{type:data.mimeType}),true);
      return {seconds:f.seconds,status:BKFiles.status({fileCheck:{...f,rules:{seconds:120}}})};
    },{...sound(),buffer:null,b64:sound().buffer.toString('base64')});
    assert.equal(media.seconds,121);
    assert.equal(media.status,'File does not match');
    if(bytes.length&&engine==='chromium'){
      const r=await page.evaluate(async b64=>{
        const f=await BKFiles.measure(new File([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],'unknown.webm',{type:'video/webm'}),true);
        return BKFiles.status({fileCheck:{...f,rules:{seconds:120}}});
      },bytes.toString('base64'));
      assert.equal(r,'File does not match');
    }
    const unknown=await page.evaluate(async()=>{
      const f=await BKFiles.measure(new File(['invalid'],'unknown.bin'),true);
      return BKFiles.status({fileCheck:{...f,rules:{seconds:120}}});
    });
    assert.equal(unknown,'File partly unverified');
    await input('Reviewed by',review).fill('AZ');await hit(review,'Mark checked');
    await review.getByText('1 of 1 reviewed',{exact:true}).waitFor();
    await hit(review,'Prepare submission pack');
    await input('Submission format').selectOption('apu');
    await input('Designated submitter').fill('Jo');
    await input('Selected challenge').fill('Campus transport');
    await input('Summary').fill('too short');
    await input('HTTPS repository').fill('https://example.org/repo');
    await input('Deployed site URL').fill('https://example.org/demo');
    await input('Demo video link').fill('https://example.org/video');
    await input('PDF pitch deck · up to 10 MB').selectOption('deck');
    await shot('pack');
    await hit(dialog,'Save pack');await dialog.waitFor({state:'hidden'});
    assert(await by(review,'Mark submitted').isDisabled());
    await hit(review,'Edit submission pack');
    await input('Summary').fill('This is a working prototype that makes campus trips easier for students.');
    await input('Required acknowledgements').fill('Everyone agrees to submission.');
    await input('Confirm acknowledgements').check();
    await input('Confirm leader and final lock').check();
    assert.match(await input('Copy preview').inputValue(),/deck\.pdf/);
    await hit(dialog,'Save pack');await dialog.waitFor({state:'hidden'});
    await input('Receipt or reference (optional)',review).fill('Ref APU-001');
    await hit(review,'Mark submitted');
    await review.getByText(/Version 1 .*Receipt noted/).first().waitFor();
    await review.locator('.sub-history>summary').click();
    await review.locator('.sub-history details>summary').click();
    await review.getByText('Receipt · Ref APU-001').waitFor();await shot('submitted');
    const [download]=await Promise.all([page.waitForEvent('download'),hit(review,'Download backup')]);
    const zip=fs.readFileSync(await download.path());
    assert(zip.length<100000,'Original file must stay out of the backup.');
    const next=await tab();
    await next.evaluate(()=>{BKWorkspace.settings('import')});
    const picker=next.locator('input[type=file][accept*=zip]');
    const choose=()=>picker.setInputFiles({name:'backup.zip',mimeType:'application/zip',buffer:zip});
    await choose();
    await next.locator('.bk-restore').getByText(/deck\.pdf/).first().waitFor();
    assert.equal(await next.evaluate(()=>BengkelBrowser.benches().length),0);
    await hit(next,'Cancel restore');await choose();await hit(next,'Restore as new');
    const imported=next.locator('dialog .bk-status');
    await imported.filter({hasText:/Imported 1 project/}).waitFor();
    const copy=await read(next);assert.equal(copy.canvas.submissions[0].receipt,'Ref APU-001');
    assert.equal(copy.canvas.pack.deck,copy.cards.at(-1).id);
    assert.equal(copy.cards[1].quote.sourceId,copy.cards[0].id);
    assert.deepEqual(copy.cards.at(-1).dependsOn,[copy.cards[0].id]);
    assert.equal(copy.cards.at(-1).assignee,'Jo');assert.equal(copy.cards.at(-1).checkedBy,'AZ');
    await choose();
    await next.locator('.bk-restore').getByText(/as campus-demo-2/).waitFor();
    assert.equal(await next.evaluate(()=>BengkelBrowser.benches().length),1);
    await hit(next,'Restore as new');
    await imported.filter({hasText:/Imported 1 project.*as campus-demo-2/}).waitFor();
    const second=await read(next,'campus-demo-2');
    assert.notEqual(second.canvas.pack.deck,'deck');
    assert.equal(second.canvas.pack.deck,second.cards.at(-1).id);assert.deepEqual(await read(next),copy);
    await next.close();
    await check(pdf(8000000),'File checks passed',true);
    const changed=await read();assert(!changed.canvas.submittedAt);assert(!changed.cards.at(-1).checkedAt);
    assert.equal(changed.canvas.submissions[0].receipt,'Ref APU-001');assert(!changed.canvas.pack.lock);
    await review.getByText(/Draft pending/).waitFor();
    await page.reload();await page.locator('.fn-tools button').first().click();
    assert.equal((await read()).canvas.submissions[0].reviewed[0].fingerprint,initial.fileCheck.sha256);
    // A changed cutoff must never silently retain a previously confirmed time.
    await review.locator('.pl-notice summary').click();
    await review.locator('.pl-notice select').selectOption('2');
    await review.locator('.pl-notice textarea').fill('The deck is due 14 November 2030 at 5 pm UTC.');
    await hit(review,'Review update');await hit(review,'Replace');
    await review.getByText(/A deadline changed/).waitFor();
    assert.equal((await read()).canvas.pack.outdated,true);
    await hit(review,'Edit submission pack');
    assert.match(await input('Submission cutoff').inputValue(),/2030-11-15 01:00/);
    await hit(dialog,'Save pack');await dialog.waitFor({state:'hidden'});
    assert(!(await read()).canvas.pack.outdated);
    assert.match((await read()).canvas.submissions[0].pack,/2030-11-13/);
    const fixture=await page.evaluate(async()=>{
      const p=await BKWorkspace.createFromDraft('Reopened work',{cards:[
        {id:'build',status:'built',title:'Build',replyHold:'PR reopened'},
        {id:'demo',status:'built',title:'Demo',fileCheck:{stale:true}},
        {id:'needs-build',status:'built',title:'Pitch',required:true,evidence:'other evidence',dependsOn:['build']},
        {id:'needs-demo',status:'built',title:'Summary',required:true,evidenceId:'demo'},
        {id:'choice',status:'built',title:'Choose a format',required:true,evidence:'previous',choices:['PDF','ZIP']},
        {id:'ready',status:'built',title:'Slides',required:true,evidence:'Manual proof',replySummary:'PR 36',checkedAt:'2030-01-01T00:00:00.000Z'}
      ],canvas:{coverage:[{text:'Token',state:'unresolved'}]}});
      const legacy=await BKWorkspace.createFromDraft('Earlier submission',{cards:[],canvas:{submittedAt:'2026-01-01T00:00:00.000Z'}});
      const task={id:'edited',required:true,status:'built',title:'Done',checkedAt:'2026-01-01T00:00:00Z',evidence:'Manual proof',replySummary:'PR 36'};
      const snapshot=BKSubmission.record({cards:[task],canvas:{}},'').submissions[0];
      const strict=BKFiles.status({fileCheck:{name:'report.pdf',size:10000000,magic:'pdf',sha256:'a'.repeat(64),rules:{mb:'10',strict:true}}});
      return {id:p.id,earlier:BKWorkspace.read(legacy.id).canvas.submissions[0].legacy,strict,snapshot};
    });
    assert(fixture.earlier);assert.equal(fixture.snapshot.receipt,'');
    assert.match(fixture.snapshot.reviewed[0].evidence,/Manual proof.*PR 36/);
    assert.equal(fixture.strict,'File does not match');
    await page.goto(base+'#/p/'+fixture.id);await page.reload();
    await page.locator('.fn-tools button').first().click();
    for(const id of ['needs-build','needs-demo','choice']){
      const row=review.locator('[data-requirement="'+id+'"]');
      assert(await by(row,'Mark checked').isDisabled(),id);
    }
    await review.getByText(/Build · PR reopened/).waitFor();
    await review.getByText(/Demo · File needs a new check/).waitFor();
    await review.getByText('PR 36',{exact:true}).waitFor();
    assert(await by(review,'Mark submitted').isDisabled());
    await shot('blocked');
    assert.deepEqual(errors,[]);
    console.log(engine,width,'PASS local measurements, consent, changed file, submission pack, receipt, two restores and draft history');
  }catch(e){
    console.error(errors,(await page.locator('dialog[open]').allInnerTexts()).join('\n').slice(-1500));throw e;
  }finally{await page.close()}
}
(async()=>{
 for(const engine of [chromium,webkit]){
   const b=await engine.launch({headless:true,executablePath:engine===chromium?process.env.CHROMIUM:undefined});
   try{for(const width of engine===chromium?[1440,390]:[390])await run(b,width,engine.name())}
   finally{await b.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1});
