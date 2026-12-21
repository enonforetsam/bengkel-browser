'use strict';
// Chromium's touch API exercises native touch capture, drag cancellation and taps in a disposable profile.
const {chromium}=require(process.env.PLAYWRIGHT||'playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const url=(process.env.PAGES_URL||pathToFileURL(require('node:path').resolve(process.argv[2]||'docs','workshop-architecture.html')).href)+'#centre-student';
(async()=>{
const b=await chromium.launch({executablePath:process.env.CHROME});
try{
const page=await b.newPage({hasTouch:true,viewport:{width:390,height:844},reducedMotion:'reduce',offline:!process.env.PAGES_URL});
page.setDefaultTimeout(6000);
const issues=[];page.on('pageerror',e=>issues.push(e.message));
const q=s=>page.locator(s).first(),c=s=>q(s).tap();
const rail='#cc-modules ',show=async()=>{if(!await q(rail).isVisible())await c('#toggle')};
const grip=id=>rail+'[data-rail-grip="'+id+'"]',row=id=>rail+'[data-rail-id="'+id+'"]';
const ready=()=>page.waitForFunction(()=>!document.querySelector('footer').textContent.includes('Saving'));
const protocol=await page.context().newCDPSession(page);
const touch=(type,x,y)=>protocol.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x,y,radiusX:3,radiusY:3}]});
const coords=async s=>{const r=await q(s).boundingBox();return [Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)]};
const drag=async(a,d,cancel=false)=>{
 await q(grip(a)).evaluate(el=>el.scrollIntoView({block:'center'}));
 const [x,y]=await coords(grip(a)),[xx,yy]=await coords(row(d));
 await touch('touchStart',x,y);
 for(let i=1;i<=8;i++)await touch('touchMove',x+(xx-x)*i/8,y+(yy-y)*i/8);
 await q('.rail-preview').waitFor();await touch(cancel?'touchCancel':'touchEnd');
 await ready();await q('.rail-preview').waitFor({state:'detached'});
};
const make=async name=>{
 await show();await c(rail+'[data-page-new]');
 await q('.pg-editor [name=title]').fill(name);
 await c('.pg-editor [type=submit]');await ready();
 return q('h1 [data-page-edit]').getAttribute('data-page-edit');
};
const parent=id=>page.evaluate(id=>document.querySelector('#bk-centre').centre.current.pages[id].parent,id);
await page.goto(url);await q('.headline').waitFor();
const a=await make('Fieldwork'),d=await make('Research notes');
await show();await drag(d,a,true);assert.equal(await parent(d),'');
await drag(d,a);assert.equal(await parent(d),a);
await c(grip(d));await q('.rail-options').waitFor();
await c('[data-rail-step=ArrowLeft]');await ready();assert.equal(await parent(d),'');
await c(grip(a));await q('.rail-options select').selectOption('assignments');await c('[data-rail-send]');await ready();
assert.equal(await parent(a),'assignments');
await q(grip(d)).evaluate(el=>el.scrollIntoView({block:'center'}));
const [x,y]=await coords(grip(d)),before=await page.evaluate(()=>scrollY);
await touch('touchStart',x,y);await touch('touchMove',x-15,y-20);await touch('touchMove',x-20,12);
await page.waitForFunction(previous=>scrollY<previous-15,before);await touch('touchCancel');
assert.equal(await parent(d),'');
await c(row('assignments')+' .pg-icon');await c('[data-glyph="fun:bookworm"]');await ready();
await c(row('assignments')+' .entry');
await q('.pg-identity [data-ink=fun]').waitFor();
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
assert.deepEqual(issues,[]);
console.log('PASS touch, cancel, nesting, move dialog, edge scroll and normal emoji & module taps');
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
