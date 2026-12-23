#!/usr/bin/env node
'use strict';
// After node app/build.js, run with PLAYWRIGHT and CHROMIUM as for browser-check.js.
// Dist is served from memory and the clipboard is local to this test.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync, gzipSync } = require('node:zlib');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const dist = path.resolve(__dirname, '../dist');
const base = 'https://bengkel.test/app/';
const prefix = '#/share/1.';
const decode = url => JSON.parse(gunzipSync(Buffer.from(new URL(url).hash.slice(prefix.length), 'base64url')));
const encode = obj => base + prefix + gzipSync(JSON.stringify(obj)).toString('base64url');
const click = (page, name) => page.getByRole('button', { name, exact: true }).click();
const card = { title: 'Kopi ☕ <img src=x>', status: 'running', tag: 'Food' };
const bad = [], errors = [];

async function open(browser, width, url) {
  const page = await browser.newPage({ viewport: { width, height: 830 } });
  page.setDefaultTimeout(4500);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => {
    const request = r.request(), resource = new URL(request.url());
    const file = path.join(dist, resource.pathname.slice('/app/'.length) || 'index.html');
    if (request.method() !== 'GET' || !request.url().startsWith(base) || !file.startsWith(dist + path.sep) ||
        !fs.existsSync(file) || resource.hash || (resource.search && resource.search !== '?local=secret')) {
      bad.push(request.url());
      return r.abort();
    }
    return r.fulfill({ path: file });
  });
  await page.addInitScript(() => {
    window.copies = [];
    Object.defineProperty(navigator, 'clipboard', {value:{writeText:async s=>window.copies.push(s)}, configurable:true});
  });
  await page.goto(url);
  return page;
}
const fit = page => page.evaluate(() => [document.documentElement, ...document.querySelectorAll('dialog[open],.share-dialog .ws-body')]
  .every(el => el.scrollWidth <= el.clientWidth + 1));

async function run(browser) {
  const sender = await open(browser, 1440, base + '?local=secret');
  await sender.locator('.ws-project').waitFor();
  await sender.evaluate(async c => {
    const p = await BKWorkspace.createFromDraft('Private project', {brief:'Internal notes',cards:[
      {...c, id:crypto.randomUUID(),detail:'One kopi\npassword=secret2468', url:'https://internal.test/', image:'data:image/jpeg;base64,AAA=',
        assignee:'Manu',due:'2027-07-09',checklist:[{text:'Test sk-' + '0'.repeat(27),done:false,id:'Internal'}]},
      {id:crypto.randomUUID(),title:'Second card', status:'built', tag:'Later'}
    ]});
    location.hash='#/p/'+p.id;
  },card);
  await sender.getByText('Private project',{exact:true}).first().waitFor();
  await click(sender,'Share');
  const rows = sender.locator('.share-line');
  await rows.first().waitFor();
  assert.equal(await rows.count(),2);
  assert.equal(await sender.locator('.share-detail').count(),0);
  assert.equal(await sender.evaluate(()=>copies.length),0);
  await sender.locator('.share-line input').last().uncheck();
  await click(sender,'Copy view link');
  const view = await sender.evaluate(()=>copies.at(-1));
  assert(view.startsWith(base+prefix) && view.length <= 8000);
  assert.deepEqual(decode(view), {mode:'view',cards:[card]});
  await sender.setViewportSize({width:390,height:830});
  await sender.getByRole('radio',{name:'Template'}).check();
  await sender.locator('.share-option input').check();
  assert.equal(await sender.locator('.share-checks li').count(),1);
  assert.equal(await sender.evaluate(()=>copies.length),1);
  assert(await fit(sender));
  await click(sender,'Copy template link');
  const template = await sender.evaluate(()=>copies.at(-1));
  const expected = {...card, detail:'One kopi\npassword=[redacted]',checklist:[{text:'Test [redacted]',done:false}]};
  assert.deepEqual(decode(template),{mode:'template',cards:[expected]});
  await sender.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:null}));
  await click(sender,'Copy template link');
  assert.equal(await sender.getByLabel('Snapshot link').inputValue(),template);
  await click(sender,'Clear selection');
  assert(await sender.getByRole('button',{name:'Copy template link'}).isDisabled());
  assert(await sender.getByLabel('Snapshot link').isHidden());
  assert.equal(await sender.evaluate(()=>BengkelBrowser.benches().length),1);
  await sender.keyboard.press('Escape');
  await sender.setViewportSize({width:1440,height:900});
  await sender.locator('.ws-pick').first().click();
  await click(sender,'Share');
  await sender.locator('.share-line').waitFor();
  assert.equal(await sender.locator('.share-line').count(),1);
  assert.equal(await sender.locator('.share-option input').isChecked(),false);

  const receiver = await open(browser,390,view);
  await receiver.locator('.share-card').waitFor();
  assert(await fit(receiver));
  assert.equal(await receiver.locator('.share-card h3').textContent(),card.title);
  assert.equal(await receiver.locator('.share-view img,.share-view input,.share-view a').count(),0);
  assert.equal(await receiver.getByRole('button',{name:'Save a copy'}).count(),0);
  assert.deepEqual(await receiver.evaluate(()=>BKStore.io.list()),[]);
  await click(receiver,'Open my workspace');
  await receiver.locator('.bh').waitFor();
  assert.equal(new URL(receiver.url()).hash,'#/');
  assert.equal(await receiver.evaluate(()=>BengkelBrowser.benches().length),0);

  const editor = await open(browser,390,template);
  await editor.locator('.share-checks li').waitFor();
  assert(await fit(editor));
  await click(editor,'Save a copy');
  await click(editor,'Cancel');
  assert.deepEqual(await editor.evaluate(()=>BKStore.io.list()),[]);
  await click(editor,'Save a copy');
  await editor.getByLabel('Project name').fill('My fork');
  await click(editor,'Create project');
  await editor.locator('.ws-project').waitFor();
  await editor.reload();
  await editor.locator('.ws-project').waitFor();
  const projects = await editor.evaluate(()=>BengkelBrowser.benches());
  assert.equal(projects.length,1);
  assert.equal(projects[0].name,'My fork');
  const [saved] = projects[0].tasks;
  for(const [key,val] of Object.entries(expected)) assert.deepEqual(saved[key],val);
  assert.equal(saved.project,projects[0].id);

  const invalid = [view.slice(0,-3),base+prefix+'?bad',base+prefix+'A'.repeat(8100),
    encode({mode:'template',cards:[{...card,status:'constructor'}]}),
    encode({mode:'template',cards:Array(61).fill(card)}),
    encode({mode:'template',cards:[{...card,checklist:[{text:'check',done:'true'}]}]}),
    encode({mode:'view',cards:[{...card,tag:'x'.repeat(36)}]}),
    encode({mode:'view',cards:[card],extra:'x'.repeat(67000)})];
  for(const url of invalid) {
    await receiver.goto(url);
    await receiver.getByRole('heading',{name:'This link couldn’t open'}).waitFor();
    assert.equal(await receiver.locator('.share-card').count(),0);
    assert.deepEqual(await receiver.evaluate(()=>BKStore.io.list()),[]);
  }
  assert.deepEqual(bad,[]);
  assert.deepEqual(errors,[]);
}
(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM,headless:true,args:['--no-sandbox']});
  try {
    await run(browser);
    console.log('Share checks passed: opt-in, redaction, readonly, independent copies, invalid links, no uploads.');
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e,bad,errors);process.exitCode=1; });
